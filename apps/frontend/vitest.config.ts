import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import path from "node:path";

export default defineConfig({
  plugins: [react()],
  test: {
    environment: "jsdom",
    globals: true,
    setupFiles: ["./tests/setup.ts"],
    exclude: ["**/node_modules/**", "**/dist/**", "e2e/**"],
    // Seed the one required env var so importing modules that transitively
    // pull in lib/env.ts (which parses process.env at load) doesn't throw.
    // Matches the base URL the MSW fixture handlers already default to.
    env: {
      NEXT_PUBLIC_API_URL: "https://api.example.com",
    },
    pool: "forks",
    coverage: {
      provider: "v8",
      reporter: ["text", "html", "json-summary"],
      include: ["hooks/**/*.{ts,tsx}"],
      exclude: ["hooks/**/*.test.{ts,tsx}"],
      thresholds: {
        lines: 65,
        branches: 75,
      },
    },
  },
  resolve: {
    // Ensure a single instance of vitest/axe-core is used so that
    // `vitest-axe` matchers register against the same expect instance
    // and the `vitest-axe/matchers` subpath resolves consistently.
    dedupe: ["vitest-axe", "vitest", "axe-core"],
    alias: {
      "@": path.resolve(__dirname),
      "@delegolabs/ui": path.resolve(__dirname, "../../packages/ui/src/index.ts"),
    },
  },
});