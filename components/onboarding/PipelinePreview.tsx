import type { CSSProperties } from "react";
import { stageColor, type Pipeline } from "./pipelines";
import styles from "./PipelinePreview.module.css";

// Figma "Preview · Dashboard skeleton": an 1069 × 887 dashboard laid into the panel at
// (-347, 81), so the panel crops it to the content area with "Pipeline by stage" in view.
// Every coordinate below is from the frame, relative to the skeleton's content area.

// how many squares are lit (from the bottom) in each column of the "Revenue intensity" grid
export const DOT_COLUMNS = [
  5, 7, 7, 3, 4, 3, 4, 7, 9, 12, 11, 10, 10, 5, 4, 4, 4, 6, 10, 7, 5, 9, 5, 5, 8, 14, 12, 6, 9, 4, 4, 7, 11, 8, 5, 3, 5, 7, 9, 7,
  5, 4, 4, 3, 4, 3, 4, 3, 3,
];
export const DOT_ROWS = 16;

// which stage each "Recent deals" row shows, as in the frame: Inquiry, Discovery, Discovery, Proposal, Signed…
const DEAL_STAGES = [0, 1, 1, 2, -1, 2, 1];
const DEAL_NAME_WIDTHS = [66.8, 79.4, 92, 75, 87.6, 70.5, 83.1];

// funnel tiers, top to bottom (Figma "Funnel · skeleton"); the top ellipse takes the first tier's colour
export const FUNNEL_TIERS = [
  "M15.9804 56.0935L2.2552 24.0182C1.33514 21.8681 3.28834 19.5883 5.56336 20.1304C80.6273 38.0156 162.279 27.1006 198.959 19.8223C201.186 19.3804 202.99 21.609 202.117 23.7051L188.677 55.9857C188.374 56.7141 187.781 57.2824 187.038 57.546C122.911 80.2755 41.5583 67.2979 17.4254 57.546C16.7551 57.2751 16.2648 56.7581 15.9804 56.0935Z",
  "M36.6901 100.608L23.8677 70.9021C22.9311 68.7321 24.9274 66.4292 27.2208 67.0002C85.4808 81.505 147.885 73.8264 177.383 66.9443C179.691 66.4059 181.674 68.7449 180.712 70.9107L167.563 100.528C167.284 101.156 166.783 101.663 166.157 101.943C115.535 124.621 56.894 111.689 37.9131 101.944C37.3516 101.655 36.9402 101.187 36.6901 100.608Z",
  "M57.6283 146.254L45.0197 117.268C44.0327 114.999 46.2587 112.617 48.6196 113.358C90.3288 126.45 134.483 119.871 157.056 113.339C159.473 112.64 161.7 115.158 160.61 117.426L145.804 148.217C145.53 148.788 145.062 149.255 144.491 149.528C105.1 168.356 72.4473 157.021 58.5619 147.406C58.1443 147.117 57.8309 146.72 57.6283 146.254Z",
];
const EMPTY_TIER = "#2a2a2a";

const box = (left: number, top: number, width: number, height: number): CSSProperties => ({ left, top, width, height });

export function PipelinePreview({ pipeline }: { pipeline: Pipeline }) {
  const stages: readonly string[] = pipeline.stages;
  const count = stages.length;
  const tierColor = (i: number) => (i < count ? stageColor(i, count) : EMPTY_TIER);
  // legend rows start at 198 and sit 22px apart in the frame; five stages close up a little to fit the card
  const legendTop = 198.2;
  const legendStep = count > 4 ? 18.5 : 22.27;

  return (
    <div className={styles.preview} aria-hidden>
      <div className={styles.skeleton}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/onboarding/preview/top-bar.svg" alt="" className={styles.topBar} />

        <div className={styles.content}>
          <span className={styles.bar} style={{ ...box(10.4, 10.4, 81.6, 20.8), borderRadius: 5.9 }} />
          <span className={styles.bar} style={{ ...box(99.5, 10.4, 71.3, 20.8), borderRadius: 5.9 }} />
          <span className={styles.bar} style={{ ...box(178.1, 10.4, 63.8, 20.8), borderRadius: 5.9 }} />
          <span className={styles.cta} style={box(773.4, 9.6, 99.5, 22.3)} />

          {[10.4, 227.9, 445.4, 662.8].map((x) => (
            <div key={x} className={styles.card} style={box(x, 41.6, 210.1, 86.1)}>
              <span className={styles.barHi} style={{ ...box(9.65, 11.1, 66.8, 5.9), borderRadius: 3 }} />
              <span className={styles.barHi} style={{ ...box(9.65, 33.4, 56.4, 14.8), borderRadius: 3.7 }} />
              <span className={styles.bar} style={{ ...box(9.65, 69, 29.7, 4.5), borderRadius: 2.2 }} />
              <span className={styles.bar} style={{ ...box(154.4, 69, 44.5, 4.5), borderRadius: 2.2 }} />
            </div>
          ))}

          <div className={styles.card} style={box(10.4, 136.6, 541.1, 291)}>
            <span className={styles.barHi} style={{ ...box(10.4, 11.9, 96.5, 6.7), borderRadius: 3 }} />
            <span className={styles.barHi} style={{ ...box(10.4, 35.6, 89.1, 14.8), borderRadius: 3.7 }} />
            <span className={styles.chip} style={box(478.8, 32.7, 52, 17.8)} />
            <div className={styles.dots} style={box(49, 80.2, 478, 173)}>
              {DOT_COLUMNS.map((lit, c) => (
                <span key={c} className={styles.dotColumn}>
                  {Array.from({ length: DOT_ROWS }, (_, r) => (
                    <span key={r} className={r >= DOT_ROWS - lit ? styles.dotLit : styles.dot} />
                  ))}
                </span>
              ))}
            </div>
            {[0, 1, 2, 3, 4].map((i) => (
              <span key={`y${i}`} className={styles.bar} style={{ ...box(14.8, 83.1 + i * 37.1, 19.3, 4.5), borderRadius: 2.2 }} />
            ))}
            {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => (
              <span key={`x${i}`} className={styles.bar} style={{ ...box(59.4 + i * 59.4, 267.2, 25.2, 4.5), borderRadius: 2.2 }} />
            ))}
          </div>

          {/* the one card in focus: your pipeline */}
          <div className={styles.focus} style={box(558.9, 136.6, 313.2, 291)}>
            <p className={styles.focusTitle}>Pipeline by stage</p>
            <svg className={styles.funnel} viewBox="0 0 204.181 159.686" fill="none">
              <ellipse cx="101.541" cy="11.2484" rx="100.843" ry="11.2484" fillOpacity="0.6" style={{ fill: tierColor(0) }} />
              {FUNNEL_TIERS.map((d, i) => (
                <path key={i} d={d} fillOpacity="0.6" style={{ fill: tierColor(i) }} />
              ))}
            </svg>
            {count === 0
              ? [0, 1, 2].map((i) => (
                  <span key={i} className={styles.legendRow} style={{ top: legendTop + i * 22.27 }}>
                    <span className={styles.swatch} style={{ background: EMPTY_TIER }} />
                    <span className={styles.barHi} style={{ position: "static", width: 46 + i * 8, height: 5.2, borderRadius: 2.2 }} />
                  </span>
                ))
              : stages.map((stage, i) => (
                  <span key={`${pipeline.id}-${stage}`} className={styles.legendRow} style={{ top: legendTop + i * legendStep }}>
                    <span className={styles.swatch} style={{ background: stageColor(i, count) }} />
                    <span className={styles.legendText}>{stage}</span>
                    <span className={styles.legendBar} />
                  </span>
                ))}
          </div>

          <div className={styles.card} style={box(10.4, 436.4, 862.5, 385)}>
            <span className={styles.barHi} style={{ ...box(9.65, 12.6, 81.6, 6.7), borderRadius: 3 }} />
            <span className={styles.chip} style={box(651, 6.7, 111.3, 19.3)} />
            <span className={styles.chip} style={box(769.7, 6.7, 81.6, 19.3)} />
            <div className={styles.tableHead}>
              {[32.7, 133.6, 259.8, 371.1, 475, 579, 682.9].map((x, i) => (
                <span key={x} className={styles.barHi} style={{ ...box(x, 11.9, i ? 37.1 : 10.4, 5.2), borderRadius: 2.2 }} />
              ))}
            </div>
            {DEAL_STAGES.map((s, r) => {
              const y = 66.07 + r * 43.05;
              const index = s < 0 ? count - 1 : Math.min(s, count - 2);
              const stage = count ? stages[index] : null;
              const color = count ? stageColor(index, count) : null;
              return (
                <div key={r}>
                  <span className={styles.rule} style={{ top: y }} />
                  <span className={styles.bar} style={{ ...box(31.9, y + 14.8, 10.4, 10.4), borderRadius: 2.2 }} />
                  <span className={styles.barHi} style={{ ...box(132.9, y + 17.1, DEAL_NAME_WIDTHS[r], 5.9), borderRadius: 3 }} />
                  <span className={styles.bar} style={{ ...box(259, y + 17.1, 74.2, 5.9), borderRadius: 3 }} />
                  {stage && color ? (
                    <span
                      key={`${pipeline.id}-${r}`}
                      className={styles.pill}
                      style={{ left: 370.4, top: y + 11.9, color, background: `${color}24` }}
                    >
                      {stage}
                    </span>
                  ) : (
                    <span className={styles.bar} style={{ ...box(370.4, y + 11.9, 44, 16.3), borderRadius: 4.5 }} />
                  )}
                  <span className={styles.bar} style={{ ...box(474.3, y + 11.9, 62.4, 16.3), borderRadius: 4.5 }} />
                  <span className={styles.bar} style={{ ...box(578.2, y + 17.1, 52, 5.9), borderRadius: 3 }} />
                  <span className={styles.barHi} style={{ ...box(682.1, y + 17.1, 44.5, 5.9), borderRadius: 3 }} />
                  <span className={styles.bar} style={{ ...box(771.2, y + 17.1, 66.8, 5.9), borderRadius: 3 }} />
                </div>
              );
            })}
          </div>
        </div>
      </div>

      <span className={styles.fadeTop} />
      <span className={styles.fadeLeft} />
      <span className={styles.fadeRight} />
      <span className={styles.fadeBottom} />
    </div>
  );
}
