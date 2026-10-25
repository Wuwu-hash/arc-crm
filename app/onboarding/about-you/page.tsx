import type { Metadata } from "next";
import { OnboardingShell } from "@/components/onboarding/OnboardingShell";
import { ProfilePreview } from "@/components/onboarding/ProfilePreview";
import { AboutYouForm } from "./AboutYouForm";

export const metadata: Metadata = { title: "About you · Arc" };

// Until auth is wired up, this stands in for the signed-up user.
const signedUpUser = {
  name: "",
  email: "",
  emailVerified: false,
  role: "",
  photo: null as string | null,
};

export default function AboutYouPage() {
  return (
    <OnboardingShell
      step={1}
      totalSteps={5}
      // you, appearing in Arc as you fill the form; the 3D room starts at step 02
      preview={<ProfilePreview />}
    >
      <AboutYouForm user={signedUpUser} />
    </OnboardingShell>
  );
}
