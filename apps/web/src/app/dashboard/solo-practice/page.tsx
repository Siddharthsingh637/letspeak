import type { Metadata } from "next";
import { SoloPracticeWorkspace } from "@/components/solo/SoloPracticeWorkspace";

export const metadata: Metadata = {
  title: "Solo Practice",
};

export default function SoloPracticePage() {
  return <SoloPracticeWorkspace />;
}
