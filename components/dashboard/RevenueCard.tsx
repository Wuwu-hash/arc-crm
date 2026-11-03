"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import s from "./DashboardShell.module.css";
import x from "./RevenueCard.module.css";
import { RangePicker } from "./RangePicker";
import {
  PER_DOT,
  RANGE_LABEL,
  ROWS,
  buildBuckets,
  changeLabel,
  columnLabel,
  groupingFor,
  headline,
  litDots,
  money,
  short,
  tooltipTitle,
  type Bucket,
  type Grouping,
  type Level,
  type Range,
} from "./revenueData";

/* eslint-disable @next/next/no-img-element */

const LEVELS: { key: Level; label: string; color: string }[] = [
  { key: "a", label: "Low", color: "#60a5fa" },
  { key: "b", label: "Medium", color: "#3b82f6" },
  { key: "c", label: "High", color: "#6366f1" },
  { key: "d", label: "Peak", color: "#8b7bfa" },
];
const COLOR = Object.fromEntries(LEVELS.map((l) => [l.key, l.color])) as Record<Level, string>;
const LEVEL_NAME = Object.fromEntries(LEVELS.map((l) => [l.key, l.label])) as Record<Level, string>;

// Figma "Revenue intensity · date ranges": 12px dots, 15 rows 15.8px apart
const CELL = 12;
const ROW_STEP = 15.8;
const GRID_H = ROWS * CELL + (ROWS - 1) * (ROW_STEP - CELL); // 233.2
const DRAG_STEP = 56; // up to a month of days: 56px apart, each with its own date
const DENSE_STEP = 18; // longer runs of days (90): denser, labelled by month
const MIN_SPREAD = 40; // fewer columns spread across the grid while they're at least this far apart
const EDGE = 22; // room for the first/last date label in a dragged track
const TIP_W = 176;
const TIP_H = 146;
const STORAGE = "arc.revenueRange";

const reduced = () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

function loadRange(): Range {
  try {
    const r = JSON.parse(localStorage.getItem(STORAGE) ?? "null");
    if (r && typeof r.id === "string" && ["7d", "30d", "90d", "12m", "custom"].includes(r.id)) return r;
  } catch {}
  return { id: "90d" }; // default view when sample data loads
}

/** The total counts to its new figure. */
function useCountUp(target: number) {
  const [shown, setShown] = useState(target);
  const from = useRef(target);
  useEffect(() => {
    if (reduced()) return setShown(target);
    const start = performance.now();
    const a = from.current;
    let raf = 0;
    const tick = (t: number) => {
      const k = Math.min(1, (t - start) / 450);
      const v = a + (target - a) * (1 - (1 - k) ** 3);
      setShown(v);
      from.current = v;
      if (k < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target]);
  return shown;
}

type Phase = "ready" | "out" | "loading";

/** Revenue intensity: one column per day / week / month, hover tooltip, legend hover and date ranges. */
export function RevenueCard({ loading: initialLoading }: { loading: boolean }) {
  const [range, setRange] = useState<Range>({ id: "90d" });
  const [phase, setPhase] = useState<Phase>("ready");
  const [fillKey, setFillKey] = useState(0);
  const [legend, setLegend] = useState<Level | null>(null);
  const loading = initialLoading || phase === "loading";

  useEffect(() => setRange(loadRange()), []); // remembered per user

  const grouping = groupingFor(range);
  const buckets = useMemo(() => buildBuckets(range), [range]);
  const head = useMemo(() => headline(range), [range]);
  const total = useCountUp(head.total);

  // old dots fade (150ms) → the new grid lays out grey straight away and pulses while "loading" → columns fill left to right
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const changeRange = useCallback((next: Range) => {
    timers.current.forEach(clearTimeout);
    try {
      localStorage.setItem(STORAGE, JSON.stringify(next));
    } catch {}
    if (reduced()) {
      setRange(next);
      setFillKey((k) => k + 1);
      return;
    }
    setPhase("out");
    timers.current = [
      setTimeout(() => {
        setRange(next);
        setPhase("loading");
      }, 150),
      setTimeout(() => {
        setPhase("ready");
        setFillKey((k) => k + 1);
      }, 150 + 450),
    ];
  }, []);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  return (
    <section className={s.chart}>
      <div className={x.head}>
        <h2 className={s.chartTitle}>
          <img src="/dashboard/chart-bar.svg" alt="" width={13} height={13} />
          Revenue intensity
        </h2>
        {!initialLoading && (
          <div className={x.legend} onPointerLeave={() => setLegend(null)}>
            {LEVELS.map((l) => (
              <button
                key={l.key}
                type="button"
                className={x.legendItem}
                data-dim={legend !== null && legend !== l.key}
                onPointerEnter={() => setLegend(l.key)}
                onFocus={() => setLegend(l.key)}
                onBlur={() => setLegend(null)}
                aria-label={`Show ${l.label} ${grouping}s`}
              >
                <span className={x.swatch} style={{ background: l.color }} />
                {l.label}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className={x.body}>
        <div className={x.top}>
          <div className={x.totals}>
            {loading ? (
              <>
                <span className={x.skel} style={{ width: 140, height: 18 }} />
                <span className={x.skel} style={{ width: 60, height: 10 }} />
              </>
            ) : (
              <>
                <span className={x.total}>{money(total, true)}</span>
                {head.change !== null && (
                  <span className={x.change}>
                    <span data-up={head.change >= 0}>
                      {head.change >= 0 ? "+" : "−"}
                      {Math.abs(head.change * 100).toFixed(1)}%
                    </span>
                    {head.label}
                  </span>
                )}
              </>
            )}
          </div>
          <RangePicker range={range} onChange={changeRange} disabled={initialLoading} />
        </div>

        <Plot
          buckets={buckets}
          grouping={grouping}
          range={range}
          loading={loading}
          fading={phase === "out"}
          fillKey={fillKey}
          legend={legend}
        />

        {!loading && head.total === 0 && (
          <div className={x.noData}>
            <p>No revenue in this period</p>
            <button type="button" onClick={() => changeRange({ id: "30d" })}>
              Back to Last 30 days
            </button>
          </div>
        )}
      </div>
    </section>
  );
}

type PlotProps = {
  buckets: Bucket[];
  grouping: Grouping;
  range: Range;
  loading: boolean;
  fading: boolean;
  fillKey: number;
  legend: Level | null;
};

function Plot({ buckets, grouping, range, loading, fading, fillKey, legend }: PlotProps) {
  const plotRef = useRef<HTMLDivElement>(null);
  const scrollerRef = useRef<HTMLDivElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [scrollLeft, setScrollLeft] = useState(0);
  const [active, setActive] = useState<number | null>(null);
  const [tipShown, setTipShown] = useState(false);
  const [viaKeys, setViaKeys] = useState(false);
  const leaveTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const drag = useRef<{ x: number; left: number; moved: boolean } | null>(null);
  const touchPinned = useRef(false);

  const n = buckets.length;
  const unit = PER_DOT[grouping];

  useLayoutEffect(() => {
    const el = scrollerRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setWidth(el.clientWidth));
    ro.observe(el);
    setWidth(el.clientWidth);
    return () => ro.disconnect();
  }, []);

  // a few columns spread across the grid (7 days, 13 weeks, 12 months); more than fit sit 56px apart and drag
  const spreadStep = n > 1 && width ? (width - CELL) / (n - 1) : 0;
  const dragged = n > 1 && width > 0 && spreadStep < MIN_SPREAD;
  const dense = grouping === "day" && n > 31;
  const step = dragged ? (dense ? DENSE_STEP : DRAG_STEP) : spreadStep;
  const pad = dragged ? EDGE : 0;
  const trackW = dragged ? pad * 2 + (n - 1) * step + CELL : width;
  const colLeft = (i: number) => pad + i * step;

  // opens on the most recent period (right edge)
  useLayoutEffect(() => {
    const el = scrollerRef.current;
    if (!el) return;
    el.scrollLeft = dragged ? el.scrollWidth : 0;
    setScrollLeft(el.scrollLeft);
    setActive(null);
    setTipShown(false);
  }, [range, dragged, width]);

  const yLabels = [0, 1, 2, 3, 4, 5].map((k) => ({ v: short(unit * k * 3), y: GRID_H - k * 3 * ROW_STEP }));

  const indexAt = (clientX: number) => {
    const el = scrollerRef.current;
    if (!el || !n) return null;
    const x0 = clientX - el.getBoundingClientRect().left + el.scrollLeft - pad + (step - CELL) / 2;
    return Math.max(0, Math.min(n - 1, Math.floor(x0 / (step || 1))));
  };

  const show = (i: number | null) => {
    clearTimeout(leaveTimer.current);
    if (i === null) return;
    setActive(i);
    setTipShown(true);
  };
  // 100ms grace when leaving the grid, then the tooltip fades and the columns come back
  const hide = () => {
    clearTimeout(leaveTimer.current);
    leaveTimer.current = setTimeout(() => {
      setTipShown(false);
      setActive(null);
      setViaKeys(false);
    }, 100);
  };
  useEffect(() => () => clearTimeout(leaveTimer.current), []);

  // touch: tap outside hides
  useEffect(() => {
    if (!tipShown) return;
    const onDown = (e: PointerEvent) => {
      if (touchPinned.current && !plotRef.current?.contains(e.target as Node)) {
        touchPinned.current = false;
        hide();
      }
    };
    document.addEventListener("pointerdown", onDown);
    return () => document.removeEventListener("pointerdown", onDown);
  });

  // rubber-band when a drag runs past either end of the range
  const setStretch = (px: number, settle = false) => {
    const t = trackRef.current;
    if (!t) return;
    t.style.transition = settle ? "transform 0.25s cubic-bezier(0.22, 1, 0.36, 1)" : "none";
    t.style.transform = px ? `translateX(${px}px)` : "";
  };

  const b = active !== null ? buckets[active] : null;
  const live = !loading && !fading;

  // tooltip: 12px beside the column, level with its highest lit dot; flips left past the middle
  let tipX = 0;
  let tipY = 0;
  let flip = false;
  if (b && active !== null && scrollerRef.current && plotRef.current) {
    const left = scrollerRef.current.offsetLeft + colLeft(active) - scrollLeft;
    flip = left + CELL / 2 > scrollerRef.current.offsetLeft + scrollerRef.current.clientWidth / 2;
    tipX = flip ? left - 12 - TIP_W : left + CELL + 12;
    tipX = Math.max(0, Math.min(plotRef.current.clientWidth - TIP_W, tipX));
    const { lit } = litDots(b.value, unit);
    tipY = Math.max(-8, Math.min(GRID_H + 24 - TIP_H, GRID_H - Math.max(lit, 1) * ROW_STEP + (ROW_STEP - CELL)));
  }

  return (
    <div ref={plotRef} className={x.plot} data-loading={loading}>
      <div className={x.yAxis} aria-hidden>
        {yLabels.map((l) => (
          <span key={l.v + l.y} style={{ top: l.y }}>
            {l.v}
          </span>
        ))}
      </div>

      <div
        ref={scrollerRef}
        className={x.scroller}
        data-dragged={dragged}
        data-scrolled={dragged && scrollLeft > 2}
        tabIndex={loading ? -1 : 0}
        role="group"
        aria-roledescription="chart"
        aria-label={`Revenue intensity, ${RANGE_LABEL[range.id]}, by ${grouping}. Use the left and right arrow keys to move between ${grouping}s.`}
        onScroll={(e) => setScrollLeft(e.currentTarget.scrollLeft)}
        onFocus={() => {
          if (loading || active !== null) return;
          setViaKeys(true);
          show(n - 1);
        }}
        onBlur={hide}
        onKeyDown={(e) => {
          if (loading) return;
          if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
            e.preventDefault();
            const next = Math.max(0, Math.min(n - 1, (active ?? n - 1) + (e.key === "ArrowLeft" ? -1 : 1)));
            setViaKeys(true);
            show(next);
            const el = scrollerRef.current;
            if (el && dragged) {
              const l = colLeft(next);
              if (l - 24 < el.scrollLeft) el.scrollTo({ left: l - 24, behavior: reduced() ? "auto" : "smooth" });
              else if (l + CELL + 24 > el.scrollLeft + el.clientWidth)
                el.scrollTo({ left: l + CELL + 24 - el.clientWidth, behavior: reduced() ? "auto" : "smooth" });
            }
          } else if (e.key === "Escape") {
            setTipShown(false);
            setActive(null);
          }
        }}
        onPointerDown={(e) => {
          if (loading) return;
          if (e.pointerType === "touch") {
            // tap shows; on a chart that fits, dragging scrubs
            touchPinned.current = true;
            show(indexAt(e.clientX));
            if (!dragged) e.currentTarget.setPointerCapture(e.pointerId);
            return;
          }
          if (dragged && scrollerRef.current) {
            drag.current = { x: e.clientX, left: scrollerRef.current.scrollLeft, moved: false };
            e.currentTarget.setPointerCapture(e.pointerId);
          }
        }}
        onPointerMove={(e) => {
          if (loading) return;
          const el = scrollerRef.current;
          if (drag.current && el) {
            const dx = e.clientX - drag.current.x;
            if (Math.abs(dx) > 4) drag.current.moved = true;
            if (drag.current.moved) {
              const want = drag.current.left - dx;
              const max = el.scrollWidth - el.clientWidth;
              el.scrollLeft = want;
              // past either end: give a little, with resistance
              const over = want < 0 ? -want : want > max ? max - want : 0;
              setStretch(Math.max(-40, Math.min(40, over * 0.3)));
              return;
            }
          }
          if (e.pointerType === "touch" && !touchPinned.current) return;
          setViaKeys(false);
          show(indexAt(e.clientX));
        }}
        onPointerUp={() => {
          if (drag.current?.moved) setStretch(0, true);
          drag.current = null;
        }}
        onPointerCancel={() => {
          setStretch(0, true);
          drag.current = null;
        }}
        onPointerLeave={(e) => {
          if (e.pointerType !== "touch" && !drag.current) hide();
        }}
      >
        <div ref={trackRef} className={x.track} style={{ width: trackW || "100%" }}>
          {b && active !== null && (
            <span className={x.highlight} style={{ transform: `translateX(${colLeft(active) - 4}px)` }} />
          )}
          <div className={x.grid} data-fading={fading} key={fillKey}>
            {buckets.map((bk, i) => {
              const { lit, capped } = litDots(bk.value, unit);
              const dim = (active !== null && active !== i) || (legend !== null && bk.level !== legend && bk.value > 0);
              return (
                <span
                  key={i}
                  className={x.col}
                  style={{
                    left: colLeft(i),
                    ["--c" as string]: bk.level ? COLOR[bk.level] : undefined,
                    ["--d" as string]: `${(i / Math.max(1, n - 1)) * 240}ms`,
                  }}
                  data-dim={live && dim}
                  data-progress={bk.inProgress}
                  data-before={bk.beforeHistory}
                >
                  {capped && live && <img src="/dashboard/sample/capped-marker.svg" alt="" className={x.cap} />}
                  {Array.from({ length: ROWS }, (_, r) => (
                    <span key={r} className={!loading && r >= ROWS - lit ? `${x.cell} ${x.lit}` : x.cell} />
                  ))}
                </span>
              );
            })}
            {loading && <span className={x.sweep} aria-hidden />}
          </div>
          <div className={x.dates} data-small={grouping === "week"} aria-hidden>
            {buckets.map((bk, i) => {
              const last = i === n - 1 && n > 1;
              // dense days: only the first of each month (and Today) gets a tick and label, so nothing overlaps;
              // a month that starts within ~48px of Today (e.g. Nov 1 three days back) gives way to it
              if (dense && !last && (bk.start.getDate() !== 1 || (n - 1 - i) * step < 48)) return null;
              const label = dense && !last ? bk.start.toLocaleDateString("en-US", { month: "short" }) : columnLabel(bk, grouping, range);
              return (
                <span key={i} className={x.tick} style={{ left: colLeft(i) + CELL / 2 }}>
                  <i />
                  {/* the last label ends just past its column (Figma "Today" / "This wk") so it stays on the card */}
                  <b data-last={last} data-month={dense && !last}>{label}</b>
                </span>
              );
            })}
          </div>
        </div>
      </div>

      {b && (
        <div
          className={x.tip}
          data-shown={tipShown && live}
          data-flip={flip}
          style={{ transform: `translate(${tipX}px, ${tipY}px)` }}
          role={viaKeys ? "status" : undefined}
          aria-live={viaKeys ? "polite" : undefined}
        >
          <span className={x.tipPointer} />
          <p className={x.tipDate}>
            {tooltipTitle(b, grouping)}
            {b.inProgress && <span className={x.soFar}> · So far</span>}
          </p>
          {b.value > 0 ? (
            <>
              <p className={x.tipValue}>{money(b.value, true)}</p>
              <span className={x.tipRule} />
              <p className={x.tipRow}>
                <span>Deals closed</span>
                <span className={x.tipNum}>{b.deals}</span>
              </p>
              <p className={x.tipRow}>
                <span>Intensity</span>
                <span className={x.tipLevel}>
                  <span className={x.swatch} style={{ background: b.level ? COLOR[b.level] : "#2a2a2a" }} />
                  {b.level ? LEVEL_NAME[b.level] : "—"}
                </span>
              </p>
              <p className={x.tipRow}>
                <span>{changeLabel(grouping)}</span>
                {b.change === null ? (
                  <span className={x.tipNum}>—</span>
                ) : (
                  <span data-up={b.change >= 0} className={x.tipChange}>
                    {b.change >= 0 ? "+" : "−"}
                    {Math.abs(Math.round(b.change * 100))}%
                  </span>
                )}
              </p>
            </>
          ) : (
            <>
              <p className={x.tipValue}>$0</p>
              <span className={x.tipRule} />
              <p className={x.tipRow}>
                <span>{b.beforeHistory ? "Before you joined" : "No deals closed"}</span>
              </p>
            </>
          )}
        </div>
      )}
    </div>
  );
}
