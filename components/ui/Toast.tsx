"use client";

import { useEffect, useState, type ReactNode } from "react";
import styles from "./Toast.module.css";

type Props = {
  /** bump this (e.g. Date.now()) to show the toast again; null keeps it hidden */
  showKey: number | null;
  children: ReactNode;
  duration?: number;
};

/** A small confirmation that slides up from the bottom, with a green check, then leaves on its own. */
export function Toast({ showKey, children, duration = 2400 }: Props) {
  const [state, setState] = useState<"hidden" | "shown" | "leaving">("hidden");

  useEffect(() => {
    if (showKey == null) return;
    setState("shown");
    const leave = setTimeout(() => setState("leaving"), duration);
    const hide = setTimeout(() => setState("hidden"), duration + 200);
    return () => {
      clearTimeout(leave);
      clearTimeout(hide);
    };
  }, [showKey, duration]);

  return (
    <div className={styles.region} role="status" aria-live="polite">
      {state !== "hidden" && (
        <div key={showKey} className={styles.toast} data-leaving={state === "leaving"}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/onboarding/step-done.svg" alt="" width={14} height={14} />
          {children}
        </div>
      )}
    </div>
  );
}
