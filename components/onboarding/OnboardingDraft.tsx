"use client";

import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import type { Pipeline } from "./pipelines";

export type TeamSize = "Just me" | "2–4" | "5–10" | "11+";
export type InviteRole = "Member" | "Admin";
export type Invite = { email: string; role: InviteRole };

/** Everything entered across the onboarding steps, so later steps (and Back) can use it. */
export type Draft = {
  name?: string;
  email?: string;
  role?: string;
  photo?: string | null;
  firmName?: string;
  slug?: string;
  slugEdited?: boolean;
  logo?: string | null;
  size?: TeamSize;
  pipeline?: Pipeline["id"];
  invites?: Invite[];
};

type Ctx = {
  draft: Draft;
  update: (patch: Partial<Draft>) => void;
  reset: () => void;
  /** the saved draft has been read back; steps wait for this so their fields start from it */
  ready: boolean;
};

const DraftContext = createContext<Ctx | null>(null);
const KEY = "arc.onboarding.draft";
const SIZES: TeamSize[] = ["Just me", "2–4", "5–10", "11+"];

function readSaved(): Draft {
  try {
    const d = JSON.parse(sessionStorage.getItem(KEY) ?? "{}") as Draft;
    // a team size saved under the old chips (2–5, 6–15, 16+) starts over
    if (d.size && !SIZES.includes(d.size)) delete d.size;
    return d;
  } catch {
    return {};
  }
}

function save(d: Draft) {
  try {
    sessionStorage.setItem(KEY, JSON.stringify(d));
  } catch {
    // over the storage quota (big photo or logo): keep the text answers at least
    try {
      sessionStorage.setItem(KEY, JSON.stringify({ ...d, photo: undefined, logo: undefined }));
    } catch {
      /* storage blocked: the draft just won't survive a refresh */
    }
  }
}

// Lives in the root layout, so it survives moving between steps and on into the dashboard. Until there's a
// backend it's also kept in sessionStorage, so Back, a refresh or the browser's own back button keep answers.
export function OnboardingDraftProvider({ children }: { children: ReactNode }) {
  const [draft, setDraft] = useState<Draft>({});
  const [ready, setReady] = useState(false);

  useEffect(() => {
    setDraft(readSaved());
    setReady(true);
  }, []);
  useEffect(() => {
    if (ready) save(draft);
  }, [draft, ready]);

  const update = useCallback((patch: Partial<Draft>) => setDraft((d) => ({ ...d, ...patch })), []);
  const reset = useCallback(() => {
    setDraft({});
    try {
      sessionStorage.removeItem(KEY);
    } catch {
      /* nothing saved */
    }
  }, []);
  return <DraftContext.Provider value={{ draft, update, reset, ready }}>{children}</DraftContext.Provider>;
}

export function useDraft() {
  const ctx = useContext(DraftContext);
  if (!ctx) throw new Error("useDraft must be used inside OnboardingDraftProvider");
  return ctx;
}
