// Builds release/day-plan.html: the whole app in one file that opens with no server
// (double-click it, or publish it as a preview). Run after `npm run build`.
// - CSS, JavaScript, the app icon and the two fonts are embedded, so nothing is fetched from elsewhere.
// - The /api requests fail on their own, so the app uses the Goa and Jaipur samples and general plans.
// - It refuses to write the file if a key, an .env value or a Firebase config is inside.
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

const dist = path.resolve("dist");
const out = path.resolve(process.argv[2] || "release/day-plan.html");
const read = (f) => readFileSync(path.join(dist, f));
const dataUri = (f, type) => `data:${type};base64,${read(f).toString("base64")}`;
let html = read("index.html").toString();

// 1. CSS and JavaScript, inline.
html = html.replace(/<link rel="stylesheet"[^>]*href="\.\/([^"]+\.css)">/, (_, f) => `<style>${read(f)}</style>`);
html = html.replace(/<script type="module"[^>]*src="\.\/([^"]+\.js)"><\/script>/, (_, f) =>
  `<script type="module">${read(f).toString().replace(/<\/script/gi, "<\\/script")}</script>`);
if (/assets\/index-/.test(html)) throw new Error("A CSS or JS file was not inlined.");

// 2. Icons: embedded. The web app manifest needs a server, so it is left out of this file.
const icon = dataUri("icon.svg", "image/svg+xml");
const iconSmall = dataUri("icon-small.svg", "image/svg+xml");
html = html
  .replace('href="icon-small.svg"', `href="${iconSmall}"`)
  .replaceAll('"icon-small.svg"', `"${iconSmall}"`)
  .replaceAll("`icon-small.svg`", `\`${iconSmall}\``)
  .replace('href="favicon-32.png"', `href="${dataUri("favicon-32.png", "image/png")}"`)
  .replace('href="apple-touch-icon.png"', `href="${dataUri("apple-touch-icon.png", "image/png")}"`)
  .replace(/\s*<link rel="manifest"[^>]*>/, "")
  .replaceAll("`icon.svg`", `\`${icon}\``);

// 3. Fonts: Google Fonts' CSS with each font file (latin only) embedded, so the text looks the same offline.
const FONTS = "https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&family=Instrument+Serif:ital@0;1&display=swap";
const UA = { "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36" };
const css = await (await fetch(FONTS, { headers: UA })).text();
const latin = [...css.matchAll(/\/\* latin \*\/\s*(@font-face\s*{[^}]+})/g)].map((m) => m[1]);
if (latin.length < 3) throw new Error("Couldn't read the fonts from Google Fonts.");
const files = new Map();
for (const face of latin) for (const [, url] of face.matchAll(/url\((https:[^)]+\.woff2)\)/g)) files.set(url, null);
for (const url of files.keys()) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`Font download failed: ${url}`);
  files.set(url, `data:font/woff2;base64,${Buffer.from(await r.arrayBuffer()).toString("base64")}`);
}
const fontCss = latin.map((f) => f.replace(/url\((https:[^)]+\.woff2)\)/g, (_, u) => `url(${files.get(u)})`)).join("\n");
html = html
  .replace(/\s*<link rel="preconnect"[^>]*>/g, "")
  .replace(/<link href="https:\/\/fonts\.googleapis\.com[^>]*>/, `<style>${fontCss}</style>`);

// 3b. Photos that ship with the app (the sample places): embedded, since this file can't load them from elsewhere.
const photoPaths = new Set([...html.matchAll(/photos\/sample\/[a-z0-9-]+\.jpg/g)].map((m) => m[0]));
for (const p of photoPaths) html = html.replaceAll(p, dataUri(p, "image/jpeg"));
if (/photos\/sample\//.test(html)) throw new Error("A sample photo was not embedded.");

// 4. Nothing secret, nothing loaded from elsewhere.
const env = (f) => (existsSync(f) ? readFileSync(f, "utf8").split("\n").map((l) => l.split("=").slice(1).join("=").trim()).filter((v) => v.length >= 8) : []);
const secrets = [...env(".env"), ...env(".env.production"), ...env(".env.local")];
const problems = [];
for (const v of secrets) if (html.includes(v)) problems.push("a value from .env");
if (/AIza[0-9A-Za-z_-]{30,}/.test(html)) problems.push("a Google API key");
if (/-----BEGIN [A-Z ]*PRIVATE KEY/.test(html)) problems.push("a private key");
if (/[?&]key=[A-Za-z0-9_-]{10,}/.test(html)) problems.push("a key in a URL");
if (/firebaseapp\.com|authDomain:"[^"]/.test(html)) problems.push("a Firebase config");
// Accounts must be off in the preview: Firebase is then never loaded, and no apiKey is set anywhere.
if (/apiKey:"[^"]+"/.test(html)) problems.push("a Firebase apiKey that isn't empty");
const fbChunk = readdirSync(path.join(dist, "assets")).find((f) => f.startsWith("firebase-impl-"));
if (fbChunk && /apiKey:"[^"]+"/.test(readFileSync(path.join(dist, "assets", fbChunk), "utf8"))) problems.push("a Firebase apiKey in the accounts code");
const external = [...html.matchAll(/(?:src|href)="(https?:[^"]+)"/g)].map((m) => m[1]);
if (external.length) problems.push(`files loaded from elsewhere: ${external.join(", ")}`);
if (problems.length) { console.error("Not written: " + [...new Set(problems)].join("; ")); process.exit(1); }

mkdirSync(path.dirname(out), { recursive: true });
writeFileSync(out, html);
console.log(`Wrote ${path.relative(process.cwd(), out)} (${(html.length / 1024).toFixed(0)} KB): one file, no keys, no .env values, no Firebase config, nothing loaded from elsewhere.`);
