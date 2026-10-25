/* Revenue intensity: sample history plus the rules from the Figma annotations
   ("Revenue intensity · how one day is drawn" and "Date range dropdown · what the chart does"). */

export type Level = "a" | "b" | "c" | "d"; // Low · Medium · High · Peak
export type Grouping = "day" | "week" | "month";
export type RangeId = "7d" | "30d" | "90d" | "12m" | "custom";
export type Range = { id: RangeId; from?: string; to?: string }; // custom: ISO yyyy-mm-dd

export const RANGE_LABEL: Record<RangeId, string> = {
  "7d": "Last 7 days",
  "30d": "Last 30 days",
  "90d": "Last 90 days",
  "12m": "Last 12 months",
  custom: "Custom range",
};

export type Bucket = {
  start: Date;
  end: Date; // inclusive
  value: number;
  deals: number;
  /** compared with the same bucket one step back (last week's same day / previous week / previous month) */
  change: number | null;
  inProgress: boolean;
  beforeHistory: boolean;
  level: Level | null;
};

const DAY = 86400000;
const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const key = (d: Date) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;

export const TODAY = startOfDay(new Date());
const HISTORY_DAYS = 800; // over two years, so "vs previous 12 months" has a full year to compare with
export const HISTORY_START = addDays(TODAY, -(HISTORY_DAYS - 1));

/** ~14 months of daily revenue, from a fixed seed so the sample looks the same every visit. */
const DAILY: Map<string, { value: number; deals: number }> = (() => {
  let seed = 707;
  const rand = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
  const map = new Map<string, { value: number; deals: number }>();
  for (let i = 0; i < HISTORY_DAYS; i++) {
    const d = addDays(HISTORY_START, i);
    const weekend = d.getDay() === 0 || d.getDay() === 6;
    const trend = 0.75 + (i / HISTORY_DAYS) * 0.5; // the business grows over the year
    const quiet = rand() < (weekend ? 0.35 : 0.06);
    let value = 0;
    if (!quiet) {
      const base = (weekend ? 5200 : 16500) * trend;
      const spike = rand() < 0.08 ? 1.8 + rand() * 0.9 : 1;
      value = Math.round(base * (0.35 + rand() * 1.15) * spike * 100) / 100;
    }
    const deals = value ? Math.max(1, Math.round(value / (5200 + rand() * 4000))) : 0;
    map.set(key(d), { value, deals });
  }
  return map;
})();

function sumDays(from: Date, to: Date) {
  let value = 0;
  let deals = 0;
  for (let d = startOfDay(from); d <= to; d = addDays(d, 1)) {
    const v = DAILY.get(key(d));
    if (v) {
      value += v.value;
      deals += v.deals;
    }
  }
  return { value, deals };
}

const startOfWeek = (d: Date) => addDays(d, -((d.getDay() + 6) % 7)); // weeks start Monday
const startOfMonth = (d: Date) => new Date(d.getFullYear(), d.getMonth(), 1);
const endOfMonth = (d: Date) => new Date(d.getFullYear(), d.getMonth() + 1, 0);

/** The days a range covers. */
export function rangeSpan(range: Range): { from: Date; to: Date } {
  switch (range.id) {
    case "7d":
      return { from: addDays(TODAY, -6), to: TODAY };
    case "30d":
      return { from: addDays(TODAY, -29), to: TODAY };
    case "90d":
      return { from: addDays(TODAY, -89), to: TODAY };
    case "12m":
      return { from: startOfMonth(new Date(TODAY.getFullYear(), TODAY.getMonth() - 11, 1)), to: TODAY };
    case "custom": {
      const from = range.from ? startOfDay(new Date(range.from + "T00:00")) : addDays(TODAY, -29);
      const to = range.to ? startOfDay(new Date(range.to + "T00:00")) : TODAY;
      return from <= to ? { from, to } : { from: to, to: from };
    }
  }
}

/** 7 / 30 / 90 days → by day, 12 months → by month, custom by length. */
export function groupingFor(range: Range): Grouping {
  if (range.id === "7d" || range.id === "30d" || range.id === "90d") return "day";
  if (range.id === "12m") return "month";
  const { from, to } = rangeSpan(range);
  const days = Math.round((to.getTime() - from.getTime()) / DAY) + 1;
  return days <= 31 ? "day" : days <= 120 ? "week" : "month";
}

export function buildBuckets(range: Range): Bucket[] {
  const { from, to } = rangeSpan(range);
  const grouping = groupingFor(range);
  const buckets: Bucket[] = [];
  let cursor = grouping === "week" ? startOfWeek(from) : grouping === "month" ? startOfMonth(from) : from;
  while (cursor <= to) {
    const start = cursor;
    const end = grouping === "day" ? start : grouping === "week" ? addDays(start, 6) : endOfMonth(start);
    const clippedStart = start < from ? from : start;
    const clippedEnd = end > to ? to : end;
    const { value, deals } = sumDays(clippedStart, clippedEnd);
    const prevStart = grouping === "day" ? addDays(start, -7) : grouping === "week" ? addDays(start, -7) : new Date(start.getFullYear(), start.getMonth() - 1, 1);
    const prevEnd = grouping === "day" ? prevStart : grouping === "week" ? addDays(prevStart, 6) : endOfMonth(prevStart);
    const prev = sumDays(prevStart, prevEnd).value;
    buckets.push({
      start: clippedStart,
      end: clippedEnd,
      value,
      deals,
      change: prev > 0 ? (value - prev) / prev : null,
      inProgress: end >= TODAY && start <= TODAY,
      beforeHistory: clippedEnd < HISTORY_START,
      level: null,
    });
    cursor = grouping === "day" ? addDays(start, 1) : grouping === "week" ? addDays(start, 7) : new Date(start.getFullYear(), start.getMonth() + 1, 1);
  }
  // colour is per column, ranked within the range: top 15% Peak · next 25% High · next 30% Medium · bottom 30% Low
  const ranked = buckets.filter((b) => b.value > 0).sort((a, b) => b.value - a.value);
  ranked.forEach((b, i) => {
    const p = (i + 0.5) / ranked.length;
    b.level = p <= 0.15 ? "d" : p <= 0.4 ? "c" : p <= 0.7 ? "b" : "a";
  });
  return buckets;
}

/** Headline total and its change vs the previous period of the same length. */
export function headline(range: Range) {
  const { from, to } = rangeSpan(range);
  const days = Math.round((to.getTime() - from.getTime()) / DAY) + 1;
  const total = sumDays(from, to).value;
  const prev = range.id === "12m"
    ? sumDays(new Date(from.getFullYear() - 1, from.getMonth(), 1), addDays(from, -1)).value
    : sumDays(addDays(from, -days), addDays(from, -1)).value;
  const label =
    range.id === "7d" ? "vs previous 7 days"
    : range.id === "30d" ? "vs previous 30 days"
    : range.id === "90d" ? "vs previous 90 days"
    : range.id === "12m" ? "vs previous 12 months"
    : `vs previous ${days} days`;
  return { total, change: prev > 0 ? (total - prev) / prev : null, label };
}

export const ROWS = 15;

/** Fixed $ per dot for each grouping, so switching ranges never makes a day look bigger than it is. */
export const PER_DOT: Record<Grouping, number> = { day: 2000, week: 10000, month: 40000 };

/** Lit dots for a value: rounded up, so any revenue shows at least one dot; capped at the stack height. */
export function litDots(value: number, unit: number) {
  if (value <= 0) return { lit: 0, capped: false };
  const lit = Math.ceil(value / unit);
  return { lit: Math.min(ROWS, lit), capped: lit > ROWS };
}

export const money = (v: number, cents = false) =>
  v.toLocaleString("en-US", { style: "currency", currency: "USD", minimumFractionDigits: cents ? 2 : 0, maximumFractionDigits: cents ? 2 : 0 });

/** Axis money: $9K, $1.2M… */
export function short(v: number) {
  if (v === 0) return "$0";
  if (v >= 1e6) return `$${+(v / 1e6).toFixed(v % 1e6 ? 1 : 0)}M`;
  if (v >= 1e3) return `$${+(v / 1e3).toFixed(v % 1e3 ? 1 : 0)}K`;
  return `$${Math.round(v)}`;
}

const fmt = (d: Date, o: Intl.DateTimeFormatOptions) => d.toLocaleDateString("en-US", o);

export function columnLabel(b: Bucket, g: Grouping, range: Range) {
  if (g === "month") return fmt(b.start, { month: "short" });
  if (g === "week") return b.inProgress ? "This wk" : fmt(b.start, { month: "short", day: "numeric" });
  if (b.inProgress) return "Today";
  return range.id === "7d" ? `${fmt(b.start, { weekday: "short" })} ${b.start.getDate()}` : fmt(b.start, { month: "short", day: "numeric" });
}

/** Footer text for the custom picker: "40 days · shown by week". */
export function spanSummary(from: Date, to: Date) {
  const days = Math.round((to.getTime() - from.getTime()) / DAY) + 1;
  const g: Grouping = days <= 31 ? "day" : days <= 120 ? "week" : "month";
  return `${days} ${days === 1 ? "day" : "days"} · shown by ${g}`;
}

export const MAX_RANGE_DAYS = 731; // two years

export function tooltipTitle(b: Bucket, g: Grouping) {
  if (g === "month") return fmt(b.start, { month: "long", year: "numeric" });
  if (g === "week") {
    const sameMonth = b.start.getMonth() === b.end.getMonth();
    return `Week of ${fmt(b.start, { month: "short", day: "numeric" })} – ${sameMonth ? b.end.getDate() : fmt(b.end, { month: "short", day: "numeric" })}`;
  }
  return fmt(b.start, { weekday: "short", month: "short", day: "numeric" });
}

export const changeLabel = (g: Grouping) => (g === "day" ? "vs last week" : g === "week" ? "vs previous week" : "vs previous month");
