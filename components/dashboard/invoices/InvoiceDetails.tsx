"use client";

import { useEffect, useId, useRef, useState } from "react";
import Link from "next/link";
import { Dropdown } from "@/components/ui/Dropdown";
import { useShell } from "../DashboardShell";
import { InvoicePaper } from "./InvoicePaper";
import {
  addDays,
  daysFromToday,
  longDate,
  shortDate,
  totals,
  usd,
  useInvoices,
  ymd,
  type Invoice,
  type JourneyEvent,
} from "./invoiceData";
import { TODAY } from "../revenueData";
import d from "./InvoiceDetails.module.css";

/* eslint-disable @next/next/no-img-element */

// Figma "Invoice details"

const icon = (name: string) => `/dashboard/invoice/${name}`;
const nowHHMM = () => {
  const n = new Date();
  return `${String(n.getHours()).padStart(2, "0")}:${String(n.getMinutes()).padStart(2, "0")}`;
};

export function InvoiceDetails({ id }: { id: string }) {
  const { list, ready, update } = useInvoices();
  const { say } = useShell();
  const inv = list.find((x) => x.id === id);
  const [paying, setPaying] = useState(false);

  if (!ready) return <div className={d.page} aria-busy />;
  if (!inv)
    return (
      <div className={d.page}>
        <div className={d.missing}>
          <p>We couldn&apos;t find that invoice.</p>
          <Link href="/invoices" className={d.secondary}>
            Back to invoices
          </Link>
        </div>
      </div>
    );

  const t = totals(inv);
  const pct = t.total ? Math.min(100, Math.round((t.paid / t.total) * 100)) : 0;
  const days = daysFromToday(inv.due);
  const settled = t.balance <= 0;
  const lastPayment = inv.payments[inv.payments.length - 1];
  const firstName = inv.contact.split(" ")[0];

  // ---------- journey: what happened, then what's coming (dashed)
  const upcoming: JourneyEvent[] = settled
    ? []
    : [{ kind: "due", title: "Due", detail: `${usd(t.balance)} outstanding`, at: `${inv.due} 00:00`, upcoming: true }];
  const events = [...inv.events, ...upcoming].sort((a, b) => a.at.localeCompare(b.at));

  const log = (e: JourneyEvent) => update(inv.id, (x) => ({ ...x, events: [...x.events, e] }));

  function remind() {
    if (settled) return say("This invoice is paid in full");
    log({ kind: "reminded", title: "Reminder sent", detail: `to ${inv!.email}`, at: `${ymd(TODAY)} ${nowHHMM()}` });
    say(`Reminder sent to ${inv!.contact}`);
  }

  const nudgeDay = addDays(inv.due, -1);
  function nudge() {
    update(inv!.id, (x) => ({
      ...x,
      insightDone: true,
      events: x.events.some((e) => e.kind === "reminder")
        ? x.events
        : [...x.events, { kind: "reminder", title: "Reminder scheduled", detail: `Pip will nudge ${firstName}`, at: `${nudgeDay} 09:00`, upcoming: true }],
    }));
    say(`Pip will nudge ${firstName} on ${shortDate(nudgeDay)}`);
  }

  function record(amount: number, date: string, method: string) {
    update(inv!.id, (x) => ({
      ...x,
      payments: [...x.payments, { amount, date, method }],
      events: [
        // a payment that clears the balance makes a scheduled reminder moot
        ...x.events.filter((e) => !(e.kind === "reminder" && e.upcoming && amount >= totals(x).balance)),
        { kind: "paid", title: `Payment received  +${usd(amount)}`, detail: method, at: `${date} ${nowHHMM()}` },
      ],
    }));
    setPaying(false);
    say(amount >= t.balance ? `${inv!.number} is paid in full` : `${usd(amount)} recorded on ${inv!.number}`);
  }

  // a draft has no dates yet, so nothing counts down
  const countdown = inv.draft
    ? { n: "", text: "Not sent yet", tone: "" }
    : settled
    ? { n: "", text: "Paid in full", tone: "paid" }
    : days > 0
      ? { n: String(days), text: `day${days === 1 ? "" : "s"} until due`, tone: "" }
      : days === 0
        ? { n: "", text: "Due today", tone: "warn" }
        : { n: String(-days), text: `day${days === -1 ? "" : "s"} overdue`, tone: "late" };

  return (
    <div className={d.page}>
      <div className={d.header}>
        <p className={d.crumbs}>
          <Link href="/invoices">Invoices</Link>
          <span> / </span>
          <span className={d.here}>{inv.number}</span>
        </p>
        <div className={d.actions}>
          <button type="button" className={d.secondary} onClick={remind} disabled={!!inv.draft}>
            <img src={icon("bell.svg")} alt="" width={14} height={14} />
            Remind
          </button>
          <button type="button" className={d.secondary} onClick={() => window.print()}>
            <img src={icon("download.svg")} alt="" width={14} height={14} />
            Download PDF
          </button>
          <button type="button" className={d.primary} onClick={() => setPaying(true)} disabled={settled || !!inv.draft}>
            <img src={icon("file-check.svg")} alt="" width={12} height={12} />
            Record payment
          </button>
        </div>
      </div>

      <div className={d.content}>
        <div className={d.left}>
          {/* ---------- balance due */}
          <section className={d.card}>
            <div className={d.cardHead}>
              <h2>Balance due</h2>
              <span className={d.countdown} data-tone={countdown.tone || undefined}>
                {countdown.n && <b>{countdown.n}</b>}
                {countdown.text}
              </span>
            </div>
            <div className={d.well}>
              <div className={d.amountRow}>
                <p className={d.amount}>
                  <span>{usd(t.balance)}</span>
                  <span className={d.of}>of {usd(t.total)}</span>
                </p>
                <span className={d.dueDate}>{inv.draft ? "Draft" : longDate(inv.due)}</span>
              </div>
              <div className={d.progress}>
                <div className={d.bar} role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} aria-label={`${pct}% collected`}>
                  <span className={d.fill} style={{ width: `${pct}%` }} />
                  {Array.from({ length: 9 }, (_, i) => (
                    <span key={i} className={d.tick} style={{ left: `${(i + 1) * 10}%` }} />
                  ))}
                </div>
                <div className={d.legend}>
                  <span>
                    <img src={icon("dot-blue.svg")} alt="" width={7} height={7} />
                    <b>{usd(t.paid)} paid</b>
                    {lastPayment && <i>· {shortDate(lastPayment.date)} via {lastPayment.method.split(" · ")[0]}</i>}
                  </span>
                  <span>
                    <img src={icon("dot-grey.svg")} alt="" width={7} height={7} />
                    <b>{usd(t.balance)} outstanding</b>
                    <i>· {pct}% collected</i>
                  </span>
                </div>
              </div>
            </div>
          </section>

          {/* ---------- the invoice as sent */}
          <section className={d.card} data-paper data-print-area>
            <div className={d.cardHead}>
              <h2>{inv.draft ? "Invoice draft" : "Invoice sent"}</h2>
            </div>
            <InvoicePaper inv={inv} size="lg" />
          </section>
        </div>

        <div className={d.right}>
          {/* ---------- journey */}
          <section className={d.card}>
            <div className={d.cardHead}>
              <h2>Journey</h2>
              <span className={d.count}>
                {events.length} event{events.length === 1 ? "" : "s"}
              </span>
            </div>
            <ol className={d.timeline}>
              {events.map((e, i) => (
                <li key={`${e.kind}-${e.at}-${i}`} className={d.event} data-upcoming={e.upcoming || undefined} data-kind={e.kind}>
                  <span className={d.rail}>
                    <EventDot kind={e.kind} />
                    {i < events.length - 1 && <span className={d.line} data-dashed={events[i + 1].upcoming || undefined} />}
                  </span>
                  <span className={d.eventText}>
                    <span className={d.eventTop}>
                      <span className={d.eventTitle}>{e.title}</span>
                      <span className={d.eventAt}>{formatAt(e)}</span>
                    </span>
                    <span className={d.eventDetail}>{e.detail}</span>
                  </span>
                </li>
              ))}
            </ol>
          </section>

          {/* ---------- Pip noticed */}
          {!settled && !inv.insightDone && (
            <section className={d.insight}>
              <p className={d.insightTitle}>
                <img src="/dashboard/leads/pip-curious.svg" alt="" className={d.insightPip} />
                Pip noticed
              </p>
              <p className={d.insightBody}>
                {inv.company.split(" ")[0]} usually pays 2–3 days after the due date. A friendly nudge the day before has worked both times this quarter.
              </p>
              <div className={d.insightActions}>
                <button type="button" className={d.insightPrimary} onClick={nudge}>
                  Nudge on {shortDate(nudgeDay)}
                </button>
                <button type="button" className={d.insightSecondary} onClick={() => update(inv.id, (x) => ({ ...x, insightDone: true }))}>
                  Not now
                </button>
              </div>
            </section>
          )}
        </div>
      </div>

      {paying && <RecordPayment balance={t.balance} onClose={() => setPaying(false)} onSave={record} />}
    </div>
  );
}

function formatAt(e: JourneyEvent) {
  const [date, time] = e.at.split(" ");
  if (e.kind === "due") return shortDate(date);
  return `${shortDate(date)} · ${time}`;
}

function EventDot({ kind }: { kind: JourneyEvent["kind"] }) {
  if (kind === "created") return <img src={icon("ev-created.svg")} alt="" className={d.dot} />;
  if (kind === "paid") return <span className={d.paidDot} />;
  if (kind === "reminder") return <img src={icon("ev-reminder.png")} alt="" className={d.dot} />;
  if (kind === "due") return <img src={icon("ev-due.png")} alt="" className={d.dot} />;
  return <img src={icon("ev-grey.svg")} alt="" className={d.dot} />;
}

// ---------- Record payment (a small modal; not in Figma, built in the create-lead modal's style)

const METHODS = ["Bank transfer", "Card · Stripe", "Cash", "Cheque"];

function RecordPayment({ balance, onClose, onSave }: { balance: number; onClose: () => void; onSave: (amount: number, date: string, method: string) => void }) {
  const id = useId();
  const [amount, setAmount] = useState(balance.toFixed(2));
  const [date, setDate] = useState(ymd(TODAY));
  const [method, setMethod] = useState("Bank transfer");
  const ref = useRef<HTMLInputElement>(null);
  const value = Number(amount) || 0;
  const tooMuch = value > balance + 0.001;

  useEffect(() => {
    ref.current?.select();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && !e.defaultPrevented && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div className={d.overlay} onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      <form
        className={d.modal}
        role="dialog"
        aria-modal="true"
        aria-labelledby={`${id}-title`}
        onSubmit={(e) => {
          e.preventDefault();
          if (value > 0 && !tooMuch) onSave(value, date, method);
        }}
      >
        <div className={d.modalHead}>
          <h2 id={`${id}-title`}>Record payment</h2>
          <button type="button" className={d.close} onClick={onClose} aria-label="Close">
            <img src="/dashboard/close-sm.svg" alt="" width={9.4} height={9.4} />
          </button>
        </div>
        <div className={d.modalBody}>
          <label className={d.mField}>
            <span>Amount</span>
            <span className={d.mInput} data-error={tooMuch || undefined}>
              <i>$</i>
              <input ref={ref} inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^\d.]/g, "").slice(0, 12))} />
            </span>
            <small data-error={tooMuch || undefined}>{tooMuch ? `That's more than the ${usd(balance)} outstanding.` : `${usd(balance)} outstanding`}</small>
          </label>
          <label className={d.mField}>
            <span>Date received</span>
            <span className={d.mInput}>
              <input type="date" value={date} max={ymd(TODAY)} onChange={(e) => e.target.value && setDate(e.target.value)} />
            </span>
          </label>
          <div className={d.mField}>
            <span>Method</span>
            <Dropdown id={`${id}-method`} variant="custom" triggerClassName={d.mSelect} value={method} options={METHODS} onChange={setMethod} placeholder="Method" />
          </div>
        </div>
        <div className={d.modalFoot}>
          <button type="button" className={d.secondary} onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className={d.primary} disabled={!value || tooMuch}>
            Record {value ? usd(value) : "payment"}
          </button>
        </div>
      </form>
    </div>
  );
}
