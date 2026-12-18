import type { Metadata } from "next";
import { AiAssistant } from "@/components/AiAssistant";
// import { Experience } from "@/components/Experience";
import { Faq } from "@/components/Faq";
import { Features } from "@/components/Features";
import { FinalCta } from "@/components/FinalCta";
import { Footer } from "@/components/Footer";
import { Hero } from "@/components/Hero";
import { HowItWorks } from "@/components/HowItWorks";
import { Problem } from "@/components/Problem";
import { SiteNav } from "@/components/SiteNav";

export const metadata: Metadata = {
  alternates: {
    canonical: "/",
  },
};

export default function Home() {
  return (
    <>
      <SiteNav />
      <main>
        <Hero />
        {/* <Experience /> */}
        <Problem />
        <HowItWorks />
        <Features />
        <AiAssistant />
        <Faq />
        <FinalCta />
      </main>
      <Footer />
    </>
  );
}
