import { defineConfig } from "vitest/config";
import type { Plugin } from "vite";
import react from "@vitejs/plugin-react";
import { LEGAL, legalHtml } from "./src/legal/content.ts";

/** Writes privacy.html and terms.html into the build, from the same text the app shows. */
const legalPages = (): Plugin => ({
  name: "legal-pages",
  generateBundle() {
    for (const doc of Object.values(LEGAL)) {
      this.emitFile({ type: "asset", fileName: `${doc.id}.html`, source: legalHtml(doc) });
    }
  },
});

export default defineConfig({
  base: "./", // relative paths so the build works from any folder or static host
  plugins: [react(), legalPages()],
  server: {
    port: 5173,
    proxy: { "/api": "http://localhost:8787" },
  },
  test: {
    // The Firestore rules tests need the emulator: run them with `npm run test:rules`.
    exclude: ["**/node_modules/**", "tests/rules/**"],
  },
});
