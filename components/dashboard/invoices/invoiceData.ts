/* Invoices (Figma "Section 26"): the seeded INV-0231 from "Invoice details", the CRM's other invoices,
   and any created this session. Kept in sessionStorage until there's a backend. */

import { useCallback, useEffect, useState } from "react";
import { INVOICE_SEEDS, RECORDS } from "../crmData";
import { TODAY } from "../revenueData";

export type LineItem = { id: string; title: string; description: string; qty: number; rate: number };
export type Payment = { amount: number; date: string; method: string };
export type EventKind = "created" | "sent" | "opened" | "paid" | "reminder" | "reminded" | "due";
export type JourneyEvent = { kind: EventKind; title: string; detail: string; at: string; upcoming?: boolean };

export type Invoice = {
  id: string;
  number: string;
  company: string;
  deal: string;
  contact: string;
  email: string;
  address: string;
  issued: string; // yyyy-mm-dd
  due: string;
  terms: string;
  taxRate: number;
  items: LineItem[];
  notes: string;
  payments: Payment[];
  events: JourneyEvent[];
  /** "Pip noticed" card was acted on or dismissed */
  insightDone?: boolean;
  /** saved but not sent yet: no dates, not counted as billed */
  draft?: boolean;
};

export const SENDER = { name: "Lattice Works", email: "lattice@works.co", address: "220 King St W, Toronto" };

// ---------- dates (local, yyyy-mm-dd)

export const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
export const fromYmd = (s: string) => new Date(`${s}T00:00`);
export const addDays = (s: string, n: number) => {
  const d = fromYmd(s);
  d.setDate(d.getDate() + n);
  return ymd(d);
};
const rel = (n: number) => ymd(new Date(TODAY.getFullYear(), TODAY.getMonth(), TODAY.getDate() + n));
// month names spelled the Figma way ("Sep", where en-GB says "Sept")
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
/** "22 Sep 2026" (paper) */
export const paperDate = (s: string) => {
  if (!s) return "—";
  const d = fromYmd(s);
  return `${String(d.getDate()).padStart(2, "0")} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
};
/** "Sep 22" (journey, legend) */
export const shortDate = (s: string) => fromYmd(s).toLocaleDateString("en-US", { month: "short", day: "numeric" });
/** "Mon, Oct 6, 2026" */
export const longDate = (s: string) => fromYmd(s).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", year: "numeric" });
export const daysFromToday = (s: string) => Math.round((fromYmd(s).getTime() - TODAY.getTime()) / 86400000);

// ---------- money

export const num = (v: number) => v.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const usd = (v: number) => `$${num(v)}`;
/** "$2,500" in inputs (no cents when whole) */
export const usdShort = (v: number) => `$${v.toLocaleString("en-US", { maximumFractionDigits: 2 })}`;

export function totals(inv: Pick<Invoice, "items" | "taxRate" | "payments">) {
  const subtotal = inv.items.reduce((n, it) => n + it.qty * it.rate, 0);
  const tax = Math.round(subtotal * inv.taxRate) / 100;
  const total = subtotal + tax;
  const paid = inv.payments.reduce((n, p) => n + p.amount, 0);
  return { subtotal, tax, total, paid, balance: Math.max(0, Math.round((total - paid) * 100) / 100) };
}

export type InvoiceState = "Paid" | "Due" | "Overdue";
export function stateOf(inv: Invoice): InvoiceState {
  const { balance } = totals(inv);
  if (balance <= 0) return "Paid";
  return daysFromToday(inv.due) < 0 ? "Overdue" : "Due";
}

/** the list's finer status (Figma "Invoices · List"): where the invoice is on its way to being paid */
export type ListStatus = "Draft" | "Sent" | "Viewed" | "Partially paid" | "Paid" | "Overdue";
export const LIST_STATUSES: ListStatus[] = ["Draft", "Sent", "Viewed", "Partially paid", "Overdue", "Paid"];
export function listStatus(inv: Invoice): ListStatus {
  if (inv.draft) return "Draft";
  const state = stateOf(inv);
  if (state !== "Due") return state;
  if (totals(inv).paid > 0) return "Partially paid";
  return inv.events.some((e) => e.kind === "opened") ? "Viewed" : "Sent";
}
/** share of the total paid, 0–100 */
export function paidPct(inv: Invoice) {
  const t = totals(inv);
  return t.total > 0 ? Math.min(100, Math.round((t.paid / t.total) * 100)) : 0;
}

// ---------- seed

const uid = () => Math.random().toString(36).slice(2, 9);

function seedFeatured(): Invoice {
  const issued = rel(-14);
  const due = rel(4);
  const paidOn = rel(-8);
  const reminder = addDays(due, -1);
  return {
    id: "inv-0231",
    number: "INV-0231",
    company: "Northstar Labs",
    deal: "Northstar Labs • Product Design",
    contact: "Olivia Carter",
    email: "olivia@northstar.io",
    address: "220 King St W, Toronto",
    issued,
    due,
    terms: "Net 14",
    taxRate: 7.5,
    items: [
      { id: uid(), title: "Onboarding & workspace setup", description: "Data import, pipelines, roles", qty: 1, rate: 1200 },
      { id: uid(), title: "Pipeline automation", description: "3 custom workflows", qty: 3, rate: 650 / 3 },
      { id: uid(), title: "Team training", description: "2 live sessions, recorded", qty: 2, rate: 150 },
      { id: uid(), title: "Priority support · Q4", description: "Response within 4 hours", qty: 1, rate: 150 },
    ],
    notes: "Thanks for building with us, Matt. Payment by bank transfer or card via the secure link in your email.",
    payments: [{ amount: 1000, date: paidOn, method: "Stripe · Visa •• 4242" }],
    events: [
      { kind: "created", title: "Created", detail: "by you", at: `${issued} 10:04` },
      { kind: "sent", title: "Sent to Olivia Carter", detail: "olivia@northstar.io", at: `${issued} 10:06` },
      { kind: "opened", title: "Opened 3 times", detail: "Last on iPhone · Toronto", at: `${addDays(issued, 3)} 14:12` },
      { kind: "paid", title: "Payment received  +$1,000.00", detail: "Stripe · Visa •• 4242", at: `${paidOn} 09:31` },
      { kind: "reminder", title: "Reminder scheduled", detail: "Pip will nudge Olivia", at: `${reminder} 09:00`, upcoming: true },
    ],
  };
}

// the rest of the list (search and the record peek know these too), as one-line invoices
function seedList(): Invoice[] {
  return INVOICE_SEEDS.map((r, i) => {
    const contact = RECORDS.find((c) => c.type === "contact" && c.company === r.company);
    const name = contact?.name ?? "Accounts";
    const email = contact?.email ?? `accounts@${r.company.toLowerCase().replace(/[^a-z]/g, "")}.com`;
    const draft = r.status === "Draft";
    const issued = draft ? "" : rel(-(r.issuedAgo ?? 0));
    const due = draft ? "" : rel(r.dueIn ?? 0);
    // paid ones settle a couple of days either side of the due date, so "paid on time" isn't 100%
    const paidOn = r.paidPct === 100 ? addDays(due, [-2, -4, 1, -1][i % 4]) : r.paidPct ? addDays(issued, 5) : "";
    const events: JourneyEvent[] = draft
      ? [{ kind: "created", title: "Created", detail: "by you", at: `${rel(-1)} 16:20` }]
      : [
          { kind: "created", title: "Created", detail: "by you", at: `${issued} 09:00` },
          { kind: "sent", title: `Sent to ${name}`, detail: email, at: `${issued} 09:02` },
          ...(r.status === "Sent" ? [] : [{ kind: "opened" as const, title: "Opened", detail: "", at: `${addDays(issued, 1)} 11:40` }]),
          ...(paidOn ? [{ kind: "paid" as const, title: `Payment received  +${usd((r.amount * r.paidPct) / 100)}`, detail: "Bank transfer", at: `${paidOn} 10:15` }] : []),
        ];
    return {
      id: r.number.toLowerCase(),
      number: r.number,
      company: r.company,
      deal: `${r.company} • Services`,
      contact: name,
      email,
      address: "",
      issued,
      due,
      terms: "Net 14",
      taxRate: 0,
      items: [{ id: uid(), title: "Services", description: "Monthly retainer", qty: 1, rate: r.amount }],
      notes: "",
      payments: paidOn ? [{ amount: (r.amount * r.paidPct) / 100, date: paidOn, method: "Bank transfer" }] : [],
      events,
      insightDone: true,
      draft: draft || undefined,
    };
  });
}

// ---------- store

const KEY = "arc.invoices.v2";
let cache: Invoice[] | null = null;
const listeners = new Set<() => void>();

function read(): Invoice[] {
  if (cache) return cache;
  let saved: Invoice[] | null = null;
  try {
    saved = JSON.parse(sessionStorage.getItem(KEY) ?? "null");
  } catch {
    /* nothing saved */
  }
  cache = saved ?? [...seedList(), seedFeatured()];
  return cache;
}

function write(next: Invoice[]) {
  cache = next;
  try {
    sessionStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    /* storage blocked: lives in memory for this page */
  }
  listeners.forEach((l) => l());
}

/** all invoices, newest first; `ready` is false for the first render (server has no session) */
export function useInvoices() {
  const [list, setList] = useState<Invoice[]>([]);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const sync = () => setList([...read()]);
    sync();
    setReady(true);
    listeners.add(sync);
    return () => {
      listeners.delete(sync);
    };
  }, []);
  const update = useCallback((id: string, fn: (inv: Invoice) => Invoice) => write(read().map((x) => (x.id === id ? fn(x) : x))), []);
  const add = useCallback((inv: Invoice) => write([inv, ...read()]), []);
  return { list, ready, update, add };
}

export function nextNumber(list: Invoice[]) {
  const n = Math.max(231, ...list.map((i) => Number(i.number.replace(/\D/g, "")) || 0).filter((v) => v < 1000));
  return `INV-${String(n + 1).padStart(4, "0")}`;
}

export const newItem = (): LineItem => ({ id: uid(), title: "", description: "", qty: 1, rate: 0 });

// ---------- form options

export const TERMS: { label: string; days: number | null }[] = [
  { label: "Due on receipt", days: 0 },
  { label: "Net 7", days: 7 },
  { label: "Net 14", days: 14 },
  { label: "Net 30", days: 30 },
  { label: "Net 45", days: 45 },
  { label: "Net 60", days: 60 },
];
export const TAX_RATES = ["0", "5", "7.5", "10", "12.5", "15", "20"];

export function contactsFor(company: string) {
  const people = RECORDS.filter((r) => (r.type === "contact" || r.type === "lead") && r.company === company);
  const seen = new Set<string>();
  return people
    .filter((p) => !seen.has(p.name) && !!seen.add(p.name))
    .map((p) => ({ name: p.name, email: p.email ?? "" }))
    .concat(company === "Northstar Labs" ? [{ name: "Matthew Grey", email: "matgrey@northstarlabs.com" }] : []);
}

export function dealsFor(company: string) {
  const deals = RECORDS.filter((r) => r.type === "deal" && r.company === company).map((d) => d.name.replace(" · ", " • "));
  return company === "Northstar Labs" ? ["Northstar Labs • Product Design", ...deals] : deals;
}

export const COMPANIES = [...new Set(RECORDS.filter((r) => r.type === "company").map((r) => r.name))];
