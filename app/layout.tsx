import type { Metadata, Viewport } from "next";
import { GeistSans } from "geist/font/sans";
import { GeistMono } from "geist/font/mono";
import { MeasureTool } from "@/components/dev/MeasureTool";
import { OnboardingDraftProvider } from "@/components/onboarding/OnboardingDraft";
import "./globals.css";

export const metadata: Metadata = {
  title: "Arc",
  description: "Arc CRM",
};

export const viewport: Viewport = {
  // the nav bar's colour, so the browser's own bars blend into it on phones
  themeColor: "#161616",
  viewportFit: "cover",
  colorScheme: "dark",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${GeistSans.variable} ${GeistMono.variable}`}>
      <body>
        {/* the onboarding draft lives up here so the dashboard can greet the workspace it just set up */}
        <OnboardingDraftProvider>{children}</OnboardingDraftProvider>
        {process.env.NODE_ENV === "development" && <MeasureTool />}
      </body>
    </html>
  );
}
