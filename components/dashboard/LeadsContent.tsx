"use client";

import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { STATUS_STYLE, type DealStatus } from "./sampleData";
import { LEADS, SOURCE_ICON, money, type Lead } from "./leadsData";
import { TODAY } from "./revenueData";
import { Divider, Footer, Item, Section, ToolbarMenu } from "./ToolbarMenus";
import s from "./DashboardShell.module.css";
import x from "./Overview.module.css";
import m from "./ToolbarMenus.module.css";
import l from "./Leads.module.css";

/* eslint-disable @next/next/no-img-element */

// Figma "Section 19 · Leads": the table plus Filter (with a submenu per field), Sort and Export.

const icon = (name: string) => `/dashboard/${name}.svg`;
const leadsIcon = (name: string) => `/dashboard/leads/${name}.svg`;
const menuIcon = (name: string) => `/dashboard/menu/${name}.svg`;
const sampleIcon = (name: string) => `/dashboard/sample/${name}.svg`;

const COLUMNS = ["Lead", "Company", "Status", "Progress", "Source", "Value", "Next steps"];
const VIEW_KEY = "arc.leads.view";

// ---------- filters

type Facet = "status" | "source" | "value" | "progress" | "company" | "created";
type Filters = Record<Facet, string[]>;
const NO_FILTERS: Filters = { status: [], source: [], value: [], progress: [], company: [], created: [] };

const STATUSES: DealStatus[] = ["New", "Contacted", "Qualified", "Negotiation", "Won", "Lost"];
const VALUE_BUCKETS = ["Under $10K", "$10K – $50K", "$50K – $100K", "Over $100K"];
const PROGRESS_BUCKETS = ["Not started", "1 – 49%", "50 – 99%", "100%"];
const CREATED_BUCKETS = ["Last 7 days", "Last 30 days", "Last 90 days", "Older"];

const valueBucket = (v: number) => (v < 10000 ? 0 : v < 50000 ? 1 : v < 100000 ? 2 : 3);
const progressBucket = (p: number) => (p === 0 ? 0 : p < 50 ? 1 : p < 100 ? 2 : 3);
// whole days between that date and today (both at midnight), so "7 days ago" is in "Last 7 days"
const ageDays = (d: Date) => Math.round((TODAY.getTime() - d.getTime()) / 86400000);

/** the lead's value(s) for a facet. Created date is cumulative: a 3-day-old lead is in "Last 7", "30" and "90". */
function facetValues(lead: Lead, f: Facet): string[] {
  switch (f) {
    case "status":
      return [lead.status];
    case "source":
      return [lead.source];
    case "company":
      return [lead.company];
    case "value":
      return [VALUE_BUCKETS[valueBucket(lead.value)]];
    case "progress":
      return [PROGRESS_BUCKETS[progressBucket(lead.progress)]];
    case "created": {
      const age = ageDays(lead.createdAt);
      return [age <= 7 && "Last 7 days", age <= 30 && "Last 30 days", age <= 90 && "Last 90 days", age > 90 && "Older"].filter(Boolean) as string[];
    }
  }
}

const passes = (lead: Lead, filters: Filters) =>
  (Object.keys(filters) as Facet[]).every((f) => !filters[f].length || facetValues(lead, f).some((v) => filters[f].includes(v)));

const FACETS: { id: Facet; label: string; icon: string; search?: string }[] = [
  { id: "status", label: "Status", icon: leadsIcon("status"), search: "Search status…" },
  { id: "source", label: "Source", icon: leadsIcon("source"), search: "Search source…" },
  { id: "value", label: "Value", icon: leadsIcon("dollar") },
  { id: "progress", label: "Progress", icon: leadsIcon("progress") },
  { id: "company", label: "Company", icon: leadsIcon("building"), search: "Search companies…" },
  { id: "created", label: "Created date", icon: menuIcon("cal") },
];

// ---------- sort

type SortField = "recent" | "value" | "progress" | "name" | "due";
type Sort = { field: SortField; flip: boolean };
const SORTS: { id: SortField; label: string; order: [string, string] }[] = [
  { id: "recent", label: "Recently added", order: ["Newest first", "Oldest first"] },
  { id: "value", label: "Value", order: ["Highest first", "Lowest first"] },
  { id: "progress", label: "Progress", order: ["Most first", "Least first"] },
  { id: "name", label: "Lead name", order: ["A to Z", "Z to A"] },
  { id: "due", label: "Next step due", order: ["Soonest first", "Latest first"] },
];

function compare(a: Lead, b: Lead, field: SortField) {
  switch (field) {
    case "recent":
      return b.createdAt.getTime() - a.createdAt.getTime();
    case "value":
      return b.value - a.value;
    case "progress":
      return b.progress - a.progress;
    case "name":
      return a.name.localeCompare(b.name);
    case "due":
      return a.nextDue.getTime() - b.nextDue.getTime();
  }
}

// ---------- the Filter submenu (Figma "Submenu · Status"): search, checkboxes with counts, Clear / Apply

function FacetSubmenu({
  facet,
  options,
  staged,
  onToggle,
  preview,
  total,
  onClear,
  onApply,
  onBack,
  top,
}: {
  facet: (typeof FACETS)[number];
  options: { value: string; count: number; dot?: string }[];
  staged: string[];
  onToggle: (v: string) => void;
  preview: number;
  total: number;
  onClear: () => void;
  onApply: () => void;
  onBack: () => void;
  top: number;
}) {
  const [q, setQ] = useState("");
  const listRef = useRef<HTMLDivElement>(null);
  const shown = options.filter((o) => o.value.toLowerCase().includes(q.trim().toLowerCase()));

  function onKey(e: KeyboardEvent) {
    const items = [...(listRef.current?.querySelectorAll<HTMLElement>("[role=menuitemcheckbox]") ?? [])];
    const i = items.indexOf(document.activeElement as HTMLElement);
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      e.stopPropagation();
      if (!items.length) return;
      items[e.key === "ArrowDown" ? (i + 1) % items.length : i <= 0 ? items.length - 1 : i - 1]?.focus();
    } else if (e.key === "ArrowLeft" && (e.target as HTMLElement).tagName !== "INPUT") {
      e.preventDefault();
      e.stopPropagation();
      onBack();
    } else if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      onBack();
    } else if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
      e.preventDefault();
      onApply();
    }
  }

  return (
    <div className={l.submenu} style={{ top }} role="group" aria-label={`Filter by ${facet.label.toLowerCase()}`} onKeyDown={onKey}>
      {facet.search && (
        <div className={l.subSearchWrap}>
          <label className={l.subSearch}>
            <img src={leadsIcon("search")} alt="" width={14} height={14} />
            <input
              placeholder={facet.search}
              aria-label={facet.search.replace("…", "")}
              value={q}
              onChange={(e) => setQ(e.target.value.slice(0, 60))}
              onKeyDown={(e) => {
                if (e.key === "ArrowDown") {
                  e.preventDefault();
                  e.stopPropagation();
                  listRef.current?.querySelector<HTMLElement>("[role=menuitemcheckbox]")?.focus();
                }
              }}
            />
          </label>
        </div>
      )}
      <div ref={listRef} className={l.subList}>
        {shown.map((o) => {
          const on = staged.includes(o.value);
          return (
            <button
              key={o.value}
              type="button"
              role="menuitemcheckbox"
              aria-checked={on}
              className={l.subItem}
              onClick={() => onToggle(o.value)}
              onPointerMove={(e) => e.currentTarget.focus({ preventScroll: true })}
            >
              <span className={l.check} data-on={on || undefined} aria-hidden>
                {on && <img src="/dashboard/lead/check.svg" alt="" width={10} height={10} />}
              </span>
              {o.dot && <span className={l.dot} style={{ background: o.dot }} />}
              <span className={l.subLabel}>{o.value}</span>
              <span className={l.subCount}>{o.count}</span>
            </button>
          );
        })}
        {!shown.length && <p className={l.subNone}>No matches</p>}
      </div>
      <span className={m.divider} role="separator" />
      <div className={l.subActions}>
        <span className={l.subPreview} aria-live="polite">
          {preview} of {total} leads
        </span>
        <span className={l.spacer} />
        <button type="button" className={l.subClear} onClick={onClear}>
          Clear
        </button>
        <button type="button" className={l.subApply} onClick={onApply}>
          Apply
        </button>
      </div>
    </div>
  );
}

// ---------- page

type Props = {
  /** leads added from "Add Leads" during this visit, newest first */
  added: Lead[];
  onAddLead: () => void;
  onAskPip: () => void;
  onToast: (text: string) => void;
};

export function LeadsContent({ added, onAddLead, onAskPip, onToast }: Props) {
  const id = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const hints = useScrollHints(panelRef);
  const { dragging, dragProps } = useDragToScroll(panelRef);
  const all = useMemo(() => [...added, ...LEADS], [added]);

  const [filters, setFilters] = useState<Filters>(NO_FILTERS);
  const [sort, setSort] = useState<Sort>({ field: "recent", flip: false });
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [open, setOpen] = useState<"filter" | "sort" | "export" | "export2" | null>(null);

  // filter menu: which submenu is out, and its not-yet-applied picks
  const [facet, setFacet] = useState<Facet | null>(null);
  const [staged, setStaged] = useState<string[]>([]);
  const itemRefs = useRef<Partial<Record<Facet, HTMLElement | null>>>({});
  const [subTop, setSubTop] = useState(0);
  const hoverTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const [exportScope, setExportScope] = useState<"all" | "selected">("all");

  // keep the view (filters + sort) for the session
  const [restored, setRestored] = useState(false);
  useEffect(() => {
    try {
      const saved = JSON.parse(sessionStorage.getItem(VIEW_KEY) ?? "null");
      if (saved) {
        setFilters({ ...NO_FILTERS, ...saved.filters });
        setSort(saved.sort);
      }
    } catch {
      /* nothing saved */
    }
    setRestored(true);
  }, []);
  useEffect(() => {
    if (!restored) return;
    try {
      sessionStorage.setItem(VIEW_KEY, JSON.stringify({ filters, sort }));
    } catch {
      /* storage blocked */
    }
  }, [filters, sort, restored]);

  const rows = useMemo(() => {
    const out = all.filter((lead) => passes(lead, filters));
    out.sort((a, b) => compare(a, b, sort.field) * (sort.flip ? -1 : 1));
    return out;
  }, [all, filters, sort]);

  const activeCount = (Object.values(filters) as string[][]).reduce((n, v) => n + v.length, 0);

  // ---------- filter menu helpers
  function openFacet(f: Facet) {
    clearTimeout(hoverTimer.current);
    const el = itemRefs.current[f];
    if (el) setSubTop(el.offsetTop - 6);
    setFacet(f);
    setStaged(filters[f]);
  }
  const optionsFor = (f: Facet) => {
    const values =
      f === "status"
        ? STATUSES
        : f === "value"
          ? VALUE_BUCKETS
          : f === "progress"
            ? PROGRESS_BUCKETS
            : f === "created"
              ? CREATED_BUCKETS
              : [...new Set(all.map((lead) => (f === "source" ? lead.source : lead.company)))].sort();
    return values.map((v) => ({
      value: v,
      count: all.filter((lead) => facetValues(lead, f).includes(v)).length,
      dot: f === "status" ? STATUS_STYLE[v as DealStatus]?.fg : undefined,
    }));
  };

  // ---------- selection
  const allShownSelected = rows.length > 0 && rows.every((r) => selected.has(r.id));
  const toggleAll = () =>
    setSelected((sel) => {
      const next = new Set(sel);
      if (allShownSelected) rows.forEach((r) => next.delete(r.id));
      else rows.forEach((r) => next.add(r.id));
      return next;
    });
  const toggleOne = (rid: string) =>
    setSelected((sel) => {
      const next = new Set(sel);
      if (next.has(rid)) next.delete(rid);
      else next.add(rid);
      return next;
    });
  const selectedRows = all.filter((r) => selected.has(r.id));
  useEffect(() => {
    if (!selectedRows.length) setExportScope("all");
  }, [selectedRows.length]);

  // ---------- export
  function exportAs(kind: "csv" | "excel" | "pdf" | "link") {
    const list = exportScope === "selected" && selectedRows.length ? rows.filter((r) => selected.has(r.id)) : rows;
    if (kind === "csv") {
      const table = [
        ["Lead", "Company", "Status", "Progress", "Source", "Value", "Next step", "Next step due", "Created"],
        ...list.map((r) => [r.name, r.company, r.status, `${r.progress}%`, r.source, r.value, r.next, ymd(r.nextDue), ymd(r.createdAt)]),
      ];
      const csv = table.map((row) => row.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(",")).join("\n");
      const a = document.createElement("a");
      a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
      a.download = `arc-leads-${ymd(new Date())}.csv`;
      a.click();
      URL.revokeObjectURL(a.href);
      onToast(`Exported ${list.length} lead${list.length === 1 ? "" : "s"}`);
    } else if (kind === "pdf") {
      window.print();
    } else if (kind === "excel") {
      onToast("Excel export is coming soon");
    } else {
      const url = new URL(window.location.href);
      url.search = "";
      (Object.keys(filters) as Facet[]).forEach((f) => filters[f].length && url.searchParams.set(f, filters[f].join(",")));
      url.searchParams.set("sort", `${sort.field}${sort.flip ? "-rev" : ""}`);
      navigator.clipboard?.writeText(url.toString()).then(
        () => onToast("Share link copied"),
        () => onToast("Couldn't copy the link"),
      );
    }
  }

  const exportMenu = (key: "export" | "export2", align: "left" | "right") => (
    <ToolbarMenu
      label="Export"
      icon="file-export"
      width={268}
      align={align}
      open={open === key}
      onOpenChange={(o) => setOpen(o ? key : null)}
    >
      {(close) => {
        const run = (kind: Parameters<typeof exportAs>[0]) => () => {
          close();
          exportAs(kind);
        };
        const glyph = (name: string) => <img src={menuIcon(name)} alt="" width={14} height={14} />;
        return (
          <>
            <Section>Export</Section>
            <div className={l.segWrap}>
              <div className={l.segmented} role="radiogroup" aria-label="Which leads">
                <button type="button" role="radio" aria-checked={exportScope === "all"} className={l.segment} onClick={() => setExportScope("all")}>
                  {activeCount ? `All ${rows.length} shown` : `All ${rows.length} leads`}
                </button>
                <button
                  type="button"
                  role="radio"
                  aria-checked={exportScope === "selected"}
                  className={l.segment}
                  disabled={!selectedRows.length}
                  onClick={() => setExportScope("selected")}
                >
                  Selected ({selectedRows.length})
                </button>
              </div>
            </div>
            <Item lead={glyph("file")} title="CSV" sub="Raw data, opens anywhere" onClick={run("csv")} />
            <Item lead={glyph("grid")} title="Excel" sub=".xlsx, keeps your columns" onClick={run("excel")} />
            <Item lead={glyph("pdf")} title="PDF" sub="Print-ready table" onClick={run("pdf")} />
            <Divider />
            <Item lead={glyph("link")} title="Copy share link" onClick={run("link")} />
            <Footer>Keeps your current filters and sort.</Footer>
          </>
        );
      }}
    </ToolbarMenu>
  );

  const current = facet ? FACETS.find((f) => f.id === facet)! : null;
  const preview = facet ? all.filter((lead) => passes(lead, { ...filters, [facet]: staged })).length : rows.length;

  return (
    <div className={l.page}>
      <div className={l.toolbar}>
        <div className={s.filters}>
          <ToolbarMenu
            label={
              <>
                Filter
                {activeCount > 0 && <span className={l.badge}>{activeCount}</span>}
              </>
            }
            ariaLabel={activeCount ? `Filter, ${activeCount} active` : "Filter"}
            icon="calendar-2"
            width={220}
            open={open === "filter"}
            onOpenChange={(o) => {
              setOpen(o ? "filter" : null);
              if (!o) setFacet(null);
            }}
          >
            {() => (
              <>
                <Section>Filter by</Section>
                {FACETS.map((f) => {
                  const on = facet === f.id;
                  // the open field counts what's ticked so far, before Apply
                  const n = on ? staged.length : filters[f.id].length;
                  return (
                    <button
                      key={f.id}
                      ref={(el) => {
                        itemRefs.current[f.id] = el;
                      }}
                      type="button"
                      role="menuitem"
                      aria-haspopup="true"
                      aria-expanded={on}
                      tabIndex={-1}
                      className={`${m.item} ${l.facetItem}`}
                      data-open={on || undefined}
                      onClick={() => openFacet(f.id)}
                      onPointerEnter={() => {
                        clearTimeout(hoverTimer.current);
                        hoverTimer.current = setTimeout(() => openFacet(f.id), 140);
                      }}
                      onPointerLeave={() => clearTimeout(hoverTimer.current)}
                      onKeyDown={(e) => {
                        if (e.key === "ArrowRight" || e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          openFacet(f.id);
                          // land in the submenu: its search box, or its first option
                          requestAnimationFrame(() => {
                            const sub = document.getElementById(`${id}-sub`);
                            (sub?.querySelector<HTMLElement>("input") ?? sub?.querySelector<HTMLElement>("[role=menuitemcheckbox]"))?.focus();
                          });
                        }
                      }}
                    >
                      <img src={f.icon} alt="" width={14} height={14} />
                      <span className={m.text}>
                        <span className={m.title}>{f.label}</span>
                      </span>
                      {n > 0 && <span className={l.badge}>{n}</span>}
                      <img src={on ? leadsIcon("chevron-active") : menuIcon("chevron")} alt="" width={14} height={14} />
                    </button>
                  );
                })}
                <Divider />
                <Item
                  title="Clear all filters"
                  onClick={() => {
                    setFilters(NO_FILTERS);
                    setFacet(null);
                    setOpen(null);
                  }}
                />
                {current && (
                  <div id={`${id}-sub`}>
                    <FacetSubmenu
                      key={current.id}
                      facet={current}
                      options={optionsFor(current.id)}
                      staged={staged}
                      onToggle={(v) => setStaged((st) => (st.includes(v) ? st.filter((x2) => x2 !== v) : [...st, v]))}
                      preview={preview}
                      total={all.length}
                      top={subTop}
                      onClear={() => setStaged([])}
                      onApply={() => {
                        setFilters((fl) => ({ ...fl, [current.id]: staged }));
                        setFacet(null);
                        setOpen(null);
                      }}
                      onBack={() => {
                        const back = itemRefs.current[current.id];
                        setFacet(null);
                        back?.focus();
                      }}
                    />
                  </div>
                )}
              </>
            )}
          </ToolbarMenu>

          <ToolbarMenu label="Sort" icon="transfer-3" width={232} open={open === "sort"} onOpenChange={(o) => setOpen(o ? "sort" : null)}>
            {() => {
              const opt = SORTS.find((o) => o.id === sort.field)!;
              return (
                <>
                  <Section>Sort by</Section>
                  {SORTS.map((o) => (
                    <Item
                      key={o.id}
                      role="menuitemradio"
                      checked={sort.field === o.id}
                      lead={<img src={menuIcon(sort.field === o.id ? "radio-on" : "radio-off")} alt="" width={14} height={14} />}
                      title={o.label}
                      onClick={() => setSort((st) => ({ field: o.id, flip: st.field === o.id ? st.flip : false }))}
                    />
                  ))}
                  <Divider />
                  <Section>Order</Section>
                  <div className={l.segWrap}>
                    <div className={l.segmented} role="radiogroup" aria-label="Order">
                      {opt.order.map((label, i) => (
                        <button
                          key={label}
                          type="button"
                          role="radio"
                          aria-checked={sort.flip === (i === 1)}
                          className={l.segment}
                          onClick={() => setSort((st) => ({ ...st, flip: i === 1 }))}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>
                </>
              );
            }}
          </ToolbarMenu>

          {exportMenu("export", "left")}

          <button type="button" className={l.pipButton} onClick={onAskPip} aria-label="Ask Pip about your leads" title="Ask Pip about your leads">
            <img src={leadsIcon("pip-curious")} alt="" />
          </button>
        </div>

        <div className={l.right} data-dup-export>
          <button type="button" className={s.primary} onClick={onAddLead}>
            <img src={icon("add")} alt="" width={12} height={12} />
            Add Leads
          </button>
          {exportMenu("export2", "right")}
        </div>
      </div>

      {/* the table scrolls inside its panel; edge fades say there's more, and the mouse can drag it around */}
      <div className={l.panelWrap} data-more-right={hints.right || undefined} data-more-bottom={hints.bottom || undefined} data-more-left={hints.left || undefined}>
      <div ref={panelRef} className={l.panel} data-dragging={dragging || undefined} {...dragProps}>
        <div className={`${x.table} ${l.table}`} role="table" aria-label="Leads" aria-rowcount={rows.length + 1}>
          <div className={x.headRow} role="row">
            <span className={x.checkCell} role="columnheader">
              <button
                type="button"
                role="checkbox"
                aria-checked={allShownSelected ? true : rows.some((r) => selected.has(r.id)) ? "mixed" : false}
                aria-label="Select all shown leads"
                className={l.rowCheck}
                data-on={allShownSelected || undefined}
                data-mixed={(!allShownSelected && rows.some((r) => selected.has(r.id))) || undefined}
                onClick={toggleAll}
              >
                {allShownSelected && <img src="/dashboard/lead/check.svg" alt="" width={10} height={10} />}
              </button>
            </span>
            {COLUMNS.map((c) => (
              <span key={c} className={x.headCell} role="columnheader">
                {c}
              </span>
            ))}
            <span className={x.moreCell} role="columnheader" aria-label="Actions" />
          </div>

          {rows.length ? (
            rows.map((lead) => {
              const st = STATUS_STYLE[lead.status];
              const on = selected.has(lead.id);
              const won = lead.status === "Won";
              return (
                <div key={lead.id} className={`${x.row} ${l.row}`} role="row" data-selected={on || undefined}>
                  <span className={x.checkCell} role="cell">
                    <button
                      type="button"
                      role="checkbox"
                      aria-checked={on}
                      aria-label={`Select ${lead.name}`}
                      className={l.rowCheck}
                      data-on={on || undefined}
                      onClick={() => toggleOne(lead.id)}
                    >
                      {on && <img src="/dashboard/lead/check.svg" alt="" width={10} height={10} />}
                    </button>
                  </span>
                  <Cell title={lead.name}>{lead.name}</Cell>
                  <Cell title={lead.company} muted>
                    {lead.company}
                  </Cell>
                  <span className={x.cellTxt} role="cell">
                    <span className={x.status} style={{ background: st.bg, borderColor: st.border, color: st.fg }}>
                      {lead.status}
                    </span>
                  </span>
                  <span className={x.cellTxt} role="cell">
                    <span className={x.progress} data-done={won}>
                      <img src={sampleIcon(won ? "check-circle" : "spinner")} alt="" width={14} height={14} />
                      {lead.progress}% done
                    </span>
                  </span>
                  <span className={`${x.cellTxt} ${x.muted}`} role="cell">
                    {SOURCE_ICON[lead.source] && <img src={SOURCE_ICON[lead.source]} alt="" width={14} height={14} />}
                    <span className={l.ellipsis}>{lead.source}</span>
                  </span>
                  <Cell>{money(lead.value)}</Cell>
                  <Cell title={lead.next}>{lead.next}</Cell>
                  <span className={x.moreCell} role="cell">
                    <button type="button" className={x.rowMore} aria-label={`More for ${lead.name}`}>
                      <img src={sampleIcon("more")} alt="" width={16} height={16} />
                    </button>
                  </span>
                </div>
              );
            })
          ) : (
            <div className={l.empty} role="row">
              <p role="cell">No leads match these filters</p>
              <button type="button" className={s.secondaryButton} onClick={() => setFilters(NO_FILTERS)}>
                Clear all filters
              </button>
            </div>
          )}
        </div>
      </div>
      <span className={l.fadeRight} aria-hidden />
      <span className={l.fadeLeft} aria-hidden />
      <span className={l.fadeBottom} aria-hidden />
      </div>
    </div>
  );
}

function Cell({ children, title, muted }: { children: ReactNode; title?: string; muted?: boolean }) {
  return (
    <span className={muted ? `${x.cellTxt} ${x.muted}` : x.cellTxt} role="cell" title={title}>
      <span className={l.ellipsis}>{children}</span>
    </span>
  );
}

const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/** which edges of a scroller have more content past them (for the edge fades) */
export function useScrollHints(ref: React.RefObject<HTMLDivElement | null>, mounted = true) {
  const [hints, setHints] = useState({ left: false, right: false, bottom: false });
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const update = () => {
      const next = {
        left: el.scrollLeft > 2,
        right: el.scrollLeft + el.clientWidth < el.scrollWidth - 2,
        bottom: el.scrollTop + el.clientHeight < el.scrollHeight - 2,
      };
      setHints((h) => (h.left === next.left && h.right === next.right && h.bottom === next.bottom ? h : next));
    };
    update();
    el.addEventListener("scroll", update, { passive: true });
    // the panel changes size when Pip opens or the window resizes, and the rows change with filters
    const ro = new ResizeObserver(update);
    ro.observe(el);
    if (el.firstElementChild) ro.observe(el.firstElementChild);
    return () => {
      el.removeEventListener("scroll", update);
      ro.disconnect();
    };
  }, [ref, mounted]);
  return hints;
}

/** click-and-drag to pan a scroller with the mouse (touch and trackpads already scroll natively) */
export function useDragToScroll(ref: React.RefObject<HTMLDivElement | null>) {
  const [dragging, setDragging] = useState(false);
  const drag = useRef<{ x: number; y: number; left: number; top: number; moved: boolean; id: number } | null>(null);
  const dragProps = {
    onPointerDown: (e: React.PointerEvent<HTMLDivElement>) => {
      const el = ref.current;
      // only the mouse, only the main button, and never from a control
      if (!el || e.pointerType !== "mouse" || e.button !== 0) return;
      if ((e.target as HTMLElement).closest("button, a, input, textarea, [role=checkbox]")) return;
      if (el.scrollWidth <= el.clientWidth && el.scrollHeight <= el.clientHeight) return;
      drag.current = { x: e.clientX, y: e.clientY, left: el.scrollLeft, top: el.scrollTop, moved: false, id: e.pointerId };
    },
    onPointerMove: (e: React.PointerEvent<HTMLDivElement>) => {
      const d = drag.current;
      const el = ref.current;
      if (!d || !el) return;
      const dx = e.clientX - d.x;
      const dy = e.clientY - d.y;
      if (!d.moved && Math.hypot(dx, dy) < 5) return;
      if (!d.moved) {
        d.moved = true;
        setDragging(true);
        el.setPointerCapture(d.id);
      }
      el.scrollLeft = d.left - dx;
      el.scrollTop = d.top - dy;
    },
    onPointerUp: () => {
      drag.current = null;
      setDragging(false);
    },
    onPointerCancel: () => {
      drag.current = null;
      setDragging(false);
    },
  };
  return { dragging, dragProps };
}