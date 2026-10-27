import type { Metadata } from "next";
import { DashboardShell } from "@/components/dashboard/DashboardShell";
import { PipPage } from "@/components/dashboard/pip/PipPage";

export const metadata: Metadata = { title: "Pip · Arc" };

export default function Pip() {
  return (
    <DashboardShell page="custom" active="Pip">
      <PipPage />
    </DashboardShell>
  );
}
