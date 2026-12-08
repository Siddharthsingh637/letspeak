import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthShell } from "@/components/auth/AuthShell";
import { SignupForm } from "@/components/auth/SignupForm";

export const metadata: Metadata = {
  title: "Get started — letspeak",
  description:
    "Create a letspeak account, choose your interests, and start speaking English through live conversations.",
};

export default function SignupPage() {
  return (
    <AuthShell
      imageSrc="/landing-pages/secret-pathways-assets/generated/kage-moonwater.webp"
      imageAlt="Moonlight reflected in a still garden pond"
      quote="“One conversation at a time.”"
      quoteCite="Start speaking today"
    >
      <Suspense fallback={null}>
        <SignupForm />
      </Suspense>
    </AuthShell>
  );
}
