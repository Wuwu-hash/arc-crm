"use client";

import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { OnboardingShell } from "@/components/onboarding/OnboardingShell";
import { TeamRoomPanel } from "@/components/team-room/TeamRoomPanel";
import { Stepper } from "@/components/onboarding/Stepper";
import { ImagePicker } from "@/components/onboarding/ImagePicker";
import { useDraft, type TeamSize } from "@/components/onboarding/OnboardingDraft";
import f from "@/components/onboarding/form.module.css";
import styles from "./YourFirmStep.module.css";

const NAME_MAX = 60;
const SLUG_MAX = 40;
const SLUG_MIN = 3;

const SIZES: readonly TeamSize[] = ["Just me", "2–4", "5–10", "11+"];

// Stand-in for the real availability check.
const TAKEN = new Set(["arc", "admin", "api", "app", "help", "support", "www"]);

function toSlug(name: string) {
  return name
    .toLowerCase()
    .replace(/&/g, " ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, SLUG_MAX);
}

type LinkStatus = "idle" | "checking" | "available" | "taken" | "short";

export function YourFirmStep() {
  const router = useRouter();
  const id = useId();
  const nameRef = useRef<HTMLInputElement>(null);

  const { draft, update } = useDraft();
  const [name, setName] = useState(draft.firmName ?? "");
  const [slug, setSlug] = useState(draft.slug ?? "");
  // the link follows the firm name until someone edits it by hand
  const [slugEdited, setSlugEdited] = useState(draft.slugEdited ?? false);
  const [logo, setLogo] = useState<string | null>(draft.logo ?? null);
  const [size, setSize] = useState<TeamSize>(draft.size ?? "Just me");
  const [status, setStatus] = useState<LinkStatus>("idle");
  const [touched, setTouched] = useState({ name: false, slug: false });

  useEffect(() => {
    nameRef.current?.focus();
  }, []);

  // keep the draft current, so Back and later steps see what's been entered
  useEffect(
    () => update({ firmName: name, slug, slugEdited, logo, size }),
    [name, slug, slugEdited, logo, size, update],
  );

  useEffect(() => {
    if (!slug) return setStatus("idle");
    if (slug.length < SLUG_MIN) return setStatus("short");
    setStatus("checking");
    const t = setTimeout(() => setStatus(TAKEN.has(slug) ? "taken" : "available"), 400);
    return () => clearTimeout(t);
  }, [slug]);

  const trimmed = name.trim();

  function onName(value: string) {
    const next = value.slice(0, NAME_MAX);
    setName(next);
    if (!slugEdited) setSlug(toSlug(next));
  }

  function onSlug(value: string) {
    setSlugEdited(true);
    setSlug(toSlug(value));
  }

  const nameError = touched.name && !trimmed ? "Add your firm's name so your team knows they're in the right place." : null;
  const slugError =
    touched.slug && !slug
      ? "Pick a link for your workspace."
      : status === "short"
        ? `Use at least ${SLUG_MIN} letters or numbers.`
        : status === "taken"
          ? `arc.so/${slug} is taken. Try another.`
          : null;

  // Continue stays off until every required field is in and the link is confirmed free
  const ready = !!trimmed && status === "available";

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!ready) return;
    // Answers already live in the onboarding draft, so move on straight away; the workspace
    // is created (and invites sent) once, at the end of step 04.
    router.push("/onboarding/how-you-sell");
  }

  // chips map to the room's tiers in order: Just me 0 · 2–4 1 · 5–10 2 · 11+ 3
  const tier = SIZES.indexOf(size);

  return (
    <OnboardingShell
      step={2}
      totalSteps={5}
      preview={<TeamRoomPanel firmName={name} logo={logo} tier={tier} seated={1} label={`Room for ${size}`} />}
    >
      <form className={f.form} onSubmit={onSubmit} noValidate>
        <div className={f.heading}>
          <Stepper current={2} total={5} />
          <div className={f.titles}>
            <h1 className={f.title}>Now, your firm</h1>
            <p className={f.subtitle}>This is the home your whole team will work from. You can change any of it later.</p>
          </div>
        </div>

        <div className={f.fields}>
          <ImagePicker
            label="Firm logo"
            uploadLabel="Upload logo"
            hint="No logo? We'll use your initials."
            shape="square"
            name={trimmed}
            value={logo}
            onChange={setLogo}
          />

          <div className={f.field}>
            <label htmlFor={`${id}-name`} className={f.label}>
              Firm name<span className={f.required} aria-hidden>*</span>
            </label>
            <div className={f.control} data-invalid={!!nameError}>
              <input
                ref={nameRef}
                id={`${id}-name`}
                className={f.input}
                value={name}
                onChange={(e) => onName(e.target.value)}
                onBlur={() => setTouched((t) => ({ ...t, name: true }))}
                autoComplete="organization"
                required
                aria-required
                aria-invalid={!!nameError}
                aria-describedby={nameError ? `${id}-name-error` : undefined}
                maxLength={NAME_MAX}
                placeholder="Your firm's name"
              />
            </div>
            {nameError && (
              <p id={`${id}-name-error`} className={f.error} role="alert">
                {nameError}
              </p>
            )}
          </div>

          <div className={f.field}>
            <label htmlFor={`${id}-slug`} className={f.label}>
              Workspace link<span className={f.required} aria-hidden>*</span>
            </label>
            <div className={`${f.control} ${styles.linkControl}`} data-invalid={!!slugError}>
              <span className={styles.prefix} aria-hidden>
                arc.so/
              </span>
              <input
                id={`${id}-slug`}
                className={f.input}
                value={slug}
                onChange={(e) => onSlug(e.target.value)}
                onBlur={() => setTouched((t) => ({ ...t, slug: true }))}
                autoComplete="off"
                autoCapitalize="none"
                spellCheck={false}
                required
                aria-required
                aria-invalid={!!slugError}
                aria-describedby={`${id}-slug-status`}
                maxLength={SLUG_MAX}
                placeholder="your-firm"
              />
            </div>
            <div id={`${id}-slug-status`} aria-live="polite">
              {slugError ? (
                <p className={f.error}>{slugError}</p>
              ) : status === "checking" ? (
                <p className={styles.status} data-state="checking">
                  <span className={styles.dot} aria-hidden />
                  Checking arc.so/{slug}…
                </p>
              ) : status === "available" ? (
                <p className={styles.status} data-state="available">
                  <span className={styles.dot} aria-hidden />
                  arc.so/{slug} is available
                </p>
              ) : null}
            </div>
          </div>

          <div className={f.field}>
            <span id={`${id}-size`} className={f.label}>
              Team size
            </span>
            <div className={styles.sizes} role="radiogroup" aria-labelledby={`${id}-size`} aria-describedby={`${id}-size-hint`}>
              {SIZES.map((s) => (
                <label key={s} className={styles.size}>
                  <input
                    type="radio"
                    name={`${id}-size`}
                    value={s}
                    checked={size === s}
                    onChange={() => setSize(s)}
                    className="sr-only"
                  />
                  {s}
                </label>
              ))}
            </div>
            <p id={`${id}-size-hint`} className={f.hint}>
              Pick a size and watch the room change. You can grow it anytime.
            </p>
          </div>
        </div>

        <div className={f.actions}>
          <button type="button" className={f.back} onClick={() => router.push("/onboarding/about-you")}>
            Back
          </button>
          <button type="submit" className={f.primary} disabled={!ready}>
            Continue
          </button>
        </div>
      </form>
    </OnboardingShell>
  );
}
