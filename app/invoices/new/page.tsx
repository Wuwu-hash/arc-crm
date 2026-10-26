import type { Metadata } from "next";
import { DashboardShell } from "@/components/dashboard/DashboardShell";
import { ReplayOnboarding } from "@/components/dashboard/ReplayOnboarding";
import { InvoiceForm } from "@/components/dashboard/invoices/InvoiceForm";

export const metadata: Metadata = { title: "New invoice · Arc" };

export default function NewInvoicePage() {
  return (
    <>
      <DashboardShell page="custom" active="Invoices">
        <InvoiceForm />
      </DashboardShell>
      <ReplayOnboarding />
    </>
  );
}
