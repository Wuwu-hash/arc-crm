/* Pip, scripted (Figma "Section 20 · Pip"). There's no model yet, so each question becomes a run built from
   the mock CRM: a plan, steps that tick through, sources it reads, sometimes a question back to you, then a
   streamed answer. The run pauses, fails and stops exactly as the frames do. */

import { DEALS as CRM_DEALS, RECORDS } from "../crmData";
import { LEADS, money } from "../leadsData";
import { match } from "../search";

export type StepStatus = "queued" | "running" | "done" | "paused" | "failed" | "stopped";
export type Chip = { icon: "crm" | "file"; label: string };
export type Source = { kind: "mail" | "call"; title: string; meta: string; verdict: "Relevant" | "Skipped" };
export type Step = {
  label: string;
  /** shown while it runs, e.g. "Reading activity log" for "Read their activity log" */
  runningLabel?: string;
  status: StepStatus;
  time?: string;
  sub?: string;
  /** amber sub-line, e.g. "Waiting on you" */
  warn?: string;
  error?: string;
  chips?: Chip[];
  sources?: Source[];
  loadingSource?: boolean;
  note?: string;
  /** a failed step's way out (Figma 8 · Partial) */
  fix?: { primary: string; secondary: string };
};

export type Phase = "thinking" | "planning" | "working" | "reading" | "input" | "writing" | "done" | "partial" | "stopped";
/** a paragraph: plain text with some spans picked out in the accent colour */
export type Para = { text: string; accent?: boolean }[];

export type Turn = {
  id: number;
  question: string;
  phase: Phase;
  reasoning?: string;
  runTitle: string;
  steps: Step[];
  /** the "Quick check" callout while Pip waits on you */
  ask?: { title: string; body: string; options: [string, string]; footnote: string };
  summary?: { icon: "bolt" | "crm" | "mail"; text: string }[];
  answer: Para[];
  /** how much of the answer has streamed in */
  shown: number;
  /** a draft email or similar, shown as a card under the answer */
  draft?: { subject: string; body: string };
  /** after "Stopped by you" */
  stoppedAt?: number;
};

/** one tick of a run: wait, then change the turn. `pause` stops the clock until the user answers. */
export type Act = { wait: number; apply?: (t: Turn) => Turn; pause?: boolean; stream?: boolean; stepStart?: number };

export type Run = { turn: Turn; script: Act[]; branches?: Record<string, Act[]> };

// ---------- helpers

const setStep = (i: number, patch: Partial<Step>) => (t: Turn): Turn => ({
  ...t,
  steps: t.steps.map((s, k) => (k === i ? { ...s, ...patch } : s)),
});
const setPhase = (phase: Phase) => (t: Turn): Turn => ({ ...t, phase });
const seq = (...fns: ((t: Turn) => Turn)[]) => (t: Turn) => fns.reduce((acc, f) => f(acc), t);
const answerLength = (a: Para[]) => a.reduce((n, p) => n + p.reduce((m, s) => m + s.text.length, 0), 0);
const first = (name: string) => name.split(" ")[0];

const COMPANIES = [...new Set([...LEADS.map((l) => l.company), ...CRM_DEALS.map((d) => d.company)])];

/** the company the question is about ("nortstar" still finds Northstar Labs) */
function companyIn(q: string) {
  let best: { name: string; score: number } | null = null;
  for (const c of COMPANIES) {
    const m = match(c.split(" ")[0], q) ?? match(c, q);
    if (m && m.score >= 48 && (!best || m.score > best.score)) best = { name: c, score: m.score };
  }
  return best?.name ?? null;
}

function peopleAt(company: string) {
  const contacts = RECORDS.filter((r) => r.type === "contact" && r.company === company).map((r) => r.name);
  const leads = [...new Set([...LEADS.filter((l) => l.company === company).map((l) => l.name), ...CRM_DEALS.filter((d) => d.company === company).map((d) => d.lead)])];
  const ops = contacts[0] ?? leads[1] ?? "Pete Lawson";
  const founder = leads[0] ?? contacts[1] ?? "Olivia Carter";
  return { ops: ops === founder ? "Pete Lawson" : ops, founder, count: new Set([...contacts, ...leads]).size || 2 };
}

const blank = (id: number, question: string, runTitle: string, labels: string[], reasoning: string): Turn => ({
  id,
  question,
  phase: "thinking",
  reasoning,
  runTitle,
  steps: labels.map((label) => ({ label, status: "queued" })),
  answer: [],
  shown: 0,
});

// the opening every run shares: think, then lay out the plan
const opening: Act[] = [
  { wait: 1100, apply: setPhase("planning") },
  { wait: 1800, apply: setPhase("working") },
];

// writing streams the answer in, then the run settles
const finish = (phase: "done" | "partial", summary: Turn["summary"]): Act[] => [
  { wait: 500, apply: (t) => ({ ...t, phase: "writing", summary }) },
  { wait: 0, stream: true },
  { wait: 250, apply: setPhase(phase) },
];

// ---------- 1. history with one company (the Figma run: Northstar, Pete and Olivia)

function historyRun(id: number, q: string, company: string): Run {
  const { ops, founder, count } = peopleAt(company);
  const steps = [
    `Find ${company} in your CRM`,
    "Read their activity log",
    "Search emails and calls for payment and support terms",
    "Compare with the 3 points I flagged",
  ];
  const turn = blank(
    id,
    q,
    `Checking ${first(company)} history`,
    steps,
    `You want to know if ${company} has already pushed back on the payment schedule or support period. I'll check their record, the activity log, then emails and call notes with ${first(ops)}.`,
  );

  const fullAnswer: Para[] = [
    [{ text: "There are two conversations that are particularly relevant." }],
    [
      { text: "On " },
      { text: "September 18", accent: true },
      { text: `, ${first(ops)} asked whether the payment schedule could be adjusted around their internal approval process.` },
    ],
    [
      { text: "Then, on " },
      { text: "September 21", accent: true },
      { text: `, ${first(ops)} asked whether post-launch support would be included and how long it would last.` },
    ],
  ];
  const sources: Source[] = [
    { kind: "mail", title: `Re: Proposal v2 · ${ops}`, meta: "Email · Sep 18", verdict: "Relevant" },
    { kind: "call", title: `Call notes · ${ops}`, meta: "Call · Sep 21 · 24 min", verdict: "Relevant" },
    { kind: "mail", title: `Kickoff dates · ${founder}`, meta: "Email · Sep 4", verdict: "Skipped" },
  ];
  const summary = (relevant: number): Turn["summary"] => [
    { icon: "crm", text: `Reviewed 8 ${first(company)} activities` },
    { icon: "mail", text: `Found ${relevant} relevant conversation${relevant === 1 ? "" : "s"}` },
  ];

  const script: Act[] = [
    ...opening,
    { wait: 0, stepStart: 0, apply: setStep(0, { status: "running" }) },
    {
      wait: 1200,
      apply: setStep(0, {
        status: "done",
        time: "1.2s",
        chips: [
          { icon: "crm", label: company },
          { icon: "crm", label: `${count} contacts` },
          { icon: "file", label: "Proposal v2" },
        ],
      }),
    },
    { wait: 300, stepStart: 1, apply: setStep(1, { status: "running", runningLabel: "Reading activity log", sub: "8 activities · Sep 2 – Oct 14" }) },
    { wait: 1700, apply: setStep(1, { note: "Most of this is meeting scheduling. Two items mention pricing, so I'll open those next." }) },
    { wait: 1700, apply: setStep(1, { status: "done", time: "3.4s", sub: "8 activities reviewed", note: undefined, runningLabel: undefined }) },
    {
      wait: 300,
      stepStart: 2,
      apply: seq(setPhase("reading"), setStep(2, { status: "running", runningLabel: "Searching emails and calls", sub: "1 of 6 checked", sources: [], loadingSource: true })),
    },
    { wait: 1100, apply: setStep(2, { sub: "2 of 6 checked", sources: sources.slice(0, 1) }) },
    { wait: 1100, apply: setStep(2, { sub: "3 of 6 checked", sources: sources.slice(0, 2) }) },
    {
      wait: 1000,
      apply: setStep(2, {
        sub: "4 of 6 checked",
        sources,
        note: "Sep 18 email asks to move the payment schedule around their approval process. That lines up with point one.",
      }),
    },
    {
      wait: 1600,
      pause: true,
      apply: seq(
        setPhase("input"),
        setStep(2, { status: "paused", sources: undefined, loadingSource: false, note: undefined, sub: undefined, warn: "Waiting on you" }),
        (t) => ({
          ...t,
          ask: {
            title: "Quick check",
            body: `${company} has ${count} contacts. ${ops} runs ops and ${founder} is the founder. Should I check ${first(founder)}'s emails too?`,
            options: [`Just ${first(ops)}`, "Include both"],
            footnote: "Nothing moves until you pick.",
          },
        }),
      ),
    },
  ];

  const compare = (label: string, time: string): Act[] => [
    { wait: 300, stepStart: 3, apply: setStep(3, { status: "running", runningLabel: "Comparing with the 3 points" }) },
    { wait: 1800, apply: setStep(3, { status: "done", time, label, runningLabel: undefined }) },
  ];

  const resumeAfterAsk = (t: Turn): Turn => ({ ...t, ask: undefined, phase: "reading" });

  const branches: Record<string, Act[]> = {
    // keep going with the one contact
    just: [
      { wait: 200, stepStart: 2, apply: seq(resumeAfterAsk, setStep(2, { status: "running", warn: undefined, sub: "5 of 6 checked" })) },
      { wait: 1200, apply: setStep(2, { status: "done", time: "4.1s", sub: "6 of 6 checked" }) },
      { wait: 0, apply: setPhase("working") },
      ...compare("Compare with the 3 points I flagged", "2.0s"),
      { wait: 0, apply: (t) => ({ ...t, answer: fullAnswer }) },
      ...finish("done", summary(4)),
    ],
    // both contacts: Olivia's inbox needs Gmail, which isn't connected → Figma 8 · Partial
    both: [
      { wait: 200, stepStart: 2, apply: seq(resumeAfterAsk, setStep(2, { status: "running", warn: undefined, sub: "Opening Gmail…" })) },
      {
        wait: 1400,
        apply: setStep(2, {
          status: "failed",
          label: "Search emails and calls",
          sub: undefined,
          error: "Gmail isn't connected",
          fix: { primary: "Reconnect Gmail", secondary: "Skip" },
        }),
      },
      { wait: 0, apply: setPhase("working") },
      ...compare("Compared using CRM call notes only", "2.1s"),
      {
        wait: 0,
        apply: (t) => ({
          ...t,
          answer: [
            [
              { text: "I could only check call notes. On " },
              { text: "September 21", accent: true },
              { text: `, ${first(ops)} asked whether post-launch support would be included. I couldn't see emails, so there may be more.` },
            ],
          ],
        }),
      },
      ...finish("partial", undefined),
    ],
    // Reconnect Gmail from the failed step: read the inboxes, redo the comparison, give the full answer
    reconnect: [
      {
        wait: 200,
        stepStart: 2,
        apply: seq(
          setPhase("reading"),
          (t) => ({ ...t, answer: [], shown: 0 }),
          setStep(2, { status: "running", error: undefined, fix: undefined, runningLabel: "Searching emails and calls", sub: "Gmail connected · 2 of 6 checked", sources: sources.slice(0, 2), loadingSource: true }),
          setStep(3, { status: "queued", time: undefined, label: "Compare with the 3 points I flagged" }),
        ),
      },
      { wait: 1400, apply: setStep(2, { status: "done", time: "4.6s", sub: "6 of 6 checked", sources: undefined, loadingSource: false }) },
      { wait: 0, apply: setPhase("working") },
      ...compare("Compare with the 3 points I flagged", "2.0s"),
      { wait: 0, apply: (t) => ({ ...t, answer: fullAnswer }) },
      ...finish("done", summary(4)),
    ],
  };

  return { turn, script, branches };
}

// ---------- 2. which deals to follow up on

function followUpsRun(id: number, q: string): Run {
  const open = LEADS.filter((l) => l.status !== "Won" && l.status !== "Lost");
  const due = [...open].sort((a, b) => a.nextDue.getTime() - b.nextDue.getTime() || b.value - a.value).slice(0, 3);
  const when = (d: Date) => {
    const days = Math.round((d.getTime() - new Date(new Date().toDateString()).getTime()) / 86400000);
    return days <= 0 ? "due today" : days === 1 ? "due tomorrow" : `due in ${days} days`;
  };
  const turn = blank(id, q, "Finding follow-ups", ["Find your open deals", "Check next-step due dates", "Rank by value and urgency"], `I'll look at every open deal, see whose next step is coming up first, and weigh that against deal size.`);
  const answer: Para[] = [
    [{ text: `${open.length} deals are still open. These three need you first:` }],
    ...due.map((l): Para => [
      { text: `${l.name} at ${l.company}: ` },
      { text: `${l.next.toLowerCase()} is ${when(l.nextDue)}`, accent: true },
      { text: `, ${money(l.value)} in ${l.status}.` },
    ]),
  ];
  const script: Act[] = [
    ...opening,
    { wait: 0, stepStart: 0, apply: setStep(0, { status: "running" }) },
    { wait: 1300, apply: setStep(0, { status: "done", time: "1.3s", chips: [{ icon: "crm", label: `${open.length} open deals` }, { icon: "crm", label: `${LEADS.length} leads` }] }) },
    { wait: 300, stepStart: 1, apply: setStep(1, { status: "running", runningLabel: "Checking due dates", sub: `${open.length} next steps` }) },
    { wait: 1600, apply: setStep(1, { status: "done", time: "1.6s", sub: `${due.length} due this week`, runningLabel: undefined }) },
    { wait: 300, stepStart: 2, apply: setStep(2, { status: "running", runningLabel: "Ranking", note: "Bigger deals with a next step due soon go first." }) },
    { wait: 1500, apply: setStep(2, { status: "done", time: "1.5s", note: undefined, runningLabel: undefined }) },
    { wait: 0, apply: (t) => ({ ...t, answer }) },
    ...finish("done", [{ icon: "crm", text: `Checked ${open.length} open deals` }]),
  ];
  return { turn, script };
}

// ---------- 3. draft a follow-up (email)

function draftRun(id: number, q: string): Run {
  const lead = [...LEADS].filter((l) => l.status === "Negotiation").sort((a, b) => b.value - a.value)[0] ?? LEADS[0];
  const turn = blank(id, q, "Drafting a follow-up", ["Pick who to follow up with", "Read the last conversation", "Draft the email"], `I'll pick the open deal that needs a nudge most, read where you left things, and write something short you can send.`);
  const draft = {
    subject: `${lead.company} · next steps on terms`,
    body: `Hi ${first(lead.name)},\n\nThanks again for walking through the proposal. I've noted your points on the terms and I'm happy to adjust the timing to fit your approval process.\n\nWould Thursday work for a quick call to lock this in?\n\nBest,\nGabby`,
  };
  const answer: Para[] = [
    [{ text: "I went with " }, { text: `${lead.name} at ${lead.company}`, accent: true }, { text: `: ${money(lead.value)} in Negotiation, and "${lead.next.toLowerCase()}" is the open item. Here's a draft:` }],
  ];
  const script: Act[] = [
    ...opening,
    { wait: 0, stepStart: 0, apply: setStep(0, { status: "running" }) },
    { wait: 1200, apply: setStep(0, { status: "done", time: "1.2s", chips: [{ icon: "crm", label: lead.name }, { icon: "crm", label: lead.company }] }) },
    { wait: 300, stepStart: 1, apply: setStep(1, { status: "running", runningLabel: "Reading the last conversation", sub: "Email · 3 days ago" }) },
    { wait: 1700, apply: setStep(1, { status: "done", time: "1.7s", runningLabel: undefined }) },
    { wait: 300, stepStart: 2, apply: setStep(2, { status: "running", runningLabel: "Drafting" }) },
    { wait: 1400, apply: setStep(2, { status: "done", time: "1.4s", runningLabel: undefined }) },
    { wait: 0, apply: (t) => ({ ...t, answer, draft }) },
    ...finish("done", [{ icon: "crm", text: `Read ${first(lead.name)}'s thread` }]),
  ];
  return { turn, script };
}

// ---------- 4. pipeline / leads overview (the fallback)

function pipelineRun(id: number, q: string): Run {
  const by = (s: string) => LEADS.filter((l) => l.status === s);
  const open = LEADS.filter((l) => l.status !== "Won" && l.status !== "Lost");
  const openValue = open.reduce((n, l) => n + l.value, 0);
  const top = [...open].sort((a, b) => b.value - a.value)[0];
  const turn = blank(id, q, "Reading your pipeline", ["Load your leads", "Group them by stage", "Find where the value is"], `I'll pull every lead, group them by stage, and point out where most of the open value sits.`);
  const answer: Para[] = [
    [{ text: `You have ${LEADS.length} leads, with ` }, { text: `${money(openValue)} still open`, accent: true }, { text: "." }],
    [{ text: `${by("Negotiation").length} are in Negotiation, ${by("Qualified").length} Qualified, ${by("Contacted").length} Contacted and ${by("New").length} New. ${by("Won").length} won, ${by("Lost").length} lost.` }],
    [{ text: "The biggest open deal is " }, { text: `${top.name} at ${top.company}`, accent: true }, { text: ` (${money(top.value)}), next step: ${top.next.toLowerCase()}.` }],
  ];
  const script: Act[] = [
    ...opening,
    { wait: 0, stepStart: 0, apply: setStep(0, { status: "running" }) },
    { wait: 1100, apply: setStep(0, { status: "done", time: "1.1s", chips: [{ icon: "crm", label: `${LEADS.length} leads` }, { icon: "crm", label: "6 stages" }] }) },
    { wait: 300, stepStart: 1, apply: setStep(1, { status: "running", runningLabel: "Grouping by stage" }) },
    { wait: 1400, apply: setStep(1, { status: "done", time: "1.4s", runningLabel: undefined }) },
    { wait: 300, stepStart: 2, apply: setStep(2, { status: "running", runningLabel: "Adding up open value", note: `Negotiation holds most of it: ${money(by("Negotiation").reduce((n, l) => n + l.value, 0))}.` }) },
    { wait: 1500, apply: setStep(2, { status: "done", time: "1.5s", note: undefined, runningLabel: undefined }) },
    { wait: 0, apply: (t) => ({ ...t, answer }) },
    ...finish("done", [{ icon: "crm", text: `Read ${LEADS.length} leads` }]),
  ];
  return { turn, script };
}

/** turns a question into a run */
export function planRun(id: number, q: string): Run {
  const company = companyIn(q);
  if (company) return historyRun(id, q, company);
  const s = q.toLowerCase();
  if (/draft|write|email/.test(s)) return draftRun(id, q);
  if (/follow ?up|which deals|who should|next/.test(s)) return followUpsRun(id, q);
  return pipelineRun(id, q);
}

export const streamLength = answerLength;

/** while Pip waits on you, a typed answer picks one of the two options */
export function choiceFromText(text: string, turn: Turn): "just" | "both" {
  const s = text.toLowerCase();
  if (/both|all|everyone|yes|sure|include/.test(s)) return "both";
  const second = turn.ask?.body.match(/and (\w+)/)?.[1]?.toLowerCase();
  return second && s.includes(second) ? "both" : "just";
}
