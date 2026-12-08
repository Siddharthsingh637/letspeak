import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthShell } from "@/components/auth/AuthShell";
import { LoginForm } from "@/components/auth/LoginForm";

export const metadata: Metadata = {
  title: "Log in — letspeak",
  description: "Log in to letspeak to spin your next topic and meet your speaking partner.",
};

export default function LoginPage() {
  return (
    <AuthShell
      imageSrc="/landing-pages/secret-pathways-assets/generated/kage-lantern-court.webp"
      imageAlt="A court of glowing stone lanterns at night"
      quote="“The gate does not close behind you.”"
      quoteCite="Your next conversation is waiting"
    >
      <Suspense fallback={null}>
        <LoginForm />
      </Suspense>
    </AuthShell>
  );
}
