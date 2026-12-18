import type { Metadata } from "next";
import { Onest } from "next/font/google";
import { getSiteUrl } from "@/lib/seo";
import "./globals.css";

const onest = Onest({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-onest",
  display: "swap",
});

const SITE_TITLE = "letspeak — Speak more. Think faster. Become fluent.";
const SITE_DESCRIPTION =
  "letspeak is a social English-speaking practice platform. Discover your interests, spin a topic, get matched with a compatible speaker and talk — live on video.";

export const metadata: Metadata = {
  metadataBase: getSiteUrl(),
  title: {
    default: SITE_TITLE,
    template: "%s — letspeak",
  },
  description: SITE_DESCRIPTION,
  applicationName: "letspeak",
  icons: {
    icon: [{ url: "/Logo.png", type: "image/png" }],
    shortcut: [{ url: "/Logo.png", type: "image/png" }],
    apple: [{ url: "/Logo.png", type: "image/png" }],
  },
  openGraph: {
    type: "website",
    siteName: "letspeak",
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
    url: "/",
  },
  twitter: {
    card: "summary_large_image",
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
  },
  robots: {
    index: true,
    follow: true,
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={onest.variable}>
      <body>{children}</body>
    </html>
  );
}
