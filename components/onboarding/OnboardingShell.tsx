import type { ReactNode } from "react";
import Link from "next/link";
import { ArcLogo } from "./ArcLogo";
import { SaveForLater } from "./SaveForLater";
import styles from "./OnboardingShell.module.css";
import corner from "@/components/ui/CornerButton.module.css";

type Props = {
  step: number;
  totalSteps: number;
  /** Right-hand preview. Hidden below 1100px so the form always has room. */
  preview: ReactNode;
  children: ReactNode;
};

/** Split layout shared by every onboarding step: form on the left, preview on the right. */
export function OnboardingShell({ step, totalSteps, preview, children }: Props) {
  return (
    <div className={styles.page}>
      <div className={styles.formSide}>
        <header className={styles.topBar}>
          <ArcLogo />
          <SaveForLater />
        </header>

        <main className={styles.content}>{children}</main>

        <footer className={styles.footer}>
          <button type="button" className={styles.askPip}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/onboarding/pip-head.svg" alt="" width={20} height={16} className={styles.pipHead} />
            Stuck? Ask Pip
          </button>
          <span className={styles.stepCount}>
            Step {step} of {totalSteps}
          </span>
        </footer>
      </div>

      <aside className={styles.previewSide} aria-label="Preview">
        {preview}
      </aside>

      {/* shortcut out of the flow; the dashboard's corner button brings you back */}
      <Link href="/dashboard" className={corner.corner}>
        <svg width="12" height="12" viewBox="0 0 16 16" fill="none" aria-hidden>
          <path
            d="M2.5 7.2 8 2.8l5.5 4.4V13a.5.5 0 0 1-.5.5H9.6V10H6.4v3.5H3a.5.5 0 0 1-.5-.5V7.2Z"
            stroke="currentColor"
            strokeWidth="1.4"
            strokeLinejoin="round"
          />
        </svg>
        Go to dashboard
      </Link>
    </div>
  );
}
