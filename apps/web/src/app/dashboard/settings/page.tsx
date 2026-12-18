import type { Metadata } from "next";
import { isGoogleAuthEnabled } from "@/auth";
import { SettingsView } from "@/components/settings/SettingsView";

export const metadata: Metadata = {
  title: "Settings",
};

export default async function SettingsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const tabParam = typeof params.tab === "string" ? params.tab : undefined;
  const linkedParam = typeof params.linked === "string" ? params.linked : undefined;
  const linkErrorParam = typeof params.linkError === "string" ? params.linkError : undefined;
  const initialTab =
    tabParam === "profile" ||
    tabParam === "learning" ||
    tabParam === "account" ||
    tabParam === "appearance"
      ? tabParam
      : undefined;

  return (
    <SettingsView
      googleEnabled={isGoogleAuthEnabled()}
      initialTab={initialTab}
      initialLinkNotice={
        linkedParam === "google" ? "Your Google account is now linked to your profile." : undefined
      }
      initialLinkError={linkErrorParam}
    />
  );
}
