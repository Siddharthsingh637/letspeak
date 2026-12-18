import { FlatCompat } from "@eslint/eslintrc";
import { defineConfig, globalIgnores } from "eslint/config";

const compat = new FlatCompat({ baseDirectory: import.meta.dirname });

export default defineConfig([
  ...compat.extends("next/core-web-vitals", "next/typescript"),
  // public/** holds the byte-verified Kage assets copied from
  // @designcodeio/threeui (including three.min.js) — third-party files that
  // must not be linted or modified.
  globalIgnores([".next/**", ".next*/**", "out/**", "build/**", "next-env.d.ts", "public/**"]),
]);
