import type { Metadata } from "next";
import { DashboardShell } from "@/components/dashboard/DashboardShell";
import { ReplayOnboarding } from "@/components/dashboard/ReplayOnboarding";

export const metadata: Metadata = { title: "Leads · Arc" };

export default function LeadsPage() {
  return (
    <>
      <DashboardShell page="leads" />
      <ReplayOnboarding />
    </>
  );
}
