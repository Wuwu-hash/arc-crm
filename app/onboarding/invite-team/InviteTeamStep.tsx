"use client";

import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { OnboardingShell } from "@/components/onboarding/OnboardingShell";
import { Stepper } from "@/components/onboarding/Stepper";
import { TeamRoomPanel } from "@/components/team-room/TeamRoomPanel";
import { Dropdown } from "@/components/ui/Dropdown";
import { useDraft, type Invite, type InviteRole, type TeamSize } from "@/components/onboarding/OnboardingDraft";
import f from "@/components/onboarding/form.module.css";
import styles from "./InviteTeamStep.module.css";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const ROLES: readonly InviteRole[] = ["Member", "Admin"];
const AVATAR_COLORS = ["#7c5cf6", "#22a37a", "#e07a3f", "#3b82f6", "#d6457a", "#cea500"];

// room tiers from step 02 and how many chairs each has; the room grows if invites outnumber the chairs
const SIZES: readonly TeamSize[] = ["Just me", "2–4", "5–10", "11+"];
const SEATS = [1, 4, 10, 16];
// the most people each step 02 team size allows, you included
// most people a team can hold, you included: 2–4 → up to 3 invites, 5–10 → up to 9, 11+ → no cap
const TEAM_MAX: Record<TeamSize, number> = { "Just me": 1, "2–4": 4, "5–10": 10, "11+": Infinity };

/** "amara.okafor@…" → "AO", "kola@…" → "KO" */
function initialsFromEmail(email: string) {
  const local = email.split("@")[0];
  const parts = local.split(/[._-]+/).filter(Boolean);
  const letters = parts.length > 1 ? parts[0][0] + parts[1][0] : local.slice(0, 2);
  return letters.toUpperCase();
}

function initialsFromName(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "You";
  return (parts[0][0] + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase();
}

export function InviteTeamStep() {
  const router = useRouter();
  const id = useId();
  const { draft, update } = useDraft();

  const [invites, setInvites] = useState<Invite[]>(draft.invites ?? []);
  const [input, setInput] = useState("");
  const [inviteRole, setInviteRole] = useState<InviteRole>("Member");
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  // the invite row whose role menu is open, so it can sit above the rows after it
  const [openRow, setOpenRow] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const copiedTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => update({ invites }), [invites, update]);
  useEffect(() => () => clearTimeout(copiedTimer.current), []);

  const ownEmail = draft.email?.trim().toLowerCase();
  const size: TeamSize = draft.size ?? "Just me";
  const teamMax = TEAM_MAX[size];
  const seatsLeft = teamMax - 1 - invites.length;
  const full = seatsLeft <= 0;
  const slug = draft.slug || "your-firm";

  function addInvites(e?: FormEvent) {
    e?.preventDefault();
    // paste a few at once: commas, semicolons, spaces or new lines all split
    const entries = input.split(/[\s,;]+/).map((s) => s.trim().toLowerCase()).filter(Boolean);
    if (!entries.length) return;

    const bad = entries.filter((x) => !EMAIL_RE.test(x));
    const taken = new Set(invites.map((i) => i.email));
    const fresh = entries.filter((x) => EMAIL_RE.test(x) && !taken.has(x) && x !== ownEmail);
    const unique = [...new Set(fresh)];
    // only as many as the team size from step 02 has room for; the rest stay in the box
    const added = unique.slice(0, Math.max(0, seatsLeft));
    const overflow = unique.slice(added.length);

    if (added.length) setInvites((list) => [...list, ...added.map((email) => ({ email, role: inviteRole }))]);
    // keep anything that didn't work in the box so it can be fixed
    setInput([...overflow, ...bad].join(", "));
    setError(
      overflow.length
        ? `Your ${size} team is full: ${teamMax} people, including you. Remove someone or change your team size.`
        : bad.length === 1
          ? `"${bad[0]}" doesn't look like an email.`
          : bad.length > 1
            ? `${bad.length} of those don't look like emails.`
            : !unique.length
              ? "Already invited."
              : null,
    );
  }

  function setRole(email: string, role: InviteRole) {
    setInvites((list) => list.map((i) => (i.email === email ? { ...i, role } : i)));
  }

  function remove(email: string) {
    setInvites((list) => list.filter((i) => i.email !== email));
  }

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(`https://arc.so/${slug}/join`);
      setCopied(true);
      clearTimeout(copiedTimer.current);
      copiedTimer.current = setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  function finish() {
    if (submitting) return;
    setSubmitting(true);
    // The one real wait in onboarding: create the workspace and send the invites.
    // TODO: replace the delay with the actual request.
    setTimeout(() => router.push("/onboarding/review"), 450);
  }

  // seat everyone invited; grow the room past the step 02 size if they don't fit
  const headcount = 1 + invites.length;
  const chosenTier = Math.max(0, SIZES.indexOf(draft.size ?? "Just me"));
  const neededTier = SEATS.findIndex((n) => n >= headcount);
  const tier = Math.max(chosenTier, neededTier === -1 ? SEATS.length - 1 : neededTier);

  const you = draft.photo ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={draft.photo} alt="" className={styles.stackAvatar} />
  ) : (
    <span className={styles.stackAvatar} data-you>
      {initialsFromName(draft.name ?? "")}
    </span>
  );

  return (
    <OnboardingShell
      step={4}
      totalSteps={5}
      preview={
        <>
          <div className={styles.room}>
            <TeamRoomPanel firmName={draft.firmName ?? ""} logo={draft.logo ?? null} tier={tier} seated={headcount} />
          </div>
          <div className={styles.seats}>
            <div className={styles.stack} aria-hidden>
              {you}
              {invites.slice(0, 4).map((inv, i) => (
                <span key={inv.email} className={styles.stackAvatar} style={{ background: AVATAR_COLORS[i % AVATAR_COLORS.length] }}>
                  {initialsFromEmail(inv.email)}
                </span>
              ))}
              {invites.length > 4 && <span className={styles.stackAvatar} data-more>+{invites.length - 4}</span>}
            </div>
            <div className={styles.seatsText}>
              <p className={styles.seatsTitle}>
                {invites.length ? `${headcount} people at the table` : "Just you at the table"}
              </p>
              <p className={styles.seatsHint}>Seats fill as teammates accept their invite.</p>
            </div>
            {invites.length > 0 && (
              <span className={styles.pending}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src="/onboarding/dot-pending.svg" alt="" width={6} height={6} />
                {invites.length} pending
              </span>
            )}
          </div>
        </>
      }
    >
      <div className={f.form}>
        <div className={f.heading}>
          <Stepper current={4} total={5} />
          <div className={f.titles}>
            <h1 className={f.title}>Bring your team in</h1>
            <p className={f.subtitle}>Arc works best together. Invite people now, or anytime later.</p>
          </div>
        </div>

        <div className={styles.fields}>
          <form className={f.field} onSubmit={addInvites} noValidate>
            <label htmlFor={`${id}-email`} className={f.label}>
              Invite by email
            </label>
            <div className={styles.inviteRow}>
              <div className={`${f.control} ${styles.emailControl}`} data-invalid={!!error}>
                <input
                  id={`${id}-email`}
                  className={f.input}
                  type="text"
                  inputMode="email"
                  value={input}
                  onChange={(e) => {
                    setInput(e.target.value);
                    if (error) setError(null);
                  }}
                  autoComplete="off"
                  spellCheck={false}
                  placeholder={full ? (size === "Just me" ? "Your team is set to just you" : "Your team is full") : "name@company.com"}
                  disabled={full && !input}
                  aria-invalid={!!error}
                  aria-describedby={`${id}-email-hint`}
                />
                <span className={styles.roleSlot}>
                  <Dropdown
                    id={`${id}-role`}
                    value={inviteRole}
                    options={ROLES}
                    onChange={(r) => setInviteRole(r as InviteRole)}
                    placeholder="Member"
                    sectionLabel="Invite as"
                    variant="inline"
                    align="right"
                    aria-label={`Invite as ${inviteRole}`}
                  />
                </span>
              </div>
              <button type="submit" className={styles.inviteButton} disabled={!input.trim() || full}>
                Invite
              </button>
            </div>
            <p id={`${id}-email-hint`} className={error ? f.error : f.hint} role={error ? "alert" : undefined}>
              {error ??
                (full ? (
                  <>
                    {size === "Just me"
                      ? "You picked Just me for your team size. "
                      : `That's everyone your ${size} team has room for. `}
                    <button type="button" className={styles.inlineLink} onClick={() => router.push("/onboarding/your-firm")}>
                      Change team size
                    </button>
                  </>
                ) : Number.isFinite(teamMax) ? (
                  `Tip: paste a few emails at once, separated by commas. ${seatsLeft} of ${teamMax - 1} ${teamMax - 1 === 1 ? "seat" : "seats"} left.`
                ) : (
                  "Tip: paste a few emails at once, separated by commas."
                ))}
            </p>
          </form>

          <div className={styles.invited}>
            {invites.length > 0 && (
              <>
                <p className={f.label}>Invited · {invites.length}</p>
                <ul className={styles.list}>
                  {invites.map((inv, i) => (
                    <li key={inv.email} className={styles.invitee} data-menu-open={openRow === inv.email}>
                      <span className={styles.avatar} style={{ background: AVATAR_COLORS[i % AVATAR_COLORS.length] }} aria-hidden>
                        {initialsFromEmail(inv.email)}
                      </span>
                      <span className={styles.who}>
                        <span className={styles.email} title={inv.email}>
                          {inv.email}
                        </span>
                        <span className={styles.sent}>
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src="/onboarding/dot-pending.svg" alt="" width={6} height={6} />
                          Invite sent
                        </span>
                      </span>
                      <Dropdown
                        id={`${id}-role-${i}`}
                        value={inv.role}
                        options={ROLES}
                        onChange={(r) => setRole(inv.email, r as InviteRole)}
                        placeholder="Member"
                        sectionLabel="Role"
                        variant="chip"
                        align="right"
                        onOpenChange={(open) => setOpenRow((cur) => (open ? inv.email : cur === inv.email ? null : cur))}
                        aria-label={`Role for ${inv.email}: ${inv.role}`}
                      />
                      <button
                        type="button"
                        className={styles.remove}
                        onClick={() => remove(inv.email)}
                        aria-label={`Remove ${inv.email}`}
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src="/onboarding/close.svg" alt="" width={9.4} height={9.4} />
                      </button>
                    </li>
                  ))}
                </ul>
              </>
            )}
            <p className={styles.linkRow}>
              <button type="button" className={styles.copy} onClick={copyLink}>
                {copied ? "Link copied" : "Copy invite link"}
              </button>
              <span className={styles.linkNote}>· anyone with it joins as Member</span>
              <span className="sr-only" aria-live="polite">
                {copied ? "Invite link copied" : ""}
              </span>
            </p>
          </div>
        </div>

        <div className={styles.footerActions}>
          <div className={f.actions}>
            <button type="button" className={f.back} onClick={() => router.push("/onboarding/how-you-sell")}>
              Back
            </button>
            <button
              type="button"
              className={f.primary}
              onClick={finish}
              aria-busy={submitting}
              disabled={!invites.length || submitting}
            >
              {submitting && <span className={f.spinner} aria-hidden />}
              {submitting ? "Setting up your workspace" : "Continue"}
            </button>
          </div>
          <button type="button" className={styles.skip} onClick={finish}>
            Skip for now
          </button>
        </div>
      </div>
    </OnboardingShell>
  );
}
