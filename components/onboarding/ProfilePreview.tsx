"use client";

import { useEffect, type CSSProperties } from "react";
import { preloadTeamRoom } from "@/components/team-room/preload";
import { useDraft } from "./OnboardingDraft";
import { DOT_COLUMNS, DOT_ROWS, FUNNEL_TIERS } from "./PipelinePreview";
import styles from "./ProfilePreview.module.css";

// Figma "Onboarding · 01 About you" › "Preview · Dashboard skeleton": a 950 × 789 dashboard laid into the
// panel at (84, 99) with the sidebar in view. The "You" row at the bottom of the sidebar is the card in
// focus and mirrors the form as it's typed. Coordinates are from the frame.

const box = (left: number, top: number, width: number, height: number): CSSProperties => ({ left, top, width, height });

const NAV_ROWS: [number, number][] = [
  [52.8, 46.2], [75.2, 31.7], [97.7, 50.2], [120.1, 30.4], [142.6, 40.9], [165, 23.8],
  [209.9, 37], [232.3, 40.9], [254.8, 29],
  [298.3, 35.6], [320.8, 42.2],
];
const NAV_LABELS: [number, number][] = [[42.2, 38.3], [199.3, 43.6], [287.8, 33]];
const DEAL_NAME_WIDTHS = [59.4, 70.6, 81.8, 66.7, 77.9, 62.7, 73.9];

function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "";
  return (parts[0][0] + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase();
}

function PersonIcon({ size }: { size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="#6b6b6b" aria-hidden>
      <circle cx="8" cy="5.5" r="2.8" />
      <path d="M2.6 14c.5-2.9 2.7-4.6 5.4-4.6s4.9 1.7 5.4 4.6" />
    </svg>
  );
}

/** Your avatar as the form has it: photo, else initials on a neutral circle, else an empty person. */
function Avatar({ photo, name, size, className }: { photo?: string | null; name: string; size: number; className: string }) {
  const style = { width: size, height: size };
  if (photo) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img key={photo} src={photo} alt="" className={`${className} ${styles.swap}`} style={style} />;
  }
  const ini = initials(name);
  return (
    <span className={className} style={style} data-empty={!ini || undefined}>
      {ini ? (
        <span key={ini} className={styles.swap}>
          {ini}
        </span>
      ) : (
        <PersonIcon size={size * 0.6} />
      )}
    </span>
  );
}

export function ProfilePreview() {
  const { draft } = useDraft();
  // step 02's 3D room loads while they fill this in (a no-op if the splash already started it)
  useEffect(() => preloadTeamRoom(), []);
  const name = draft.name?.trim() ?? "";
  const role = draft.role ?? "";
  const first = name.split(/\s+/)[0];

  return (
    <div className={styles.preview} aria-hidden>
      <div className={styles.skeleton}>
        {/* ---------- sidebar */}
        <div className={styles.sidebar}>
          <div className={styles.workspace}>
            <span className={styles.wsMark}>YC</span>
            <span className={styles.wsName}>Your Company</span>
          </div>

          {NAV_LABELS.map(([y, w]) => (
            <span key={y} className={styles.bar} style={{ ...box(13.2, y, w, 4.6), borderRadius: 2, background: "#1a1a1a" }} />
          ))}
          {NAV_ROWS.map(([y, w], i) => (
            <div key={y} className={styles.navRow} style={{ top: y }} data-active={i === 0 || undefined}>
              <span className={styles.navBar} style={box(6.6, 5.3, 9.2, 9.2)} />
              <span className={styles.navBar} style={box(22.4, 7.3, w, 5.3)} />
            </div>
          ))}

          <div className={styles.pipCard}>
            <span className={styles.pipArt} />
            {first ? (
              <span key={first} className={`${styles.pipHi} ${styles.swap}`}>
                Hi {first} 👋
              </span>
            ) : (
              <span className={styles.barHi} style={{ ...box(7.9, 80.5, 52.8, 5.9), borderRadius: 2.6 }} />
            )}
            <span className={styles.bar} style={{ ...box(7.9, 93.7, 105.6, 4.6), borderRadius: 2.6 }} />
            <span className={styles.bar} style={{ ...box(7.9, 103, 79.2, 4.6), borderRadius: 2.6 }} />
            <span className={styles.bar} style={{ ...box(7.9, 120.1, 113.5, 19.8), borderRadius: 5.3, background: "#1a1a1a" }} />
          </div>

          <span className={styles.sideRule} />
        </div>

        {/* ---------- top bar */}
        <div className={styles.topBar}>
          <span className={styles.bar} style={{ ...box(7.9, 7.9, 158.4, 17.8), borderRadius: 4.6 }} />
          {[694.3, 716.8, 739.2].map((x) => (
            <span key={x} className={styles.dotBtn} style={{ left: x }} />
          ))}
          <Avatar photo={draft.photo} name={name} size={15.8} className={styles.topAvatar} />
        </div>

        {/* ---------- content */}
        <div className={styles.content}>
          <span className={styles.bar} style={{ ...box(9.2, 9.2, 72.6, 18.5), borderRadius: 5.3 }} />
          <span className={styles.bar} style={{ ...box(88.4, 9.2, 63.4, 18.5), borderRadius: 5.3 }} />
          <span className={styles.bar} style={{ ...box(158.4, 9.2, 56.8, 18.5), borderRadius: 5.3 }} />
          <span className={styles.cta} style={box(687.7, 8.6, 88.4, 19.8)} />

          {[9.2, 202.6, 396, 589.4].map((x) => (
            <div key={x} className={styles.card} style={box(x, 37, 186.8, 76.6)}>
              <span className={styles.barHi} style={{ ...box(9.2, 10.6, 59.4, 5.3), borderRadius: 2.6 }} />
              <span className={styles.barHi} style={{ ...box(9.2, 30.4, 50.2, 13.2), borderRadius: 3.3 }} />
              <span className={styles.bar} style={{ ...box(9.2, 62, 26.4, 4), borderRadius: 2 }} />
              <span className={styles.bar} style={{ ...box(137.9, 62, 39.6, 4), borderRadius: 2 }} />
            </div>
          ))}

          <div className={styles.card} style={box(9.2, 121.4, 481.1, 258.7)}>
            <span className={styles.barHi} style={{ ...box(9.2, 10.6, 85.8, 5.9), borderRadius: 2.6 }} />
            <span className={styles.barHi} style={{ ...box(9.2, 31.7, 79.2, 13.2), borderRadius: 3.3 }} />
            <span className={styles.chip} style={box(425.7, 29, 46.2, 15.8)} />
            <div className={styles.dots} style={box(43.6, 71.3, 425, 153.8)}>
              {DOT_COLUMNS.map((lit, c) => (
                <span key={c} className={styles.dotColumn}>
                  {Array.from({ length: DOT_ROWS }, (_, r) => (
                    <span key={r} className={r >= DOT_ROWS - lit ? styles.dotLit : styles.dot} />
                  ))}
                </span>
              ))}
            </div>
            {[73.9, 106.9, 139.9, 172.9, 205.9].map((y) => (
              <span key={y} className={styles.chip} style={{ ...box(13.2, y, 17.2, 4), borderRadius: 2 }} />
            ))}
            {[52.8, 105.6, 158.4, 211.2, 264, 316.8, 369.6, 422.4].map((x) => (
              <span key={x} className={styles.chip} style={{ ...box(x, 237.6, 22.4, 4), borderRadius: 2 }} />
            ))}
          </div>

          <div className={styles.card} style={box(497, 121.4, 279.2, 258.7)}>
            <span className={styles.barHi} style={{ ...box(9.2, 10.6, 63.4, 5.9), borderRadius: 2.6 }} />
            <svg className={styles.funnel} viewBox="0 0 204.181 159.686" fill="#1b1b1b">
              <ellipse cx="101.541" cy="11.2484" rx="100.843" ry="11.2484" />
              {FUNNEL_TIERS.map((d, i) => (
                <path key={i} d={d} />
              ))}
            </svg>
            {[187.4, 207.2, 227].map((y) => (
              <div key={y}>
                <span className={styles.barHi} style={{ ...box(9.2, y, 6.6, 6.6), borderRadius: 2 }} />
                <span className={styles.bar} style={{ ...box(21.1, y + 1.4, 46.2, 4.6), borderRadius: 2 }} />
                <span className={styles.bar} style={{ ...box(234.3, y + 1.4, 35.6, 4.6), borderRadius: 2 }} />
              </div>
            ))}
          </div>

          <div className={styles.card} style={box(9.2, 388.1, 766.9, 343.2)}>
            <span className={styles.barHi} style={{ ...box(9.2, 11.9, 72.6, 5.9), borderRadius: 2.6 }} />
            <span className={styles.chip} style={box(579.5, 6.6, 99, 17.2)} />
            <span className={styles.chip} style={box(685.1, 6.6, 72.6, 17.2)} />
            <div className={styles.tableHead}>
              {[29, 118.8, 231, 330, 422.4, 514.8, 607.2].map((x, i) => (
                <span key={x} className={styles.barHi} style={{ ...box(x, 10.6, i ? 33 : 9.2, 4.6), borderRadius: 2 }} />
              ))}
            </div>
            {DEAL_NAME_WIDTHS.map((w, r) => {
              const y = 59.4 + r * 38.3;
              return (
                <div key={r}>
                  <span className={styles.rule} style={{ top: y }} />
                  <span className={styles.bar} style={{ ...box(29, y + 13.2, 9.2, 9.2), borderRadius: 2 }} />
                  <span className={styles.barHi} style={{ ...box(118.8, y + 15.2, w, 5.3), borderRadius: 2.6 }} />
                  <span className={styles.bar} style={{ ...box(231, y + 15.2, 66, 5.3), borderRadius: 2.6 }} />
                  <span className={styles.bar} style={{ ...box(330, y + 10.6, 48.8, 14.5), borderRadius: 4 }} />
                  <span className={styles.bar} style={{ ...box(422.4, y + 10.6, 55.4, 14.5), borderRadius: 4 }} />
                  <span className={styles.bar} style={{ ...box(514.8, y + 15.2, 46.2, 5.3), borderRadius: 2.6 }} />
                  <span className={styles.barHi} style={{ ...box(607.2, y + 15.2, 39.6, 5.3), borderRadius: 2.6 }} />
                  <span className={styles.bar} style={{ ...box(686.4, y + 15.2, 59.4, 5.3), borderRadius: 2.6 }} />
                </div>
              );
            })}
          </div>
        </div>
      </div>

      <span className={styles.fadeRight} />
      <span className={styles.fadeBottom} />

      {/* the card in focus: you. Sits over the fades so it stays crisp. */}
      <div className={styles.youSlot}>
        <div className={styles.you} title={name || undefined}>
          <Avatar photo={draft.photo} name={name} size={18.5} className={styles.youAvatar} />
          <span className={styles.youText}>
            {name ? (
              <span key={name} className={`${styles.youName} ${styles.swap}`}>
                {name}
              </span>
            ) : (
              <span className={styles.youBar} style={{ width: 54, height: 5 }} />
            )}
            {role ? (
              <span key={role} className={`${styles.youRole} ${styles.swap}`}>
                {role}
              </span>
            ) : name ? (
              <span className={`${styles.youRole} ${styles.youRoleEmpty}`}>Add your role</span>
            ) : (
              <span className={styles.youBar} style={{ width: 40, height: 4 }} />
            )}
          </span>
        </div>
      </div>
    </div>
  );
}
