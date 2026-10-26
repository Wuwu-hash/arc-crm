"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { Highlight } from "@/components/ui/Highlight";
import { DEALS, type Deal } from "./crmData";
import { CustomRange } from "./RangePicker";
import { TODAY } from "./revenueData";
import { useScrollHints } from "./LeadsContent";
import { STATUS_STYLE } from "./sampleData";
import { MAX_QUERY, cleanQuery, match, type Range } from "./search";
import { Divider, Item, Section, ToolbarMenu, rangeLabel, spanOf, spanText, type DateRange, type Span } from "./ToolbarMenus";
import s from "./DashboardShell.module.css";
import x from "./Overview.module.css";
import t from "./RecentDeals.module.css";

/* eslint-disable @next/next/no-img-element */

const icon = (name: string) => `/dashboard/${name}.svg`;
const sampleIcon = (name: string) => `/dashboard/sample/${name}.svg`;
const menuIcon = (name: string) => `/dashboard/menu/${name}.svg`;

const COLUMNS = ["Lead", "Company", "Status", "Progress", "Source", "Value", "Next steps"];
const DEBOUNCE_MS = 150;
const FADE_MS = 150;
// rows come from the server once there's a backend; until then a short fake round-trip,
// long enough that the skeleton (shown after 300ms) is seen
const FETCH_MS = 450;
const SKELETON_AFTER_MS = 300;
const Q_KEY = "arc.deals.query";
const RANGE_KEY = "arc.deals.range";

// ---------- the table's own date filter (by last activity)

type Preset = "today" | "7d" | "30d" | "90d" | "quarter" | "all";
export type TableRange = { id: "dashboard" } | { id: Preset } | { id: "custom"; from: Date; to: Date };

const PRESETS: { id: Preset; label: string }[] = [
  { id: "today", label: "Today" },
  { id: "7d", label: "Last 7 days" },
  { id: "30d", label: "Last 30 days" },
  { id: "90d", label: "Last 90 days" },
  { id: "quarter", label: "This quarter" },
  { id: "all", label: "All time" },
];

const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);

/** the dates a table range covers; null = all time */
function tableSpan(r: TableRange, dashboard: DateRange): Span | null {
  switch (r.id) {
    case "dashboard":
      return spanOf(dashboard);
    case "custom":
      return { from: r.from, to: r.to };
    case "all":
      return null;
    case "today":
      return { from: TODAY, to: TODAY };
    case "7d":
      return { from: addDays(TODAY, -6), to: TODAY };
    case "30d":
      return { from: addDays(TODAY, -29), to: TODAY };
    case "90d":
      return { from: addDays(TODAY, -89), to: TODAY };
    case "quarter":
      return { from: new Date(TODAY.getFullYear(), Math.floor(TODAY.getMonth() / 3) * 3, 1), to: TODAY };
  }
}

function tableLabel(r: TableRange, dashboard: DateRange) {
  if (r.id === "dashboard") return rangeLabel(dashboard);
  if (r.id === "custom") return spanText(r);
  return PRESETS.find((p) => p.id === r.id)!.label;
}

/** "in the last 30 days", "today", "this quarter", "between Sep 1 – Oct 10"; "" for all time */
function rangePhrase(r: TableRange, dashboard: DateRange) {
  const id = r.id === "dashboard" ? dashboard.id : r.id;
  switch (id) {
    case "all":
      return "";
    case "today":
      return "today";
    case "yesterday":
      return "yesterday";
    case "quarter":
      return "this quarter";
    case "ytd":
      return "this year";
    case "custom": {
      const span = r.id === "custom" ? r : spanOf(dashboard);
      return `between ${spanText(span)}`;
    }
    default:
      return `in the ${tableLabel(r, dashboard).toLowerCase()}`;
  }
}

const spanKey = (sp: Span | null) => (sp ? `${sp.from.getTime()}-${sp.to.getTime()}` : "all");

function inSpan(d: Deal, sp: Span | null) {
  return !sp || (d.lastActivity >= sp.from && d.lastActivity <= sp.to);
}

// session memory (sessionStorage: survives leaving the page and coming back, not a new tab)
function readSession(): { q: string; range: TableRange } | null {
  try {
    const q = sessionStorage.getItem(Q_KEY) ?? "";
    const raw = sessionStorage.getItem(RANGE_KEY);
    const parsed = raw ? JSON.parse(raw) : { id: "dashboard" };
    const range: TableRange =
      parsed.id === "custom" ? { id: "custom", from: new Date(parsed.from), to: new Date(parsed.to) } : parsed;
    return { q, range };
  } catch {
    return null;
  }
}
function writeSession(q: string, range: TableRange) {
  try {
    sessionStorage.setItem(Q_KEY, q);
    sessionStorage.setItem(RANGE_KEY, JSON.stringify(range));
  } catch {
    /* storage blocked: the table just won't remember */
  }
}

// ---------- search across the row's columns

type Fields = "lead" | "company" | "status" | "source" | "value" | "next";
const FIELDS: Fields[] = ["lead", "company", "status", "source", "value", "next"];

function searchDeal(q: string, d: Deal) {
  if (!q) return {};
  const hits: Partial<Record<Fields, Range[]>> = {};
  let any = false;
  for (const f of FIELDS) {
    const m = match(q, d[f]);
    if (m) {
      hits[f] = m.ranges;
      any = true;
    }
  }
  return any ? hits : null;
}

type Props = {
  mode: "empty" | "loading" | "sample";
  dashboardRange: DateRange;
  onCreateLead: () => void;
  /** opens global search with this text */
  onSearchAll: (q: string) => void;
};

export function RecentDeals({ mode, dashboardRange, onCreateLead, onSearchAll }: Props) {
  const id = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  // the pinned columns get their edge shadow once rows have scrolled under them
  const tableRef = useRef<HTMLDivElement>(null);
  const hints = useScrollHints(tableRef, mode !== "empty");
  const [raw, setRaw] = useState("");
  const [query, setQuery] = useState("");
  const [range, setRange] = useState<TableRange>({ id: "dashboard" });
  const [menu, setMenu] = useState(false);
  const [picking, setPicking] = useState(false);
  // only start saving once the saved values are back, or the first render's defaults would overwrite them
  const [restored, setRestored] = useState(false);

  // come back to the same search and range within the session
  useEffect(() => {
    const saved = readSession();
    if (saved) {
      setRaw(saved.q);
      setQuery(cleanQuery(saved.q));
      setRange(saved.range);
    }
    setRestored(true);
  }, []);
  useEffect(() => {
    if (restored) writeSession(raw, range);
  }, [raw, range, restored]);

  useEffect(() => {
    const timer = setTimeout(() => setQuery(cleanQuery(raw)), DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [raw]);

  // ---------- range changes: fade out, (skeleton if slow), fade the new rows in
  const span = tableSpan(range, dashboardRange);
  const key = spanKey(span);
  const [shownKey, setShownKey] = useState(key);
  const [phase, setPhase] = useState<"in" | "out" | "loading">("in");
  const [skeleton, setSkeleton] = useState(false);
  useEffect(() => {
    if (key === shownKey) return;
    setPhase("out");
    const timers = [
      setTimeout(() => setPhase("loading"), FADE_MS),
      setTimeout(() => setSkeleton(true), FADE_MS + SKELETON_AFTER_MS),
      setTimeout(() => {
        setShownKey(key);
        setSkeleton(false);
        setPhase("in");
      }, FADE_MS + FETCH_MS),
    ];
    return () => timers.forEach(clearTimeout);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  const shownSpan = useMemo<Span | null>(() => {
    if (shownKey === "all") return null;
    const [a, b] = shownKey.split("-").map(Number);
    return { from: new Date(a), to: new Date(b) };
  }, [shownKey]);

  const inRange = useMemo(
    () => DEALS.filter((d) => inSpan(d, shownSpan)).sort((a, b) => b.lastActivity.getTime() - a.lastActivity.getTime()),
    [shownSpan],
  );
  const rows = useMemo(
    () => inRange.flatMap((d) => {
      const hits = searchDeal(query, d);
      return hits ? [{ d, hits }] : [];
    }),
    [inRange, query],
  );

  const sample = mode === "sample";
  const busy = mode === "loading" || (sample && skeleton);
  const settling = cleanQuery(raw) !== query;
  const phrase = rangePhrase(range, dashboardRange);
  const following = range.id === "dashboard";

  const count = sample ? (rows.length < DEALS.length ? `${rows.length} of ${DEALS.length} deals` : `${DEALS.length} deals`) : null;

  function clearSearch() {
    setRaw("");
    setQuery("");
    inputRef.current?.focus();
  }

  // ---------- pieces
  const pick = (r: TableRange) => () => {
    setRange(r);
    setMenu(false);
  };
  const check = <img src={menuIcon("check")} alt="" width={14} height={14} className={t.trail} />;

  const dateMenu = (
    <div className={t.dateWrap}>
      <ToolbarMenu
        label={
          <>
            {tableLabel(range, dashboardRange)}
            {following && <img src={menuIcon("link")} alt="" width={12} height={12} className={t.linkIcon} title="Same as dashboard" />}
          </>
        }
        ariaLabel={`Deals with activity: ${tableLabel(range, dashboardRange)}${following ? ", same as dashboard" : ""}`}
        icon="calendar-2"
        width={232}
        align="right"
        open={menu}
        onOpenChange={(o) => {
          setPicking(false);
          setMenu(o);
        }}
        extra={
          picking && (
            <CustomRange
              label="Custom range for recent deals"
              initial={range.id === "custom" ? { from: range.from, to: range.to } : null}
              onCancel={() => setPicking(false)}
              onApply={(from, to) => {
                setPicking(false);
                setRange({ id: "custom", from, to });
              }}
            />
          )
        }
      >
        {() => (
          <>
            <Section>Last activity</Section>
            <Item
              role="menuitemradio"
              checked={following}
              lead={<img src={menuIcon("link")} alt="" width={14} height={14} />}
              title="Same as dashboard"
              sub={rangeLabel(dashboardRange)}
              trail={following && check}
              onClick={pick({ id: "dashboard" })}
            />
            <Divider />
            {PRESETS.map((p) => (
              <Item
                key={p.id}
                role="menuitemradio"
                checked={range.id === p.id}
                title={p.label}
                trail={range.id === p.id && check}
                onClick={pick({ id: p.id })}
              />
            ))}
            <Divider />
            <Item
              role="menuitemradio"
              checked={range.id === "custom"}
              lead={<img src={menuIcon("cal")} alt="" width={14} height={14} />}
              title="Custom range…"
              sub={range.id === "custom" ? spanText(range) : undefined}
              trail={<img src={menuIcon("chevron")} alt="" width={14} height={14} className={t.trail} />}
              onClick={() => {
                setMenu(false);
                setPicking(true);
              }}
            />
          </>
        )}
      </ToolbarMenu>
      {!following && (
        <button
          type="button"
          className={t.reset}
          onClick={() => setRange({ id: "dashboard" })}
          aria-label="Back to the same range as the dashboard"
          title="Same as dashboard"
        >
          ↺
        </button>
      )}
    </div>
  );

  const skeletonRows = Array.from({ length: Math.min(Math.max(inRange.length, 4), 7) }, (_, i) => (
    <div key={`sk-${i}`} className={x.row} role="row" aria-hidden>
      <span className={x.checkCell} role="cell">
        <span className={x.checkbox} />
      </span>
      {[88, 104, 64, 78, 70, 58, 84].map((w, c) => (
        <span key={c} className={x.cellTxt} role="cell">
          <span className={x.skel} style={{ width: w, height: c === 2 || c === 3 ? 22 : 10, borderRadius: 4 }} />
        </span>
      ))}
      <span className={x.moreCell} role="cell" />
    </div>
  ));

  function body() {
    if (busy) return skeletonRows;
    if (!inRange.length)
      return (
        <div className={t.emptyRow} role="row">
          <p className={t.emptyText} role="cell">
            No deals with activity {phrase}
          </p>
          <button type="button" className={s.secondaryButton} onClick={() => setRange({ id: "all" })}>
            Show all time
          </button>
        </div>
      );
    if (!rows.length && query && !settling)
      return (
        <div className={t.emptyRow} role="row">
          <p className={t.emptyText} role="cell">
            No deals match <q className={t.quote}>{query}</q>
            {phrase && ` ${phrase}`}
          </p>
          <div className={t.emptyActions}>
            <button type="button" className={s.secondaryButton} onClick={clearSearch}>
              Clear search
            </button>
            <button type="button" className={s.primaryButton} onClick={() => onSearchAll(query)}>
              Search all of Arc
            </button>
          </div>
        </div>
      );
    return rows.map(({ d, hits }, i) => {
      const st = STATUS_STYLE[d.status];
      const hl = (f: Fields) => <Highlight text={d[f]} ranges={hits[f]} className={t.mark} />;
      return (
        <div key={d.id} className={x.row} role="row" data-live style={{ animationDelay: `${Math.min(i, 8) * 30}ms` }}>
          <span className={x.checkCell} role="cell">
            <span className={x.checkbox} />
          </span>
          <span className={x.cellTxt} role="cell" title={d.lead}>
            <span className={t.ellipsis}>{hl("lead")}</span>
          </span>
          <span className={`${x.cellTxt} ${x.muted}`} role="cell" title={d.company}>
            <img src={sampleIcon("building")} alt="" width={12} height={12} />
            <span className={t.ellipsis}>{hl("company")}</span>
          </span>
          <span className={x.cellTxt} role="cell">
            <span className={x.status} style={{ background: st.bg, borderColor: st.border, color: st.fg }}>
              {hl("status")}
            </span>
          </span>
          <span className={x.cellTxt} role="cell">
            <span className={x.progress} data-done={d.progress === 100}>
              <img src={sampleIcon(d.progress === 100 ? "check-circle" : "spinner")} alt="" width={14} height={14} />
              {d.progress}% done
            </span>
          </span>
          <span className={`${x.cellTxt} ${x.muted}`} role="cell">
            <img src={sampleIcon(d.sourceIcon)} alt="" width={14} height={14} />
            <span className={t.ellipsis}>{hl("source")}</span>
          </span>
          <span className={x.cellTxt} role="cell">
            <span className={t.ellipsis}>{hl("value")}</span>
          </span>
          <span className={x.cellTxt} role="cell" title={d.next}>
            <span className={t.ellipsis}>{hl("next")}</span>
          </span>
          <span className={x.moreCell} role="cell">
            <button type="button" className={x.rowMore} aria-label={`More for ${d.lead}`}>
              <img src={sampleIcon("more")} alt="" width={16} height={16} />
            </button>
          </span>
        </div>
      );
    });
  }

  return (
    <section className={s.deals} aria-labelledby={`${id}-title`}>
      <div className={s.dealsHead}>
        <h2 id={`${id}-title`} className={s.chartTitle}>
          <img src={icon("history")} alt="" width={13} height={13} />
          Recent deals
          {count && (
            <span className={t.count} aria-live="polite">
              {count}
            </span>
          )}
        </h2>
        <div className={s.dealsTools}>
          <div className={`${s.dealsSearch} ${t.search}`}>
            <img src={icon("search-2")} alt="" width={14} height={14} />
            <label htmlFor={`${id}-q`} className={t.srOnly}>
              Search recent deals
            </label>
            <input
              ref={inputRef}
              id={`${id}-q`}
              type="search"
              placeholder="Search"
              value={raw}
              maxLength={MAX_QUERY}
              autoComplete="off"
              onChange={(e) => setRaw(e.target.value.slice(0, MAX_QUERY))}
              onPaste={(e) => {
                e.preventDefault();
                const el = e.currentTarget;
                const text = e.clipboardData.getData("text").replace(/\s+/g, " ").trim();
                setRaw((raw.slice(0, el.selectionStart ?? raw.length) + text + raw.slice(el.selectionEnd ?? raw.length)).slice(0, MAX_QUERY));
              }}
              onKeyDown={(e) => {
                if (e.key === "Escape" && raw) {
                  e.preventDefault();
                  clearSearch();
                }
              }}
            />
            {raw && (
              <button type="button" className={t.clear} onClick={clearSearch} aria-label="Clear search">
                ×
              </button>
            )}
          </div>
          {dateMenu}
        </div>
      </div>

      {mode === "empty" ? (
        <div className={s.dealsBody}>
          <div className={s.dealsEmpty}>
            <span className={s.emptyTile}>
              <img src={icon("deals-empty-icon")} alt="" width={16} height={16} />
            </span>
            <div className={s.emptyText}>
              <p className={s.dealsEmptyTitle}>No deals yet</p>
              <p className={s.dealsEmptyCopy}>Create your first lead and Pip will start tracking it here.</p>
            </div>
            <div className={s.emptyActions}>
              <button type="button" className={s.secondaryButton}>
                Import CSV
              </button>
              <button type="button" className={s.primaryButton} onClick={onCreateLead}>
                Create new lead
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div ref={tableRef} data-more-left={hints.left || undefined} className={x.table} role="table" aria-labelledby={`${id}-title`} aria-busy={busy} aria-rowcount={busy ? -1 : rows.length + 1}>
          <div className={x.headRow} role="row">
            <span className={x.checkCell} role="columnheader" aria-label="Select">
              <span className={x.checkbox} />
            </span>
            {COLUMNS.map((c) => (
              <span key={c} className={x.headCell} role="columnheader">
                {c}
              </span>
            ))}
            <span className={x.moreCell} role="columnheader" aria-label="Actions" />
          </div>
          <div className={t.rows} data-phase={busy ? "in" : phase}>
            {body()}
          </div>
        </div>
      )}
    </section>
  );
}
