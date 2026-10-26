/* Mock CRM behind the sample workspace: the Recent deals table, global search and the record peek
   all read from here. The first seven deals are the ones in Figma "07 Dashboard · Sample data". */

import type { DealStatus } from "./sampleData";
import { TODAY } from "./revenueData";

const daysAgo = (n: number) => new Date(TODAY.getFullYear(), TODAY.getMonth(), TODAY.getDate() - n);

export type Deal = {
  id: string;
  lead: string;
  company: string;
  status: DealStatus;
  progress: number;
  source: string;
  sourceIcon: string;
  value: string;
  next: string;
  /** last activity: an email, call, note or stage change. The table's date filter uses this. */
  lastActivity: Date;
  title: string;
};

type Row = [string, string, DealStatus, number, string, string, string, string, number, string, string?];
// lead, company, status, progress, source, value, next, plan, days since last activity, phone, source icon override
const ROWS: Row[] = [
  ["Olivia Carter", "Northstar Labs", "New", 10, "LinkedIn", "$25,000", "Reach out", "Team plan", 0, "+1 415 555 0132"],
  ["Daniel Okafor", "Vertex Health", "Contacted", 30, "Referral", "$225,000", "Schedule call", "Enterprise", 1, "+234 803 555 0147"],
  ["Maya Patel", "Atlas Commerce", "Qualified", 55, "Instagram", "$15,000", "Send proposal", "Pilot", 2, "+44 20 7946 0958"],
  ["Ethan Williams", "Clearpath Logistics", "Negotiation", 80, "Website", "$293,000", "Review terms", "Enterprise", 3, "+1 312 555 0190"],
  ["Sophia Adeyemi", "Lumen Finance", "Won", 100, "LinkedIn", "$285,230", "Begin onboarding", "Annual plan", 5, "+234 805 555 0163"],
  ["James Morgan", "Brightline Systems", "Negotiation", 85, "Website", "$85,000", "Send revised terms", "Expansion", 6, "+1 646 555 0118", "src-website-2"],
  ["Omar Khalid", "PulsePoint", "Contacted", 20, "Referral", "$6,700", "Qualification", "Starter", 8, "+971 4 555 0175", "src-facebook"],
  ["Chloé Dubois", "Meridian Bank", "Qualified", 50, "Website", "$64,000", "Book demo", "Team plan", 11, "+33 1 55 50 01 27"],
  ["Tunde Bakare", "Kitepay", "New", 5, "Referral", "$18,500", "Intro call", "Pilot", 13, "+234 802 555 0181"],
  ["Hannah Lee", "Northstar Labs", "Negotiation", 75, "LinkedIn", "$142,000", "Legal review", "Enterprise", 17, "+1 415 555 0177"],
  ["Lucas Schmidt", "Vertex Health", "Won", 100, "Website", "$96,400", "Kickoff call", "Expansion", 21, "+49 30 5555 0142"],
  ["Amara Nwosu", "Orbit Freight", "Contacted", 25, "Instagram", "$12,800", "Follow up", "Starter", 27, "+234 809 555 0126"],
  ["Zoë Müller", "Fjord Analytics", "Qualified", 45, "LinkedIn", "$58,000", "Send case study", "Team plan", 34, "+47 22 55 50 19"],
  ["Rafael Gómez", "Solstice Energy", "New", 10, "Facebook", "$31,000", "Reach out", "Pilot", 41, "+34 91 555 0164"],
  ["Priya Raman", "Atlas Commerce", "Negotiation", 70, "Referral", "$210,000", "Pricing call", "Enterprise", 48, "+91 22 5555 0139"],
  ["Kwame Mensah", "PulsePoint", "Qualified", 40, "Website", "$22,750", "Product tour", "Team plan", 55, "+233 30 555 0158"],
  ["Isabella Rossi", "Lumen Finance", "Contacted", 20, "LinkedIn", "$47,300", "Schedule call", "Expansion", 63, "+39 06 5555 0171"],
  ["Noah Kim", "Brightline Systems", "Won", 100, "Website", "$133,000", "Begin onboarding", "Annual plan", 72, "+1 646 555 0193"],
  ["Fatima Bello", "Kitepay", "Negotiation", 85, "Referral", "$76,900", "Final terms", "Enterprise", 84, "+234 806 555 0115"],
  ["Alexander Montgomery-Whitfield", "Clearpath Logistics", "Qualified", 60, "LinkedIn", "$310,000", "Security review", "Enterprise", 95, "+1 312 555 0146"],
  ["Mei Chen", "Harbor & Co.", "New", 5, "Instagram", "$9,200", "Reach out", "Starter", 112, "+65 6555 0124"],
  ["Samuel Owusu", "Vertex Health", "Contacted", 30, "Website", "$54,600", "Send pricing", "Team plan", 140, "+233 24 555 0187"],
  ["Elena Petrova", "Meridian Bank", "Won", 100, "LinkedIn", "$188,000", "Renewal check-in", "Annual plan", 175, "+44 20 7946 0412"],
  ["Jonas Berg", "Fjord Analytics", "Contacted", 15, "Facebook", "$14,000", "Follow up", "Starter", 220, "+47 22 55 50 63"],
  ["Grace Adeyemi", "Orbit Freight", "Qualified", 50, "Referral", "$41,500", "Proposal", "Expansion", 290, "+234 801 555 0199"],
  ["Liam O'Connor", "Solstice Energy", "Won", 100, "Website", "$67,800", "Case study", "Annual plan", 380, "+353 1 555 0136"],
];

const SOURCE_ICON: Record<string, string> = {
  LinkedIn: "src-linkedin",
  Referral: "src-referral",
  Instagram: "src-instagram",
  Website: "src-website",
  Facebook: "src-facebook",
};

const slug = (s: string) =>
  s
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");

const DOMAINS: Record<string, string> = {
  "Harbor & Co.": "harborco.com",
  "Northstar Labs": "northstarlabs.io",
  "Vertex Health": "vertexhealth.com",
  "Atlas Commerce": "atlascommerce.co",
  "Clearpath Logistics": "clearpath.io",
  "Lumen Finance": "lumen.finance",
  "Brightline Systems": "brightline.systems",
  PulsePoint: "pulsepoint.ae",
  "Meridian Bank": "meridianbank.fr",
  Kitepay: "kitepay.io",
  "Orbit Freight": "orbitfreight.ng",
  "Fjord Analytics": "fjord.no",
  "Solstice Energy": "solstice.energy",
};

const emailFor = (name: string, company: string) => {
  const [first, ...rest] = slug(name).split("-");
  return `${first}${rest.length ? "." + rest[rest.length - 1] : ""}@${DOMAINS[company]}`;
};

export const DEALS: Deal[] = ROWS.map(([lead, company, status, progress, source, value, next, plan, days, , icon]) => ({
  id: slug(`${company}-${lead}`),
  lead,
  company,
  status,
  progress,
  source,
  sourceIcon: icon ?? SOURCE_ICON[source],
  value,
  next,
  lastActivity: daysAgo(days),
  title: `${company} · ${plan}`,
}));

// ---------- records for global search and the peek panel

export type RecordType = "lead" | "deal" | "company" | "contact" | "invoice";

export type CrmRecord = {
  type: RecordType;
  id: string;
  name: string;
  /** extra text search also matches: emails, phone numbers, companies… */
  also: string[];
  email?: string;
  phone?: string;
  company?: string;
  status?: DealStatus;
  value?: string;
  stage?: string;
  amount?: string;
  due?: string;
  invoiceState?: "Paid" | "Due" | "Overdue";
  detail?: string;
};

const LEADS: CrmRecord[] = ROWS.map(([lead, company, status, , , , , , , phone]) => ({
  type: "lead",
  id: slug(lead),
  name: lead,
  company,
  status,
  email: emailFor(lead, company),
  phone,
  also: [company, emailFor(lead, company), phone],
}));

const DEAL_RECORDS: CrmRecord[] = DEALS.map((d) => ({
  type: "deal",
  id: d.id,
  name: d.title,
  value: d.value,
  stage: d.status,
  status: d.status,
  company: d.company,
  detail: `Lead: ${d.lead} · Next: ${d.next}`,
  also: [d.lead, d.company, d.next],
}));

const INDUSTRY: Record<string, string> = {
  "Northstar Labs": "Biotech",
  "Vertex Health": "Healthcare",
  "Atlas Commerce": "E-commerce",
  "Clearpath Logistics": "Logistics",
  "Lumen Finance": "Fintech",
  "Brightline Systems": "Software",
  PulsePoint: "Media",
  "Meridian Bank": "Banking",
  Kitepay: "Payments",
  "Orbit Freight": "Logistics",
  "Fjord Analytics": "Data",
  "Solstice Energy": "Energy",
  "Harbor & Co.": "Retail",
};

const COMPANIES: CrmRecord[] = Object.keys(DOMAINS).map((company) => {
  const deals = DEALS.filter((d) => d.company === company);
  return {
    type: "company",
    id: slug(company),
    name: company,
    detail: `${INDUSTRY[company]} · ${deals.length} deal${deals.length === 1 ? "" : "s"}`,
    also: [DOMAINS[company], INDUSTRY[company]],
  };
});

const CONTACTS: CrmRecord[] = (
  [
    ["Ngozi Eze", "Kitepay", "CFO", "+234 803 555 0221"],
    ["José Álvarez", "Atlas Commerce", "Head of Operations", "+34 91 555 0238"],
    ["Björn Lindqvist", "Fjord Analytics", "CTO", "+47 22 55 50 84"],
    ["Aisha Danjuma", "Lumen Finance", "Procurement lead", "+234 807 555 0242"],
    ["Ryan Patel", "Northstar Labs", "VP Engineering", "+1 415 555 0256"],
    ["Claire Fontaine", "Meridian Bank", "COO", "+33 1 55 50 02 61"],
    ["Marcus Johnson", "Clearpath Logistics", "Fleet manager", "+1 312 555 0273"],
    ["Yuki Tanaka", "Brightline Systems", "Product manager", "+1 646 555 0289"],
    ["Efua Asante", "Vertex Health", "Clinical director", "+233 30 555 0294"],
    ["Diego Ferreira", "Solstice Energy", "Partnerships", "+34 91 555 0305"],
  ] as const
).map(([name, company, role, phone]) => ({
  type: "contact",
  id: slug(name),
  name,
  company,
  phone,
  email: emailFor(name, company),
  detail: `${role} · ${company}`,
  also: [company, role, emailFor(name, company), phone],
}));

/* Figma "Invoices · List": the invoices besides the featured INV-0231 (which lives in invoices/invoiceData).
   Days are relative to today: due in `dueIn` days (negative = past), issued `issuedAgo` days ago; drafts have neither. */
export type InvoiceSeed = {
  number: string;
  company: string;
  amount: number;
  dueIn: number | null;
  issuedAgo: number | null;
  status: "Draft" | "Sent" | "Viewed" | "Partially paid" | "Paid" | "Overdue";
  paidPct: number;
};
export const INVOICE_SEEDS: InvoiceSeed[] = (
  [
    ["INV-0242", "Northstar Labs", 12400, 8, 6, "Sent", 0],
    ["INV-0241", "Vertex Health", 8250, 6, 8, "Viewed", 0],
    ["INV-0240", "Atlas Commerce", 3600, 3, 11, "Partially paid", 50],
    ["INV-0239", "Clearpath Logistics", 5900, 0, 14, "Viewed", 0],
    ["INV-0238", "Lumen Finance", 14800, -2, 16, "Paid", 100],
    ["INV-0237", "HarborWorks", 4120, -9, 23, "Overdue", 0],
    ["INV-0236", "Brightline Systems", 22500, -11, 25, "Paid", 100],
    ["INV-0235", "Vertex Health", 3980, -21, 36, "Overdue", 0],
    ["INV-0234", "GreenPulse", 6300, -14, 28, "Paid", 100],
    ["INV-0233", "TechHive", 9750, null, null, "Draft", 0],
    ["INV-0232", "Skyline Ventures", 1740, -17, 31, "Paid", 100],
  ] as const
).map(([number, company, amount, dueIn, issuedAgo, status, paidPct]) => ({ number, company, amount, dueIn, issuedAgo, status, paidPct }));

const INVOICES: CrmRecord[] = INVOICE_SEEDS.map((inv) => {
  const due = inv.dueIn === null ? "Not sent" : daysAgo(-inv.dueIn).toLocaleDateString("en-US", { month: "short", day: "numeric" });
  const amount = `$${inv.amount.toLocaleString("en-US")}`;
  return {
    type: "invoice",
    id: inv.number.toLowerCase(),
    name: `${inv.number} · ${inv.company}`,
    company: inv.company,
    amount,
    due,
    invoiceState: inv.status === "Paid" ? "Paid" : inv.status === "Overdue" ? "Overdue" : "Due",
    also: [inv.company, amount],
  };
});

export const RECORDS: CrmRecord[] = [...LEADS, ...DEAL_RECORDS, ...COMPANIES, ...CONTACTS, ...INVOICES];

export const findRecord = (type: string, id: string) => RECORDS.find((r) => r.type === type && r.id === id) ?? null;

// ---------- quick actions and pages (always searchable, sample data or not)

export type ActionId =
  | "create-lead"
  | "import-contacts"
  | "connect-email"
  | "invite-people"
  | "explore-sample"
  | "ask-pip"
  | `go-${string}`;

export type Action = { type: "action"; id: ActionId; name: string; hint: string; also: string[]; icon: string };

const PAGES = ["Overview", "Leads", "Companies", "Deals", "Contacts", "Invoices", "Activities", "Tasks", "Reports", "Analytics"];
const PAGE_ICON: Record<string, string> = {
  Overview: "layout-4",
  Leads: "group-3",
  Companies: "building-3",
  Deals: "handshake",
  Contacts: "contacts-3",
  Invoices: "document-2",
  Activities: "timeline",
  Tasks: "list-check-3",
  Reports: "chart-pie-2",
  Analytics: "chart-vertical",
};

export const ACTIONS: Action[] = [
  { type: "action", id: "create-lead", name: "Create lead", hint: "Action", also: ["new lead", "add lead", "add person"], icon: "user-add-2" },
  { type: "action", id: "import-contacts", name: "Import contacts", hint: "Action", also: ["csv", "upload", "contacts"], icon: "file-export" },
  { type: "action", id: "connect-email", name: "Connect email", hint: "Action", also: ["gmail", "outlook", "inbox"], icon: "timeline" },
  { type: "action", id: "invite-people", name: "Invite people", hint: "Action", also: ["team", "teammates", "invite"], icon: "user-add-2" },
  { type: "action", id: "explore-sample", name: "Explore with sample data", hint: "Action", also: ["demo", "example"], icon: "chart-bar" },
  ...PAGES.map((p) => ({
    type: "action" as const,
    id: `go-${p.toLowerCase()}` as ActionId,
    name: `Go to ${p}`,
    hint: "Page",
    also: [p],
    icon: PAGE_ICON[p],
  })),
];
