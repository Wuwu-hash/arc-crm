import type { Metadata } from "next";
import { DashboardShell } from "@/components/dashboard/DashboardShell";
import { ReplayOnboarding } from "@/components/dashboard/ReplayOnboarding";

export const metadata: Metadata = { title: "Overview · Arc" };

export default function DashboardPage() {
  return (
    <>
      <DashboardShell gettingStarted />
      <ReplayOnboarding />
    </>
  );
}
