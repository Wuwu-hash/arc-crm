/* The Leads page (Figma "Leads"): the 18 leads in the frame, plus the dates the filters and sorts need. */

import type { DealStatus } from "./sampleData";
import { TODAY } from "./revenueData";

const day = (offset: number) => new Date(TODAY.getFullYear(), TODAY.getMonth(), TODAY.getDate() + offset);

export type Lead = {
  id: string;
  name: string;
  company: string;
  status: DealStatus;
  progress: number;
  source: string;
  value: number;
  next: string;
  createdAt: Date;
  nextDue: Date;
};

export const SOURCE_ICON: Record<string, string> = {
  LinkedIn: "/dashboard/sample/src-linkedin.svg",
  Referral: "/dashboard/sample/src-referral.svg",
  Instagram: "/dashboard/sample/src-instagram.svg",
  Website: "/dashboard/sample/src-website.svg",
  Facebook: "/dashboard/sample/src-facebook.svg",
  Email: "/dashboard/leads/cold-email.svg",
  "Cold email": "/dashboard/leads/cold-email.svg",
  Twitter: "/dashboard/leads/x.svg",
};

// name, company, status, progress, source, value, next step, created (days ago), next step due (days from today)
type Row = [string, string, DealStatus, number, string, number, string, number, number];
const ROWS: Row[] = [
  ["Olivia Carter", "Northstar Labs", "New", 10, "LinkedIn", 25000, "Reach out", 1, 2],
  ["Daniel Okafor", "Vertex Health", "Contacted", 30, "Referral", 225000, "Schedule call", 2, 1],
  ["Maya Patel", "Atlas Commerce", "Qualified", 55, "Instagram", 15000, "Send proposal", 4, 3],
  ["Ethan Williams", "Clearpath Logistics", "Negotiation", 80, "Website", 293000, "Review terms", 5, 0],
  ["Sophia Adeyemi", "Lumen Finance", "Won", 100, "LinkedIn", 285230, "Begin onboarding", 7, 5],
  ["James Morgan", "Brightline Systems", "Negotiation", 85, "Website", 85000, "Send revised terms", 9, 2],
  ["Aisha Bello", "HarborWorks", "Lost", 0, "Facebook", 9000, "Archive lead", 12, 14],
  ["Carlos Mendez", "GreenPulse", "Negotiation", 45, "LinkedIn", 12500, "Follow up scheduled", 15, 4],
  ["Sofia Kim", "TechHive", "Won", 100, "Email", 18000, "Contract signed", 19, 9],
  ["Liam O'Connor", "EcoBuild", "Lost", 0, "Referral", 5400, "Review feedback", 24, 21],
  ["Nina Patel", "QuantumLeap", "Qualified", 75, "Twitter", 20000, "Demo scheduled", 28, 6],
  ["Ethan Ross", "BrightPath", "Contacted", 30, "Instagram", 7800, "Initial contact", 33, 8],
  ["Maya Chen", "Skyline Ventures", "Negotiation", 100, "LinkedIn", 15600, "Onboarding", 38, 1],
  ["Jamal Thompson", "NexGen Solutions", "Qualified", 0, "Facebook", 4200, "Lead archived", 45, 30],
  ["Isabella Rossi", "NovaWave", "Negotiation", 60, "Cold email", 11300, "Proposal sent", 52, 7],
  ["Sofia Martinez", "TechSphere", "Negotiation", 60, "Cold email", 11300, "Proposal sent", 61, 10],
  ["Matt Marine", "TechSpace", "Negotiation", 60, "Cold email", 11300, "Proposal sent", 75, 12],
  ["Omar Khalid", "PulsePoint", "Contacted", 20, "Referral", 6700, "Qualification", 96, 3],
];

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-");

export const LEADS: Lead[] = ROWS.map(([name, company, status, progress, source, value, next, created, due]) => ({
  id: slug(name),
  name,
  company,
  status,
  progress,
  source,
  value,
  next,
  createdAt: day(-created),
  nextDue: day(due),
}));

export const money = (v: number) => `$${v.toLocaleString("en-US")}`;

/** "48,000" or "$48,000.50" from the create-lead modal → 48000 */
export const parseMoney = (s: string) => Number(s.replace(/[^\d.]/g, "")) || 0;
