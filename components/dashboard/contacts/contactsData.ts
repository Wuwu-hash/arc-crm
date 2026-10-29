/* Example contacts for Figma "Contacts" (classic table + relationship heat). Dates are days before TODAY. */

import { TODAY } from "../revenueData";
import type { DealStatus } from "../sampleData";

export type Heat = "Hot" | "Warm" | "Cooling" | "Cold";
export type ContactStatus = "Active" | "Cooling" | "Unresponsive" | "New";

export type Activity = { daysAgo: number; text: string };

export type Contact = {
  id: string;
  name: string;
  title: string;
  /** the card's shorter title, where the full one wouldn't fit ("Eng Manager") */
  cardTitle?: string;
  company: string;
  cardCompany?: string;
  email: string;
  owner: string;
  /** days since the last email, call or meeting */
  lastDays: number;
  /** how long they usually take to reply, in days; later than this reads red */
  usualReplyDays: number;
  /** the last word was theirs, so a quiet spell isn't late on their side */
  waitingOnUs?: boolean;
  /** a check-in went out from here and they haven't replied yet */
  sent?: boolean;
  status: ContactStatus;
  heat: Heat;
  /** touches per week, oldest first; the last is this week */
  weeks: number[];
  /** Pip's line on the card (Cooling and Cold only) */
  note?: string;
  /** the drawer's Pip card: a heading and why they're in this column */
  whyTitle: string;
  why: string;
  /** the ready-written check-in (Cooling and Cold only) */
  draft?: string;
  deal?: { name: string; stage: DealStatus; value: string };
  activity: Activity[];
};

export const HEATS: Heat[] = ["Hot", "Warm", "Cooling", "Cold"];

export const HEAT_STYLE: Record<
  Heat,
  { color: string; rgb: string; hint: string; date: string; chip: { bg: string; border: string } }
> = {
  Hot: { color: "#fb7a4a", rgb: "251, 122, 74", hint: "Talked this week", date: "#8a8a8a", chip: { bg: "#2d1a12", border: "#55301f" } },
  Warm: { color: "#f5b84a", rgb: "245, 184, 74", hint: "Talked this month", date: "#8a8a8a", chip: { bg: "#2a2412", border: "#4d4118" } },
  Cooling: { color: "#60a5fa", rgb: "96, 165, 250", hint: "Quieter than usual", date: "#60a5fa", chip: { bg: "#10243a", border: "#173a59" } },
  Cold: { color: "#8d9bc2", rgb: "141, 155, 194", hint: "No contact in 2+ weeks", date: "#8d9bc2", chip: { bg: "#1b1f2a", border: "#2e3547" } },
};

export const CONTACT_STATUS_STYLE: Record<ContactStatus, { bg: string; border: string; fg: string }> = {
  Active: { bg: "#102a1c", border: "#19472f", fg: "#4ade80" },
  Cooling: { bg: "#2a2412", border: "#4d4118", fg: "#cea500" },
  Unresponsive: { bg: "#30171a", border: "#512027", fg: "#f87171" },
  New: { bg: "#10243a", border: "#173a59", fg: "#60a5fa" },
};

/** a week's touches as a square's strength: none, faint, mid or full */
export const level = (n: number) => (n <= 0 ? 0 : n <= 2 ? 1 : n <= 4 ? 2 : 3);

/** a week's touches split into emails, calls and meetings (most are emails) */
export function splitWeek(n: number) {
  const meetings = n >= 5 ? 1 : 0;
  const calls = n >= 3 ? Math.round((n - meetings) / 4) : 0;
  return { emails: n - calls - meetings, calls, meetings };
}

const DAY = 86400000;
export const daysAgo = (d: number) => new Date(TODAY.getTime() - d * DAY);
export const monthDay = (d: Date) => d.toLocaleDateString("en-US", { month: "short", day: "numeric" });

/** the Monday that starts week `i` of the last 12 (0 = oldest) */
export function weekStart(i: number) {
  const monday = new Date(TODAY.getTime() - ((TODAY.getDay() + 6) % 7) * DAY);
  return new Date(monday.getTime() - (11 - i) * 7 * DAY);
}

/** "Today", "Yesterday", "3 days ago", "1 week ago" — the table's wording */
export function lastLong(d: number) {
  if (d === 0) return "Today";
  if (d === 1) return "Yesterday";
  if (d === 7 || d === 8) return "1 week ago";
  return `${d} days ago`;
}

/** "Today", "Yesterday", "3d ago", "1w ago", "14d ago" — the card's wording */
export function lastShort(d: number) {
  if (d === 0) return "Today";
  if (d === 1) return "Yesterday";
  if (d === 7 || d === 8) return "1w ago";
  return `${d}d ago`;
}

export const CONTACTS: Contact[] = [
  {
    id: "c-olivia",
    name: "Olivia Carter",
    title: "Head of Product",
    company: "Northstar Labs",
    email: "olivia@northstarlabs.io",
    owner: "You",
    lastDays: 0,
    usualReplyDays: 1,
    status: "Active",
    heat: "Hot",
    weeks: [6, 5, 3, 6, 4, 5, 6, 3, 6, 5, 6, 6],
    whyTitle: "Why Olivia is hot",
    why: "You've talked every week this quarter, and this morning's email got a reply within the hour.",
    deal: { name: "Analytics add-on", stage: "Qualified", value: "$48,000" },
    activity: [
      { daysAgo: 0, text: "Replied to “Rollout plan” within an hour" },
      { daysAgo: 2, text: "Demo for the product team · 30 min" },
      { daysAgo: 6, text: "Opened the pricing page twice" },
    ],
  },
  {
    id: "c-ethan",
    name: "Ethan Cole",
    title: "Engineering Manager",
    cardTitle: "Eng Manager",
    company: "Northstar Labs",
    email: "ethan@northstarlabs.io",
    owner: "Sam Lee",
    lastDays: 0,
    usualReplyDays: 2,
    status: "New",
    heat: "Hot",
    weeks: [0, 0, 0, 0, 3, 4, 3, 5, 4, 5, 6, 5],
    whyTitle: "Why Ethan is hot",
    why: "New this month and already in touch every week, mostly about the API docs Olivia shared.",
    activity: [
      { daysAgo: 0, text: "Asked for the API sandbox keys" },
      { daysAgo: 4, text: "Intro call with Olivia · 25 min" },
    ],
  },
  {
    id: "c-priya",
    name: "Priya Nair",
    title: "COO",
    company: "Lumen Finance",
    email: "priya@lumenfinance.co",
    owner: "You",
    lastDays: 1,
    usualReplyDays: 2,
    status: "Active",
    heat: "Hot",
    weeks: [4, 3, 4, 3, 4, 3, 4, 5, 6, 5, 6, 6],
    whyTitle: "Why Priya is hot",
    why: "Busier than ever: three calls in the last two weeks, all about the March go-live.",
    deal: { name: "Finance ops suite", stage: "Negotiation", value: "$132,000" },
    activity: [
      { daysAgo: 1, text: "Go-live planning call · 45 min" },
      { daysAgo: 5, text: "Signed the security questionnaire" },
      { daysAgo: 9, text: "Pricing review with Leah" },
    ],
  },
  {
    id: "c-hannah",
    name: "Hannah Kim",
    title: "Founder",
    company: "GreenPulse",
    email: "hannah@greenpulse.eco",
    owner: "Ana Ruiz",
    lastDays: 2,
    usualReplyDays: 2,
    status: "New",
    heat: "Hot",
    weeks: [0, 0, 0, 0, 0, 0, 2, 3, 5, 6, 5, 4],
    whyTitle: "Why Hannah is hot",
    why: "Came in through a referral six weeks ago and has booked a call almost every week since.",
    activity: [
      { daysAgo: 2, text: "Booked a follow-up for next Tuesday" },
      { daysAgo: 8, text: "Discovery call · 35 min" },
    ],
  },
  {
    id: "c-tom",
    name: "Tom Becker",
    title: "Finance Lead",
    company: "HarborWorks",
    email: "tom@harborworks.com",
    owner: "You",
    lastDays: 3,
    usualReplyDays: 3,
    status: "Active",
    heat: "Warm",
    weeks: [3, 2, 3, 4, 2, 3, 4, 2, 3, 2, 4, 2],
    whyTitle: "Why Tom is warm",
    why: "Steady: a reply or two every week, right on the usual 3-day pace.",
    activity: [
      { daysAgo: 3, text: "Replied about the annual invoice" },
      { daysAgo: 12, text: "Quarterly check-in · 20 min" },
    ],
  },
  {
    id: "c-leah",
    name: "Leah Mensah",
    title: "Analyst",
    company: "Lumen Finance",
    email: "leah@lumenfinance.co",
    owner: "Sam Lee",
    lastDays: 3,
    usualReplyDays: 3,
    status: "Active",
    heat: "Warm",
    weeks: [2, 3, 0, 3, 4, 3, 2, 0, 3, 4, 2, 2],
    whyTitle: "Why Leah is warm",
    why: "In touch most weeks through Priya's go-live, mostly on the reporting questions.",
    activity: [
      { daysAgo: 3, text: "Sent over the Q3 export" },
      { daysAgo: 9, text: "Pricing review with Priya" },
    ],
  },
  {
    id: "c-marcus",
    name: "Marcus Hill",
    title: "Head of IT",
    company: "TechHive",
    email: "marcus@techhive.dev",
    owner: "Ana Ruiz",
    lastDays: 4,
    usualReplyDays: 4,
    status: "Active",
    heat: "Warm",
    weeks: [2, 0, 3, 2, 3, 0, 4, 3, 2, 3, 0, 2],
    whyTitle: "Why Marcus is warm",
    why: "Every other week or so, which is normal here. The SSO review is still open.",
    activity: [
      { daysAgo: 4, text: "Shared the SSO requirements" },
      { daysAgo: 16, text: "Security review · 50 min" },
    ],
  },
  {
    id: "c-aisha",
    name: "Aisha Bello",
    title: "CTO",
    company: "Brightline Systems",
    email: "aisha@brightline.io",
    owner: "You",
    lastDays: 5,
    usualReplyDays: 5,
    status: "Active",
    heat: "Warm",
    weeks: [0, 3, 2, 0, 3, 4, 3, 2, 0, 3, 2, 3],
    whyTitle: "Why Aisha is warm",
    why: "Replies within the usual 5 days. The pilot wraps up in two weeks.",
    deal: { name: "Engineering pilot", stage: "Contacted", value: "$36,000" },
    activity: [
      { daysAgo: 5, text: "Pilot feedback email" },
      { daysAgo: 13, text: "Pilot kickoff · 30 min" },
    ],
  },
  {
    id: "c-grace",
    name: "Grace Adeyemi",
    title: "Procurement",
    company: "Vertex Health",
    email: "grace@vertexhealth.com",
    owner: "You",
    lastDays: 6,
    usualReplyDays: 6,
    status: "Active",
    heat: "Warm",
    weeks: [2, 2, 0, 3, 2, 3, 2, 3, 2, 0, 3, 2],
    whyTitle: "Why Grace is warm",
    why: "Handles the paperwork for Maya's deal and answers within the week.",
    activity: [
      { daysAgo: 6, text: "Sent the vendor form back" },
      { daysAgo: 21, text: "Meeting with Grace and Maya" },
    ],
  },
  {
    id: "c-maya",
    name: "Maya Okafor",
    title: "VP Operations",
    company: "Vertex Health",
    email: "maya@vertexhealth.com",
    owner: "You",
    lastDays: 9,
    usualReplyDays: 1,
    status: "Cooling",
    heat: "Cooling",
    weeks: [5, 5, 5, 3, 5, 5, 5, 3, 2, 0, 0, 0],
    note: "Usually replies within a day",
    whyTitle: "Why she’s cooling",
    why: "Maya usually replies within a day. She went quiet right after the pricing call on Oct 19, then opened the proposal 3 times. A short check-in usually restarts these.",
    draft:
      "Hi Maya, just checking whether the revised payment terms work for your team. Happy to jump on a quick call this week if that’s easier.",
    deal: { name: "Platform rollout", stage: "Negotiation", value: "$225,000" },
    activity: [
      { daysAgo: 9, text: "Opened the proposal 3 times" },
      { daysAgo: 10, text: "Pricing call · 40 min" },
      { daysAgo: 15, text: "Replied to “Revised terms” within 2 hours" },
      { daysAgo: 21, text: "Meeting with Grace and Maya" },
    ],
  },
  {
    id: "c-lucas",
    name: "Lucas Moreau",
    title: "Ops Director",
    company: "Clearpath Logistics",
    cardCompany: "Clearpath",
    email: "lucas@clearpath.com",
    owner: "Sam Lee",
    lastDays: 7,
    usualReplyDays: 7,
    status: "Cooling",
    heat: "Cooling",
    weeks: [4, 4, 3, 4, 4, 3, 4, 3, 4, 2, 0, 0],
    note: "Last call was 3 weeks ago",
    whyTitle: "Why Lucas is cooling",
    why: "Lucas was on a call every week until three weeks ago. Since then, one short email. A quick agenda for the next call tends to bring these back.",
    draft:
      "Hi Lucas, shall we pick the weekly call back up? I can bring the route-planning numbers we talked about. Does Thursday work?",
    deal: { name: "Fleet tracking", stage: "Qualified", value: "$64,000" },
    activity: [
      { daysAgo: 7, text: "Short reply about holiday cover" },
      { daysAgo: 21, text: "Weekly call · 30 min" },
    ],
  },
  {
    id: "c-noah",
    name: "Noah Fischer",
    title: "Product Lead",
    company: "Atlas Commerce",
    email: "noah@atlascommerce.com",
    owner: "Ana Ruiz",
    lastDays: 7,
    usualReplyDays: 2,
    waitingOnUs: true,
    status: "Cooling",
    heat: "Cooling",
    weeks: [3, 4, 3, 4, 3, 2, 4, 3, 0, 2, 0, 0],
    note: "Waiting on a pricing reply",
    whyTitle: "Why Noah is cooling",
    why: "Noah asked for pricing a week ago and hasn't heard back. He usually replies in 2 days, so the ball is in our court.",
    draft: "Hi Noah, sorry for the wait. Pricing for the 40-seat plan is attached. Happy to walk through it on a call if useful.",
    activity: [
      { daysAgo: 7, text: "Asked for 40-seat pricing" },
      { daysAgo: 14, text: "Product walkthrough · 45 min" },
    ],
  },
  {
    id: "c-daniel",
    name: "Daniel Reyes",
    title: "CFO",
    company: "Atlas Commerce",
    email: "d.reyes@atlascommerce.com",
    owner: "You",
    lastDays: 14,
    usualReplyDays: 3,
    status: "Unresponsive",
    heat: "Cold",
    weeks: [3, 3, 4, 3, 2, 0, 3, 0, 0, 0, 0, 0],
    note: "Deal close date passed",
    whyTitle: "Why Daniel has gone cold",
    why: "The renewal was meant to close last week and Daniel hasn't replied in 14 days. A new date, offered plainly, often gets a yes or no.",
    draft:
      "Hi Daniel, our renewal date slipped past. Would moving it to the end of next month work better? Happy to keep the current terms until then.",
    deal: { name: "Renewal 2027", stage: "Negotiation", value: "$88,000" },
    activity: [
      { daysAgo: 14, text: "Sent the renewal paperwork" },
      { daysAgo: 30, text: "Budget call · 30 min" },
    ],
  },
  {
    id: "c-sofia",
    name: "Sofia Russo",
    title: "Partner",
    company: "Skyline Ventures",
    email: "sofia@skyline.vc",
    owner: "Sam Lee",
    lastDays: 21,
    usualReplyDays: 4,
    status: "Unresponsive",
    heat: "Cold",
    weeks: [2, 3, 2, 0, 2, 0, 0, 0, 0, 0, 0, 0],
    note: "Left Skyline? Email bounced",
    whyTitle: "Why Sofia has gone cold",
    why: "Your last email to sofia@skyline.vc bounced, and LinkedIn shows a new role elsewhere. Worth finding the new address.",
    draft:
      "Hi Sofia, congratulations on the new role! I'd love to stay in touch. Is there a better address for you now?",
    activity: [
      { daysAgo: 21, text: "Email bounced: mailbox not found" },
      { daysAgo: 40, text: "Coffee catch-up" },
    ],
  },
];

/** late once the quiet spell passes their usual reply time (and the next move isn't ours) */
export const isLate = (c: Contact) => !c.waitingOnUs && c.lastDays > c.usualReplyDays;

/** the classic table's order (Figma "Contacts · Classic · Table") */
export const TABLE_ORDER = [
  "c-maya", "c-olivia", "c-daniel", "c-priya", "c-tom", "c-aisha", "c-lucas",
  "c-hannah", "c-marcus", "c-sofia", "c-ethan", "c-grace", "c-noah", "c-leah",
];

export const OWNERS = [...new Set(CONTACTS.map((c) => c.owner))];
export const COMPANIES = [...new Set(CONTACTS.map((c) => c.company))].sort();
