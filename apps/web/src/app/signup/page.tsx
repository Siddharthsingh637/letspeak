import type { Metadata } from "next";
import { Suspense } from "react";
import { isGoogleAuthEnabled } from "@/auth";
import { AuthSessionProvider } from "@/components/auth/AuthSessionProvider";
import { AuthShell } from "@/components/auth/AuthShell";
import { SignupForm } from "@/components/auth/SignupForm";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Get started",
  description:
    "Join letspeak with your email or Google account, choose your interests, and start speaking English through live conversations.",
  robots: { index: false, follow: false },
};

export default function SignupPage() {
  const googleEnabled = isGoogleAuthEnabled();
  return (
    <AuthSessionProvider>
      <AuthShell
        imageSrc="/landing-pages/secret-pathways-assets/generated/kage-moonwater.webp"
        imageAlt="Moonlight reflected in a still garden pond"
        quote="“One conversation at a time.”"
        quoteCite="Start speaking today"
      >
        <Suspense fallback={null}>
          <SignupForm googleEnabled={googleEnabled} />
        </Suspense>
      </AuthShell>
    </AuthSessionProvider>
  );
}
