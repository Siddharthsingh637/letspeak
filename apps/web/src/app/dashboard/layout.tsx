import type { Metadata } from "next";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { auth } from "@/auth";
import { AuthSessionProvider } from "@/components/auth/AuthSessionProvider";
import { DashboardShell } from "@/components/dashboard/DashboardShell";
import "./dashboard.css";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: {
    default: "Overview — letspeak",
    template: "%s — letspeak",
  },
  description: "letspeak authenticated speaking workspace.",
  robots: { index: false, follow: false },
};

export default async function DashboardLayout({ children }: { children: ReactNode }) {
  const session = await auth();
  if (!session?.user?.userId) {
    redirect("/login?next=/dashboard");
  }
  if (!session.user.onboardingCompleted) {
    redirect("/onboarding");
  }

  return (
    <AuthSessionProvider session={session}>
      <DashboardShell
        initialUser={{
          id: session.user.userId,
          full_name: session.user.name ?? "Learner",
          email: session.user.email ?? "",
          onboarding_completed: session.user.onboardingCompleted,
        }}
      >
        {children}
      </DashboardShell>
    </AuthSessionProvider>
  );
}
