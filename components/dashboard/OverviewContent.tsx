"use client";

import type { ReactNode } from "react";
import s from "./DashboardShell.module.css";
import x from "./Overview.module.css";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { RevenueCard } from "./RevenueCard";
import { ToolbarMenus, compareNote, rangeLabel, spanOf, type Compare, type DateRange } from "./ToolbarMenus";
import { Toast } from "@/components/ui/Toast";
import { FUNNEL, SAMPLE_KPIS } from "./sampleData";
import { DEALS } from "./crmData";
import { RecentDeals } from "./RecentDeals";

/* eslint-disable @next/next/no-img-element */

export type OverviewMode = "empty" | "loading" | "sample";

const icon = (name: string) => `/dashboard/${name}.svg`;
const sampleIcon = (name: string) => `/dashboard/sample/${name}.svg`;

const KPIS = [
  {
    title: "Pipeline Value",
    icon: "currency-dollar",
    empty: "$0",
    info: "The total value of every open deal that hasn’t been won or lost yet.",
    note: "Sum of deal values across all open stages.",
    change: "vs last month",
  },
  {
    title: "Active Leads",
    icon: "dot-circle",
    empty: "0",
    info: "Leads someone on your team has touched recently: an email, call, note or stage change.",
    note: "Leads with no activity for 30 days drop out of this count.",
    change: "this month",
  },
  {
    title: "Open Deals",
    icon: "open-door",
    empty: "0",
    info: "Deals still in progress, from Qualified through to Negotiation.",
    note: "Won and lost deals aren’t counted here.",
    change: "vs last month",
  },
  {
    title: "Won",
    icon: "check-circle-dash",
    empty: "$0",
    info: "Total value of deals marked as Won.",
    note: "Counted on the day the deal was closed, not when it was created.",
    change: "this quarter",
  },
];

/** ⓘ next to each number: hover, focus or (on touch) tap for a short explainer (Figma "KPI cards · info tooltips").
 *  The card floats over the page in screen coordinates, so it's never clipped, and stays 8px inside the screen. */
function InfoTip({ k }: { k: (typeof KPIS)[number] }) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ left: number; top: number; arrow: number; below: boolean } | null>(null);
  const btnRef = useRef<HTMLButtonElement>(null);
  const tipRef = useRef<HTMLSpanElement>(null);
  const touch = useRef(false);
  const id = `info-${k.title.replace(/\s+/g, "-").toLowerCase()}`;

  // above the ⓘ with its right edge 14px past it (as in Figma), clamped to the screen; below if no room above
  useLayoutEffect(() => {
    const b = btnRef.current?.getBoundingClientRect();
    const t = tipRef.current;
    if (!open || !b || !t) return setPos(null);
    const { width: w, height: h } = t.getBoundingClientRect();
    const mid = b.left + b.width / 2;
    const left = Math.max(8, Math.min(window.innerWidth - 8 - w, b.right + 14 - w));
    const above = b.top - 12 - h;
    const below = above < 8;
    setPos({ left, top: below ? b.bottom + 12 : above, arrow: mid - left, below });
  }, [open]);

  // a tap elsewhere, a scroll or a resize closes it
  useEffect(() => {
    if (!open) return;
    const close = () => setOpen(false);
    const onDown = (e: PointerEvent) => {
      if (!btnRef.current?.contains(e.target as Node)) close();
    };
    window.addEventListener("scroll", close, true);
    window.addEventListener("resize", close);
    document.addEventListener("pointerdown", onDown);
    return () => {
      window.removeEventListener("scroll", close, true);
      window.removeEventListener("resize", close);
      document.removeEventListener("pointerdown", onDown);
    };
  }, [open]);

  return (
    <span
      className={x.infoWrap}
      onPointerEnter={(e) => e.pointerType !== "touch" && setOpen(true)}
      onPointerLeave={(e) => e.pointerType !== "touch" && setOpen(false)}
    >
      <button
        ref={btnRef}
        type="button"
        className={x.infoButton}
        aria-label={`About ${k.title}`}
        aria-describedby={open ? id : undefined}
        aria-expanded={open}
        onPointerDown={(e) => {
          touch.current = e.pointerType === "touch";
          if (touch.current) setOpen((o) => !o);
        }}
        onFocus={() => !touch.current && setOpen(true)}
        onBlur={() => !touch.current && setOpen(false)}
        onKeyDown={(e) => e.key === "Escape" && setOpen(false)}
      >
        <img src={icon("information")} alt="" width={14} height={14} />
      </button>
      {open &&
        createPortal(
          <span
            ref={tipRef}
            id={id}
            role="tooltip"
            className={x.info}
            data-below={pos?.below || undefined}
            style={pos ? { left: pos.left, top: pos.top, ["--arrow" as string]: `${pos.arrow}px` } : { visibility: "hidden" }}
          >
            <span className={x.infoTitle}>{k.title}</span>
            <span className={x.infoText}>{k.info}</span>
            <span className={x.infoNote}>{k.note}</span>
            <span className={x.infoRule} />
            <span className={x.infoFoot}>
              <span>Change shown</span>
              <span>{k.change}</span>
            </span>
            <span className={x.infoPointer} />
          </span>,
          document.body,
        )}
    </span>
  );
}


/** A grey placeholder bar with a light sweeping across it while sample data loads. */
function Skel({ w, h, r = 4, style }: { w: number | string; h: number; r?: number; style?: React.CSSProperties }) {
  return <span className={x.skel} style={{ width: w, height: h, borderRadius: r, ...style }} aria-hidden />;
}

type Props = {
  mode: OverviewMode;
  onExplore: () => void;
  onClear: () => void;
  onCreateLead: () => void;
  onSearchAll: (q: string) => void;
};

/** Overview body: empty workspace, a short skeleton while sample data loads, then the sample workspace. */
export function OverviewContent({ mode, onExplore, onClear, onCreateLead, onSearchAll }: Props) {
  const loading = mode === "loading";
  const sample = mode === "sample";
  const filled = loading || sample;

  // toolbar: date range + comparison (Figma defaults: last 30 days vs the previous period)
  const [range, setRange] = useState<DateRange>({ id: "30d" });
  const [compare, setCompare] = useState<Compare>({ id: "previous" });
  const deltaNote = compareNote(compare, range);
  const [toast, setToast] = useState<{ key: number; text: string } | null>(null);
  const say = (text: string) => setToast({ key: Date.now(), text });

  function exportAs(kind: "csv" | "excel" | "pdf" | "link" | "schedule") {
    const label = rangeLabel(range);
    // local yyyy-mm-dd (toISOString would shift to UTC and can land on the day before)
    const day = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    if (kind === "csv") {
      const { from, to } = spanOf(range);
      const inRange = DEALS.filter((d) => d.lastActivity >= from && d.lastActivity <= to);
      const rows = [
        ["Lead", "Company", "Status", "Progress", "Source", "Value", "Next step", "Last activity"],
        ...(sample ? inRange : []).map((d) => [d.lead, d.company, d.status, `${d.progress}%`, d.source, d.value, d.next, day(d.lastActivity)]),
      ];
      const csv = rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(",")).join("\n");
      const a = document.createElement("a");
      a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
      a.download = `arc-overview_${day(from)}_${day(to)}.csv`;
      a.click();
      URL.revokeObjectURL(a.href);
      say(sample ? `Exported ${inRange.length} deals · ${label}` : `Exported CSV · ${label}`);
    } else if (kind === "pdf") {
      window.print();
    } else if (kind === "link") {
      const url = new URL(window.location.href);
      url.searchParams.set("range", range.id === "custom" ? `${day(range.from)}~${day(range.to)}` : range.id);
      url.searchParams.set("compare", compare.id);
      navigator.clipboard?.writeText(url.toString()).then(
        () => say("Share link copied"),
        () => say("Couldn't copy the link"),
      );
    } else if (kind === "excel") {
      say("Excel export is coming soon");
    } else {
      say("Scheduled exports are coming soon");
    }
  }

  return (
    <main className={s.content} aria-busy={loading}>
      {sample ? (
        <div className={`${x.banner} ${x.bannerViewing}`} key="viewing">
          <img src={icon("pip-head-nav")} alt="" className={x.bannerPip} />
          <div className={x.bannerCopy}>
            <p className={x.bannerTitle}>
              You&apos;re viewing sample data
              <span className={x.samplePill}>Sample data</span>
            </p>
            <p className={x.bannerText}>
              Every number here is an example, so you can see how Arc looks with a busy pipeline.
            </p>
          </div>
          <button type="button" className={x.clearButton} onClick={onClear}>
            Clear sample data
          </button>
        </div>
      ) : (
        <div className={x.banner} key="explore">
          <img src={icon("pip-head-nav")} alt="" className={x.bannerPip} />
          <div className={x.bannerCopy}>
            <p className={x.bannerTitle}>See Arc with a full pipeline</p>
            <p className={x.bannerText}>
              Load sample leads, deals and revenue to explore every chart. You can clear it anytime.
            </p>
          </div>
          <button type="button" className={x.exploreButton} onClick={onExplore} disabled={loading} aria-busy={loading}>
            {loading && <span className={x.spinner} aria-hidden />}
            {loading ? "Loading sample data" : "Explore with sample data"}
          </button>
        </div>
      )}

      <div className={s.toolbar}>
        <ToolbarMenus range={range} onRange={setRange} compare={compare} onCompare={setCompare} onExport={exportAs} />
        <button type="button" className={s.primary} onClick={onCreateLead}>
          <img src={icon("add")} alt="" width={12} height={12} />
          Create new lead
        </button>
      </div>

      {/* stat cards */}
      <div className={s.kpis}>
        {KPIS.map((k, i) => {
          const data = SAMPLE_KPIS[k.title];
          return (
            <section key={k.title} className={s.kpi}>
              <div className={s.cardHead}>
                <h2 className={s.kpiTitle}>
                  <img src={icon(k.icon)} alt="" width={13} height={13} />
                  {k.title}
                </h2>
                <img src={icon("more-2")} alt="" width={14} height={14} />
              </div>
              <div className={s.kpiBody}>
                <div className={s.kpiValueRow}>
                  {loading ? (
                    <Skel w={64} h={22} />
                  ) : (
                    <span className={sample ? `${s.kpiValue} ${x.live}` : s.kpiValue} style={{ animationDelay: `${i * 50}ms` }}>
                      {sample ? data.value : k.empty}
                    </span>
                  )}
                  <InfoTip k={k} />
                </div>
                <div className={s.kpiFoot}>
                  {loading ? (
                    <>
                      <Skel w={32} h={8} />
                      <Skel w={54} h={8} />
                    </>
                  ) : sample && deltaNote ? (
                    <>
                      <span className={data.trend.up ? x.up : x.down}>{data.trend.value}</span>
                      <span>{deltaNote}</span>
                    </>
                  ) : sample ? (
                    <>
                      <span className={s.kpiDash}>—</span>
                      <span>No comparison</span>
                    </>
                  ) : (
                    <>
                      <span className={s.kpiDash}>—</span>
                      <span>No data yet</span>
                    </>
                  )}
                </div>
              </div>
            </section>
          );
        })}
      </div>

      {/* charts */}
      <div className={s.charts}>
        {filled ? (
          <RevenueCard loading={loading} />
        ) : (
          <section className={s.chart}>
            <h2 className={s.chartTitle}>
              <img src={icon("chart-bar")} alt="" width={13} height={13} />
              Revenue intensity
            </h2>
            <div className={s.chartBody}>
              <Empty
                tile={<img src={icon("icon-tile-revenue")} alt="" width={44} height={44} />}
                title="No revenue yet"
                copy="Close your first deal and your daily revenue will light up here."
              />
            </div>
          </section>
        )}
        <section className={`${s.chart} ${s.chartNarrow}`}>
          <h2 className={s.chartTitle}>
            <img src={icon("filter-3")} alt="" width={13} height={13} />
            Pipeline by stage
          </h2>
          <div className={filled ? x.funnelBody : s.chartBody}>
            {filled ? <Funnel loading={loading} /> : (
              <Empty
                tile={<img src={icon("icon-tile-pipeline")} alt="" width={44} height={44} />}
                title="Your pipeline is empty"
                copy="Add leads and move them through stages to see your mix."
              />
            )}
          </div>
        </section>
      </div>

      {/* recent deals */}
      <RecentDeals mode={mode} dashboardRange={range} onCreateLead={onCreateLead} onSearchAll={onSearchAll} />
      <Toast showKey={toast?.key ?? null}>{toast?.text}</Toast>
    </main>
  );
}

// tiers top to bottom, placed as in Figma (wrapper 299 x 234)
const TIERS = [
  { src: "funnel-1", left: 0, top: 27.46, w: 299, h: 75.32, inset: "1.98% 0.9% 0 0.99%" },
  { src: "funnel-2", left: 31.54, top: 95.93, w: 236.6, h: 71.82, inset: "2.76% 1.33% 0 1.29%" },
  { src: "funnel-3", left: 62.09, top: 162.91, w: 177.45, h: 70.93, inset: "4.07% 2.22% 0 1.96%" },
];

function Funnel({ loading }: { loading: boolean }) {
  return (
    <>
      <div className={x.funnel} data-loading={loading}>
        <img src={sampleIcon("funnel-top")} alt="" className={x.funnelTop} />
        {TIERS.map((t, i) => (
          <div key={t.src} className={x.tier} style={{ left: t.left, top: t.top, width: t.w, height: t.h, animationDelay: `${i * 70}ms` }}>
            <img src={sampleIcon(t.src)} alt="" style={{ position: "absolute", inset: t.inset, width: "auto", height: "auto", maxWidth: "none" }} />
            {!loading && <span className={x.tierLabel}>{FUNNEL[i].short}</span>}
          </div>
        ))}
      </div>
      <div className={x.funnelLegend}>
        {FUNNEL.map((f, i) => (
          <div key={f.label} className={x.funnelBlock}>
            {i > 0 && <hr className={s.rule} />}
            <div className={x.funnelRow}>
              {loading ? (
                <>
                  <Skel w={90} h={10} />
                  <Skel w={56} h={10} />
                </>
              ) : (
                <>
                  <span className={x.funnelName}>
                    <span className={x.funnelSwatch} style={{ background: f.color }} />
                    {f.label}
                  </span>
                  <span className={x.funnelValue}>{f.value}</span>
                </>
              )}
            </div>
          </div>
        ))}
      </div>
    </>
  );
}



function Empty({ tile, title, copy }: { tile: ReactNode; title: string; copy: string }) {
  return (
    <div className={s.empty}>
      {tile}
      <div className={s.emptyText}>
        <p className={s.emptyTitle}>{title}</p>
        <p className={s.emptyCopy}>{copy}</p>
      </div>
    </div>
  );
}
