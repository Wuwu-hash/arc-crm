"use client";

import { useRouter } from "next/navigation";
import { useDraft } from "@/components/onboarding/OnboardingDraft";
import styles from "@/components/ui/CornerButton.module.css";

/** Corner shortcut back to the start: clears the draft and plays the splash + onboarding again. */
export function ReplayOnboarding() {
  const router = useRouter();
  const { reset } = useDraft();
  return (
    <button
      type="button"
      className={styles.corner}
      aria-label="Replay onboarding"
      onClick={() => {
        reset();
        router.push("/");
      }}
    >
      <svg width="12" height="12" viewBox="0 0 16 16" fill="none" aria-hidden>
        <path
          d="M2.5 8a5.5 5.5 0 1 0 1.6-3.9M2.5 2.5v3h3"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      <span className={styles.label}>Replay onboarding</span>
    </button>
  );
}
