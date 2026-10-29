"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { useScrollLock } from "@/components/ui/useScrollLock";
import { useShell } from "../DashboardShell";
import { useDragToScroll, useScrollHints } from "../LeadsContent";
import { Divider, Footer, Item, Section, ToolbarMenu } from "../ToolbarMenus";
import {
  COMPANIES,
  CONTACTS,
  CONTACT_STATUS_STYLE,
  HEATS,
  HEAT_STYLE,
  OWNERS,
  TABLE_ORDER,
  isLate,
  lastLong,
  lastShort,
  type Contact,
  type ContactStatus,
  type Heat,
} from "./contactsData";
import { ContactDrawer } from "./ContactDrawer";
import { Weeks } from "./Weeks";
import s from "../DashboardShell.module.css";
import x from "../Overview.module.css";
import le from "../Leads.module.css";
import l from "../invoices/InvoicesList.module.css";
import m from "../ToolbarMenus.module.css";
import c from "./Contacts.module.css";

/* eslint-disable @next/next/no-img-element */

// Figma "Contacts": Heat (the relationship board) and Table (the classic list) share one toolbar and
// one drawer. Heat is measured, not set: cards can't be dragged between columns.

type View = "heat" | "table";
type Sort = "default" | "recent" | "oldest";

const VIEW_KEY = "arc.contacts.view";
const BANNER_KEY = "arc.contacts.banner-hidden";
const STATUSES: ContactStatus[] = ["Active", "Cooling", "Unresponsive", "New"];
const RANGES = [
  { id: 30, label: "Last 30 days" },
  { id: 90, label: "Last 90 days" },
  { id: 365, label: "Last 12 months" },
] as const;
const SORTS: { id: Sort; label: string }[] = [
  { id: "default", label: "Last contacted" },
  { id: "recent", label: "Most recent first" },
  { id: "oldest", label: "Longest ago first" },
];
const menuIcon = (name: string) => `/dashboard/menu/${name}.svg`;

export function ContactsView() {
  const { say, openPip } = useShell();
  const [contacts, setContacts] = useState(CONTACTS);
  const [view, setView] = useState<View>("heat");
  const [open, setOpen] = useState<"owner" | "company" | "range" | "status" | "sort" | "export" | null>(null);
  const [owners, setOwners] = useState<string[]>([]);
  const [companies, setCompanies] = useState<string[]>([]);
  const [range, setRange] = useState<number>(90);
  const [statuses, setStatuses] = useState<ContactStatus[]>([]);
  const [sort, setSort] = useState<Sort>("default");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [openId, setOpenId] = useState<string | null>(null);
  const [bannerHidden, setBannerHidden] = useState(false);
  const [reviewing, setReviewing] = useState(false);

  // the view and the banner's "Not now" hold for the session
  const [restored, setRestored] = useState(false);
  useEffect(() => {
    try {
      const saved = sessionStorage.getItem(VIEW_KEY);
      if (saved === "heat" || saved === "table") setView(saved);
      setBannerHidden(sessionStorage.getItem(BANNER_KEY) === "1");
    } catch {
      /* storage blocked */
    }
    setRestored(true);
  }, []);
  useEffect(() => {
    if (!restored) return;
    try {
      sessionStorage.setItem(VIEW_KEY, view);
    } catch {
      /* storage blocked */
    }
  }, [view, restored]);

  // ---------- what's shown: owner applies to both views, the rest to their own
  const byOwner = useMemo(() => contacts.filter((p) => !owners.length || owners.includes(p.owner)), [contacts, owners]);
  const onBoard = useMemo(
    () => byOwner.filter((p) => (!companies.length || companies.includes(p.company)) && p.lastDays <= range),
    [byOwner, companies, range],
  );
  const columns = useMemo(
    () =>
      Object.fromEntries(
        HEATS.map((h) => [h, onBoard.filter((p) => p.heat === h)]),
      ) as Record<Heat, Contact[]>,
    [onBoard],
  );
  const rows = useMemo(() => {
    const list = byOwner.filter((p) => !statuses.length || statuses.includes(p.status));
    if (sort === "default") return list.sort((a, b) => TABLE_ORDER.indexOf(a.id) - TABLE_ORDER.indexOf(b.id));
    return list.sort((a, b) => (sort === "recent" ? a.lastDays - b.lastDays : b.lastDays - a.lastDays));
  }, [byOwner, statuses, sort]);

  // ---------- Pip's banner: everyone cooling or cold who hasn't had a check-in yet
  const due = contacts.filter((p) => (p.heat === "Cooling" || p.heat === "Cold") && p.draft && !p.sent);
  const hideBanner = () => {
    setBannerHidden(true);
    try {
      sessionStorage.setItem(BANNER_KEY, "1");
    } catch {
      /* storage blocked */
    }
  };

  // ---------- the drawer steps through the person's column (as filtered on the board)
  const current = contacts.find((p) => p.id === openId) ?? null;
  const columnOf = useCallback(
    (p: Contact) => {
      const col = columns[p.heat];
      return col.some((q) => q.id === p.id) ? col : contacts.filter((q) => q.heat === p.heat);
    },
    [columns, contacts],
  );
  const col = current ? columnOf(current) : [];
  const place = { index: Math.max(0, col.findIndex((q) => q.id === openId)), total: col.length };
  const step = useCallback(
    (dir: -1 | 1) => {
      if (!current) return;
      const list = columnOf(current);
      const i = list.findIndex((q) => q.id === current.id);
      setOpenId(list[(i + dir + list.length) % list.length].id);
    },
    [current, columnOf],
  );
  const close = useCallback(() => setOpenId(null), []);

  // ---------- changes from the drawer, the review list and the row menu
  const patch = (id: string, fn: (p: Contact) => Partial<Contact>) =>
    setContacts((all) => all.map((p) => (p.id === id ? { ...p, ...fn(p) } : p)));
  const log = (id: string, text: string, toast: string) => {
    patch(id, (p) => ({ activity: [{ daysAgo: 0, text }, ...p.activity] }));
    say(toast);
  };
  const send = (id: string, draft: string) => {
    const p = contacts.find((q) => q.id === id);
    patch(id, (q) => ({ sent: true, draft, activity: [{ daysAgo: 0, text: "Check-in sent from your inbox" }, ...q.activity] }));
    if (p) say(`Check-in sent to ${p.name.split(" ")[0]}`);
  };

  // ---------- table selection and export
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

  const shown = view === "heat" ? onBoard : rows;
  function exportCsv() {
    const pick = view === "table" && someShown ? rows.filter((r) => selected.has(r.id)) : shown;
    const cell = (v: string) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
    const lines = [
      ["Name", "Company", "Title", "Email", "Owner", "Last contacted", "Status", "Heat"],
      ...pick.map((p) => [p.name, p.company, p.title, p.email, p.owner, lastLong(p.lastDays), p.status, p.heat]),
    ];
    const blob = new Blob([lines.map((r) => r.map(cell).join(",")).join("\n")], { type: "text/csv" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "contacts.csv";
    a.click();
    URL.revokeObjectURL(a.href);
    say(`Exported ${pick.length} contact${pick.length === 1 ? "" : "s"}`);
  }

  const panelRef = useRef<HTMLDivElement>(null);
  const hints = useScrollHints(panelRef, view === "table");
  const { dragging, dragProps } = useDragToScroll(panelRef);

  const checkGlyph = (on: boolean) => (
    <span className={le.rowCheck} data-on={on || undefined} aria-hidden>
      {on && <img src="/dashboard/lead/check.svg" alt="" width={10} height={10} />}
    </span>
  );
  const toggleIn = <T,>(set: (fn: (cur: T[]) => T[]) => void, v: T) =>
    set((cur) => (cur.includes(v) ? cur.filter((q) => q !== v) : [...cur, v]));
  const count = (n: number) => n > 0 && <span className={le.badge}>{n}</span>;

  const ownerMenu = (
    <ToolbarMenu
      label={<>Owner{count(owners.length)}</>}
      ariaLabel={owners.length ? `Owner, ${owners.length} selected` : "Owner"}
      icon={view === "heat" ? "calendar-2" : "transfer-3"}
      width={200}
      open={open === "owner"}
      onOpenChange={(o) => setOpen(o ? "owner" : null)}
    >
      {() => (
        <>
          <Section>Owner</Section>
          {OWNERS.map((o) => (
            <Item key={o} lead={checkGlyph(owners.includes(o))} title={o} onClick={() => toggleIn(setOwners, o)} />
          ))}
          <Divider />
          <Item title="Clear" onClick={() => setOwners([])} />
        </>
      )}
    </ToolbarMenu>
  );

  return (
    <div className={le.page}>
      <div className={le.toolbar}>
        <div className={s.filters}>
          <ViewSwitch view={view} onChange={setView} />

          {view === "heat" ? (
            <>
              {ownerMenu}
              <ToolbarMenu
                label={<>Company{count(companies.length)}</>}
                ariaLabel={companies.length ? `Company, ${companies.length} selected` : "Company"}
                icon="transfer-3"
                width={232}
                open={open === "company"}
                onOpenChange={(o) => setOpen(o ? "company" : null)}
              >
                {() => (
                  <>
                    <Section>Company</Section>
                    <div className={l.menuScroll}>
                      {COMPANIES.map((co) => (
                        <Item key={co} lead={checkGlyph(companies.includes(co))} title={co} onClick={() => toggleIn(setCompanies, co)} />
                      ))}
                    </div>
                    <Divider />
                    <Item title="Clear" onClick={() => setCompanies([])} />
                  </>
                )}
              </ToolbarMenu>
              <ToolbarMenu
                label={RANGES.find((r) => r.id === range)!.label}
                icon="file-export"
                width={200}
                open={open === "range"}
                onOpenChange={(o) => setOpen(o ? "range" : null)}
              >
                {(done) => (
                  <>
                    <Section>Last contacted within</Section>
                    {RANGES.map((r) => (
                      <Item
                        key={r.id}
                        role="menuitemradio"
                        checked={range === r.id}
                        lead={<img src={menuIcon(range === r.id ? "radio-on" : "radio-off")} alt="" width={14} height={14} />}
                        title={r.label}
                        onClick={() => {
                          setRange(r.id);
                          done();
                        }}
                      />
                    ))}
                  </>
                )}
              </ToolbarMenu>
            </>
          ) : (
            <>
              <ToolbarMenu
                label={<>{statuses.length === 1 ? statuses[0] : "All contacts"}{statuses.length > 1 && count(statuses.length)}</>}
                ariaLabel={statuses.length ? `Status, ${statuses.length} selected` : "All contacts"}
                icon="calendar-2"
                width={220}
                open={open === "status"}
                onOpenChange={(o) => setOpen(o ? "status" : null)}
              >
                {() => (
                  <>
                    <Section>Status</Section>
                    {STATUSES.map((st) => (
                      <Item
                        key={st}
                        lead={checkGlyph(statuses.includes(st))}
                        title={st}
                        trail={<span className={l.dot} style={{ background: CONTACT_STATUS_STYLE[st].fg }} />}
                        onClick={() => toggleIn(setStatuses, st)}
                      />
                    ))}
                    <Divider />
                    <Item title="All contacts" onClick={() => setStatuses([])} />
                    <Footer>Status comes from Pip, based on how often you talk.</Footer>
                  </>
                )}
              </ToolbarMenu>
              {ownerMenu}
              <ToolbarMenu
                label={SORTS.find((o) => o.id === sort)!.label}
                icon="file-export"
                width={210}
                open={open === "sort"}
                onOpenChange={(o) => setOpen(o ? "sort" : null)}
              >
                {(done) => (
                  <>
                    <Section>Sort</Section>
                    {SORTS.map((o) => (
                      <Item
                        key={o.id}
                        role="menuitemradio"
                        checked={sort === o.id}
                        lead={<img src={menuIcon(sort === o.id ? "radio-on" : "radio-off")} alt="" width={14} height={14} />}
                        title={o.id === "default" ? "Default order" : o.label}
                        onClick={() => {
                          setSort(o.id);
                          done();
                        }}
                      />
                    ))}
                  </>
                )}
              </ToolbarMenu>
            </>
          )}

          <button
            type="button"
            className={le.pipButton}
            onClick={() => openPip("Who should I check in with this week?")}
            aria-label="Ask Pip about your contacts"
            title="Ask Pip about your contacts"
          >
            <img src="/dashboard/leads/pip-curious.svg" alt="" />
          </button>
        </div>

        <div className={le.right}>
          <button type="button" className={s.primary} onClick={() => say("The New contact form is coming soon")}>
            <img src="/dashboard/add.svg" alt="" width={12} height={12} />
            New contact
          </button>
          <ToolbarMenu label="Export" icon="file-export" width={240} align="right" open={open === "export"} onOpenChange={(o) => setOpen(o ? "export" : null)}>
            {(done) => (
              <>
                <Section>Export</Section>
                <Item
                  lead={<img src={menuIcon("file")} alt="" width={14} height={14} />}
                  title="CSV"
                  sub={
                    view === "table" && someShown
                      ? `The ${rows.filter((r) => selected.has(r.id)).length} selected`
                      : `All ${shown.length} shown`
                  }
                  onClick={() => {
                    done();
                    exportCsv();
                  }}
                />
                <Footer>Keeps your current filters.</Footer>
              </>
            )}
          </ToolbarMenu>
        </div>
      </div>

      {view === "heat" ? (
        <div key="heat" className={c.pane}>
          {restored && !bannerHidden && due.length > 0 && (
            <div className={c.banner} role="region" aria-label="Pip">
              <p className={c.bannerText}>
                <img src="/dashboard/pip-head-nav.svg" alt="" width={20} height={20} />
                {due.length} {due.length === 1 ? "person is" : "people are"} cooling off. Want me to draft check-ins?
              </p>
              <div className={c.bannerActions}>
                <button type="button" className={c.cta} onClick={() => setReviewing(true)}>
                  Draft {due.length} check-in{due.length === 1 ? "" : "s"}
                </button>
                <button type="button" className={c.quiet} onClick={hideBanner}>
                  Not now
                </button>
              </div>
            </div>
          )}

          <div className={c.boardScroll}>
            <div className={c.board}>
              {HEATS.map((h) => (
                <section key={h} className={c.column} aria-label={`${h}, ${columns[h].length}`} style={{ "--heat": HEAT_STYLE[h].rgb } as CSSProperties}>
                  <div className={c.colHead}>
                    <h3 className={c.colTitle}>
                      <span className={c.colDot} aria-hidden />
                      {h}
                      <span className={c.colCount}>{columns[h].length}</span>
                    </h3>
                    <span className={c.colHint}>{HEAT_STYLE[h].hint}</span>
                  </div>
                  <div className={c.strip} aria-hidden />
                  {columns[h].map((p) => (
                    <Card key={p.id} p={p} open={p.id === openId} onOpen={() => setOpenId(p.id)} />
                  ))}
                  {columns[h].length === 0 && <p className={c.colEmpty}>No one here right now</p>}
                </section>
              ))}
            </div>
          </div>
          <p className={c.legend}>Each square = one week of emails, calls and meetings</p>
        </div>
      ) : (
        <div
          key="table"
          className={`${le.panelWrap} ${c.paneIn}`}
          data-more-right={hints.right || undefined}
          data-more-bottom={hints.bottom || undefined}
          data-more-left={hints.left || undefined}
        >
          <div ref={panelRef} className={`${le.panel} ${l.panel} ${c.table}`} data-dragging={dragging || undefined} {...dragProps}>
            <div className={`${x.table} ${le.table}`} role="table" aria-label="Contacts" aria-rowcount={rows.length + 1}>
              <div className={x.headRow} role="row">
                <span className={x.checkCell} role="columnheader">
                  <button
                    type="button"
                    role="checkbox"
                    aria-checked={allShown ? true : someShown ? "mixed" : false}
                    aria-label="Select all shown contacts"
                    className={le.rowCheck}
                    data-on={allShown || undefined}
                    data-mixed={(!allShown && someShown) || undefined}
                    onClick={toggleAll}
                  >
                    {allShown && <img src="/dashboard/lead/check.svg" alt="" width={10} height={10} />}
                  </button>
                </span>
                {["Name", "Company", "Title", "Email", "Last contacted", "Status"].map((h) => (
                  <span key={h} className={x.headCell} role="columnheader">
                    {h}
                  </span>
                ))}
                <span className={x.moreCell} role="columnheader" aria-label="Actions" />
              </div>

              {rows.map((p) => {
                const on = selected.has(p.id);
                const st = CONTACT_STATUS_STYLE[p.status];
                return (
                  <div
                    key={p.id}
                    className={`${x.row} ${le.row} ${l.row}`}
                    role="row"
                    tabIndex={0}
                    data-selected={on || undefined}
                    onClick={(e) => {
                      if ((e.target as HTMLElement).closest("button, a")) return;
                      setOpenId(p.id);
                    }}
                    onKeyDown={(e) => e.key === "Enter" && e.target === e.currentTarget && setOpenId(p.id)}
                  >
                    <span className={x.checkCell} role="cell">
                      <button
                        type="button"
                        role="checkbox"
                        aria-checked={on}
                        aria-label={`Select ${p.name}`}
                        className={le.rowCheck}
                        data-on={on || undefined}
                        onClick={() => toggleOne(p.id)}
                      >
                        {on && <img src="/dashboard/lead/check.svg" alt="" width={10} height={10} />}
                      </button>
                    </span>
                    <span className={x.cellTxt} role="cell" title={p.name}>
                      <span className={le.ellipsis}>{p.name}</span>
                    </span>
                    <span className={x.cellTxt} role="cell" title={p.company}>
                      <span className={le.ellipsis}>{p.company}</span>
                    </span>
                    <span className={x.cellTxt} role="cell" title={p.title}>
                      <span className={le.ellipsis}>{p.title}</span>
                    </span>
                    <span className={x.cellTxt} role="cell" title={p.email}>
                      <span className={le.ellipsis}>{p.email}</span>
                    </span>
                    <span className={x.cellTxt} role="cell" data-late={isLate(p) || undefined}>
                      {lastLong(p.lastDays)}
                    </span>
                    <span className={x.cellTxt} role="cell">
                      <span className={x.status} style={{ background: st.bg, borderColor: st.border, color: st.fg }}>
                        {p.status}
                      </span>
                    </span>
                    <span className={x.moreCell} role="cell">
                      <RowMenu
                        p={p}
                        onLogCall={() => log(p.id, "Call · logged", `Call with ${p.name.split(" ")[0]} logged`)}
                        onAskPip={() => openPip(`What should I know about ${p.name} at ${p.company}?`)}
                      />
                    </span>
                  </div>
                );
              })}
              {rows.length === 0 && (
                <div className={le.empty} role="row">
                  <p role="cell">No contacts match these filters</p>
                  <button
                    type="button"
                    className={s.secondaryButton}
                    onClick={() => {
                      setStatuses([]);
                      setOwners([]);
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
      )}

      <ContactDrawer
        contact={current}
        place={place}
        onStep={step}
        onClose={close}
        onSend={send}
        onLog={log}
        onProfile={() => say("Full contact pages are coming soon")}
      />
      <CheckInReview
        open={reviewing}
        people={due}
        onClose={() => setReviewing(false)}
        onSend={(ids) => {
          ids.forEach((id) => {
            const p = contacts.find((q) => q.id === id);
            if (p?.draft) patch(id, (q) => ({ sent: true, activity: [{ daysAgo: 0, text: "Check-in sent from your inbox" }, ...q.activity] }));
          });
          say(ids.length === 1 ? "Check-in sent" : `${ids.length} check-ins sent`);
        }}
        onEdit={(id) => {
          setReviewing(false);
          setOpenId(id);
        }}
      />
    </div>
  );
}

/** Heat / Table: the highlight slides to the picked view (sized to each label, since they differ) */
function ViewSwitch({ view, onChange }: { view: View; onChange: (v: View) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const [pill, setPill] = useState<{ x: number; w: number } | null>(null);
  // the first placement doesn't animate in from nowhere; later ones slide
  const [ready, setReady] = useState(false);
  useLayoutEffect(() => {
    const btn = ref.current?.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (btn) setPill({ x: btn.offsetLeft, w: btn.offsetWidth });
  }, [view]);
  useEffect(() => {
    if (!pill || ready) return;
    const id = requestAnimationFrame(() => setReady(true));
    return () => cancelAnimationFrame(id);
  }, [pill, ready]);

  return (
    <div ref={ref} className={c.view} role="group" aria-label="View">
      {pill && (
        <span
          className={c.viewPill}
          data-ready={ready || undefined}
          style={{ width: pill.w, transform: `translateX(${pill.x}px)` }}
          aria-hidden
        />
      )}
      {(["heat", "table"] as const).map((v) => (
        <button key={v} type="button" aria-pressed={view === v} onClick={() => onChange(v)}>
          {v === "heat" ? "Heat" : "Table"}
        </button>
      ))}
    </div>
  );
}

/** a person on the heat board; Pip's note and a Draft link only on Cooling and Cold */
function Card({ p, open, onOpen }: { p: Contact; open: boolean; onOpen: () => void }) {
  const heat = HEAT_STYLE[p.heat];
  const coldish = p.heat === "Cooling" || p.heat === "Cold";
  return (
    <div
      className={c.card}
      role="button"
      tabIndex={0}
      aria-label={`${p.name}, ${p.title} at ${p.company}, last contacted ${lastLong(p.lastDays).toLowerCase()}`}
      data-open={open || undefined}
      onClick={onOpen}
      onKeyDown={(e) => {
        if (e.target !== e.currentTarget || (e.key !== "Enter" && e.key !== " ")) return;
        e.preventDefault();
        onOpen();
      }}
    >
      <div className={c.cardTop}>
        <span className={c.cardName}>{p.name}</span>
        <span className={c.cardWhen} style={{ color: heat.date }}>
          {lastShort(p.lastDays)}
        </span>
      </div>
      <p className={c.cardSub}>
        {p.cardTitle ?? p.title} · {p.cardCompany ?? p.company}
      </p>
      <Weeks weeks={p.weeks} />
      {coldish && p.note && (
        <div className={c.cardFoot}>
          <p className={c.note}>
            <img src="/dashboard/pip-head-nav.svg" alt="" width={14} height={14} />
            <span>{p.sent ? "Check-in sent" : p.note}</span>
          </p>
          {p.sent ? (
            <span className={c.sentTag}>Sent · waiting</span>
          ) : (
            p.draft && (
              <button
                type="button"
                className={c.draftLink}
                aria-label={`Draft a check-in to ${p.name}`}
                onClick={(e) => {
                  e.stopPropagation();
                  onOpen();
                }}
              >
                Draft
              </button>
            )
          )}
        </div>
      )}
    </div>
  );
}

/** the table row's ••• menu: Email, Log a call, Ask Pip. Fixed to the window so the table can't clip it. */
function RowMenu({ p, onLogCall, onAskPip }: { p: Contact; onLogCall: () => void; onAskPip: () => void }) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ top?: number; bottom?: number; right: number } | null>(null);
  const btnRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    if (!open || !btnRef.current) return setPos(null);
    const r = btnRef.current.getBoundingClientRect();
    const right = window.innerWidth - r.right;
    setPos(window.innerHeight - r.bottom < 170 ? { bottom: window.innerHeight - r.top + 6, right } : { top: r.bottom + 6, right });
  }, [open]);

  useEffect(() => {
    if (!open) return;
    menuRef.current?.querySelector<HTMLElement>("[role=menuitem]")?.focus();
    const shut = () => setOpen(false);
    const onDown = (e: PointerEvent) =>
      !menuRef.current?.contains(e.target as Node) && !btnRef.current?.contains(e.target as Node) && shut();
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      shut();
      btnRef.current?.focus();
    };
    document.addEventListener("pointerdown", onDown);
    window.addEventListener("keydown", onKey);
    window.addEventListener("scroll", shut, true);
    window.addEventListener("resize", shut);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("scroll", shut, true);
      window.removeEventListener("resize", shut);
    };
  }, [open]);

  const pick = (fn: () => void) => () => {
    setOpen(false);
    fn();
  };

  return (
    <>
      <button
        ref={btnRef}
        type="button"
        className={x.rowMore}
        aria-label={`More for ${p.name}`}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
      >
        <img src="/dashboard/sample/more.svg" alt="" width={16} height={16} />
      </button>
      {open && pos && (
        <div ref={menuRef} className={`${m.menu} ${c.rowMenu}`} data-align="right" style={{ top: pos.top ?? "auto", bottom: pos.bottom ?? "auto", right: pos.right, left: "auto", width: 200 }} role="menu">
          <Item title="Email" sub={p.email} onClick={pick(() => (window.location.href = `mailto:${p.email}`))} />
          <Item title="Log a call" onClick={pick(onLogCall)} />
          <Item
            lead={<img src="/dashboard/pip-head-nav.svg" alt="" width={14} height={14} />}
            title="Ask Pip about this person"
            onClick={pick(onAskPip)}
          />
        </div>
      )}
    </>
  );
}

/** "Draft N check-ins": one ready-written check-in per cooling or cold person, to send or open */
function CheckInReview({
  open,
  people,
  onClose,
  onSend,
  onEdit,
}: {
  open: boolean;
  people: Contact[];
  onClose: () => void;
  onSend: (ids: string[]) => void;
  onEdit: (id: string) => void;
}) {
  const [shown, setShown] = useState(open);
  const [leaving, setLeaving] = useState(false);
  // the list holds still while it's open, so sending one doesn't make the rest jump
  const [list, setList] = useState<Contact[]>([]);
  const [sent, setSent] = useState<Set<string>>(new Set());
  useEffect(() => {
    if (open) {
      setList(people);
      setSent(new Set());
      setShown(true);
      setLeaving(false);
    } else if (shown) {
      setLeaving(true);
      const t = setTimeout(() => setShown(false), 160);
      return () => clearTimeout(t);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
  useScrollLock(open);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && !e.defaultPrevented && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!shown) return null;
  const left = list.filter((p) => !sent.has(p.id));
  const sendIds = (ids: string[]) => {
    onSend(ids);
    setSent((cur) => new Set([...cur, ...ids]));
  };

  return (
    <>
      <div className={c.overlay} data-leaving={leaving || undefined} onClick={onClose} aria-hidden />
      <div className={c.review} data-leaving={leaving || undefined} role="dialog" aria-modal="true" aria-labelledby="checkin-title">
        <div className={c.reviewHead}>
          <div>
            <h2 id="checkin-title">Review check-ins</h2>
            <p>Pip wrote one for each person who&rsquo;s cooling or gone cold. Nothing sends until you say so.</p>
          </div>
          <button type="button" className={c.navButton} aria-label="Close" onClick={onClose} autoFocus>
            <img src="/dashboard/contacts/close.svg" alt="" width={14} height={14} />
          </button>
        </div>
        <ul className={c.reviewList}>
          {list.map((p) => {
            const heat = HEAT_STYLE[p.heat];
            const done = sent.has(p.id);
            return (
              <li key={p.id} className={c.reviewItem} style={{ "--heat": heat.rgb } as CSSProperties}>
                <div className={c.reviewWho}>
                  <span>
                    {p.name}
                    <span className={c.chip} style={{ background: heat.chip.bg, borderColor: heat.chip.border }}>
                      <i aria-hidden />
                      {p.heat}
                    </span>
                  </span>
                  {done ? (
                    <span className={c.reviewSent}>Sent</span>
                  ) : (
                    <span>
                      <button type="button" className={c.edit} onClick={() => onEdit(p.id)}>
                        Edit
                      </button>
                      <button type="button" className={c.send} onClick={() => sendIds([p.id])}>
                        Send
                      </button>
                    </span>
                  )}
                </div>
                <p>{p.draft}</p>
              </li>
            );
          })}
        </ul>
        <div className={c.reviewFoot}>
          <button type="button" className={c.secondary} onClick={onClose}>
            {left.length ? "Not now" : "Done"}
          </button>
          {left.length > 0 && (
            <button type="button" className={c.send} onClick={() => sendIds(left.map((p) => p.id))}>
              Send {left.length === list.length ? "all " : ""}
              {left.length}
            </button>
          )}
        </div>
      </div>
    </>
  );
}
