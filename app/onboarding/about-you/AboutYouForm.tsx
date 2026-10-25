"use client";

import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Stepper } from "@/components/onboarding/Stepper";
import { Dropdown } from "@/components/ui/Dropdown";
import { ImagePicker } from "@/components/onboarding/ImagePicker";
import { useDraft } from "@/components/onboarding/OnboardingDraft";
import f from "@/components/onboarding/form.module.css";

export const ROLES = [
  "Founder / CEO",
  "Head of Sales",
  "Sales Manager",
  "Account Executive",
  "Sales Development Rep",
  "RevOps",
  "Customer Success",
  "Marketing",
  "Other",
] as const;

const NAME_MAX = 60;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

type User = {
  name: string;
  email: string;
  emailVerified: boolean;
  role: string;
  photo: string | null;
};

export function AboutYouForm({ user }: { user: User }) {
  const router = useRouter();
  const id = useId();
  const nameRef = useRef<HTMLInputElement>(null);

  const { draft, update } = useDraft();
  const [name, setName] = useState(draft.name ?? user.name);
  const [email, setEmail] = useState(draft.email ?? user.email);
  const [role, setRole] = useState(draft.role ?? user.role);
  const [photo, setPhoto] = useState<string | null>(draft.photo !== undefined ? draft.photo : user.photo);

  // keep the draft current, so Back and later steps see what's been entered
  useEffect(() => update({ name, email, role, photo }), [name, email, role, photo, update]);
  const [touched, setTouched] = useState({ name: false, email: false });

  // Figma shows the name field focused, so the page opens ready to type.
  useEffect(() => {
    const el = nameRef.current;
    if (!el) return;
    el.focus();
    el.setSelectionRange(el.value.length, el.value.length);
  }, []);

  const trimmed = name.trim();
  const emailTrimmed = email.trim();
  const emailValid = user.emailVerified || EMAIL_RE.test(emailTrimmed);
  const nameError = touched.name && !trimmed ? "Add your name so teammates know who you are." : null;
  const emailError =
    touched.email && !emailValid
      ? emailTrimmed.includes("@")
        ? "That email doesn't look complete. Check it and try again."
        : "Add an @ to your email, like name@company.com."
      : null;
  // Continue stays off until every required field is in
  const ready = !!trimmed && emailValid && !!role;

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!ready) return;
    // Answers already live in the onboarding draft, so move on straight away; the workspace
    // is created (and invites sent) once, at the end of step 04.
    router.push("/onboarding/your-firm");
  }

  return (
    <form className={f.form} onSubmit={onSubmit} noValidate>
      <div className={f.heading}>
        <Stepper current={1} total={5} />
        <div className={f.titles}>
          <h1 className={f.title}>First, a bit about you</h1>
          <p className={f.subtitle}>This is how your teammates will see you around Arc.</p>
        </div>
      </div>

      <div className={f.fields}>
        <ImagePicker
          label="Profile photo"
          uploadLabel="Upload photo"
          hint="PNG or JPG, at least 200×200px"
          shape="circle"
          name={trimmed}
          value={photo}
          onChange={setPhoto}
        />

        <div className={f.field}>
          <label htmlFor={`${id}-name`} className={f.label}>
            Full name<span className={f.required} aria-hidden>*</span>
          </label>
          <div className={f.control} data-invalid={!!nameError}>
            <input
              ref={nameRef}
              id={`${id}-name`}
              className={f.input}
              value={name}
              onChange={(e) => setName(e.target.value.slice(0, NAME_MAX))}
              onBlur={() => setTouched((t) => ({ ...t, name: true }))}
              autoComplete="name"
              required
              aria-required
              aria-invalid={!!nameError}
              aria-describedby={nameError ? `${id}-name-error` : undefined}
              maxLength={NAME_MAX}
              placeholder="Your full name"
            />
          </div>
          {nameError && (
            <p id={`${id}-name-error`} className={f.error} role="alert">
              {nameError}
            </p>
          )}
        </div>

        <div className={f.field}>
          <label htmlFor={`${id}-email`} className={f.label}>
            Work email
          </label>
          {user.emailVerified ? (
            <div className={f.control} data-readonly="true">
              <input
                id={`${id}-email`}
                className={f.input}
                value={user.email}
                readOnly
                title={user.email}
                aria-describedby={`${id}-verified`}
              />
              <span id={`${id}-verified`} className={f.badge}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src="/onboarding/check.svg" alt="" width={12} height={12} />
                Verified
              </span>
            </div>
          ) : (
            <div className={f.control} data-invalid={!!emailError}>
              <input
                id={`${id}-email`}
                className={f.input}
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                // checked when they leave the field; once shown, the error updates live as they fix it
                onBlur={() => email && setTouched((t) => ({ ...t, email: true }))}
                autoComplete="email"
                required
                aria-required
                aria-invalid={!!emailError}
                aria-describedby={emailError ? `${id}-email-error` : undefined}
                placeholder="name@company.com"
              />
            </div>
          )}
          {emailError && (
            <p id={`${id}-email-error`} className={f.error} role="alert">
              {emailError}
            </p>
          )}
        </div>

        <div className={f.field}>
          <label htmlFor={`${id}-role`} className={f.label}>
            Your role
          </label>
          <Dropdown
            id={`${id}-role`}
            value={role}
            options={ROLES}
            onChange={setRole}
            placeholder="Pick your role"
            sectionLabel="Your role"
            aria-describedby={`${id}-role-hint`}
          />
          <p id={`${id}-role-hint`} className={f.hint}>
            Pip uses this to tailor suggestions for you.
          </p>
        </div>
      </div>

      <button type="submit" className={f.primary} disabled={!ready}>
        Continue
      </button>
    </form>
  );
}
