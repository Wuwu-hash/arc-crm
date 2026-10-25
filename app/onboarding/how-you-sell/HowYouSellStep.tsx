"use client";

import { useEffect, useId, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { OnboardingShell } from "@/components/onboarding/OnboardingShell";
import { PipelinePreview } from "@/components/onboarding/PipelinePreview";
import { Stepper } from "@/components/onboarding/Stepper";
import { PIPELINES, type Pipeline } from "@/components/onboarding/pipelines";
import { useDraft } from "@/components/onboarding/OnboardingDraft";
import f from "@/components/onboarding/form.module.css";
import styles from "./HowYouSellStep.module.css";

export function HowYouSellStep() {
  const router = useRouter();
  const id = useId();
  const { draft, update } = useDraft();
  // nothing picked until they choose (a Back keeps their choice)
  const [pipelineId, setPipelineId] = useState<Pipeline["id"] | null>(draft.pipeline ?? null);
  useEffect(() => update({ pipeline: pipelineId ?? undefined }), [pipelineId, update]);

  // until then the preview shows the bare skeleton, the same as "Start from scratch"
  const pipeline = PIPELINES.find((p) => p.id === (pipelineId ?? "scratch"))!;

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!pipelineId) return;
    // Answers already live in the onboarding draft, so move on straight away; the workspace
    // is created (and invites sent) once, at the end of step 04.
    router.push("/onboarding/invite-team");
  }

  return (
    <OnboardingShell step={3} totalSteps={5} preview={<PipelinePreview pipeline={pipeline} />}>
      <form className={f.form} onSubmit={onSubmit} noValidate>
        <div className={f.heading}>
          <Stepper current={3} total={5} />
          <div className={f.titles}>
            <h1 className={f.title} id={`${id}-title`}>
              How does your team sell?
            </h1>
            <p className={f.subtitle}>Pick a starting pipeline. Rename or reorder stages anytime.</p>
          </div>
        </div>

        <div className={styles.templates} role="radiogroup" aria-labelledby={`${id}-title`}>
          {PIPELINES.map((p) => (
            <label key={p.id} className={styles.template}>
              <input
                type="radio"
                name={`${id}-pipeline`}
                value={p.id}
                checked={pipelineId === p.id}
                onChange={() => setPipelineId(p.id)}
                className="sr-only"
              />
              <span className={styles.text}>
                <span className={styles.name}>{p.name}</span>
                <span className={styles.stages}>{p.stages.length ? p.stages.join(" · ") : "Build your own stages"}</span>
              </span>
              <span className={styles.radio} aria-hidden>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src="/onboarding/radio-on.svg" alt="" width={16} height={16} className={styles.radioOn} />
              </span>
            </label>
          ))}
        </div>

        <div className={f.actions}>
          <button type="button" className={f.back} onClick={() => router.push("/onboarding/your-firm")}>
            Back
          </button>
          <button type="submit" className={f.primary} disabled={!pipelineId}>
            Continue
          </button>
        </div>
      </form>
    </OnboardingShell>
  );
}
