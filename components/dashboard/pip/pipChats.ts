/* The Pip tab's conversations (Figma "Pip · A · Thread + history"). Pip is scripted, not a model: every
   answer is built from the mock CRM, either by hand (the Figma thread) or from the side panel's runs. */

import { useCallback, useEffect, useState } from "react";
import { INVOICE_SEEDS } from "../crmData";
import { LEADS, money as usd } from "../leadsData";
import { planRun, type Act, type Run, type Turn } from "./scenarios";

export type Seg = { text: string; bold?: boolean };
export type Tone = "red" | "amber" | "green";
export type Table = { cols: [string, string, string, string]; rows: { cells: [string, string, string, string]; tone: Tone }[] };
export type Draft = { to: string; subject: string; body: string };

export type PipMsg = {
  role: "pip";
  id: string;
  /** "Looked through 18 deals, 42 emails and 6 call notes" */
  steps: string;
  stepList: string[];
  paras: Seg[][];
  table?: Table;
  outro?: string;
  draft?: Draft;
  sources: { kind: "crm" | "mail" | "calendar"; title: string; meta: string }[];
  avatar: "welcome" | "success";
  vote?: "up" | "down";
  saved?: boolean;
  /** draft sent or scheduled */
  sent?: string;
};
export type YouMsg = { role: "you"; id: string; text: string };
export type Msg = PipMsg | YouMsg;

export type Group = "Today" | "Yesterday" | "Previous 7 days";
export type Chat = { id: string; title: string; group: Group; pinned?: boolean; at: number; messages: Msg[] };

const uid = () => Math.random().toString(36).slice(2, 9);

// ---------- loading states: the side panel's run (think, plan, steps ticking off), played before the answer

const RUNS = new Map<string, Run>();
/** the script an answer plays while it loads; gone after a reload, when answers just show */
export const runFor = (id: string) => RUNS.get(id);

const think = (phase: Turn["phase"]) => (t: Turn): Turn => ({ ...t, phase });
const stepTo = (i: number, patch: Partial<Turn["steps"][number]>) => (t: Turn): Turn => ({ ...t, steps: t.steps.map((x, k) => (k === i ? { ...x, ...patch } : x)) });

/** a plan from the answer's own steps, each one ticking off in turn */
function syntheticRun(msg: PipMsg, q: string, title: string, reasoning: string): Run {
  const turn: Turn = {
    id: Date.now(),
    question: q,
    phase: "thinking",
    reasoning,
    runTitle: title,
    steps: msg.stepList.map((label) => ({ label, status: "queued" as const })),
    answer: [],
    shown: 0,
  };
  const script: Act[] = [{ wait: 1000, apply: think("planning") }, { wait: 1500, apply: think("working") }];
  msg.stepList.forEach((label, i) => {
    const ms = 700 + ((label.length * 37) % 900);
    script.push({ wait: 250, apply: stepTo(i, { status: "running" }) }, { wait: ms, apply: stepTo(i, { status: "done", time: `${(ms / 1000).toFixed(1)}s` }) });
  });
  script.push({ wait: 350, apply: think("writing") }, { wait: 0, stream: true });
  return { turn, script };
}

const withRun = (msg: PipMsg, q: string, title: string, reasoning: string) => {
  RUNS.set(msg.id, syntheticRun(msg, q, title, reasoning));
  return msg;
};

// ---------- answers

const SRC_CRM = { kind: "crm" as const, title: "Arc CRM", meta: "Deals, leads and activity" };
const SRC_MAIL = { kind: "mail" as const, title: "Gmail", meta: "Threads with your contacts" };
const SRC_CAL = { kind: "calendar" as const, title: "Calendar", meta: "Calls and meetings" };

/** Figma's first answer: the deals that look shaky */
function riskAnswer(): PipMsg {
  return {
    role: "pip",
    id: uid(),
    steps: "Looked through 18 deals, 42 emails and 6 call notes",
    stepList: ["Pulled the 18 deals closing this quarter", "Read 42 emails since the last stage change", "Checked 6 call notes for objections", "Flagged deals with no reply, a missed close date or a lost champion"],
    paras: [[{ text: "3 deals worth " }, { text: "$412K", bold: true }, { text: " look shaky this quarter. Vertex Health is the one to watch: Maya went quiet right after the pricing call." }]],
    table: {
      cols: ["Deal", "Value", "Stage", "Why"],
      rows: [
        { cells: ["Vertex Health", "$225,000", "Negotiation", "No reply in 9 days"], tone: "red" },
        { cells: ["Atlas Commerce", "$132,000", "Proposal", "Close date passed"], tone: "amber" },
        { cells: ["Skyline Ventures", "$55,000", "Qualified", "Champion left"], tone: "amber" },
      ],
    },
    outro: "Want me to draft check-ins for all three?",
    sources: [SRC_CRM, SRC_MAIL, SRC_CAL],
    avatar: "welcome",
  };
}

/** Figma's second answer: the email for Maya */
function mayaDraft(name = "Gabby"): PipMsg {
  return {
    role: "pip",
    id: uid(),
    steps: "Read Maya's thread and the proposal activity",
    stepList: ["Found Maya Okafor at Vertex Health", "Read the pricing call notes", "Saw the proposal opened 3 times on Monday", "Drafted a short check-in"],
    paras: [[{ text: "Here's a short one. I kept it light since she opened the proposal 3 times on Monday." }]],
    draft: {
      to: "Maya Okafor",
      subject: "Revised payment terms",
      body: `Hi Maya,\n\nJust checking whether the revised payment terms work for your team. Happy to jump on a quick call this week if that's easier.\n\nBest,\n${name}`,
    },
    sources: [SRC_CRM, SRC_MAIL],
    avatar: "success",
  };
}

/** who hasn't paid: the unpaid invoices, latest due first */
function invoicesAnswer(): PipMsg {
  const unpaid = INVOICE_SEEDS.filter((i) => i.status !== "Paid" && i.status !== "Draft" && i.dueIn != null);
  const overdue = unpaid.filter((i) => (i.dueIn ?? 0) < 0);
  const owed = (i: (typeof unpaid)[number]) => i.amount * (1 - i.paidPct / 100);
  const total = unpaid.reduce((n, i) => n + owed(i), 0);
  const money = (v: number) => `$${Math.round(v).toLocaleString("en-US")}`;
  const due = (d: number) => (d < 0 ? `${-d} days late` : d === 0 ? "Due today" : `Due in ${d} days`);
  return {
    role: "pip",
    id: uid(),
    steps: `Looked through ${INVOICE_SEEDS.length} invoices and their payments`,
    stepList: [`Read ${INVOICE_SEEDS.length} invoices`, "Matched payments to each one", "Sorted what's still owed by due date"],
    paras: [
      [
        { text: `${unpaid.length} invoices are still open, ` },
        { text: money(total), bold: true },
        { text: ` in all. ${overdue.length ? `${overdue.length} ${overdue.length === 1 ? "is" : "are"} past due.` : "None are past due yet."}` },
      ],
    ],
    table: {
      cols: ["Client", "Owed", "Invoice", "Status"],
      rows: [...unpaid]
        .sort((a, b) => (a.dueIn ?? 0) - (b.dueIn ?? 0))
        .slice(0, 6)
        .map((i) => ({
          cells: [i.company, money(owed(i)), i.number, due(i.dueIn ?? 0)] as [string, string, string, string],
          tone: ((i.dueIn ?? 0) < 0 ? "red" : (i.dueIn ?? 0) <= 3 ? "amber" : "green") as Tone,
        })),
    },
    outro: overdue.length ? "Want me to draft friendly reminders for the late ones?" : undefined,
    sources: [SRC_CRM],
    avatar: "welcome",
  };
}

/** play a side-panel run through to the end (taking the "both" branch when it asks) and keep the result */
function settle(q: string): { t: Turn; run: Run } {
  const run = planRun(Date.now(), q);
  let t = run.turn;
  const play = (acts: Act[]) => {
    for (const a of acts) {
      if (a.apply) t = a.apply(t);
      if (a.pause) {
        // the branch that ends in a full answer (the side panel's "both" shows the Gmail-not-connected case)
        const branch = run.branches?.just ?? Object.values(run.branches ?? {})[0];
        if (branch) play(branch);
        return true;
      }
    }
    return false;
  };
  play(run.script);
  return { t, run };
}

/** any other question: the side panel's scripted run, reshaped for the page */
function runAnswer(q: string): PipMsg {
  const { t, run } = settle(q);
  const paras = t.answer.map((p) => p.map((s) => ({ text: s.text, bold: s.accent })));
  const named = t.answer.flat().find((s) => s.accent)?.text ?? "";
  const summary = t.summary?.map((s) => s.text).join(", ");
  return {
    role: "pip",
    id: uid(),
    steps: summary ? `${summary.charAt(0).toUpperCase()}${summary.slice(1)}` : "Looked through your CRM",
    stepList: t.steps.map((s) => s.label),
    paras: paras.length ? paras : [[{ text: "I couldn't find anything on that yet. Try asking about a deal, a lead or your invoices." }]],
    draft: t.draft ? { to: named.split(" at ")[0], subject: t.draft.subject, body: t.draft.body } : undefined,
    sources: t.draft ? [SRC_CRM, SRC_MAIL] : [SRC_CRM],
    avatar: t.draft ? "success" : "welcome",
  };
}

/** the side panel's own run, when a page answer came from it: it pauses to ask, so take the full branch */
function liveRun(q: string, msg: PipMsg) {
  const run = planRun(Date.now(), q);
  const script: Act[] = [];
  for (const a of run.script) {
    if (a.pause) {
      script.push({ ...a, pause: false, apply: (t) => ({ ...(a.apply ? a.apply(t) : t), ask: undefined }) }, ...(run.branches?.just ?? []));
      break;
    }
    script.push(a);
  }
  RUNS.set(msg.id, { ...run, script });
}

/** "draft a reminder for HarborWorks": a friendly nudge about what they owe */
function reminderFor(q: string, name = "Gabby"): PipMsg | null {
  const s = q.toLowerCase();
  const inv = INVOICE_SEEDS.find((i) => s.includes(i.company.toLowerCase()) && i.status !== "Paid" && i.status !== "Draft");
  if (!inv) return null;
  const owed = Math.round(inv.amount * (1 - inv.paidPct / 100)).toLocaleString("en-US");
  const late = (inv.dueIn ?? 0) < 0;
  const contact = LEADS.find((l) => l.company === inv.company)?.name ?? "there";
  const firstName = contact.split(" ")[0];
  return {
    role: "pip",
    id: uid(),
    steps: `Checked ${inv.number} and ${inv.company}'s payment history`,
    stepList: [`Found ${inv.number} for ${inv.company}`, "Checked what's been paid so far", "Read how they've paid before", "Drafted a friendly reminder"],
    paras: [
      [
        { text: `${inv.company} owes ` },
        { text: `$${owed}`, bold: true },
        { text: late ? ` on ${inv.number}, ${-(inv.dueIn ?? 0)} days late. They usually pay within 2 days of a nudge, so I kept it warm.` : ` on ${inv.number}. It isn't late yet, so this is a gentle heads-up.` },
      ],
    ],
    draft: {
      to: contact,
      subject: `${inv.number} · quick reminder`,
      body: `Hi ${firstName},\n\nHope the week's going well. A quick reminder that ${inv.number} for $${owed} ${late ? "is now past due" : "is coming up"}. The payment link is in the original email, and I'm happy to resend it.\n\nThanks so much,\n${name}`,
    },
    sources: [SRC_CRM, SRC_MAIL],
    avatar: "success",
  };
}

/** "draft a follow-up for Vertex Health": an email to the person on that deal */
function draftFor(q: string, name = "Gabby"): PipMsg | null {
  const s = q.toLowerCase();
  const lead = LEADS.find((l) => s.includes(l.company.toLowerCase()) || s.includes(l.name.toLowerCase()) || s.includes(l.name.split(" ")[0].toLowerCase()));
  if (!lead) return null;
  const firstName = lead.name.split(" ")[0];
  return {
    role: "pip",
    id: uid(),
    steps: `Read ${firstName}'s thread and the deal notes`,
    stepList: [`Found ${lead.name} at ${lead.company}`, "Read the last conversation", `Checked the deal: ${lead.status}, ${usd(lead.value)}`, "Drafted a short follow-up"],
    paras: [
      [
        { text: "Here's one for " },
        { text: `${lead.name} at ${lead.company}`, bold: true },
        { text: `. The open item is "${lead.next.toLowerCase()}", so I kept it to that.` },
      ],
    ],
    draft: {
      to: lead.name,
      subject: `${lead.company} · next steps`,
      body: `Hi ${firstName},\n\nFollowing up on where we left things. The next step on our side is to ${lead.next.toLowerCase()}, and I'd love to get that moving this week.\n\nDoes Thursday work for a quick call?\n\nBest,\n${name}`,
    },
    sources: [SRC_CRM, SRC_MAIL],
    avatar: "success",
  };
}

export function answer(q: string, name?: string): PipMsg {
  const s = q.toLowerCase();
  if (/risk|shaky|slipping/.test(s)) return withRun(riskAnswer(), q, "Finding deals at risk", "I'll pull this quarter's deals, read the latest emails and call notes, and flag the ones going quiet.");
  if (/maya/.test(s) && /draft|check-?in|email|write/.test(s))
    return withRun(mayaDraft(name), q, "Drafting a check-in", "I'll read Maya's thread and the proposal activity, then keep it short.");
  if (/remind/.test(s)) {
    const r = reminderFor(q, name);
    if (r) return withRun(r, q, "Drafting a reminder", "I'll check the invoice and how they've paid before, then write something friendly.");
  }
  if (/draft|write|email|check-?in|follow-?up/.test(s)) {
    const d = draftFor(q, name);
    if (d) return withRun(d, q, "Drafting a follow-up", "I'll find who's on the deal, read where you left things and write something short.");
  }
  if (/paid|invoice|owe|overdue/.test(s)) return withRun(invoicesAnswer(), q, "Checking invoices", "I'll read every invoice, match the payments and sort what's still owed.");
  const msg = runAnswer(q);
  liveRun(q, msg);
  return msg;
}

/** a short title from the first question */
export function titleFor(q: string) {
  const t = q.trim().replace(/[?.!]+$/, "");
  return t.length > 42 ? `${t.slice(0, 40).trimEnd()}…` : t.charAt(0).toUpperCase() + t.slice(1);
}

// ---------- seed (the Figma history)

const SEED: { title: string; group: Group; qs: string[]; pinned?: boolean }[] = [
  { title: "Weekly pipeline check", group: "Today", pinned: true, qs: ["How's my pipeline looking this week?", "Which deals should I follow up on first?", "Draft a follow-up for Atlas Commerce"] },
  { title: "Deals at risk this quarter", group: "Today", qs: [] },
  { title: "Follow-ups for Northstar Labs", group: "Today", qs: ["What's the latest with Northstar Labs?", "What follow-ups do I owe them?", "Draft a follow-up for Olivia Carter"] },
  { title: "Q4 forecast summary", group: "Yesterday", qs: ["Summarise the Q4 forecast", "Which deals are at risk this quarter?", "Which deals should I follow up on first?"] },
  { title: "Who hasn't paid yet?", group: "Yesterday", qs: ["Who hasn't paid yet?", "Draft a reminder for HarborWorks", "Draft a reminder for Vertex Health"] },
  { title: "Lumen Finance call recap", group: "Previous 7 days", qs: ["Recap my last call with Lumen Finance", "Draft a follow-up for Lumen Finance"] },
  { title: "Best time to email Atlas Commerce about renewal", group: "Previous 7 days", qs: ["When's the best time to email Atlas Commerce about renewal?", "Draft a follow-up for Atlas Commerce"] },
  { title: "Win rate by owner", group: "Previous 7 days", qs: ["What's the win rate by owner?", "Which deals should I follow up on first?"] },
  { title: "Clean up duplicate leads", group: "Previous 7 days", qs: ["Find duplicate leads I should clean up", "Which leads have gone quiet?"] },
];

function seed(name?: string): Chat[] {
  const now = Date.now();
  const chats = SEED.map((c, i) => {
    const messages: Msg[] =
      c.title === "Deals at risk this quarter"
        ? [{ role: "you", id: uid(), text: "Which deals are at risk this quarter?" }, riskAnswer(), { role: "you", id: uid(), text: "Draft a check-in for Maya" }, mayaDraft(name)]
        : c.qs.flatMap((q) => [{ role: "you" as const, id: uid(), text: q }, answer(q, name)]);
    return { id: `c${i}`, title: c.title, group: c.group, pinned: c.pinned, at: now - i * 60_000, messages };
  });
  // the history is already "read": nothing in it plays its loading states
  RUNS.clear();
  return chats;
}

// ---------- store (session only, like the rest of the app)

const KEY = "arc.pip.chats.v2";
let cache: Chat[] | null = null;
const listeners = new Set<() => void>();

function read(name?: string): Chat[] {
  if (cache) return cache;
  try {
    cache = JSON.parse(sessionStorage.getItem(KEY) ?? "null");
  } catch {
    /* nothing saved */
  }
  cache ??= seed(name);
  return cache;
}

function write(next: Chat[]) {
  cache = next;
  try {
    sessionStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    /* storage blocked: memory only */
  }
  listeners.forEach((l) => l());
}

export function usePipChats(name?: string) {
  const [chats, setChats] = useState<Chat[]>([]);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const sync = () => setChats([...read(name)]);
    sync();
    setReady(true);
    listeners.add(sync);
    return () => {
      listeners.delete(sync);
    };
  }, [name]);
  const update = useCallback((id: string, fn: (c: Chat) => Chat) => write(read().map((c) => (c.id === id ? fn(c) : c))), []);
  const add = useCallback((c: Chat) => write([c, ...read()]), []);
  const remove = useCallback((id: string) => write(read().filter((c) => c.id !== id)), []);
  return { chats, ready, update, add, remove };
}

export const newId = uid;
