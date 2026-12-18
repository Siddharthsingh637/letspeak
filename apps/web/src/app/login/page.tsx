import type { Metadata } from "next";
import { Suspense } from "react";
import { isGoogleAuthEnabled } from "@/auth";
import { AuthSessionProvider } from "@/components/auth/AuthSessionProvider";
import { AuthShell } from "@/components/auth/AuthShell";
import { LoginForm } from "@/components/auth/LoginForm";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Log in",
  description: "Sign in to letspeak with your email or Google account to spin your next topic.",
  robots: { index: false, follow: false },
};

export default function LoginPage() {
  const googleEnabled = isGoogleAuthEnabled();
  return (
    <AuthSessionProvider>
      <AuthShell
        imageSrc="/landing-pages/secret-pathways-assets/generated/kage-lantern-court.webp"
        imageAlt="A court of glowing stone lanterns at night"
        quote="“The gate does not close behind you.”"
        quoteCite="Your next conversation is waiting"
      >
        <Suspense fallback={null}>
          <LoginForm googleEnabled={googleEnabled} />
        </Suspense>
      </AuthShell>
    </AuthSessionProvider>
  );
}
