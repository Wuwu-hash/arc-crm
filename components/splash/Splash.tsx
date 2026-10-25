"use client";

import { useEffect, useState } from "react";
import { preloadTeamRoom } from "@/components/team-room/preload";
import { useRouter } from "next/navigation";
import { ArcLogo } from "@/components/onboarding/ArcLogo";
import { GradientGlow } from "./GradientGlow";
import styles from "./Splash.module.css";

const NEXT_ROUTE = "/onboarding/about-you"; // returning users go to the dashboard once it exists
const MIN_HOLD_MS = 1800;
const SLOW_LOAD_MS = 3000;
const EXIT_MS = 300;

/** Opening screen at "/": holds while the app gets ready, then fades into onboarding. */
export function Splash() {
  const router = useRouter();
  const [slow, setSlow] = useState(false);
  const [leaving, setLeaving] = useState(false);

  // the 3D room on step 02 is the heaviest thing in onboarding: start fetching it now
  useEffect(() => preloadTeamRoom(), []);

  useEffect(() => {
    router.prefetch(NEXT_ROUTE);

    let cancelled = false;
    let exitTimer: ReturnType<typeof setTimeout>;
    const slowTimer = setTimeout(() => setSlow(true), SLOW_LOAD_MS);
    const minHold = new Promise((resolve) => setTimeout(resolve, MIN_HOLD_MS));

    // Hold until fonts are in and the splash has had its moment, then fade out.
    Promise.all([minHold, document.fonts.ready]).then(() => {
      if (cancelled) return;
      clearTimeout(slowTimer);
      setLeaving(true);
      exitTimer = setTimeout(() => router.replace(NEXT_ROUTE), EXIT_MS);
    });

    return () => {
      cancelled = true;
      clearTimeout(slowTimer);
      clearTimeout(exitTimer);
    };
  }, [router]);

  return (
    <main className={leaving ? `${styles.splash} ${styles.leaving}` : styles.splash}>
      <GradientGlow />
      <div className={styles.fade} aria-hidden />
      <div className={styles.lockup}>
        <h1 className="sr-only">Arc</h1>
        <ArcLogo size="lg" enter />
        {slow && (
          <p className={styles.status} role="status">
            Getting your workspace ready…
          </p>
        )}
      </div>
    </main>
  );
}
