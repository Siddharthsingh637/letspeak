import type { Metadata } from "next";
import { ProgressView } from "@/components/progress/ProgressView";

export const metadata: Metadata = {
  title: "My Progress",
};

export default function ProgressPage() {
  return <ProgressView />;
}
