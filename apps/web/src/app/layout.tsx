import type { Metadata } from "next";
import { Instrument_Serif, Onest } from "next/font/google";
import "./globals.css";

const onest = Onest({
  subsets: ["latin"],
  weight: ["300", "400", "500", "600", "700"],
  variable: "--font-onest",
  display: "swap",
});

const instrumentSerif = Instrument_Serif({
  subsets: ["latin"],
  weight: "400",
  style: ["normal", "italic"],
  variable: "--font-instrument-serif",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Let'sSpeak — Speak more. Think faster. Become fluent.",
  description:
    "Let'sSpeak is a social English-speaking practice platform. Discover your interests, spin a topic wheel, get matched with a compatible speaker and talk — live on video.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${onest.variable} ${instrumentSerif.variable}`}>
      <body>{children}</body>
    </html>
  );
}
