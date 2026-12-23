import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    ".next-*/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    "mobile/**",
    "scratch/**",
    "qa-verification/**",
    "prisma/generated-client/**",
    "coverage/**",
    "playwright-report/**",
    "test-report/**",
    "test-results/**",
    "Testing/**",
    "Final testing/**",
    "archive/**",
  ]),
]);

export default eslintConfig;
