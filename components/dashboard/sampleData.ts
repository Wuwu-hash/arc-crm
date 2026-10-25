/* Example workspace for "Explore with sample data" (Figma "07 Dashboard · Sample data"). */

export type Trend = { value: string; up: boolean; note: string };

export const SAMPLE_KPIS: Record<string, { value: string; trend: Trend }> = {
  "Pipeline Value": { value: "$1.24M", trend: { value: "+12.8%", up: true, note: "vs last month" } },
  "Active Leads": { value: "48", trend: { value: "−8.7%", up: false, note: "this month" } },
  "Open Deals": { value: "26", trend: { value: "+14.3%", up: true, note: "vs last month" } },
  Won: { value: "$384K", trend: { value: "+18.6%", up: true, note: "this quarter" } },
};

export const FUNNEL = [
  { label: "Early stage", short: "$378K", value: "$378,000", color: "#60a5fa" },
  { label: "Qualified", short: "$15K", value: "$15,078", color: "#6366f1" },
  { label: "Negotiation", short: "$250K", value: "$250,789", color: "#8b7bfa" },
];

export type DealStatus = "New" | "Contacted" | "Qualified" | "Negotiation" | "Won" | "Lost";

export const STATUS_STYLE: Record<DealStatus, { bg: string; border: string; fg: string }> = {
  New: { bg: "#10243a", border: "#173a59", fg: "#60a5fa" },
  Contacted: { bg: "#171d35", border: "#2b3567", fg: "#818cf8" },
  Qualified: { bg: "#211a35", border: "#40316b", fg: "#a78bfa" },
  Negotiation: { bg: "#2a2412", border: "#4d4118", fg: "#cea500" },
  Won: { bg: "#102a1c", border: "#19472f", fg: "#4ade80" },
  Lost: { bg: "#30171a", border: "#512027", fg: "#f87171" },
};
