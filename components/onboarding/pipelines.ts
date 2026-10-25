/** Starting pipelines offered on step 03. Stages can be renamed or reordered later. */
export const PIPELINES = [
  { id: "b2b", name: "B2B sales", stages: ["Lead", "Qualified", "Demo", "Proposal", "Won"] },
  { id: "agency", name: "Agency & services", stages: ["Inquiry", "Discovery", "Proposal", "Signed"] },
  { id: "real-estate", name: "Real estate", stages: ["Enquiry", "Viewing", "Offer", "Closed"] },
  { id: "scratch", name: "Start from scratch", stages: [] },
] as const;

export type Pipeline = (typeof PIPELINES)[number];

// Open stages take these in order; the closing stage (Won, Signed…) is always green.
const OPEN_COLORS = ["#60a5fa", "#a78bfa", "#cea500", "#fb923c"];
const CLOSED_COLOR = "#4ade80";

export function stageColor(index: number, count: number) {
  return index === count - 1 ? CLOSED_COLOR : OPEN_COLORS[index % OPEN_COLORS.length];
}
