"use client";

import { forwardRef, useCallback, useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react";
import { ProgressRing } from "./ProgressRing";
import { useScrollLock } from "@/components/ui/useScrollLock";
import styles from "./GettingStarted.module.css";

/* eslint-disable @next/next/no-img-element */

export type Step = { id: string; label: string; done: boolean; pip?: boolean };

/** What each open step's preview card says (Figma "Section 13 · Getting started popovers"). */
const PREVIEWS: Record<string, { title: string; copy: string; cta: string }> = {
  lead: {
    title: "Add your first lead",
    copy: "Start with one person you're talking to. Pip fills in their company for you.",
    cta: "Add lead",
  },
  contacts: {
    title: "Import your contacts",
    copy: "Bring in a CSV or sync your address book. Pip matches people to their companies and skips duplicates.",
    cta: "Import CSV",
  },
  email: {
    title: "Connect your email",
    copy: "Pip logs emails to the right lead and drafts follow-ups. Only work threads with your leads are read.",
    cta: "Connect email",
  },
  pip: {
    title: "Ask Pip anything",
    copy: "Ask about any lead, deal or email. Pip finds the answer and shows you where it came from.",
    cta: "Open Pip",
  },
};

/** Sidebar entry point: progress at a glance; opens the checklist. */
export const GettingStartedPill = forwardRef<
  HTMLButtonElement,
  { done: number; total: number; open: boolean; onClick: () => void }
>(function GettingStartedPill({ done, total, open, onClick }, ref) {
  return (
    <button
      ref={ref}
      type="button"
      className={styles.pill}
      onClick={onClick}
      aria-expanded={open}
      aria-controls="getting-started"
      aria-label={`Getting started, ${done} of ${total} done`}
    >
      <ProgressRing size={16} value={done / total} />
      <span className={styles.pillLabel}>Getting started</span>
      <span className={styles.pillCount}>
        {done}/{total}
      </span>
      <img src="/dashboard/chevron-right.svg" alt="" className={styles.chevron} />
    </button>
  );
});

const reduceMotion = () =>
  typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

type Props = {
  open: boolean;
  onClose: () => void;
  steps: Step[];
  /** the sidebar pill: the card grows out of it and swooshes back into it */
  anchor: RefObject<HTMLButtonElement | null>;
  /** a preview card's main button, e.g. "Add lead" opens the create-lead modal */
  onAction?: (stepId: string) => void;
};

/** The checklist pop-out (Figma "Getting started · pop-out") plus the preview card for the picked step. */
const phone = () => typeof window !== "undefined" && window.matchMedia("(max-width: 760px)").matches;

export function GettingStartedPopout({ open, onClose, steps, anchor, onAction }: Props) {
  const [rendered, setRendered] = useState(open);
  // phones show it as a modal, so the page holds still behind it
  useScrollLock(open, "(max-width: 760px)");
  const [closing, setClosing] = useState(false);
  const cardRef = useRef<HTMLDivElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const stepRefs = useRef<Record<string, HTMLLIElement | null>>({});
  const firstOpen = steps.find((s) => !s.done)?.id ?? null;
  // the next action is marked by its blue ring only; hovering (or focusing) a step highlights that row and opens its preview
  const [hovered, setHovered] = useState<string | null>(null);
  const leaveTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const hoverStep = (id: string | null) => {
    clearTimeout(leaveTimer.current);
    setHovered(id);
  };
  // a short grace period so the pointer can travel from the row to the preview card
  const leaveStep = () => {
    clearTimeout(leaveTimer.current);
    leaveTimer.current = setTimeout(() => setHovered(null), 160);
  };
  useEffect(() => () => clearTimeout(leaveTimer.current), []);
  const [previewTop, setPreviewTop] = useState<number | null>(null);
  // bumps when the card moves, so the preview card re-aligns with its step
  const [followTick, setFollowTick] = useState(0);

  const done = steps.filter((s) => s.done).length;
  const total = steps.length;

  // FLIP between the card and the pill: where the pill is, relative to the card's resting place
  const toPill = useCallback(() => {
    const card = cardRef.current?.getBoundingClientRect();
    const pill = anchor.current?.getBoundingClientRect();
    // phones: the pill is tucked away in the drawer, so the card just pops in place like a modal
    if (!card || !pill || phone()) return "scale(0.96)";
    const dx = pill.left - card.left;
    const dy = pill.top - card.top;
    return `translate(${dx}px, ${dy}px) scale(${pill.width / card.width}, ${pill.height / card.height})`;
  }, [anchor]);

  useEffect(() => {
    if (open) {
      setRendered(true);
      setClosing(false);
    } else if (rendered && !closing) {
      // swoosh back into the pill, then unmount
      const card = cardRef.current;
      if (!card) return setRendered(false);
      setClosing(true);
      const reduce = reduceMotion();
      bodyRef.current?.animate([{ opacity: 1 }, { opacity: 0 }], { duration: reduce ? 120 : 140, fill: "forwards" });
      const anim = card.animate(
        reduce
          ? [{ opacity: 1 }, { opacity: 0 }]
          : [
              { transform: "none", opacity: 1 },
              { opacity: 1, offset: 0.6 },
              { transform: toPill(), opacity: 0 },
            ],
        { duration: reduce ? 150 : 380, easing: "cubic-bezier(0.55, 0, 0.75, 0.15)", fill: "forwards" },
      );
      anim.onfinish = () => {
        setRendered(false);
        setClosing(false);
        // the pill takes the hit
        if (!reduce)
          anchor.current?.animate(
            [{ transform: "scale(1)" }, { transform: "scale(1.04)" }, { transform: "scale(1)" }],
            { duration: 280, easing: "cubic-bezier(0.34, 1.4, 0.64, 1)" },
          );
        anchor.current?.focus({ preventScroll: true });
      };
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  // sit beside the pill with both bottoms lined up (only moving down if the window is too short)
  const place = useCallback(() => {
    const card = cardRef.current;
    const pill = anchor.current?.getBoundingClientRect();
    if (!card || !pill) return;
    card.style.top = `${Math.max(8, pill.bottom - card.offsetHeight)}px`;
  }, [anchor]);

  // grow out of the pill each time it opens
  useLayoutEffect(() => {
    if (!rendered || closing) return;
    const card = cardRef.current;
    if (!card) return;
    place();
    const reduce = reduceMotion();
    card.animate(
      reduce
        ? [{ opacity: 0 }, { opacity: 1 }]
        : [
            { transform: toPill(), opacity: 0 },
            { opacity: 1, offset: 0.35 },
            { transform: "none", opacity: 1 },
          ],
      { duration: reduce ? 150 : 460, easing: "cubic-bezier(0.16, 1, 0.3, 1)" },
    );
    bodyRef.current?.animate([{ opacity: 0 }, { opacity: 1 }], {
      duration: 220,
      delay: reduce ? 0 : 160,
      fill: "backwards",
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rendered]);

  useEffect(() => {
    if (!rendered) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    // stay stuck to the pill when the sidebar scrolls or the window resizes
    const follow = () => {
      place();
      setFollowTick((t) => t + 1);
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("scroll", follow, true);
    window.addEventListener("resize", follow);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("scroll", follow, true);
      window.removeEventListener("resize", follow);
    };
  }, [rendered, onClose, place]);

  // line the preview card up with the picked step
  const current = steps.find((s) => s.id === hovered);
  const previewRef = useRef<HTMLDivElement>(null);
  const showPreview = rendered && !closing && !!current && !current.done && !!PREVIEWS[current.id];
  useLayoutEffect(() => {
    if (!showPreview || !hovered) return setPreviewTop(null);
    const row = stepRefs.current[hovered]?.getBoundingClientRect();
    const height = previewRef.current?.offsetHeight ?? 283;
    if (row) setPreviewTop(Math.max(8, Math.min(row.top - 12, window.innerHeight - height - 8)));
  }, [showPreview, hovered, followTick]);

  if (!rendered) return null;

  return (
    <>
      {/* phones only: the dimmed page behind the centred card; tapping it closes the checklist */}
      <div className={styles.backdrop} data-closing={closing || undefined} onClick={onClose} aria-hidden />
      <div ref={cardRef} id="getting-started" className={styles.card} role="dialog" aria-labelledby="gs-title">
        <div ref={bodyRef} className={styles.body}>
          <div className={styles.head}>
            <ProgressRing size={30} value={done / total} />
            <button type="button" className={styles.close} onClick={onClose} aria-label="Close getting started">
              <img src="/dashboard/close-sm.svg" alt="" width={9.4} height={9.4} />
            </button>
          </div>
          <div className={styles.titles}>
            <h2 id="gs-title" className={styles.title}>
              Getting started
            </h2>
            <p className={styles.subtitle}>
              {done} of {total} done. Finish setup to get the most out of Arc.
            </p>
          </div>

          <ul className={styles.steps}>
            {steps.map((s) => (
              <li key={s.id} ref={(el) => void (stepRefs.current[s.id] = el)}>
                <button
                  type="button"
                  className={styles.step}
                  data-done={s.done}
                  data-selected={s.id === hovered}
                  data-next={s.id === firstOpen}
                  disabled={s.done}
                  onPointerEnter={(e) => e.pointerType === "mouse" && !s.done && hoverStep(s.id)}
                  onPointerLeave={(e) => e.pointerType === "mouse" && leaveStep()}
                  onFocus={() => hoverStep(s.id)}
                  onBlur={leaveStep}
                  onClick={() => hoverStep(s.id)}
                >
                  {s.done ? (
                    <img src="/dashboard/step-check.svg" alt="" width={18} height={18} className={styles.mark} />
                  ) : (
                    <span className={styles.todo} aria-hidden />
                  )}
                  <span className={styles.stepLabel}>
                    {s.label}
                    {s.done && <span className="sr-only"> (done)</span>}
                  </span>
                  {s.pip && <img src="/dashboard/pip-head-18.svg" alt="" className={styles.pipHead} />}
                  {s.id === hovered && !s.done && (
                    <img src="/dashboard/chevron-right.svg" alt="" className={styles.chevron} />
                  )}
                </button>
              </li>
            ))}
          </ul>

          <div className={styles.meter}>
            <span className={styles.meterLabel}>
              {done} of {total} complete
            </span>
            <span className={styles.track}>
              <span className={styles.fill} style={{ width: `${(done / total) * 100}%` }} />
            </span>
          </div>

          <button type="button" className={styles.tour}>
            Watch a 2-min tour
          </button>
        </div>
      </div>

      {showPreview && current && (
        <div
          ref={previewRef}
          key={current.id}
          className={styles.preview}
          style={{ top: previewTop ?? -9999, visibility: previewTop == null ? "hidden" : undefined }}
          role="region"
          aria-label={current.label}
          onPointerEnter={(e) => e.pointerType === "mouse" && hoverStep(current.id)}
          onPointerLeave={(e) => e.pointerType === "mouse" && leaveStep()}
        >
          <div className={styles.previewArt} aria-hidden>
            <StepArt id={current.id} />
          </div>
          <div className={styles.previewText}>
            <p className={styles.previewTitle}>{PREVIEWS[current.id].title}</p>
            <p className={styles.previewCopy}>{PREVIEWS[current.id].copy}</p>
          </div>
          <div className={styles.previewActions}>
            <button
              type="button"
              className={styles.previewPrimary}
              onClick={() => {
                onClose();
                onAction?.(current.id);
              }}
            >
              {PREVIEWS[current.id].cta}
            </button>
            <button type="button" className={styles.previewLater} onClick={() => hoverStep(null)}>
              Later
            </button>
          </div>
        </div>
      )}
    </>
  );
}

/** The little picture at the top of each step's preview card. */
function StepArt({ id }: { id: string }) {
  if (id === "lead")
    return (
      <>
        {[0, 1, 2].map((i) => (
          <span key={i} className={styles.previewRow} style={{ top: 15 + i * 36 }}>
            <img src={i ? "/dashboard/preview-dot.svg" : "/dashboard/preview-dot-accent.svg"} alt="" width={20} height={20} />
            <span className={styles.previewLines}>
              <span style={{ width: i ? 80 : 96, background: i ? "#242424" : "#3a3a3a" }} />
              <span />
            </span>
          </span>
        ))}
        <span className={styles.previewCta}>+ New lead</span>
      </>
    );
  if (id === "contacts")
    return (
      <div className={styles.artImport}>
        <div className={styles.artFileRow}>
          <span className={styles.artFile}>
            <span className={styles.artFileIcon} />
            contacts.csv
          </span>
          <span className={styles.artTagBlue}>248 rows</span>
        </div>
        <span className={styles.artProgress}>
          <span style={{ width: 146 }} />
        </span>
        <div className={styles.artImporting}>
          <span className={styles.artCaption}>Importing 248 contacts…</span>
          <div className={styles.artMatches}>
            {[
              ["dot-violet", 82],
              ["dot-green", 64],
            ].map(([dot, w]) => (
              <div key={dot} className={styles.artMatch}>
                <span className={styles.artPerson}>
                  <img src={`/dashboard/previews/${dot}.svg`} alt="" width={16} height={16} />
                  <span className={styles.artLines} style={{ width: w as number }}>
                    <span />
                    <span />
                  </span>
                </span>
                <span className={styles.artTagGreen}>Matched</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  if (id === "email")
    return (
      <>
        <span className={styles.artMailboxes}>
          <span className={styles.artMailbox}>
            <span className={styles.artGmail} />
            Gmail
          </span>
          <span className={styles.artMailbox}>
            <img src="/dashboard/previews/outlook.svg" alt="" width={16} height={14.88} />
            Outlook
          </span>
        </span>
        <span className={styles.artThread}>
          <span className={styles.artThreadHead}>
            <img src="/dashboard/previews/mail.svg" alt="" width={14.7} height={10} />
            <span className={styles.artLines} style={{ width: 110 }}>
              <span />
              <span style={{ width: 70 }} />
            </span>
          </span>
          <span className={styles.artTagBlue} style={{ marginLeft: 20 }}>
            Linked to Northstar Labs
          </span>
        </span>
      </>
    );
  return (
    <>
      <span className={styles.artBubble}>Which deals need a follow up?</span>
      <span className={styles.artPip}>
        <img src="/dashboard/pip-head-nav.svg" alt="" width={19.1} height={16} />
        Pip
      </span>
      <span className={styles.artBar} style={{ top: 69, width: 176, background: "#3a3a3a" }} />
      <span className={styles.artBar} style={{ top: 81, width: 140, background: "#2a2a2a" }} />
      <span className={styles.artChips}>
        <span className={styles.artTagBlue}>3 deals found</span>
        <span className={styles.artTagGrey}>2 sources</span>
      </span>
    </>
  );
}
