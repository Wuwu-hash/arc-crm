"use client";

import type { ReactNode } from "react";
import { useDraft } from "@/components/onboarding/OnboardingDraft";

/** Steps start their fields from the draft, so they mount once the saved draft is back (one frame on a refresh). */
export default function OnboardingLayout({ children }: { children: ReactNode }) {
  const { ready } = useDraft();
  return ready ? children : null;
}
