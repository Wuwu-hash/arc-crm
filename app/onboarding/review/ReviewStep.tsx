"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { DashboardShell } from "@/components/dashboard/DashboardShell";
import { useDraft } from "@/components/onboarding/OnboardingDraft";
import { PIPELINES } from "@/components/onboarding/pipelines";
import { Toast } from "@/components/ui/Toast";
import f from "@/components/onboarding/form.module.css";
import styles from "./ReviewStep.module.css";

/* eslint-disable @next/next/no-img-element */

const AVATAR_COLORS = ["#7c5cf6", "#22a37a", "#e07a3f", "#3b82f6", "#d6457a", "#cea500"];
const LEAVE_MS = 450;

function initialsFromEmail(email: string) {
  const local = email.split("@")[0];
  const parts = local.split(/[._-]+/).filter(Boolean);
  return (parts.length > 1 ? parts[0][0] + parts[1][0] : local.slice(0, 2)).toUpperCase();
}

function initialsFromName(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "";
  return (parts[0][0] + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase();
}

/** Step 05: the new workspace waits, blurred, behind a recap of everything chosen. */
export function ReviewStep() {
  const router = useRouter();
  const { draft } = useDraft();
  const [leaving, setLeaving] = useState(false);
  const [copied, setCopied] = useState(false);
  const [toastKey, setToastKey] = useState<number | null>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const copiedTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => {
    router.prefetch("/dashboard");
    buttonRef.current?.focus();
    return () => clearTimeout(copiedTimer.current);
  }, [router]);

  const firstName = draft.name?.trim().split(/\s+/)[0];
  const firm = draft.firmName?.trim() || "Your firm";
  const slug = draft.slug || "your-firm";
  const pipeline = PIPELINES.find((p) => p.id === (draft.pipeline ?? "agency")) ?? PIPELINES[1];
  const invites = draft.invites ?? [];

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(`https://arc.so/${slug}`);
      setCopied(true);
      setToastKey(Date.now());
      clearTimeout(copiedTimer.current);
      copiedTimer.current = setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  function enter() {
    if (leaving) return;
    // the card drops away and the dashboard comes into focus, then the real page takes over
    setLeaving(true);
    setTimeout(() => router.replace("/dashboard"), LEAVE_MS);
  }

  return (
    <div className={styles.page} data-leaving={leaving}>
      <div className={styles.dashboard} aria-hidden inert>
        <DashboardShell />
      </div>
      <div className={styles.scrim} aria-hidden />

      <div className={styles.center}>
        <section className={styles.card} role="dialog" aria-modal="true" aria-labelledby="review-title">
          <div className={styles.head}>
            <div className={styles.top}>
              <span className={styles.pip}>
                <img src="/dashboard/pip-welcome-card.svg" alt="" className={styles.pipArt} />
              </span>
              {/* closing the recap is the same as stepping into the dashboard */}
              <button type="button" className={styles.close} onClick={enter} aria-label="Close and continue to my dashboard">
                <img src="/dashboard/close-sm.svg" alt="" width={9.4} height={9.4} />
              </button>
            </div>
            <div className={styles.titles}>
              <h1 id="review-title" className={styles.title}>
                {firstName ? `You're all set, ${firstName}` : "You're all set"}
              </h1>
              <p className={styles.subtitle}>Here&apos;s your new workspace. You can change any of this later in Settings.</p>
            </div>
          </div>

          <dl className={styles.recap}>
            <div className={styles.row}>
              <dt>Firm</dt>
              <dd className={styles.value}>
                {draft.logo ? (
                  <img src={draft.logo} alt="" className={styles.firmLogo} />
                ) : (
                  <span className={styles.firmLogo} data-initials>
                    {initialsFromName(firm)}
                  </span>
                )}
                {firm}
              </dd>
            </div>
            <div className={styles.row}>
              <dt>Workspace link</dt>
              <dd className={styles.value} data-gap="wide">
                <span className={styles.link}>arc.so/{slug}</span>
                <button
                  type="button"
                  className={styles.copy}
                  onClick={copyLink}
                  aria-label={copied ? "Workspace link copied" : "Copy workspace link"}
                >
                  {copied ? (
                    // the Figma copied icon is near-black, so draw its shape in the accent instead
                    <span key="filled" className={`${styles.copyIcon} ${styles.copiedIcon}`} aria-hidden />
                  ) : (
                    <img key="outline" src="/dashboard/copy-2.svg" alt="" width={14} height={14} className={styles.copyIcon} />
                  )}
                </button>
              </dd>
            </div>
            <div className={styles.row}>
              <dt>Pipeline</dt>
              <dd className={styles.value} data-gap="tight">
                {pipeline.name}
                <span className={styles.muted}>
                  · {pipeline.stages.length ? `${pipeline.stages.length} stages` : "stages to set up"}
                </span>
              </dd>
            </div>
            <div className={styles.row}>
              <dt>Team</dt>
              <dd className={styles.value}>
                {invites.length > 0 && (
                  <span className={styles.stack} aria-hidden>
                    {invites.slice(0, 3).map((inv, i) => (
                      <span key={inv.email} className={styles.stackAvatar} style={{ background: AVATAR_COLORS[i % AVATAR_COLORS.length] }}>
                        {initialsFromEmail(inv.email)}
                      </span>
                    ))}
                  </span>
                )}
                {invites.length === 0
                  ? "Just you for now"
                  : `${invites.length} ${invites.length === 1 ? "invite" : "invites"} sent`}
              </dd>
            </div>
          </dl>

          <button ref={buttonRef} type="button" className={f.primary} onClick={enter}>
            Continue to my dashboard
          </button>
          <p className={styles.trial}>Your 14-day free trial starts today. No card needed.</p>
        </section>
      </div>
      <Toast showKey={toastKey}>Workspace link copied</Toast>
    </div>
  );
}
