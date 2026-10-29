import type { Metadata } from "next";
import { DashboardShell } from "@/components/dashboard/DashboardShell";
import { ReplayOnboarding } from "@/components/dashboard/ReplayOnboarding";
import { ContactsView } from "@/components/dashboard/contacts/ContactsView";

export const metadata: Metadata = { title: "Contacts · Arc" };

export default function ContactsPage() {
  return (
    <>
      <DashboardShell page="custom" active="Contacts">
        <ContactsView />
      </DashboardShell>
      <ReplayOnboarding />
    </>
  );
}
