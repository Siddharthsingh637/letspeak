import type { Metadata } from "next";
import { Suspense } from "react";
import { SpeakMatchView } from "@/components/speak/SpeakMatchView";

export const metadata: Metadata = {
  title: "Speak & Match",
};

export default function SpeakPage() {
  return (
    <Suspense fallback={<div className="ls-page">Loading Speak &amp; Match…</div>}>
      <SpeakMatchView />
    </Suspense>
  );
}
