"use client";

import { useEffect, useState } from "react";
import styles from "./Stepper.module.css";

// The step the last stepper showed. It lives at module level so it survives
// client-side navigation between steps, which is when the stepper should animate.
let lastShown: number | null = null;

/** Pill stepper: done steps are green checks, the current step is a 22px bar, the rest are 6px dots. */
export function Stepper({ current, total }: { current: number; total: number }) {
  // start from where the previous screen left off, then glide to this step
  const [shown, setShown] = useState(() => lastShown ?? current);

  useEffect(() => {
    lastShown = current;
    if (shown === current) return;
    const frame = requestAnimationFrame(() => setShown(current));
    return () => cancelAnimationFrame(frame);
  }, [current, shown]);

  return (
    <div
      className={styles.stepper}
      data-has-done={shown > 1}
      role="progressbar"
      aria-valuemin={1}
      aria-valuemax={total}
      aria-valuenow={current}
      aria-label={`Step ${current} of ${total}`}
    >
      {Array.from({ length: total }, (_, i) => {
        const state = i + 1 < shown ? "done" : i + 1 === shown ? "active" : "todo";
        return (
          <span key={i} className={styles.step} data-state={state}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/onboarding/step-done.svg" alt="" width={14} height={14} className={styles.check} />
          </span>
        );
      })}
    </div>
  );
}
