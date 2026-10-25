import type { Metadata } from "next";
import { ReviewStep } from "./ReviewStep";

export const metadata: Metadata = { title: "You're all set · Arc" };

export default function ReviewPage() {
  return <ReviewStep />;
}
