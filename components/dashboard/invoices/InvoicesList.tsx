"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { TODAY } from "../revenueData";
import { useShell } from "../DashboardShell";
import { useDragToScroll, useScrollHints } from "../LeadsContent";
import { Divider, Footer, Item, Section, ToolbarMenu } from "../ToolbarMenus";
import {
  LIST_STATUSES,
  daysFromToday,
  fromYmd,
  listStatus,
  paidPct,
  shortDate,
  totals,
  usd,
  useInvoices,
  type Invoice,
  type ListStatus,
} from "./invoiceData";
import s from "../DashboardShell.module.css";
import x from "../Overview.module.css";
import le from "../Leads.module.css";
import l from "./InvoicesList.module.css";

/* eslint-disable @next/next/no-img-element */

// Figma "Invoices · List": Status / Client / range filters, the collections summary with Pip's nudge,
// then the invoices in the Leads table's style.

const STATUS_STYLE: Record<ListStatus, { bg: string; border: string; fg: string }> = {
  Draft: { bg: "#1c1c1c", border: "#2e2e2e", fg: "#a1a1a1" },
  Sent: { bg: "#10243a", border: "#173a59", fg: "#60a5fa" },
  Viewed: { bg: "#211a35", border: "#40316b", fg: "#a78bfa" },
  "Partially paid": { bg: "#2a2412", border: "#4d4118", fg: "#cea500" },
  Paid: { bg: "#102a1c", border: "#19472f", fg: "#4ade80" },
  Overdue: { bg: "#30171a", border: "#512027", fg: "#f87171" },
};

const RANGES = [
  { id: "30", label: "Last 30 days", days: 30 },
  { id: "90", label: "Last 90 days", days: 90 },
  { id: "365", label: "Last 12 months", days: 365 },
  { id: "all", label: "All time", days: null },
] as const;
type RangeId = (typeof RANGES)[number]["id"];

const VIEW_KEY = "arc.invoices.view";
const NUDGE_KEY = "arc.invoices.nudge-hidden";
const sampleIcon = (name: string) => `/dashboard/sample/${name}.svg`;
const menuIcon = (name: string) => `/dashboard/menu/${name}.svg`;

const inRange = (inv: Invoice, days: number | null) =>
  inv.draft || days === null || (TODAY.getTime() - fromYmd(inv.issued).getTime()) / 86400000 < days;

export function InvoicesList() {
  const router = useRouter();
  const { say, openPip } = useShell();
  const { list, ready } = useInvoices();
  const panelRef = useRef<HTMLDivElement>(null);
  const hints = useScrollHints(panelRef);
  const { dragging, dragProps } = useDragToScroll(panelRef);

  const [open, setOpen] = useState<"status" | "client" | "range" | "export" | null>(null);
  const [statuses, setStatuses] = useState<ListStatus[]>([]);
  const [clients, setClients] = useState<string[]>([]);
  const [range, setRange] = useState<RangeId>("90");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [nudgeHidden, setNudgeHidden] = useState(false);

  // keep the view for the session, like Leads
  const [restored, setRestored] = useState(false);
  useEffect(() => {
    try {
      const saved = JSON.parse(sessionStorage.getItem(VIEW_KEY) ?? "null");
      if (saved) {
        setStatuses(saved.statuses ?? []);
        setClients(saved.clients ?? []);
        setRange(saved.range ?? "90");
      }
      setNudgeHidden(sessionStorage.getItem(NUDGE_KEY) === "1");
    } catch {
      /* nothing saved */
    }
    setRestored(true);
  }, []);
  useEffect(() => {
    if (!restored) return;
    try {
      sessionStorage.setItem(VIEW_KEY, JSON.stringify({ statuses, clients, range }));
    } catch {
      /* storage blocked */
    }
  }, [statuses, clients, range, restored]);

  const days = RANGES.find((r) => r.id === range)!.days;
  const rangeLabel = RANGES.find((r) => r.id === range)!.label;

  // newest number first; the range cuts by issue date, the menus by status and client
  const inPeriod = useMemo(
    () => list.filter((inv) => inRange(inv, days)).sort((a, b) => b.number.localeCompare(a.number)),
    [list, days],
  );
  const rows = useMemo(
    () =>
      inPeriod.filter(
        (inv) => (!statuses.length || statuses.includes(listStatus(inv))) && (!clients.length || clients.includes(inv.company)),
      ),
    [inPeriod, statuses, clients],
  );
  const allClients = useMemo(() => [...new Set(list.map((inv) => inv.company))].sort(), [list]);

  // ---------- the collections summary, over the period (drafts aren't billed yet)
  const sum = useMemo(() => {
    const billed = inPeriod.filter((inv) => !inv.draft);
    let total = 0;
    let paid = 0;
    let overdue = 0;
    let outstanding = 0;
    const payDays: number[] = [];
    let onTime = 0;
    for (const inv of billed) {
      const t = totals(inv);
      total += t.total;
      paid += t.paid;
      if (listStatus(inv) === "Overdue") overdue += t.balance;
      else outstanding += t.balance;
      if (t.balance <= 0 && inv.payments.length) {
        const last = inv.payments.reduce((d, p) => (p.date > d ? p.date : d), "");
        payDays.push(Math.max(0, Math.round((fromYmd(last).getTime() - fromYmd(inv.issued).getTime()) / 86400000)));
        if (last <= inv.due) onTime++;
      }
    }
    const late = billed.filter((inv) => listStatus(inv) === "Overdue");
    return {
      total,
      paid,
      outstanding,
      overdue,
      count: billed.length,
      avgDays: payDays.length ? Math.round(payDays.reduce((a, b) => a + b, 0) / payDays.length) : null,
      onTimePct: payDays.length ? Math.round((onTime / payDays.length) * 100) : null,
      late,
    };
  }, [inPeriod]);

  const lateNames = [...new Set(sum.late.map((inv) => inv.company))].slice(0, 2);
  const share = (v: number) => (sum.total > 0 ? (v / sum.total) * 100 : 0);

  // ---------- selection
  const allShown = rows.length > 0 && rows.every((r) => selected.has(r.id));
  const someShown = rows.some((r) => selected.has(r.id));
  const toggleAll = () =>
    setSelected((cur) => {
      const next = new Set(cur);
      rows.forEach((r) => (allShown ? next.delete(r.id) : next.add(r.id)));
      return next;
    });
  const toggleOne = (id: string) =>
    setSelected((cur) => {
      const next = new Set(cur);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  // ---------- export
  function exportCsv() {
    const pick = someShown ? rows.filter((r) => selected.has(r.id)) : rows;
    const cell = (v: string) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
    const lines = [
      ["Invoice", "Client", "Status", "Paid", "Due date", "Amount", "Issued"],
      ...pick.map((inv) => [
        inv.number,
        inv.company,
        listStatus(inv),
        inv.draft ? "Not sent" : `${paidPct(inv)}%`,
        inv.due,
        totals(inv).total.toFixed(2),
        inv.issued,
      ]),
    ];
    const blob = new Blob([lines.map((r) => r.map(cell).join(",")).join("\n")], { type: "text/csv" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "invoices.csv";
    a.click();
    URL.revokeObjectURL(a.href);
    say(`Exported ${pick.length} invoice${pick.length === 1 ? "" : "s"}`);
  }

  const checkGlyph = (on: boolean) => (
    <span className={le.rowCheck} data-on={on || undefined} aria-hidden>
      {on && <img src="/dashboard/lead/check.svg" alt="" width={10} height={10} />}
    </span>
  );
  const toggleIn = <T,>(set: (fn: (cur: T[]) => T[]) => void, v: T) =>
    set((cur) => (cur.includes(v) ? cur.filter((c) => c !== v) : [...cur, v]));

  const count = (n: number) => n > 0 && <span className={le.badge}>{n}</span>;

  return (
    <div className={le.page}>
      <div className={le.toolbar}>
        <div className={s.filters}>
          <ToolbarMenu
            label={<>Status{count(statuses.length)}</>}
            ariaLabel={statuses.length ? `Status, ${statuses.length} selected` : "Status"}
            icon="calendar-2"
            width={220}
            open={open === "status"}
            onOpenChange={(o) => setOpen(o ? "status" : null)}
          >
            {() => (
              <>
                <Section>Status</Section>
                {LIST_STATUSES.map((st) => (
                  <Item
                    key={st}
                    lead={checkGlyph(statuses.includes(st))}
                    title={st}
                    trail={<span className={l.dot} style={{ background: STATUS_STYLE[st].fg }} />}
                    onClick={() => toggleIn(setStatuses, st)}
                  />
                ))}
                <Divider />
                <Item title="Clear" onClick={() => setStatuses([])} />
              </>
            )}
          </ToolbarMenu>

          <ToolbarMenu
            label={<>Client{count(clients.length)}</>}
            ariaLabel={clients.length ? `Client, ${clients.length} selected` : "Client"}
            icon="transfer-3"
            width={232}
            open={open === "client"}
            onOpenChange={(o) => setOpen(o ? "client" : null)}
          >
            {() => (
              <>
                <Section>Client</Section>
                <div className={l.menuScroll}>
                  {allClients.map((c) => (
                    <Item key={c} lead={checkGlyph(clients.includes(c))} title={c} onClick={() => toggleIn(setClients, c)} />
                  ))}
                </div>
                <Divider />
                <Item title="Clear" onClick={() => setClients([])} />
              </>
            )}
          </ToolbarMenu>

          <ToolbarMenu label={rangeLabel} icon="file-export" width={200} open={open === "range"} onOpenChange={(o) => setOpen(o ? "range" : null)}>
            {(close) => (
              <>
                <Section>Issued in</Section>
                {RANGES.map((r) => (
                  <Item
                    key={r.id}
                    role="menuitemradio"
                    checked={range === r.id}
                    lead={<img src={menuIcon(range === r.id ? "radio-on" : "radio-off")} alt="" width={14} height={14} />}
                    title={r.label}
                    onClick={() => {
                      setRange(r.id);
                      close();
                    }}
                  />
                ))}
              </>
            )}
          </ToolbarMenu>

          <button
            type="button"
            className={le.pipButton}
            onClick={() => openPip("How are my invoices doing?")}
            aria-label="Ask Pip about your invoices"
            title="Ask Pip about your invoices"
          >
            <img src="/dashboard/leads/pip-curious.svg" alt="" />
          </button>
        </div>

        <div className={le.right}>
          <Link href="/invoices/new" className={`${s.primary} ${l.newLink}`}>
            <img src="/dashboard/add.svg" alt="" width={12} height={12} />
            New invoice
          </Link>
          <ToolbarMenu label="Export" icon="file-export" width={240} align="right" open={open === "export"} onOpenChange={(o) => setOpen(o ? "export" : null)}>
            {(close) => (
              <>
                <Section>Export</Section>
                <Item
                  lead={<img src={menuIcon("file")} alt="" width={14} height={14} />}
                  title="CSV"
                  sub={someShown ? `The ${rows.filter((r) => selected.has(r.id)).length} selected` : `All ${rows.length} shown`}
                  onClick={() => {
                    close();
                    exportCsv();
                  }}
                />
                <Footer>Keeps your current filters.</Footer>
              </>
            )}
          </ToolbarMenu>
        </div>
      </div>

      {ready && (
        <section className={l.summary} aria-label={`Collections, ${rangeLabel.toLowerCase()}`}>
          <div className={l.top}>
            <div className={l.billed}>
              <p>Billed {range === "all" ? "all time" : `in the ${rangeLabel.toLowerCase()}`}</p>
              <p className={l.big}>{usd(sum.total)}</p>
            </div>
            <dl className={l.stats}>
              <div>
                <dt>Avg. time to pay</dt>
                <dd>{sum.avgDays === null ? "—" : `${sum.avgDays} day${sum.avgDays === 1 ? "" : "s"}`}</dd>
              </div>
              <div>
                <dt>Paid on time</dt>
                <dd>{sum.onTimePct === null ? "—" : `${sum.onTimePct}%`}</dd>
              </div>
              <div>
                <dt>Invoices</dt>
                <dd>{sum.count}</dd>
              </div>
            </dl>
          </div>

          <div className={l.bar} role="img" aria-label={`${usd(sum.paid)} paid, ${usd(sum.outstanding)} outstanding, ${usd(sum.overdue)} overdue`}>
            {sum.paid > 0 && <span style={{ "--w": `${share(sum.paid)}%`, background: "#4ade80" } as CSSProperties} />}
            {sum.outstanding > 0 && <span style={{ "--w": `${share(sum.outstanding)}%`, background: "#60a5fa" } as CSSProperties} />}
            {sum.overdue > 0 && <span style={{ "--w": `${share(sum.overdue)}%`, background: "#f87171" } as CSSProperties} />}
          </div>

          <div className={l.legend}>
            {(
              [
                ["Paid", sum.paid, "#4ade80"],
                ["Outstanding", sum.outstanding, "#60a5fa"],
                ["Overdue", sum.overdue, "#f87171"],
              ] as const
            ).map(([label, v, c]) => (
              <span key={label}>
                <i style={{ background: c }} />
                {label}
                <b>{usd(v)}</b>
              </span>
            ))}
          </div>

          {sum.late.length > 0 && !nudgeHidden && (
            <>
              <hr className={l.rule} />
              <div className={l.nudge}>
                <img src="/dashboard/pip-head-nav.svg" alt="" width={20} height={20} />
                <p>
                  {sum.late.length} invoice{sum.late.length === 1 ? " is" : "s are"} overdue.{" "}
                  {lateNames.length === 2
                    ? `${lateNames[0]} and ${lateNames[1]} usually pay within 2 days of a friendly reminder.`
                    : `${lateNames[0]} usually pays within 2 days of a friendly reminder.`}
                </p>
                <button
                  type="button"
                  className={l.ghost}
                  onClick={() => {
                    setNudgeHidden(true);
                    try {
                      sessionStorage.setItem(NUDGE_KEY, "1");
                    } catch {
                      /* storage blocked */
                    }
                  }}
                >
                  Not now
                </button>
                <button
                  type="button"
                  className={l.cta}
                  onClick={() => openPip(`Draft friendly reminders for my ${sum.late.length} overdue invoices`)}
                >
                  Draft reminders
                </button>
              </div>
            </>
          )}
        </section>
      )}

      <div
        className={le.panelWrap}
        data-more-right={hints.right || undefined}
        data-more-bottom={hints.bottom || undefined}
        data-more-left={hints.left || undefined}
      >
        <div ref={panelRef} className={`${le.panel} ${l.panel}`} data-dragging={dragging || undefined} {...dragProps}>
          <div className={`${x.table} ${le.table}`} role="table" aria-label="Invoices" aria-rowcount={rows.length + 1}>
            <div className={x.headRow} role="row">
              <span className={x.checkCell} role="columnheader">
                <button
                  type="button"
                  role="checkbox"
                  aria-checked={allShown ? true : someShown ? "mixed" : false}
                  aria-label="Select all shown invoices"
                  className={le.rowCheck}
                  data-on={allShown || undefined}
                  data-mixed={(!allShown && someShown) || undefined}
                  onClick={toggleAll}
                >
                  {allShown && <img src="/dashboard/lead/check.svg" alt="" width={10} height={10} />}
                </button>
              </span>
              {["Invoice", "Client", "Status", "Paid", "Due date", "Amount", "Issued"].map((c) => (
                <span key={c} className={x.headCell} role="columnheader">
                  {c}
                </span>
              ))}
              <span className={x.moreCell} role="columnheader" aria-label="Actions" />
            </div>

            {ready && rows.length > 0 &&
              rows.map((inv) => {
                const st = listStatus(inv);
                const style = STATUS_STYLE[st];
                const pct = paidPct(inv);
                const on = selected.has(inv.id);
                const dueIn = inv.draft ? null : daysFromToday(inv.due);
                const open = () => router.push(`/invoices/${inv.id}`);
                return (
                  <div
                    key={inv.id}
                    className={`${x.row} ${le.row} ${l.row}`}
                    role="row"
                    tabIndex={0}
                    data-selected={on || undefined}
                    onClick={(e) => {
                      if ((e.target as HTMLElement).closest("button")) return;
                      open();
                    }}
                    onKeyDown={(e) => e.key === "Enter" && e.target === e.currentTarget && open()}
                  >
                    <span className={x.checkCell} role="cell">
                      <button
                        type="button"
                        role="checkbox"
                        aria-checked={on}
                        aria-label={`Select ${inv.number}`}
                        className={le.rowCheck}
                        data-on={on || undefined}
                        onClick={() => toggleOne(inv.id)}
                      >
                        {on && <img src="/dashboard/lead/check.svg" alt="" width={10} height={10} />}
                      </button>
                    </span>
                    <span className={x.cellTxt} role="cell">
                      {inv.number}
                    </span>
                    <span className={`${x.cellTxt} ${x.muted}`} role="cell" title={inv.company}>
                      <span className={le.ellipsis}>{inv.company}</span>
                    </span>
                    <span className={x.cellTxt} role="cell">
                      <span className={x.status} style={{ background: style.bg, borderColor: style.border, color: style.fg }}>
                        {st}
                      </span>
                    </span>
                    <span className={x.cellTxt} role="cell">
                      {inv.draft ? (
                        <span className={`${x.progress} ${l.notSent}`}>Not sent</span>
                      ) : (
                        <span className={x.progress} data-done={pct === 100}>
                          <img src={sampleIcon(pct === 100 ? "check-circle" : "spinner")} alt="" width={14} height={14} />
                          {pct}% paid
                        </span>
                      )}
                    </span>
                    <span
                      className={`${x.cellTxt} ${x.muted}`}
                      role="cell"
                      data-due={st === "Paid" || dueIn === null ? undefined : dueIn < 0 ? "late" : dueIn === 0 ? "today" : undefined}
                    >
                      {dueIn === null ? "—" : dueIn === 0 && st !== "Paid" ? "Today" : shortDate(inv.due)}
                    </span>
                    <span className={x.cellTxt} role="cell">
                      {usd(totals(inv).total)}
                    </span>
                    <span className={`${x.cellTxt} ${x.muted}`} role="cell">
                      {inv.draft ? "—" : shortDate(inv.issued)}
                    </span>
                    <span className={x.moreCell} role="cell">
                      <button type="button" className={x.rowMore} aria-label={`Open ${inv.number}`} onClick={open}>
                        <img src={sampleIcon("more")} alt="" width={16} height={16} />
                      </button>
                    </span>
                  </div>
                );
              })}
            {ready && rows.length === 0 && (
              <div className={le.empty} role="row">
                <p role="cell">No invoices match these filters</p>
                <button
                  type="button"
                  className={s.secondaryButton}
                  onClick={() => {
                    setStatuses([]);
                    setClients([]);
                    setRange("all");
                  }}
                >
                  Clear filters
                </button>
              </div>
            )}
          </div>
        </div>
        <span className={le.fadeRight} aria-hidden />
        <span className={le.fadeLeft} aria-hidden />
        <span className={le.fadeBottom} aria-hidden />
      </div>
    </div>
  );
}
