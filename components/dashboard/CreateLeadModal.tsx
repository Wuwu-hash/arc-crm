"use client";

import { useEffect, useId, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { Dropdown } from "@/components/ui/Dropdown";
import { useDraft } from "@/components/onboarding/OnboardingDraft";
import { STATUS_STYLE, type DealStatus } from "./sampleData";
import styles from "./CreateLeadModal.module.css";

/* eslint-disable @next/next/no-img-element */

// Figma "Section 17 · Create lead": Empty / Filled / Error.

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
// personal inboxes have no company behind them, so Pip leaves Company alone
const FREEMAIL = ["gmail", "googlemail", "yahoo", "outlook", "hotmail", "live", "icloud", "me", "aol", "proton", "protonmail"];
const LOOKUP_MS = 450;

const SOURCES: Record<string, string | null> = {
  LinkedIn: "/dashboard/lead/linkedin.svg",
  Referral: "/dashboard/sample/src-referral.svg",
  Website: "/dashboard/sample/src-website.svg",
  Instagram: "/dashboard/sample/src-instagram.svg",
  Facebook: "/dashboard/sample/src-facebook.svg",
  Event: null,
  "Cold outreach": null,
  Other: null,
};
const STATUSES = Object.keys(STATUS_STYLE) as DealStatus[];

export type NewLead = {
  name: string;
  email: string;
  company: string;
  phone: string;
  source: string;
  status: DealStatus;
  value: string;
  owner: string;
  next: string;
  notes: string;
};

/** "kitepay.io" → "Kitepay", "north-star.co.uk" → "North Star"; null for personal inboxes */
function companyFromEmail(email: string) {
  const domain = email.split("@")[1]?.toLowerCase() ?? "";
  const label = domain.split(".")[0];
  if (!label || FREEMAIL.includes(label)) return null;
  return label
    .split(/[-_]/)
    .filter(Boolean)
    .map((w) => w[0].toUpperCase() + w.slice(1))
    .join(" ");
}

/** keeps digits and one decimal point, with thousands separators: "48000" → "48,000" */
function formatMoney(raw: string) {
  const clean = raw.replace(/[^\d.]/g, "");
  const [whole, ...rest] = clean.split(".");
  const grouped = whole.replace(/^0+(?=\d)/, "").replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return rest.length ? `${grouped}.${rest.join("").slice(0, 2)}` : grouped;
}

function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "Y";
  return (parts[0][0] + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase();
}

type Props = {
  open: boolean;
  /** prefill the name, e.g. "Create lead 'Ada Obi'" from search */
  initialName?: string;
  onClose: () => void;
  onCreate: (lead: NewLead) => void;
};

export function CreateLeadModal({ open, initialName = "", onClose, onCreate }: Props) {
  const [rendered, setRendered] = useState(open);
  const [leaving, setLeaving] = useState(false);

  // stay mounted for the exit animation
  useEffect(() => {
    if (open) {
      setRendered(true);
      setLeaving(false);
    } else if (rendered) {
      setLeaving(true);
      const t = setTimeout(() => setRendered(false), 160);
      return () => clearTimeout(t);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  if (!rendered) return null;
  return <Modal leaving={leaving} initialName={initialName} onClose={onClose} onCreate={onCreate} />;
}

function Modal({
  leaving,
  initialName,
  onClose,
  onCreate,
}: {
  leaving: boolean;
  initialName: string;
  onClose: () => void;
  onCreate: (lead: NewLead) => void;
}) {
  const id = useId();
  const { draft } = useDraft();
  const me = draft.name?.trim() || "You";
  const meLabel = draft.name?.trim() ? `${me} (you)` : "You";
  const owners = [meLabel, ...(draft.invites ?? []).map((i) => i.email)];

  const overlayRef = useRef<HTMLDivElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const nameRef = useRef<HTMLInputElement>(null);
  const emailRef = useRef<HTMLInputElement>(null);

  const blank = { name: "", email: "", company: "", phone: "", source: "", value: "", next: "", notes: "" };
  const [form, setForm] = useState({ ...blank, name: initialName });
  // no default: they pick a status before the lead can be created
  const [status, setStatus] = useState<DealStatus | "">("");
  const [owner, setOwner] = useState(meLabel);
  const [another, setAnother] = useState(false);
  const [emailTouched, setEmailTouched] = useState(false);
  // which company Pip filled in, so typing over it (or changing the email) is handled right
  const [autoCompany, setAutoCompany] = useState<string | null>(null);
  const [lookup, setLookup] = useState<"idle" | "looking" | "found">("idle");

  const formRef = useRef(form);
  formRef.current = form;

  const set = (k: keyof typeof blank) => (v: string) => setForm((f) => ({ ...f, [k]: v }));

  const email = form.email.trim();
  const emailValid = EMAIL_RE.test(email);
  const emailError = emailTouched && email !== "" && !emailValid;
  const canSubmit = form.name.trim() !== "" && email !== "" && status !== "";

  // Pip looks the email up once it's a whole address, and fills Company unless you've typed your own
  useEffect(() => {
    if (!emailValid) {
      setLookup("idle");
      if (autoCompany && form.company === autoCompany) setForm((f) => ({ ...f, company: "" }));
      setAutoCompany(null);
      return;
    }
    const found = companyFromEmail(email);
    if (!found) return setLookup("idle");
    setLookup("looking");
    const t = setTimeout(() => {
      const company = formRef.current.company;
      if (company === "" || company === autoCompany) {
        setForm((f) => ({ ...f, company: found }));
        setAutoCompany(found);
      }
      setLookup("found");
    }, LOOKUP_MS);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [email, emailValid]);

  const pipFilled = lookup === "found" && autoCompany !== null && form.company === autoCompany;
  const hint = emailError
    ? "Pip couldn't look up that email yet. Check it and try again."
    : lookup === "looking"
      ? `Pip is looking up ${email.split("@")[1]}…`
      : pipFilled
        ? `Pip found ${autoCompany} from the email and filled in the company.`
        : "Paste a work email and Pip will fill in the company for you.";

  // scroll lock: wheel and touch only move something inside the modal that can still scroll that way
  // (the overlay on short windows, the notes box, a dropdown list); everything else is swallowed,
  // so the dashboard behind never moves, trackpad momentum included
  useEffect(() => {
    const overlay = overlayRef.current;
    if (!overlay) return;
    const canScroll = (from: EventTarget | null, dy: number) => {
      for (let n = from as HTMLElement | null; n && n !== overlay.parentElement; n = n.parentElement) {
        const { overflowY } = getComputedStyle(n);
        if (!/(auto|scroll)/.test(overflowY) || n.scrollHeight <= n.clientHeight) continue;
        if (dy < 0 ? n.scrollTop > 0 : n.scrollTop + n.clientHeight < n.scrollHeight - 1) return true;
      }
      return false;
    };
    const onWheel = (e: WheelEvent) => {
      if (!canScroll(e.target, e.deltaY)) e.preventDefault();
    };
    let touchY = 0;
    const onTouchStart = (e: TouchEvent) => (touchY = e.touches[0].clientY);
    const onTouchMove = (e: TouchEvent) => {
      const y = e.touches[0].clientY;
      if (!canScroll(e.target, touchY - y)) e.preventDefault();
      touchY = y;
    };
    overlay.addEventListener("wheel", onWheel, { passive: false });
    overlay.addEventListener("touchstart", onTouchStart, { passive: true });
    overlay.addEventListener("touchmove", onTouchMove, { passive: false });
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      overlay.removeEventListener("wheel", onWheel);
      overlay.removeEventListener("touchstart", onTouchStart);
      overlay.removeEventListener("touchmove", onTouchMove);
      document.body.style.overflow = prev;
    };
  }, []);

  useEffect(() => {
    nameRef.current?.focus();
    const back = document.activeElement as HTMLElement | null;
    return () => back?.focus?.();
  }, []);

  function onKeyDown(e: KeyboardEvent) {
    // a dropdown handles its own Escape first
    if (e.key === "Escape" && !e.defaultPrevented) {
      e.preventDefault();
      onClose();
    }
    // keep Tab inside the dialog
    if (e.key === "Tab") {
      const nodes = dialogRef.current?.querySelectorAll<HTMLElement>(
        "button:not([disabled]), input, textarea, [tabindex]:not([tabindex='-1'])",
      );
      if (!nodes?.length) return;
      const first = nodes[0];
      const last = nodes[nodes.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    }
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!canSubmit) return;
    if (!emailValid) {
      setEmailTouched(true);
      emailRef.current?.focus();
      return;
    }
    if (!status) return;
    onCreate({ ...form, name: form.name.trim(), email, status, owner });
    if (another) {
      // ready for the next one: same source, status and owner
      setForm({ ...blank, source: form.source });
      setEmailTouched(false);
      setAutoCompany(null);
      setLookup("idle");
      nameRef.current?.focus();
    } else {
      onClose();
    }
  }

  return (
    <div ref={overlayRef} className={styles.overlay} data-leaving={leaving} onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      <div
        ref={dialogRef}
        className={styles.modal}
        role="dialog"
        aria-modal="true"
        aria-labelledby={`${id}-title`}
        aria-describedby={`${id}-sub`}
        data-leaving={leaving}
        onKeyDown={onKeyDown}
      >
        <header className={styles.header}>
          <span className={styles.iconTile}>
            <img src="/dashboard/lead/user-plus.svg" alt="" width={16} height={16} />
          </span>
          <div className={styles.titles}>
            <h2 id={`${id}-title`} className={styles.title}>
              Create new lead
            </h2>
            <p id={`${id}-sub`} className={styles.subtitle}>
              Add someone to your pipeline. You can fill in the rest later.
            </p>
          </div>
          <button type="button" className={styles.close} onClick={onClose} aria-label="Close">
            <img src="/dashboard/close-sm.svg" alt="" width={9.4} height={9.4} />
          </button>
        </header>

        <form className={styles.form} onSubmit={onSubmit} noValidate>
          <div className={styles.body}>
            <div className={styles.hint} aria-live="polite">
              <img src="/dashboard/lead/pip-head.svg" alt="" className={styles.pip} />
              <p key={hint} className={styles.hintText}>
                {hint}
              </p>
            </div>

            <div className={styles.row}>
              <Field label="Full name" required htmlFor={`${id}-name`}>
                <input
                  ref={nameRef}
                  id={`${id}-name`}
                  className={styles.input}
                  placeholder="e.g. Amara Okonkwo"
                  autoComplete="off"
                  value={form.name}
                  onChange={(e) => set("name")(e.target.value)}
                />
              </Field>
              <Field
                label="Work email"
                required
                htmlFor={`${id}-email`}
                error={emailError ? "Enter a valid email, like name@company.com" : undefined}
              >
                <input
                  ref={emailRef}
                  id={`${id}-email`}
                  type="email"
                  className={styles.input}
                  placeholder="name@company.com"
                  autoComplete="off"
                  aria-invalid={emailError}
                  aria-describedby={emailError ? `${id}-email-err` : undefined}
                  value={form.email}
                  onChange={(e) => set("email")(e.target.value)}
                  onBlur={() => setEmailTouched(true)}
                />
              </Field>
            </div>

            <div className={styles.row}>
              <Field label="Company" htmlFor={`${id}-company`} pip={pipFilled}>
                <input
                  id={`${id}-company`}
                  className={styles.input}
                  placeholder="Company name"
                  autoComplete="off"
                  value={form.company}
                  onChange={(e) => set("company")(e.target.value)}
                />
              </Field>
              <Field label="Phone" htmlFor={`${id}-phone`}>
                <input
                  id={`${id}-phone`}
                  type="tel"
                  className={styles.input}
                  placeholder="+234 000 000 0000"
                  autoComplete="off"
                  value={form.phone}
                  onChange={(e) => set("phone")(e.target.value)}
                />
              </Field>
            </div>

            <div className={styles.row}>
              <Field label="Source" htmlFor={`${id}-source`}>
                <Dropdown
                  id={`${id}-source`}
                  variant="custom"
                  triggerClassName={styles.control}
                  value={form.source}
                  options={Object.keys(SOURCES)}
                  onChange={set("source")}
                  placeholder="Select source"
                  renderOption={(v) => (
                    <>
                      {SOURCES[v] && <img src={SOURCES[v]} alt="" width={14} height={14} />}
                      {v}
                    </>
                  )}
                />
              </Field>
              <Field label="Status" required htmlFor={`${id}-status`}>
                <Dropdown
                  id={`${id}-status`}
                  variant="custom"
                  triggerClassName={styles.control}
                  value={status}
                  options={STATUSES}
                  onChange={(v) => setStatus(v as DealStatus)}
                  placeholder="Select status"
                />
              </Field>
            </div>

            <div className={styles.row}>
              <Field label="Deal value" htmlFor={`${id}-value`} helper="Optional. Helps Pip forecast your pipeline.">
                <span className={styles.prefix} aria-hidden>
                  $
                </span>
                <input
                  id={`${id}-value`}
                  inputMode="decimal"
                  className={styles.input}
                  placeholder="0.00"
                  autoComplete="off"
                  value={form.value}
                  onChange={(e) => set("value")(formatMoney(e.target.value))}
                />
              </Field>
              <Field label="Owner" htmlFor={`${id}-owner`}>
                <Dropdown
                  id={`${id}-owner`}
                  variant="custom"
                  triggerClassName={styles.control}
                  value={owner}
                  options={owners}
                  onChange={setOwner}
                  placeholder="Assign an owner"
                  renderOption={(v) => (
                    <>
                      {v === meLabel && draft.photo ? (
                        <img src={draft.photo} alt="" className={styles.avatar} />
                      ) : (
                        <span className={styles.avatar} data-initials>
                          {v === meLabel ? initials(me) : v[0].toUpperCase()}
                        </span>
                      )}
                      <span className={styles.ellipsis}>{v}</span>
                    </>
                  )}
                />
              </Field>
            </div>

            <Field label="Next step" htmlFor={`${id}-next`}>
              <input
                id={`${id}-next`}
                className={styles.input}
                placeholder="e.g. Intro call this week"
                autoComplete="off"
                value={form.next}
                onChange={(e) => set("next")(e.target.value)}
              />
            </Field>

            <Field label="Notes" htmlFor={`${id}-notes`} tall>
              <textarea
                id={`${id}-notes`}
                className={styles.textarea}
                placeholder="Anything worth remembering about this lead…"
                value={form.notes}
                onChange={(e) => set("notes")(e.target.value)}
              />
            </Field>
          </div>

          <footer className={styles.footer}>
            <label className={styles.another}>
              <input
                type="checkbox"
                className={styles.checkbox}
                checked={another}
                onChange={(e) => setAnother(e.target.checked)}
              />
              Create another
            </label>
            <span className={styles.spacer} />
            <button type="button" className={styles.cancel} onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className={styles.create} disabled={!canSubmit}>
              Create lead
            </button>
          </footer>
        </form>
      </div>
    </div>
  );
}

type FieldProps = {
  label: string;
  htmlFor: string;
  required?: boolean;
  helper?: string;
  error?: string;
  /** Pip filled this one in */
  pip?: boolean;
  tall?: boolean;
  children: React.ReactNode;
};

function Field({ label, htmlFor, required, helper, error, pip, tall, children }: FieldProps) {
  // dropdowns bring their own box; inputs sit in ours
  const boxed = !(children && typeof children === "object" && "type" in children && children.type === Dropdown);
  return (
    <div className={styles.field}>
      <label htmlFor={htmlFor} className={styles.label}>
        {label}
        {required && <span className={styles.required}>*</span>}
      </label>
      {boxed ? (
        <div className={tall ? styles.boxTall : styles.box} data-error={!!error || undefined}>
          {children}
        </div>
      ) : (
        children
      )}
      {error ? (
        <p id={`${htmlFor}-err`} className={styles.error}>
          <img src="/dashboard/lead/alert.svg" alt="" width={12} height={12} />
          {error}
        </p>
      ) : pip ? (
        <p className={styles.pipHelper}>
          <img src="/dashboard/lead/sparkle.svg" alt="" width={12} height={12} />
          Auto-filled by Pip
        </p>
      ) : (
        helper && <p className={styles.helper}>{helper}</p>
      )}
    </div>
  );
}
