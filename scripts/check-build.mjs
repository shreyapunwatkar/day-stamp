// Checks the built site (dist/) before it is deployed. Exits 1 on any finding.
// - no Google Maps key, private key, ?key= parameter or service-account file in the browser code
// - no direct Google Maps URLs: the browser must reach Maps only through this server's /api
// - no email, password or phone fields
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";

const dist = path.resolve(process.argv[2] || "dist");
const files = [];
const walk = (d) => { for (const f of readdirSync(d)) { const p = path.join(d, f); statSync(p).isDirectory() ? walk(p) : files.push(p); } };
walk(dist);

const RULES = [
  ["Google API key", /AIza[0-9A-Za-z_-]{30,}/],
  ["private key", /-----BEGIN [A-Z ]*PRIVATE KEY-----/],
  ["service account", /"type":\s*"service_account"/],
  ["key in a URL", /[?&]key=[A-Za-z0-9_-]{10,}/],
  ["direct Google Maps call", /(maps|places|routes)\.googleapis\.com|maps\.gstatic\.com|googleusercontent\.com/],
  ["email, password or phone field", /type[=:]\s*["'](email|password|tel)["']/],
];
// The Firebase web API key is public by design and is expected in the build; nothing else is.
const allow = [process.env.VITE_FIREBASE_API_KEY?.trim()].filter(Boolean);
const mapsKey = process.env.GOOGLE_MAPS_API_KEY?.trim();
if (mapsKey && allow.includes(mapsKey)) { console.error("Build check FAILED: the Firebase web key and the Maps key must be different keys."); process.exit(1); }
const found = [];
for (const f of files) {
  if (!/\.(js|html|css|json|webmanifest|txt|map)$/.test(f)) continue;
  const text = readFileSync(f, "utf8");
  if (mapsKey && text.includes(mapsKey)) found.push(`${path.relative(dist, f)}: the Maps key itself`);
  for (const [name, re] of RULES) {
    for (const m of text.matchAll(new RegExp(re, "g"))) {
      if (allow.includes(m[0])) continue;
      found.push(`${path.relative(dist, f)}: ${name}: ${m[0].slice(0, 12)}…`);
    }
  }
}
if (found.length) { console.error(`Build check FAILED (${found.length}):\n` + found.join("\n")); process.exit(1); }
console.log(`Build check passed: ${files.length} files, no keys, no secrets, no direct Google Maps calls, no email/password/phone fields.`);
