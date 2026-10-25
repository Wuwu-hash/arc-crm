"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { RECORDS, type CrmRecord } from "./crmData";
import { STATUS_STYLE } from "./sampleData";
import { matchFields } from "./search";
import styles from "./SidePanel.module.css";

/* eslint-disable @next/next/no-img-element */

const icon = (name: string) => `/dashboard/${name}.svg`;

/** A drawer from the right edge; Escape or ✕ closes it. Stays mounted briefly for its exit. */
export function SidePanel({
  open,
  onClose,
  label,
  head,
  children,
}: {
  open: boolean;
  onClose: () => void;
  label: string;
  head: ReactNode;
  children: ReactNode;
}) {
  const [rendered, setRendered] = useState(open);
  const [leaving, setLeaving] = useState(false);
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (open) {
      setRendered(true);
      setLeaving(false);
    } else if (rendered) {
      setLeaving(true);
      const t = setTimeout(() => setRendered(false), 180);
      return () => clearTimeout(t);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  useEffect(() => {
    if (!open) return;
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && !e.defaultPrevented && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!rendered) return null;
  return (
    <aside className={styles.panel} data-leaving={leaving || undefined} role="dialog" aria-label={label}>
      <header className={styles.head}>
        <div className={styles.headMain}>{head}</div>
        <button ref={closeRef} type="button" className={styles.close} onClick={onClose} aria-label={`Close ${label}`}>
          <img src="/dashboard/close-sm.svg" alt="" width={9.4} height={9.4} />
        </button>
      </header>
      <div className={styles.body}>{children}</div>
    </aside>
  );
}

const TYPE_LABEL: Record<CrmRecord["type"], string> = {
  lead: "Lead",
  deal: "Deal",
  company: "Company",
  contact: "Contact",
  invoice: "Invoice",
};
const TYPE_ICON: Record<CrmRecord["type"], string> = {
  lead: "group-3",
  deal: "handshake",
  company: "building-3",
  contact: "contacts-3",
  invoice: "document-2",
};

/** What opening a search result shows until each record type has its own page. */
export function RecordPeek({ record, onClose }: { record: CrmRecord | null; onClose: () => void }) {
  const [shown, setShown] = useState(record);
  useEffect(() => {
    if (record) setShown(record);
  }, [record]);
  const r = record ?? shown;
  const st = r?.status ? STATUS_STYLE[r.status] : null;
  const fields: [string, ReactNode][] = r
    ? (
        [
          ["Company", r.type !== "company" ? r.company : undefined],
          ["Email", r.email],
          ["Phone", r.phone],
          ["Value", r.value],
          ["Amount", r.amount],
          ["Due", r.invoiceState === "Paid" ? `${r.due} · paid` : r.due],
          ["Details", r.detail],
        ] as [string, ReactNode][]
      ).filter(([, v]) => v)
    : [];

  return (
    <SidePanel
      open={!!record}
      onClose={onClose}
      label={r ? `${TYPE_LABEL[r.type]}: ${r.name}` : "Record"}
      head={
        r && (
          <>
            <span className={styles.tile}>
              <img src={icon(TYPE_ICON[r.type])} alt="" width={16} height={16} />
            </span>
            <span className={styles.titles}>
              <span className={styles.kicker}>
                {TYPE_LABEL[r.type]}
                <span className={styles.sample}>Sample</span>
              </span>
              <span className={styles.title} title={r.name}>
                {r.name}
              </span>
            </span>
          </>
        )
      }
    >
      {r && (
        <>
          {st && (
            <span className={styles.status} style={{ background: st.bg, borderColor: st.border, color: st.fg }}>
              {r.status}
            </span>
          )}
          {r.invoiceState && (
            <span className={styles.invoiceState} data-state={r.invoiceState}>
              {r.invoiceState}
            </span>
          )}
          <dl className={styles.fields}>
            {fields.map(([k, v]) => (
              <div key={k} className={styles.field}>
                <dt>{k}</dt>
                <dd>{v}</dd>
              </div>
            ))}
          </dl>
          <p className={styles.note}>The full {TYPE_LABEL[r.type].toLowerCase()} page is coming soon. This is a preview.</p>
        </>
      )}
    </SidePanel>
  );
}

const STOP = new Set(["what", "which", "where", "when", "with", "this", "that", "from", "have", "show", "find", "about", "week", "month", "deal", "deals", "lead", "leads", "there", "their", "they", "does", "will", "should"]);

/** A stand-in for Pip until it's wired to the model: the closest records to the question. */
function answer(q: string): { intro: string; found: CrmRecord[] } {
  const rank = (query: string) =>
    RECORDS.flatMap((r) => {
      const m = matchFields(query, [r.name, ...r.also]);
      // a word that names the record ("Kitepay") says more than one that matches a note ("follow up")
      return m ? [{ r, score: m.score + (m.field === 0 ? 30 : 0) }] : [];
    }).sort((a, b) => b.score - a.score);
  // the whole question first, then its meaningful words one by one
  let hits = rank(q);
  if (!hits.length) {
    const seen = new Set<string>();
    hits = q
      .split(/\s+/)
      .filter((w) => w.length >= 4 && !STOP.has(w.toLowerCase()))
      .flatMap(rank)
      .sort((a, b) => b.score - a.score)
      .filter(({ r }) => !seen.has(r.type + r.id) && !!seen.add(r.type + r.id));
  }
  if (hits.length) return { intro: "Here’s what I found in your workspace:", found: hits.slice(0, 3).map((h) => h.r) };
  if (/clos|negotiat|win|won/i.test(q)) {
    const near = RECORDS.filter((r) => r.type === "deal" && r.stage === "Negotiation").slice(0, 3);
    return { intro: "These deals are closest to closing (in Negotiation):", found: near };
  }
  return { intro: "", found: [] };
}

/** Pip, answering what was asked in search (canned for now: it points at matching records). */
export function PipPanel({
  question,
  sample,
  onClose,
  onOpenRecord,
}: {
  question: string | null;
  sample: boolean;
  onClose: () => void;
  onOpenRecord: (r: CrmRecord) => void;
}) {
  const [thinking, setThinking] = useState(true);
  const [asked, setAsked] = useState(question);
  useEffect(() => {
    if (question === null) return;
    setAsked(question);
    setThinking(true);
    const t = setTimeout(() => setThinking(false), 900);
    return () => clearTimeout(t);
  }, [question]);

  const q = question ?? asked ?? "";
  const { intro, found } = sample ? answer(q) : { intro: "", found: [] };
  return (
    <SidePanel
      open={question !== null}
      onClose={onClose}
      label="Pip"
      head={
        <>
          <img src={icon("pip-head-nav")} alt="" className={styles.pip} />
          <span className={styles.titles}>
            <span className={styles.title}>Pip</span>
            <span className={styles.kicker}>Your sales assistant</span>
          </span>
        </>
      }
    >
      {q ? (
        <div className={styles.chat} aria-live="polite">
          <p className={styles.you}>{q}</p>
          {thinking ? (
            <p className={styles.pipSays}>
              <span className={styles.dots} aria-label="Pip is thinking">
                <span />
                <span />
                <span />
              </span>
            </p>
          ) : found.length ? (
            <div className={styles.pipSays}>
              <p>{intro}</p>
              <ul className={styles.found}>
                {found.map((r) => (
                  <li key={`${r.type}-${r.id}`}>
                    <button type="button" onClick={() => onOpenRecord(r)}>
                      <img src={icon(TYPE_ICON[r.type])} alt="" width={13} height={13} />
                      <span className={styles.foundName}>{r.name}</span>
                      <span className={styles.foundType}>{TYPE_LABEL[r.type]}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <p className={styles.pipSays}>
              I couldn&apos;t find anything for that in your workspace yet. Once leads and deals are in, I can answer questions about them.
            </p>
          )}
        </div>
      ) : (
        <p className={styles.note}>Ask about any lead, deal or email. Pip finds the answer and shows you where it came from.</p>
      )}
    </SidePanel>
  );
}
