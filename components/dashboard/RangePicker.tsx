"use client";

import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import x from "./RangePicker.module.css";
import { MAX_RANGE_DAYS, RANGE_LABEL, TODAY, spanSummary, type Range, type RangeId } from "./revenueData";

/* eslint-disable @next/next/no-img-element */

const PRESETS: { id: RangeId; hint: string }[] = [
  { id: "7d", hint: "By day" },
  { id: "30d", hint: "By day" },
  { id: "90d", hint: "By day" },
  { id: "12m", hint: "By month" },
];

const DAY = 86400000;
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const fromIso = (s: string) => new Date(s + "T00:00");
const sameDay = (a: Date, b: Date) => a.getTime() === b.getTime();
const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const addMonths = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth() + n, 1);
const short = (d: Date) => d.toLocaleDateString("en-US", { month: "short", day: "numeric" });

/** "Sep 1 – Oct 10" (pill), "Sep 1 – Oct 10, 2026" (footer) */
function rangeText(a: Date, b: Date, withYear: boolean) {
  if (!withYear) return `${short(a)} – ${short(b)}`;
  return a.getFullYear() === b.getFullYear()
    ? `${short(a)} – ${short(b)}, ${b.getFullYear()}`
    : `${short(a)}, ${a.getFullYear()} – ${short(b)}, ${b.getFullYear()}`;
}

export function pillLabel(range: Range) {
  if (range.id === "custom" && range.from && range.to) return rangeText(fromIso(range.from), fromIso(range.to), false);
  return RANGE_LABEL[range.id];
}

type Props = { range: Range; onChange: (r: Range) => void; disabled?: boolean };

/** The date-range pill, its menu (Figma "Menu · Date range") and the custom range picker. */
export function RangePicker({ range, onChange, disabled }: Props) {
  const [view, setView] = useState<"closed" | "menu" | "custom">("closed");
  const [active, setActive] = useState(0);
  const pillRef = useRef<HTMLButtonElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const itemRefs = useRef<(HTMLButtonElement | null)[]>([]);

  const items = [...PRESETS.map((p) => p.id), "custom" as const];

  const close = (refocus = true) => {
    setView("closed");
    if (refocus) pillRef.current?.focus();
  };

  useEffect(() => {
    if (view === "closed") return;
    const onDown = (e: PointerEvent) => !rootRef.current?.contains(e.target as Node) && setView("closed");
    document.addEventListener("pointerdown", onDown);
    return () => document.removeEventListener("pointerdown", onDown);
  }, [view]);

  useEffect(() => {
    if (view === "menu") itemRefs.current[active]?.focus();
  }, [view, active]);

  const openMenu = () => {
    setActive(Math.max(0, items.indexOf(range.id)));
    setView("menu");
  };

  const pick = (id: RangeId) => {
    if (id === "custom") return setView("custom"); // opens the picker instead of closing
    close();
    if (range.id !== id) onChange({ id });
  };

  const onMenuKey = (e: KeyboardEvent) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((i) => Math.min(items.length - 1, i + 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((i) => Math.max(0, i - 1));
    } else if (e.key === "Escape") {
      e.preventDefault();
      close();
    } else if (e.key === "Tab") {
      setView("closed");
    }
  };

  return (
    <div ref={rootRef} className={x.root}>
      <button
        ref={pillRef}
        type="button"
        className={x.pill}
        data-pressed={view !== "closed"}
        aria-haspopup="menu"
        aria-expanded={view !== "closed"}
        disabled={disabled}
        onClick={() => (view === "closed" ? openMenu() : close(false))}
        onKeyDown={(e) => {
          if ((e.key === "ArrowDown" || e.key === "Enter" || e.key === " ") && view === "closed") {
            e.preventDefault();
            openMenu();
          }
        }}
      >
        {/* calendar glyph, drawn as in Figma: an outlined box with a header line */}
        <span className={x.cal} aria-hidden />
        {pillLabel(range)}
        <img src="/dashboard/range/chevron-down.svg" alt="" className={x.chev} />
      </button>

      {view === "menu" && (
        <div className={x.menu} role="menu" aria-label="Date range" onKeyDown={onMenuKey}>
          {PRESETS.map((p, i) => (
            <button
              key={p.id}
              ref={(el) => void (itemRefs.current[i] = el)}
              type="button"
              role="menuitemradio"
              aria-checked={range.id === p.id}
              tabIndex={active === i ? 0 : -1}
              className={x.option}
              onPointerEnter={() => setActive(i)}
              onClick={() => pick(p.id)}
            >
              <span className={x.check}>{range.id === p.id && <img src="/dashboard/range/check.svg" alt="" width={14} height={14} />}</span>
              <span className={x.optionLabel}>{RANGE_LABEL[p.id]}</span>
              <span className={x.hint}>{p.hint}</span>
            </button>
          ))}
          <span className={x.rule} />
          <button
            ref={(el) => void (itemRefs.current[4] = el)}
            type="button"
            role="menuitem"
            tabIndex={active === 4 ? 0 : -1}
            className={x.option}
            aria-checked={range.id === "custom"}
            onPointerEnter={() => setActive(4)}
            onClick={() => pick("custom")}
          >
            <span className={x.check}>{range.id === "custom" && <img src="/dashboard/range/check.svg" alt="" width={14} height={14} />}</span>
            <span className={x.optionLabel}>Custom range…</span>
            <span className={x.hint}>Pick dates</span>
          </button>
        </div>
      )}

      {view === "custom" && (
        <CustomRange
          initial={range.id === "custom" && range.from && range.to ? { from: fromIso(range.from), to: fromIso(range.to) } : null}
          onCancel={() => close()}
          onApply={(from, to) => {
            close();
            onChange({ id: "custom", from: iso(from), to: iso(to) });
          }}
        />
      )}
    </div>
  );
}

const WEEKDAYS = ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"];

/** Two-month range calendar (Figma "Custom range picker"). Also used by the overview toolbar's menus. */
export function CustomRange({
  initial,
  onCancel,
  onApply,
  align = "right",
  label = "Custom range",
}: {
  initial: { from: Date; to: Date } | null;
  onCancel: () => void;
  onApply: (from: Date, to: Date) => void;
  /** which edge of the trigger the calendar lines up with */
  align?: "left" | "right";
  label?: string;
}) {
  const [start, setStart] = useState<Date | null>(initial?.from ?? null);
  const [end, setEnd] = useState<Date | null>(initial?.to ?? null);
  const [hover, setHover] = useState<Date | null>(null);
  // the right-hand month: the end of the current selection, else this month
  const [right, setRight] = useState(() => new Date((initial?.to ?? TODAY).getFullYear(), (initial?.to ?? TODAY).getMonth(), 1));
  const [focus, setFocus] = useState<Date>(initial?.to ?? TODAY);
  const gridRef = useRef<HTMLDivElement>(null);

  const left = addMonths(right, -1);
  const choosingEnd = !!start && !end;
  const earliest = useMemo(() => (choosingEnd && start ? addDays(start, -(MAX_RANGE_DAYS - 1)) : null), [choosingEnd, start]);
  const latestFromStart = choosingEnd && start ? addDays(start, MAX_RANGE_DAYS - 1) : null;

  const disabledDay = (d: Date) =>
    d > TODAY || (earliest !== null && d < earliest) || (latestFromStart !== null && d > latestFromStart);

  // the band: the picked range, or a preview while choosing the end
  const bandEnd = end ?? (choosingEnd ? hover : null);
  const [lo, hi] = start && bandEnd ? (start <= bandEnd ? [start, bandEnd] : [bandEnd, start]) : [start, start];

  const pickDay = (d: Date) => {
    if (disabledDay(d)) return;
    if (!start || end) {
      setStart(d);
      setEnd(null);
    } else if (d < start) {
      setEnd(start);
      setStart(d);
    } else {
      setEnd(d);
    }
    setFocus(d);
  };

  useEffect(() => {
    gridRef.current?.querySelector<HTMLButtonElement>(`[data-iso="${iso(focus)}"]`)?.focus();
  }, [focus, right]);

  const moveFocus = (d: Date) => {
    setFocus(d);
    if (d < left) setRight(addMonths(right, -1));
    else if (d >= addMonths(right, 1)) setRight(addMonths(right, 1));
    if (choosingEnd) setHover(d);
  };

  const onKey = (e: KeyboardEvent) => {
    const map: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };
    if (e.key in map) {
      e.preventDefault();
      moveFocus(addDays(focus, map[e.key]));
    } else if (e.key === "PageUp" || e.key === "PageDown") {
      e.preventDefault();
      const d = new Date(focus.getFullYear(), focus.getMonth() + (e.key === "PageUp" ? -1 : 1), focus.getDate());
      setRight(addMonths(right, e.key === "PageUp" ? -1 : 1));
      setFocus(d);
    } else if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      pickDay(focus);
    } else if (e.key === "Escape") {
      e.preventDefault();
      onCancel();
    }
  };

  const ready = !!start && !!end;
  const footer = start && end ? rangeText(start, end, true) : start ? `${short(start)} – pick an end date` : "Pick a start date";
  const summary = start && end ? spanSummary(start, end) : choosingEnd && hover && start ? spanSummary(lo!, hi!) : "Up to 31 days by day, up to 120 by week";

  return (
    <div className={x.picker} data-align={align} role="dialog" aria-label={label} onKeyDown={onKey}>
      <div className={x.pickerHead}>
        <p>Custom range</p>
        <div className={x.nav}>
          <button type="button" aria-label="Previous month" onClick={() => setRight(addMonths(right, -1))}>
            <img src="/dashboard/range/prev.svg" alt="" width={26} height={26} />
          </button>
          <button
            type="button"
            aria-label="Next month"
            disabled={right.getFullYear() === TODAY.getFullYear() && right.getMonth() === TODAY.getMonth()}
            onClick={() => setRight(addMonths(right, 1))}
          >
            <img src="/dashboard/range/next.svg" alt="" width={26} height={26} />
          </button>
        </div>
      </div>

      <div ref={gridRef} className={x.months} onPointerLeave={() => setHover(null)}>
        {[left, right].map((month) => {
          const first = new Date(month.getFullYear(), month.getMonth(), 1);
          const lead = (first.getDay() + 6) % 7;
          const count = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
          return (
            <div key={iso(month)} className={x.month}>
              <p className={x.monthTitle}>{month.toLocaleDateString("en-US", { month: "long", year: "numeric" })}</p>
              <div className={x.weekdays}>
                {WEEKDAYS.map((w) => (
                  <span key={w}>{w}</span>
                ))}
              </div>
              <div className={x.days} role="grid">
                {Array.from({ length: lead }, (_, i) => (
                  <span key={`l${i}`} />
                ))}
                {Array.from({ length: count }, (_, i) => {
                  const d = new Date(month.getFullYear(), month.getMonth(), i + 1);
                  const col = (lead + i) % 7;
                  const inBand = !!lo && !!hi && d >= lo && d <= hi;
                  const edge = (!!lo && sameDay(d, lo)) || (!!hi && sameDay(d, hi)) || (!!start && !end && sameDay(d, start));
                  const bandLeft = inBand && (sameDay(d, lo!) || col === 0 || i === 0);
                  const bandRight = inBand && (sameDay(d, hi!) || col === 6 || i === count - 1);
                  return (
                    <button
                      key={i}
                      type="button"
                      data-iso={iso(d)}
                      tabIndex={sameDay(d, focus) ? 0 : -1}
                      className={x.day}
                      data-band={inBand && !(sameDay(lo!, hi!))}
                      data-band-l={bandLeft}
                      data-band-r={bandRight}
                      data-edge={edge}
                      data-today={sameDay(d, TODAY)}
                      disabled={disabledDay(d)}
                      aria-pressed={edge}
                      aria-label={d.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", year: "numeric" })}
                      onPointerEnter={() => choosingEnd && setHover(d)}
                      onClick={() => pickDay(d)}
                    >
                      <span>{i + 1}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>

      <span className={x.pickerRule} />
      <div className={x.pickerFoot}>
        <div className={x.footText}>
          <p>{footer}</p>
          <p>{summary}</p>
        </div>
        <div className={x.footActions}>
          <button type="button" className={x.cancel} onClick={onCancel}>
            Cancel
          </button>
          <button type="button" className={x.apply} disabled={!ready} onClick={() => start && end && onApply(start, end)}>
            Apply
          </button>
        </div>
      </div>
    </div>
  );
}
