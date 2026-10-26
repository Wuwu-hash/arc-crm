import type { Metadata } from "next";
import { DashboardShell } from "@/components/dashboard/DashboardShell";
import { ReplayOnboarding } from "@/components/dashboard/ReplayOnboarding";
import { InvoiceDetails } from "@/components/dashboard/invoices/InvoiceDetails";

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  return { title: `${id.toUpperCase()} · Arc` };
}

export default async function InvoicePage({ params }: Props) {
  const { id } = await params;
  return (
    <>
      <DashboardShell page="custom" active="Invoices">
        <InvoiceDetails id={id} />
      </DashboardShell>
      <ReplayOnboarding />
    </>
  );
}
