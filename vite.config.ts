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

/**
 * The live address, for full links in previews and for Google's sitemap: SITE_URL if set,
 * else the address Vercel gives the project. Without either (local builds), links stay relative.
 */
const siteUrl = (() => {
  const raw = process.env.SITE_URL || process.env.VERCEL_PROJECT_PRODUCTION_URL || "";
  if (!raw) return "";
  return (/^https?:\/\//.test(raw) ? raw : `https://${raw}`).replace(/\/+$/, "");
})();

/** Full preview links, canonical address, robots.txt and sitemap.xml (pages Google should list). */
const searchReady = (): Plugin => ({
  name: "search-ready",
  transformIndexHtml(html) {
    if (!siteUrl) return html;
    return html
      .replace('content="og-image.jpg"', `content="${siteUrl}/og-image.jpg"`)
      .replace("</head>", `    <meta property="og:url" content="${siteUrl}/" />\n    <link rel="canonical" href="${siteUrl}/" />\n  </head>`);
  },
  generateBundle() {
    const robots = ["User-agent: *", "Allow: /", "Disallow: /api/", ...(siteUrl ? [`Sitemap: ${siteUrl}/sitemap.xml`] : [])].join("\n") + "\n";
    this.emitFile({ type: "asset", fileName: "robots.txt", source: robots });
    if (!siteUrl) return;
    const pages = ["/", "/privacy.html", "/terms.html"];
    const today = new Date().toISOString().slice(0, 10);
    const urls = pages.map((p) => `  <url><loc>${siteUrl}${p}</loc><lastmod>${today}</lastmod></url>`).join("\n");
    this.emitFile({ type: "asset", fileName: "sitemap.xml", source: `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n` });
  },
});

export default defineConfig({
  base: "./", // relative paths so the build works from any folder or static host
  plugins: [react(), legalPages(), searchReady()],
  server: {
    port: 5173,
    proxy: { "/api": "http://localhost:8787" },
  },
  test: {
    // The Firestore rules tests need the emulator: run them with `npm run test:rules`.
    exclude: ["**/node_modules/**", "tests/rules/**"],
  },
});
