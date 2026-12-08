import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  distDir: process.env.NEXT_DIST_DIR || ".next",
  experimental: {
    // The threeui barrel re-exports its whole component library; importing
    // KageLandingPage from the root otherwise drags unrelated Vite-style
    // asset modules into the webpack build. Optimize imports so only the
    // used component's module graph is bundled.
    optimizePackageImports: ["@designcodeio/threeui"],
  },
};

export default nextConfig;
