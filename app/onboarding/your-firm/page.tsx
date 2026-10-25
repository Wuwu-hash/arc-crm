import type { Metadata } from "next";
import { YourFirmStep } from "./YourFirmStep";

export const metadata: Metadata = { title: "Your firm · Arc" };

export default function YourFirmPage() {
  return <YourFirmStep />;
}
