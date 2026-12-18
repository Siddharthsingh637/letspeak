import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { AuthSessionProvider } from "@/components/auth/AuthSessionProvider";
import { OnboardingFlow } from "@/components/onboarding/OnboardingFlow";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Personalize your practice",
  robots: { index: false, follow: false },
};

function safeNextPath(raw: string | string[] | undefined): string {
  const value = typeof raw === "string" ? raw : "";
  if (!value || !value.startsWith("/") || value.startsWith("//")) return "/dashboard";
  return value;
}

export default async function OnboardingPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const session = await auth();
  if (!session?.user?.userId) {
    redirect("/login?next=/onboarding");
  }
  if (session.user.onboardingCompleted) {
    redirect("/dashboard");
  }
  const params = await searchParams;
  const nextPath = safeNextPath(params.next);

  return (
    <AuthSessionProvider session={session}>
      <OnboardingFlow
        initialName={session.user.name ?? ""}
        email={session.user.email ?? ""}
        nextPath={nextPath}
      />
    </AuthSessionProvider>
  );
}
