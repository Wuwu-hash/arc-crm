"use client";

import dynamic from "next/dynamic";
import type { TeamRoomProps } from "./TeamRoom";
import styles from "./TeamRoomPanel.module.css";

// The 3D room touches window, so it only ever renders in the browser.
const TeamRoom = dynamic(() => import("./TeamRoom"), { ssr: false });

type Props = Omit<TeamRoomProps, "className" | "style"> & {
  /** small caption under the room, e.g. "Room for 2–4" */
  label?: string;
};

// next/font registers Geist under its own name ("GeistSans"), exposed on <html> as
// --font-geist-sans; the stand draws on a canvas, so it needs that name spelled out.
function appFont() {
  if (typeof document === "undefined") return undefined;
  const family = getComputedStyle(document.documentElement).getPropertyValue("--font-geist-sans").trim();
  return family ? `${family}, system-ui, sans-serif` : undefined;
}

/** The 3D team room filling an onboarding preview panel, on the panel's own #121212. */
export function TeamRoomPanel({ label, ...room }: Props) {
  return (
    <div className={styles.room}>
      <TeamRoom {...room} fontFamily={appFont()} className={styles.canvas} />
      {label && <p className={styles.label}>{label}</p>}
    </div>
  );
}
