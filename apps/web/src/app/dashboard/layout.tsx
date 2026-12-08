import type { Metadata } from "next";
import type { ReactNode } from "react";
import { DashboardShell } from "@/components/dashboard/DashboardShell";
import "./dashboard.css";

export const metadata: Metadata = {
  title: {
    default: "Overview — letspeak",
    template: "%s — letspeak",
  },
  description: "letspeak authenticated speaking workspace.",
  robots: { index: false, follow: false },
};

export default function DashboardLayout({ children }: { children: ReactNode }) {
  return <DashboardShell>{children}</DashboardShell>;
}
