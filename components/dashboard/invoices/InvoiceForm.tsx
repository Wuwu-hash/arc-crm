"use client";

import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Dropdown } from "@/components/ui/Dropdown";
import { useScrollLock } from "@/components/ui/useScrollLock";
import { useShell } from "../DashboardShell";
import { InvoicePaper } from "./InvoicePaper";
import {
  COMPANIES,
  TAX_RATES,
  TERMS,
  addDays,
  contactsFor,
  dealsFor,
  fromYmd,
  newItem,
  nextNumber,
  totals,
  useInvoices,
  usdShort,
  ymd,
  type Invoice,
  type LineItem,
} from "./invoiceData";
import { TODAY } from "../revenueData";
import f from "./InvoiceForm.module.css";

/* eslint-disable @next/next/no-img-element */

// Figma "New invoice · Empty / Filling in / Preview on"

const icon = (name: string) => `/dashboard/invoice/${name}`;
const DRAFT_KEY = "arc.invoice.draft";

type Form = {
  company: string;
  deal: string;
  contact: string;
  email: string;
  issued: string;
  due: string;
  terms: string;
  taxRate: string;
  items: LineItem[];
  notes: string;
};

const empty = (): Form => ({
  company: "",
  deal: "",
  contact: "",
  email: "",
  issued: ymd(TODAY),
  due: "",
  terms: "",
  taxRate: "0",
  items: [newItem()],
  notes: "",
});

export function InvoiceForm() {
  const id = useId();
  const router = useRouter();
  const { say } = useShell();
  const { list, add } = useInvoices();
  const [form, setForm] = useState<Form>(empty);
  const [preview, setPreview] = useState(false);
  // narrower windows show the preview as a modal, with the full-size invoice (the one on the details page)
  const [modal, setModal] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(max-width: 1240px)");
    const sync = () => setModal(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);
  // narrower windows show the preview as a modal: hold the page still and let Escape close it
  useScrollLock(preview, "(max-width: 1240px)");
  useEffect(() => {
    if (!preview) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && window.matchMedia("(max-width: 1240px)").matches && setPreview(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [preview]);
  const [restored, setRestored] = useState(false);
  const [tried, setTried] = useState(false);

  // a half-filled invoice survives leaving the page (same session)
  useEffect(() => {
    try {
      const saved = JSON.parse(sessionStorage.getItem(DRAFT_KEY) ?? "null");
      if (saved?.form) {
        setForm(saved.form);
        setPreview(!!saved.preview);
      }
    } catch {
      /* nothing saved */
    }
    setRestored(true);
  }, []);
  useEffect(() => {
    if (!restored) return;
    try {
      sessionStorage.setItem(DRAFT_KEY, JSON.stringify({ form, preview }));
    } catch {
      /* storage blocked */
    }
  }, [form, preview, restored]);

  const set = <K extends keyof Form>(k: K, v: Form[K]) => setForm((fm) => ({ ...fm, [k]: v }));
  const number = useMemo(() => nextNumber(list), [list]);
  const contacts = useMemo(() => contactsFor(form.company), [form.company]);
  const deals = useMemo(() => dealsFor(form.company), [form.company]);

  // ---------- linked fields
  function pickCompany(company: string) {
    const people = contactsFor(company);
    const first = people.find((p) => p.name === "Matthew Grey") ?? people[0];
    setForm((fm) => ({
      ...fm,
      company,
      deal: dealsFor(company)[0] ?? "",
      contact: first?.name ?? "",
      email: first?.email ?? "",
    }));
  }
  function pickContact(name: string) {
    const person = contacts.find((p) => p.name === name);
    setForm((fm) => ({ ...fm, contact: name, email: person?.email ?? fm.email }));
  }
  function pickTerms(label: string) {
    const days = TERMS.find((t) => t.label === label)?.days;
    setForm((fm) => ({ ...fm, terms: label, due: days != null ? addDays(fm.issued, days) : fm.due }));
  }
  function pickIssued(issued: string) {
    const days = TERMS.find((t) => t.label === form.terms)?.days;
    setForm((fm) => ({ ...fm, issued, due: days != null ? addDays(issued, days) : fm.due }));
  }

  // ---------- items
  const setItem = (iid: string, patch: Partial<LineItem>) => set("items", form.items.map((it) => (it.id === iid ? { ...it, ...patch } : it)));
  const removeItem = (iid: string) => set("items", form.items.length > 1 ? form.items.filter((it) => it.id !== iid) : [newItem()]);
  // a new row puts the cursor in its title
  const focusItem = useRef<string | null>(null);
  const addItem = () => {
    const it = newItem();
    focusItem.current = it.id;
    set("items", [...form.items, it]);
  };
  useEffect(() => {
    if (!focusItem.current) return;
    document.getElementById(`${id}-t-${focusItem.current}`)?.focus();
    focusItem.current = null;
  }, [form.items, id]);

  // drag a row by its handle to reorder
  const dragFrom = useRef<number | null>(null);
  const [dragOver, setDragOver] = useState<number | null>(null);
  function drop(to: number) {
    const from = dragFrom.current;
    dragFrom.current = null;
    setDragOver(null);
    if (from == null || from === to) return;
    const items = [...form.items];
    const [moved] = items.splice(from, 1);
    items.splice(to, 0, moved);
    set("items", items);
  }

  // ---------- send
  const filledItems = form.items.filter((it) => it.title.trim() && it.qty > 0 && it.rate > 0);
  const missing = [
    !form.company && "a company",
    !form.contact && "a contact",
    !/^\S+@\S+\.\S+$/.test(form.email) && "an email",
    !form.due && "a due date",
    !filledItems.length && "at least one line item",
  ].filter(Boolean) as string[];
  const ready = missing.length === 0;

  function send() {
    setTried(true);
    if (!ready) return;
    const now = new Date();
    const hhmm = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
    const inv: Invoice = {
      id: number.toLowerCase(),
      number,
      company: form.company,
      deal: form.deal,
      contact: form.contact,
      email: form.email,
      address: "",
      issued: form.issued,
      due: form.due,
      terms: form.terms || "Custom",
      taxRate: Number(form.taxRate) || 0,
      items: filledItems,
      notes: form.notes.trim(),
      payments: [],
      events: [
        { kind: "created", title: "Created", detail: "by you", at: `${ymd(now)} ${hhmm}` },
        { kind: "sent", title: `Sent to ${form.contact}`, detail: form.email, at: `${ymd(now)} ${hhmm}` },
      ],
    };
    add(inv);
    try {
      sessionStorage.removeItem(DRAFT_KEY);
    } catch {
      /* nothing saved */
    }
    say(`${number} sent to ${form.contact}`);
    router.push(`/invoices/${inv.id}`);
  }

  const t = totals({ items: form.items, taxRate: Number(form.taxRate) || 0, payments: [] });
  const paperInv = {
    number,
    company: form.company,
    contact: form.contact,
    email: form.email,
    address: "",
    issued: form.issued,
    due: form.due,
    items: form.items,
    taxRate: Number(form.taxRate) || 0,
    notes: form.notes,
    payments: [],
  };

  const field = (label: string, control: ReactNode, error?: boolean) => (
    <div className={f.field} data-error={(tried && error) || undefined}>
      <span className={f.label}>{label}</span>
      {control}
    </div>
  );

  return (
    <div className={f.page}>
      <div className={f.header}>
        <p className={f.crumbs}>
          <Link href="/invoices">Invoices</Link>
          <span> / </span>
          <span className={f.here}>Create new invoice</span>
        </p>
        <div className={f.actions}>
          <button type="button" className={f.secondary} onClick={() => setPreview((p) => !p)} aria-pressed={preview}>
            {preview ? <img src={icon("eye-close.svg")} alt="" width={12} height={12} /> : <EyeIcon />}
            {preview ? "Hide preview" : "Show preview"}
          </button>
          <button
            type="button"
            className={f.primary}
            data-ready={ready || undefined}
            onClick={send}
            title={ready ? undefined : `Add ${missing.join(", ")} to send`}
          >
            <img src={icon("send.svg")} alt="" width={12} height={12} />
            Send invoice
          </button>
        </div>
      </div>
      {tried && !ready && (
        <p className={f.missing} role="alert">
          Add {missing.join(", ").replace(/, ([^,]*)$/, " and $1")} to send this invoice.
        </p>
      )}

      <div className={f.body} data-preview={preview || undefined}>
        <div className={f.form}>
          {/* ---------- bill to */}
          <section className={f.card}>
            <CardHead icon="building.svg" title="Bill to" sub="Pick the account and won deal this invoice belongs to" />
            <div className={f.well}>
              <div className={f.grid}>
                {field(
                  "Company",
                  <Dropdown
                    id={`${id}-company`}
                    variant="custom"
                    triggerClassName={f.select}
                    value={form.company}
                    options={COMPANIES}
                    onChange={pickCompany}
                    placeholder="Select company"
                    renderOption={(v) => (
                      <>
                        <CompanyMark name={v} />
                        {v}
                      </>
                    )}
                  />,
                  !form.company,
                )}
                {field(
                  "Related deal",
                  <Dropdown
                    id={`${id}-deal`}
                    variant="custom"
                    triggerClassName={f.select}
                    value={form.deal}
                    options={deals.length ? deals : ["Pick a company first"]}
                    onChange={(v) => v !== "Pick a company first" && set("deal", v)}
                    placeholder="Select deal"
                  />,
                )}
                {field(
                  "Contact",
                  <Dropdown
                    id={`${id}-contact`}
                    variant="custom"
                    triggerClassName={f.select}
                    value={form.contact}
                    options={contacts.length ? contacts.map((c) => c.name) : ["Pick a company first"]}
                    onChange={(v) => v !== "Pick a company first" && pickContact(v)}
                    placeholder="Select contact"
                  />,
                  !form.contact,
                )}
                {field(
                  "Email",
                  <Dropdown
                    id={`${id}-email`}
                    variant="custom"
                    triggerClassName={f.select}
                    value={form.email}
                    options={contacts.length ? [...new Set(contacts.map((c) => c.email).filter(Boolean))] : ["Pick a company first"]}
                    onChange={(v) => v !== "Pick a company first" && set("email", v)}
                    placeholder="Select email"
                  />,
                  !form.email,
                )}
              </div>
            </div>
          </section>

          {/* ---------- dates and terms */}
          <section className={f.card}>
            <CardHead icon="bill.svg" title="Invoice details" sub="Dates and payment terms" />
            <div className={f.well}>
              <div className={f.grid}>
                {field("Issue date", <DateField id={`${id}-issued`} value={form.issued} onChange={pickIssued} placeholder="Select issue date" />)}
                {field(
                  "Due date",
                  <DateField
                    id={`${id}-due`}
                    value={form.due}
                    min={form.issued}
                    onChange={(v) => setForm((fm) => ({ ...fm, due: v, terms: TERMS.some((t) => t.days != null && addDays(fm.issued, t.days) === v) ? fm.terms : "Custom" }))}
                    placeholder="Select due date"
                  />,
                  !form.due,
                )}
                {field(
                  "Payment terms",
                  <Dropdown
                    id={`${id}-terms`}
                    variant="custom"
                    triggerClassName={f.select}
                    value={form.terms}
                    options={TERMS.map((t) => t.label)}
                    onChange={pickTerms}
                    placeholder="Select payment terms"
                  />,
                )}
                {field(
                  "Tax rate (%)",
                  <Dropdown
                    id={`${id}-tax`}
                    variant="custom"
                    triggerClassName={f.select}
                    value={form.taxRate}
                    options={TAX_RATES}
                    onChange={(v) => set("taxRate", v)}
                    placeholder="0"
                  />,
                )}
              </div>
            </div>
          </section>

          {/* ---------- line items */}
          <section className={f.card}>
            <div className={f.cardHeadRow}>
              <CardHead icon="list-check.svg" title="Line items" sub="What the customer is being billed for" />
              <button type="button" className={f.addItems} onClick={addItem}>
                <img src={icon("add.svg")} alt="" width={13} height={13} />
                Add items
              </button>
            </div>
            <div className={f.well}>
              <div className={f.items} data-error={(tried && !filledItems.length) || undefined}>
                <div className={f.itemsHead} aria-hidden>
                  <span className={f.handleCell}>
                    <img src={icon("more.svg")} alt="" width={16} height={16} />
                  </span>
                  <span>Item details</span>
                  <span>QTY</span>
                  <span>Rate</span>
                  <span>Amount</span>
                  <span className={f.handleCell}>
                    <img src={icon("trash-head.svg")} alt="" width={16} height={16} />
                  </span>
                </div>
                {form.items.map((it, i) => (
                  <div
                    key={it.id}
                    className={f.item}
                    data-item
                    data-over={dragOver === i || undefined}
                    onDragOver={(e) => {
                      if (dragFrom.current == null) return;
                      e.preventDefault();
                      setDragOver(i);
                    }}
                    onDrop={() => drop(i)}
                    onDragEnd={() => {
                      dragFrom.current = null;
                      setDragOver(null);
                    }}
                  >
                    <span
                      className={f.handle}
                      draggable
                      onDragStart={(e) => {
                        dragFrom.current = i;
                        e.dataTransfer.effectAllowed = "move";
                        const row = (e.currentTarget as HTMLElement).closest("[data-item]");
                        if (row) e.dataTransfer.setDragImage(row, 12, 20);
                      }}
                      aria-label={`Drag to reorder item ${i + 1}`}
                      title="Drag to reorder"
                    >
                      <img src={icon("drag.svg")} alt="" width={16} height={16} />
                    </span>
                    <div className={f.itemDetails}>
                      <label className={f.itemLabel} htmlFor={`${id}-t-${it.id}`}>
                        Title
                      </label>
                      <input
                        id={`${id}-t-${it.id}`}
                        className={f.input}
                        placeholder="Enter title here"
                        value={it.title}
                        maxLength={80}
                        onChange={(e) => setItem(it.id, { title: e.target.value })}
                      />
                      <label className={f.itemLabel} htmlFor={`${id}-d-${it.id}`}>
                        Description
                      </label>
                      <textarea
                        id={`${id}-d-${it.id}`}
                        className={`${f.input} ${f.textarea}`}
                        placeholder="Enter description here"
                        value={it.description}
                        maxLength={240}
                        onChange={(e) => setItem(it.id, { description: e.target.value })}
                      />
                    </div>
                    <div className={f.numCell} data-label="QTY">
                      <input
                        className={`${f.input} ${f.qty}`}
                        inputMode="numeric"
                        aria-label="Quantity"
                        value={it.qty || ""}
                        placeholder="0"
                        onChange={(e) => setItem(it.id, { qty: Math.min(9999, Number(e.target.value.replace(/\D/g, "")) || 0) })}
                      />
                    </div>
                    <div className={f.numCell} data-label="Rate">
                      <MoneyInput value={it.rate} onChange={(rate) => setItem(it.id, { rate })} label="Rate" />
                    </div>
                    <div className={f.numCell} data-label="Amount">
                      <span className={`${f.input} ${f.amount}`} data-empty={!it.qty || !it.rate || undefined} aria-label="Amount">
                        {usdShort(it.qty * it.rate)}
                      </span>
                    </div>
                    <span className={f.handleCell}>
                      <button type="button" className={f.trash} onClick={() => removeItem(it.id)} aria-label={`Remove item ${i + 1}`}>
                        <img src={icon("trash.svg")} alt="" width={16} height={16} />
                      </button>
                    </span>
                  </div>
                ))}
              </div>
              {t.total > 0 && (
                <p className={f.runningTotal}>
                  Subtotal <b>{usdShort(t.subtotal)}</b>
                  {Number(form.taxRate) > 0 && (
                    <>
                      {" "}
                      · Tax <b>{usdShort(t.tax)}</b>
                    </>
                  )}{" "}
                  · Total <b>{usdShort(t.total)}</b>
                </p>
              )}
            </div>
          </section>

          {/* ---------- notes */}
          <section className={f.card}>
            <CardHead icon="notebook.svg" title="Notes" sub="Shown at the bottom of the invoice" />
            <textarea
              className={f.notes}
              aria-label="Notes"
              placeholder="Enter footer note here"
              value={form.notes}
              maxLength={400}
              onChange={(e) => set("notes", e.target.value)}
            />
          </section>
        </div>

        {/* ---------- live preview */}
        <div className={f.previewScrim} data-open={preview || undefined} onClick={() => setPreview(false)} aria-hidden />
        <aside className={f.preview} aria-label="Invoice preview" data-open={preview || undefined} inert={!preview}>
          <div className={f.previewHead}>
            <span>Invoice Preview</span>
            <button type="button" className={f.close} onClick={() => setPreview(false)} aria-label="Hide preview">
              <img src="/dashboard/close-sm.svg" alt="" width={9.4} height={9.4} />
            </button>
          </div>
          <InvoicePaper inv={paperInv} size={modal ? "lg" : "sm"} />
        </aside>
      </div>
    </div>
  );
}

function CardHead({ icon: name, title, sub }: { icon: string; title: string; sub: string }) {
  return (
    <div className={f.cardHead}>
      <span className={f.cardTitle}>
        <img src={icon(name)} alt="" width={14} height={14} />
        {title}
      </span>
      <span className={f.cardSub}>{sub}</span>
    </div>
  );
}

/** a tiny square mark for a company (Northstar has its logo; the rest get their initial) */
function CompanyMark({ name }: { name: string }) {
  if (name === "Northstar Labs") return <img src={icon("northstar-logo.png")} alt="" className={f.mark} />;
  return <span className={f.mark}>{name[0]}</span>;
}

/** dd / mm / yyyy in Figma's look, with the browser's own date picker underneath */
function DateField({ id, value, onChange, min, placeholder }: { id: string; value: string; onChange: (v: string) => void; min?: string; placeholder: string }) {
  const ref = useRef<HTMLInputElement>(null);
  const shown = value ? fromYmd(value).toLocaleDateString("en-GB").split("/").join(" / ") : "";
  return (
    <div className={f.dateField}>
      <button type="button" className={f.select} onClick={() => ref.current?.showPicker?.()} aria-hidden tabIndex={-1}>
        <span className={shown ? undefined : f.placeholder}>{shown || placeholder}</span>
        <img src={icon("down.svg")} alt="" width={16} height={16} />
      </button>
      <input
        ref={ref}
        id={id}
        type="date"
        className={f.dateInput}
        value={value}
        min={min}
        onChange={(e) => e.target.value && onChange(e.target.value)}
        onClick={(e) => e.currentTarget.showPicker?.()}
      />
    </div>
  );
}

/** "$2,500" while resting; a plain number while editing */
function MoneyInput({ value, onChange, label }: { value: number; onChange: (v: number) => void; label: string }) {
  const [text, setText] = useState<string | null>(null);
  return (
    <input
      className={`${f.input} ${f.money}`}
      inputMode="decimal"
      aria-label={label}
      placeholder="Enter rate"
      value={text ?? (value ? usdShort(value) : "")}
      onFocus={() => setText(value ? String(value) : "")}
      onChange={(e) => {
        const clean = e.target.value.replace(/[^\d.]/g, "").replace(/(\..*)\./g, "$1").slice(0, 12);
        setText(clean);
        onChange(Number(clean) || 0);
      }}
      onBlur={() => setText(null)}
    />
  );
}

function EyeIcon() {
  return (
    <svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden>
      <path d="M1 6s1.8-3.5 5-3.5S11 6 11 6 9.2 9.5 6 9.5 1 6 1 6Z" stroke="#adadad" strokeWidth="1.1" />
      <circle cx="6" cy="6" r="1.6" stroke="#adadad" strokeWidth="1.1" />
    </svg>
  );
}
