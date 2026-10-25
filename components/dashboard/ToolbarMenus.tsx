"use client";

import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { CustomRange } from "./RangePicker";
import { TODAY } from "./revenueData";
import s from "./DashboardShell.module.css";
import m from "./ToolbarMenus.module.css";

/* eslint-disable @next/next/no-img-element */

// Figma "Section 18 · Overview dropdowns": Date range, Compare and Export, each opening under its button.

const icon = (name: string) => `/dashboard/${name}.svg`;
const menuIcon = (name: string) => `/dashboard/menu/${name}.svg`;

const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const addYears = (d: Date, n: number) => new Date(d.getFullYear() + n, d.getMonth(), d.getDate());
const dayCount = (a: Date, b: Date) => Math.round((b.getTime() - a.getTime()) / 86400000) + 1;
const short = (d: Date) => d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
/** "Sep 26 – Oct 25", with the year when it isn't this year: "Sep 26 – Oct 25, 2025" */
export function spanText({ from, to }: Span) {
  const tail = to.getFullYear() === TODAY.getFullYear() ? "" : `, ${to.getFullYear()}`;
  const head = from.getFullYear() === to.getFullYear() ? short(from) : `${short(from)}, ${from.getFullYear()}`;
  return `${head} – ${short(to)}${tail}`;
}

export type Span = { from: Date; to: Date };

export type DatePreset = "today" | "yesterday" | "7d" | "30d" | "90d" | "quarter" | "ytd";
export type DateRange = { id: DatePreset } | { id: "custom"; from: Date; to: Date };

const PRESETS: { id: DatePreset; label: string }[] = [
  { id: "today", label: "Today" },
  { id: "yesterday", label: "Yesterday" },
  { id: "7d", label: "Last 7 days" },
  { id: "30d", label: "Last 30 days" },
  { id: "90d", label: "Last 90 days" },
  { id: "quarter", label: "This quarter" },
  { id: "ytd", label: "Year to date" },
];

export function spanOf(range: DateRange): Span {
  switch (range.id) {
    case "custom":
      return { from: range.from, to: range.to };
    case "today":
      return { from: TODAY, to: TODAY };
    case "yesterday":
      return { from: addDays(TODAY, -1), to: addDays(TODAY, -1) };
    case "7d":
      return { from: addDays(TODAY, -6), to: TODAY };
    case "30d":
      return { from: addDays(TODAY, -29), to: TODAY };
    case "90d":
      return { from: addDays(TODAY, -89), to: TODAY };
    case "quarter":
      return { from: new Date(TODAY.getFullYear(), Math.floor(TODAY.getMonth() / 3) * 3, 1), to: TODAY };
    case "ytd":
      return { from: new Date(TODAY.getFullYear(), 0, 1), to: TODAY };
  }
}

export const rangeLabel = (range: DateRange) =>
  range.id === "custom" ? spanText(range) : PRESETS.find((p) => p.id === range.id)!.label;

export type Compare = { id: "none" } | { id: "previous" } | { id: "lastYear" } | { id: "custom"; from: Date; to: Date };

/** the period the cards compare against, for the selected range */
export function compareSpan(compare: Compare, range: DateRange): Span | null {
  const cur = spanOf(range);
  if (compare.id === "none") return null;
  if (compare.id === "custom") return { from: compare.from, to: compare.to };
  if (compare.id === "lastYear") return { from: addYears(cur.from, -1), to: addYears(cur.to, -1) };
  const n = dayCount(cur.from, cur.to);
  return { from: addDays(cur.from, -n), to: addDays(cur.from, -1) };
}

/** what the KPI deltas say they're measured against */
export function compareNote(compare: Compare, range: DateRange) {
  if (compare.id === "none") return null;
  if (compare.id === "previous") return "vs previous period";
  if (compare.id === "lastYear") return "vs last year";
  return `vs ${spanText(compareSpan(compare, range)!)}`;
}

// ---------- shared menu shell

type MenuProps = {
  label: ReactNode;
  /** accessible name when the visible label isn't enough on its own */
  ariaLabel?: string;
  icon: string;
  width: number;
  /** the menu (render prop gets close()) or, while picking dates, the calendar */
  children: (close: () => void) => ReactNode;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  extra?: ReactNode;
  /** which edge of the button the menu lines up with */
  align?: "left" | "right";
};

/** Toolbar button + its menu: outside click and Escape close it, ↑/↓ move between items. */
export function ToolbarMenu({ label, ariaLabel, icon: iconName, width, children, open, onOpenChange, extra, align = "left" }: MenuProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const close = (refocus = true) => {
    onOpenChange(false);
    if (refocus) triggerRef.current?.focus();
  };

  useEffect(() => {
    if (!open && !extra) return;
    const onDown = (e: PointerEvent) => !rootRef.current?.contains(e.target as Node) && onOpenChange(false);
    document.addEventListener("pointerdown", onDown);
    return () => document.removeEventListener("pointerdown", onDown);
  }, [open, extra, onOpenChange]);

  // open upward when there isn't room below (e.g. the Recent deals menu near the bottom of the window)
  const [above, setAbove] = useState(false);
  useLayoutEffect(() => {
    if (!open) return setAbove(false);
    const trigger = triggerRef.current?.getBoundingClientRect();
    const h = menuRef.current?.offsetHeight ?? 0;
    if (trigger) setAbove(window.innerHeight - trigger.bottom < h + 12 && trigger.top > h + 12);
  }, [open]);

  // land on the selected item (or the first) when the menu opens
  useEffect(() => {
    if (!open) return;
    const menu = menuRef.current;
    const target =
      menu?.querySelector<HTMLElement>('[role^=menuitem][aria-checked="true"]') ?? menu?.querySelector<HTMLElement>("[role^=menuitem]");
    target?.focus();
  }, [open]);

  function onKey(e: KeyboardEvent) {
    const items = [...(menuRef.current?.querySelectorAll<HTMLElement>("[role^=menuitem]") ?? [])];
    const i = items.indexOf(document.activeElement as HTMLElement);
    if (e.key === "Escape") {
      e.preventDefault();
      close();
    } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      const next = e.key === "ArrowDown" ? (i + 1) % items.length : (i - 1 + items.length) % items.length;
      items[next]?.focus();
    } else if (e.key === "Home" || e.key === "End") {
      e.preventDefault();
      items[e.key === "Home" ? 0 : items.length - 1]?.focus();
    } else if (e.key === "Tab") {
      close(false);
    }
  }

  return (
    <div ref={rootRef} className={m.root}>
      <button
        ref={triggerRef}
        type="button"
        className={s.filter}
        data-open={open || !!extra || undefined}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={ariaLabel}
        onClick={() => onOpenChange(!open)}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown" && !open) {
            e.preventDefault();
            onOpenChange(true);
          }
        }}
      >
        <span className={s.filterLabel}>
          <img src={icon(iconName)} alt="" width={12} height={12} />
          {label}
        </span>
        <img src={icon("down-filled")} alt="" width={12} height={12} className={m.chev} />
      </button>
      {open && (
        <div
          ref={menuRef}
          className={m.menu}
          data-align={align}
          data-placement={above ? "above" : undefined}
          style={{ width }}
          role="menu"
          onKeyDown={onKey}
        >
          {children(() => close())}
        </div>
      )}
      {extra}
    </div>
  );
}

export function Section({ children }: { children: ReactNode }) {
  return (
    <p className={m.section} aria-hidden>
      {children}
    </p>
  );
}

export function Divider() {
  return <span className={m.divider} role="separator" />;
}

export function Footer({ children }: { children: ReactNode }) {
  return (
    <p className={m.footer}>
      <img src={menuIcon("info")} alt="" width={12} height={12} />
      {children}
    </p>
  );
}

type ItemProps = {
  role?: "menuitem" | "menuitemradio";
  checked?: boolean;
  lead?: ReactNode;
  title: string;
  sub?: string;
  trail?: ReactNode;
  onClick: () => void;
};

export function Item({ role = "menuitem", checked, lead, title, sub, trail, onClick }: ItemProps) {
  return (
    <button
      type="button"
      role={role}
      aria-checked={role === "menuitemradio" ? !!checked : undefined}
      tabIndex={-1}
      className={m.item}
      data-two-line={!!sub || undefined}
      onClick={onClick}
      onPointerMove={(e) => e.currentTarget.focus({ preventScroll: true })}
    >
      {lead}
      <span className={m.text}>
        <span className={m.title}>{title}</span>
        {sub && <span className={m.sub}>{sub}</span>}
      </span>
      {trail}
    </button>
  );
}

// ---------- the three menus

type Props = {
  range: DateRange;
  onRange: (r: DateRange) => void;
  compare: Compare;
  onCompare: (c: Compare) => void;
  onExport: (kind: "csv" | "excel" | "pdf" | "link" | "schedule") => void;
};

export function ToolbarMenus({ range, onRange, compare, onCompare, onExport }: Props) {
  const [open, setOpen] = useState<"date" | "compare" | "export" | null>(null);
  const [picking, setPicking] = useState<"date" | "compare" | null>(null);
  const toggle = (which: "date" | "compare" | "export") => (o: boolean) => {
    setPicking(null);
    setOpen(o ? which : null);
  };

  const prev = compareSpan({ id: "previous" }, range)!;
  const lastYear = compareSpan({ id: "lastYear" }, range)!;

  // Copy share link answers to ⌘L while the Export menu is open
  useEffect(() => {
    if (open !== "export") return;
    const onKey = (e: globalThis.KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "l") {
        e.preventDefault();
        setOpen(null);
        onExport("link");
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onExport]);

  const calendar = (which: "date" | "compare") =>
    picking === which ? (
      <CustomRange
        align="left"
        label={which === "date" ? "Custom range" : "Custom comparison period"}
        initial={
          which === "date"
            ? range.id === "custom"
              ? { from: range.from, to: range.to }
              : null
            : compare.id === "custom"
              ? { from: compare.from, to: compare.to }
              : null
        }
        onCancel={() => setPicking(null)}
        onApply={(from, to) => {
          setPicking(null);
          if (which === "date") onRange({ id: "custom", from, to });
          else onCompare({ id: "custom", from, to });
        }}
      />
    ) : null;

  const chevron = <img src={menuIcon("chevron")} alt="" width={14} height={14} className={m.trail} />;
  const cal = <img src={menuIcon("cal")} alt="" width={14} height={14} />;
  const radio = (on: boolean) => <img src={menuIcon(on ? "radio-on" : "radio-off")} alt="" width={14} height={14} />;

  return (
    <div className={s.filters}>
      <ToolbarMenu
        label={rangeLabel(range)}
        icon="calendar-2"
        width={224}
        open={open === "date"}
        onOpenChange={toggle("date")}
        extra={calendar("date")}
      >
        {(close) => (
          <>
            <Section>Date range</Section>
            {PRESETS.map((p) => (
              <Item
                key={p.id}
                role="menuitemradio"
                checked={range.id === p.id}
                title={p.label}
                trail={range.id === p.id && <img src={menuIcon("check")} alt="" width={14} height={14} className={m.trail} />}
                onClick={() => {
                  onRange({ id: p.id });
                  close();
                }}
              />
            ))}
            <Divider />
            <Item
              role="menuitemradio"
              checked={range.id === "custom"}
              lead={cal}
              title="Custom range…"
              trail={chevron}
              onClick={() => {
                setOpen(null);
                setPicking("date");
              }}
            />
          </>
        )}
      </ToolbarMenu>

      <ToolbarMenu
        label="Compare"
        icon="transfer-3"
        width={264}
        open={open === "compare"}
        onOpenChange={toggle("compare")}
        extra={calendar("compare")}
      >
        {(close) => (
          <>
            <Section>Compare to</Section>
            {(
              [
                { id: "none", title: "No comparison" },
                { id: "previous", title: "Previous period", sub: spanText(prev) },
                { id: "lastYear", title: "Same period last year", sub: spanText(lastYear) },
              ] as const
            ).map((c) => (
              <Item
                key={c.id}
                role="menuitemradio"
                checked={compare.id === c.id}
                lead={radio(compare.id === c.id)}
                title={c.title}
                sub={"sub" in c ? c.sub : undefined}
                onClick={() => {
                  onCompare({ id: c.id });
                  close();
                }}
              />
            ))}
            <Divider />
            <Item
              role="menuitemradio"
              checked={compare.id === "custom"}
              lead={cal}
              title="Custom period…"
              sub={compare.id === "custom" ? spanText(compare) : undefined}
              trail={chevron}
              onClick={() => {
                setOpen(null);
                setPicking("compare");
              }}
            />
            <Footer>Deltas on the cards update to match.</Footer>
          </>
        )}
      </ToolbarMenu>

      <ToolbarMenu label="Export" icon="file-export" width={256} open={open === "export"} onOpenChange={toggle("export")}>
        {(close) => {
          const run = (kind: Parameters<Props["onExport"]>[0]) => () => {
            close();
            onExport(kind);
          };
          const glyph = (name: string) => <img src={menuIcon(name)} alt="" width={14} height={14} />;
          return (
            <>
              <Section>Download as</Section>
              <Item lead={glyph("file")} title="CSV" sub="Raw data, opens anywhere" onClick={run("csv")} />
              <Item lead={glyph("grid")} title="Excel" sub=".xlsx with one sheet per widget" onClick={run("excel")} />
              <Item lead={glyph("pdf")} title="PDF report" sub="Charts and tables, print-ready" onClick={run("pdf")} />
              <Divider />
              <Item lead={glyph("link")} title="Copy share link" trail={<kbd className={m.kbd}>⌘L</kbd>} onClick={run("link")} />
              <Item lead={glyph("clock")} title="Schedule export…" trail={chevron} onClick={run("schedule")} />
              <Footer>Uses current filters · {rangeLabel(range)}</Footer>
            </>
          );
        }}
      </ToolbarMenu>
    </div>
  );
}
