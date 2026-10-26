import type { Metadata } from "next";
import { DashboardShell } from "@/components/dashboard/DashboardShell";
import { ReplayOnboarding } from "@/components/dashboard/ReplayOnboarding";
import { InvoicesList } from "@/components/dashboard/invoices/InvoicesList";

export const metadata: Metadata = { title: "Invoices · Arc" };

export default function InvoicesPage() {
  return (
    <>
      <DashboardShell page="custom" active="Invoices">
        <InvoicesList />
      </DashboardShell>
      <ReplayOnboarding />
    </>
  );
}
