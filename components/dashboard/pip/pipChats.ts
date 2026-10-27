/* The Pip tab's conversations (Figma "Pip · A · Thread + history"). Pip is scripted, not a model: every
   answer is built from the mock CRM, either by hand (the Figma thread) or from the side panel's runs. */

import { useCallback, useEffect, useState } from "react";
import { INVOICE_SEEDS } from "../crmData";
import { LEADS, money as usd } from "../leadsData";
import { planRun, type Act, type Turn } from "./scenarios";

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
function settle(q: string): Turn {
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
  return t;
}

/** any other question: the side panel's scripted run, reshaped for the page */
function runAnswer(q: string): PipMsg {
  const t = settle(q);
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
  if (/risk|shaky|slipping/.test(s)) return riskAnswer();
  if (/maya/.test(s) && /draft|check-?in|email|write/.test(s)) return mayaDraft(name);
  if (/draft|write|email|check-?in|follow-?up/.test(s)) {
    const d = draftFor(q, name);
    if (d) return d;
  }
  if (/paid|invoice|owe|overdue/.test(s)) return invoicesAnswer();
  return runAnswer(q);
}

/** a short title from the first question */
export function titleFor(q: string) {
  const t = q.trim().replace(/[?.!]+$/, "");
  return t.length > 42 ? `${t.slice(0, 40).trimEnd()}…` : t.charAt(0).toUpperCase() + t.slice(1);
}

// ---------- seed (the Figma history)

const SEED: { title: string; group: Group; q: string; pinned?: boolean }[] = [
  { title: "Weekly pipeline check", group: "Today", q: "How's my pipeline looking this week?", pinned: true },
  { title: "Deals at risk this quarter", group: "Today", q: "Which deals are at risk this quarter?" },
  { title: "Follow-ups for Northstar Labs", group: "Today", q: "What follow-ups do I owe Northstar Labs?" },
  { title: "Q4 forecast summary", group: "Yesterday", q: "Summarise the Q4 forecast" },
  { title: "Who hasn't paid yet?", group: "Yesterday", q: "Who hasn't paid yet?" },
  { title: "Lumen Finance call recap", group: "Previous 7 days", q: "Recap my last call with Lumen Finance" },
  { title: "Best time to email Atlas Commerce about renewal", group: "Previous 7 days", q: "When's the best time to email Atlas Commerce about renewal?" },
  { title: "Win rate by owner", group: "Previous 7 days", q: "What's the win rate by owner?" },
  { title: "Clean up duplicate leads", group: "Previous 7 days", q: "Find duplicate leads I should clean up" },
];

function seed(name?: string): Chat[] {
  const now = Date.now();
  return SEED.map((c, i) => {
    const messages: Msg[] =
      c.title === "Deals at risk this quarter"
        ? [{ role: "you", id: uid(), text: c.q }, riskAnswer(), { role: "you", id: uid(), text: "Draft a check-in for Maya" }, mayaDraft(name)]
        : [{ role: "you", id: uid(), text: c.q }, answer(c.q, name)];
    return { id: `c${i}`, title: c.title, group: c.group, pinned: c.pinned, at: now - i * 60_000, messages };
  });
}

// ---------- store (session only, like the rest of the app)

const KEY = "arc.pip.chats";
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
