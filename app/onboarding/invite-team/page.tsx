import type { Metadata } from "next";
import { InviteTeamStep } from "./InviteTeamStep";

export const metadata: Metadata = { title: "Invite your team · Arc" };

export default function InviteTeamPage() {
  return <InviteTeamStep />;
}
