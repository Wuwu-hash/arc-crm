"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { useScrollLock } from "@/components/ui/useScrollLock";
import { STATUS_STYLE } from "../sampleData";
import { HEAT_STYLE, daysAgo, monthDay, weekStart, type Contact } from "./contactsData";
import { Weeks } from "./Weeks";
import c from "./Contacts.module.css";

/* eslint-disable @next/next/no-img-element */

// Figma "Contacts · Heat · Tapped a person": a 440px drawer from the right over the app's dimmed
// overlay. ↑ ↓ (or the arrows) step through the same column; Esc or ✕ closes.

type Props = {
  contact: Contact | null;
  /** where they sit in their column, for "1 of 3 in Cooling" */
  place: { index: number; total: number };
  onStep: (dir: -1 | 1) => void;
  onClose: () => void;
  onSend: (id: string, draft: string) => void;
  onLog: (id: string, text: string, toast: string) => void;
  onProfile: () => void;
};

export function ContactDrawer({ contact, place, onStep, onClose, onSend, onLog, onProfile }: Props) {
  // stays mounted (showing the last person) through its exit
  const [shown, setShown] = useState(contact);
  const [leaving, setLeaving] = useState(false);
  useEffect(() => {
    if (contact) {
      setShown(contact);
      setLeaving(false);
    } else if (shown) {
      setLeaving(true);
      const t = setTimeout(() => setShown(null), 180);
      return () => clearTimeout(t);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [contact]);
  useScrollLock(!!contact);

  const p = contact ?? shown;
  const closeRef = useRef<HTMLButtonElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);

  // a fresh person starts at the top, with no half-written note or edit left over
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const [noting, setNoting] = useState(false);
  const [note, setNote] = useState("");
  useEffect(() => {
    setEditing(false);
    setDraft(p?.draft ?? "");
    setNoting(false);
    setNote("");
    bodyRef.current?.scrollTo({ top: 0 });
  }, [p?.id, p?.draft]);

  useEffect(() => {
    if (contact) closeRef.current?.focus({ preventScroll: true });
  }, [!!contact]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!contact) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented) return;
      const typing = (e.target as HTMLElement).closest("textarea, input");
      if (e.key === "Escape") {
        if (typing) return (e.target as HTMLElement).blur();
        onClose();
      } else if (!typing && (e.key === "ArrowUp" || e.key === "ArrowDown")) {
        e.preventDefault();
        onStep(e.key === "ArrowUp" ? -1 : 1);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [contact, onClose, onStep]);

  if (!p) return null;
  const heat = HEAT_STYLE[p.heat];
  const first = p.name.split(" ")[0];
  const touches = p.weeks.reduce((a, b) => a + b, 0);
  const coldish = p.heat === "Cooling" || p.heat === "Cold";

  // month names under the week where each month starts; the last two weeks belong to "This week"
  const months = Array.from({ length: 10 }, (_, i) => weekStart(i))
    .map((d, i) => ({ i, d }))
    .filter(({ i, d }) => i === 0 || d.getMonth() !== weekStart(i - 1).getMonth());

  return (
    <>
      <div className={c.overlay} data-leaving={leaving || undefined} onClick={onClose} aria-hidden />
      <aside
        className={c.drawer}
        data-leaving={leaving || undefined}
        role="dialog"
        aria-modal="true"
        aria-label={p.name}
        style={{ "--heat": heat.rgb } as CSSProperties}
      >
        <div ref={bodyRef} className={c.drawerBody}>
          <div className={c.drawerTop}>
            <span className={c.chip} style={{ background: heat.chip.bg, borderColor: heat.chip.border }}>
              <i aria-hidden />
              {p.heat}
            </span>
            <div className={c.nav}>
              <p aria-live="polite">
                {place.index + 1} of {place.total} in {p.heat}
              </p>
              <button
                type="button"
                className={c.navButton}
                aria-label="Previous person"
                title="Previous (↑)"
                disabled={place.total < 2}
                onClick={() => onStep(-1)}
              >
                <img src="/dashboard/contacts/left.svg" alt="" width={14} height={14} />
              </button>
              <button
                type="button"
                className={c.navButton}
                aria-label="Next person"
                title="Next (↓)"
                disabled={place.total < 2}
                onClick={() => onStep(1)}
              >
                <img src="/dashboard/contacts/right.svg" alt="" width={14} height={14} />
              </button>
              <span className={c.navRule} aria-hidden />
              <button ref={closeRef} type="button" className={c.navButton} aria-label="Close" title="Close (Esc)" onClick={onClose}>
                <img src="/dashboard/contacts/close.svg" alt="" width={14} height={14} />
              </button>
            </div>
          </div>

          <div className={c.who}>
            <h2>{p.name}</h2>
            <p>
              {p.title} at {p.company}
            </p>
          </div>

          <div className={c.actions}>
            <a className={c.secondary} href={`mailto:${p.email}`}>
              Email
            </a>
            <button type="button" className={c.secondary} onClick={() => onLog(p.id, "Call · logged", `Call with ${first} logged`)}>
              Call
            </button>
            <button type="button" className={c.secondary} aria-expanded={noting} onClick={() => setNoting((n) => !n)}>
              Log note
            </button>
            <button type="button" className={c.secondary} onClick={onProfile}>
              Open profile
            </button>
          </div>

          {noting && (
            <form
              className={c.noteForm}
              onSubmit={(e) => {
                e.preventDefault();
                if (!note.trim()) return;
                onLog(p.id, `Note: ${note.trim()}`, "Note saved");
                setNote("");
                setNoting(false);
              }}
            >
              <textarea
                className={c.input}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder={`A note about ${first}…`}
                aria-label={`Note about ${p.name}`}
                autoFocus
              />
              <div className={c.formRow}>
                <button type="button" className={c.secondary} onClick={() => setNoting(false)}>
                  Cancel
                </button>
                <button type="submit" className={c.send} disabled={!note.trim()}>
                  Save note
                </button>
              </div>
            </form>
          )}

          <section className={c.take} aria-label="Pip's take">
            <p className={c.takeHead}>
              <img src="/dashboard/pip-head-nav.svg" alt="" width={18} height={18} />
              {p.whyTitle}
            </p>
            <p className={c.takeText}>{p.why}</p>
            {coldish && p.draft && !p.sent && (
              <>
                <div className={c.draftBox}>
                  <span>{editing ? "Editing draft" : "Draft ready"}</span>
                  {editing ? (
                    <textarea
                      className={c.input}
                      value={draft}
                      onChange={(e) => setDraft(e.target.value)}
                      aria-label={`Check-in to ${p.name}`}
                      autoFocus
                    />
                  ) : (
                    <p>{draft}</p>
                  )}
                </div>
                <div className={c.takeActions}>
                  <button type="button" className={c.send} disabled={!draft.trim()} onClick={() => onSend(p.id, draft.trim())}>
                    Send check-in
                  </button>
                  <button type="button" className={c.edit} onClick={() => setEditing((e) => !e)}>
                    {editing ? "Done" : "Edit"}
                  </button>
                </div>
              </>
            )}
            {p.sent && (
              <p className={c.sent}>
                <img src="/dashboard/sample/check-circle.svg" alt="" width={14} height={14} />
                Sent · waiting for {first} to reply
              </p>
            )}
          </section>

          <section className={c.section} aria-label="Last 12 weeks">
            <p className={c.sectionHead}>
              Last 12 weeks
              <span>
                {touches} touch{touches === 1 ? "" : "es"}
              </span>
            </p>
            <Weeks weeks={p.weeks} large />
            <div className={c.months} aria-hidden>
              {months.map(({ i, d }) => (
                <span key={i} style={{ left: `${(i / 12) * 100}%` }}>
                  {d.toLocaleDateString("en-US", { month: "short" })}
                </span>
              ))}
              <span>This week</span>
            </div>
          </section>

          {p.deal && (
            <section className={c.section}>
              <p className={c.sectionHead}>Deals</p>
              <div className={c.deal}>
                <span>
                  {p.deal.name}
                  <span
                    className={c.stage}
                    style={{
                      background: STATUS_STYLE[p.deal.stage].bg,
                      borderColor: STATUS_STYLE[p.deal.stage].border,
                      color: STATUS_STYLE[p.deal.stage].fg,
                    }}
                  >
                    {p.deal.stage}
                  </span>
                </span>
                {p.deal.value}
              </div>
            </section>
          )}

          <section className={c.section}>
            <p className={c.sectionHead}>Recent activity</p>
            {p.activity.length ? (
              <ul className={c.activity}>
                {p.activity.map((a, i) => (
                  <li key={`${a.daysAgo}-${i}`}>
                    <time dateTime={daysAgo(a.daysAgo).toISOString().slice(0, 10)}>
                      {a.daysAgo === 0 ? "Today" : monthDay(daysAgo(a.daysAgo))}
                    </time>
                    <span>{a.text}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className={c.muted}>Nothing logged yet.</p>
            )}
          </section>
        </div>
      </aside>
    </>
  );
}
