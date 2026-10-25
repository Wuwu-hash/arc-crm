import type { Metadata } from "next";
import { HowYouSellStep } from "./HowYouSellStep";

export const metadata: Metadata = { title: "How you sell · Arc" };

export default function HowYouSellPage() {
  return <HowYouSellStep />;
}
