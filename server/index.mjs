// Day Plan API: a thin, cached proxy for map data.
// Two providers (MAPS_PROVIDER):
//   free   (default) OpenStreetMap + Wikipedia + Wikimedia Commons. No key, no bill. See free.mjs.
//   google Google Maps Platform. Needs GOOGLE_MAPS_API_KEY and billing on the Google Cloud project.
//   off    no live data: the app uses its samples and general plans.
// Either way the browser only talks to /api; keys never leave this server.
import "dotenv/config";
// `npm start` passes --production, so the same command works on Windows, macOS and Linux.
if (process.argv.includes("--production")) process.env.NODE_ENV = "production";
import express from "express";
import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { buildCandidates, photoInfo } from "./candidates.mjs";
import {
  cityPhotoFree, commonsByName, commonsNear, commonsThumbUrl, fetchCommonsImage, freeCandidates, freeFeatures, freeGeocode, freeNearby,
} from "./free.mjs";

// The Maps key. Locally it comes from the server's environment (.env, never committed).
// On Cloud Run it comes from Secret Manager: `--set-secrets GOOGLE_MAPS_API_KEY=GOOGLE_MAPS_API_KEY:latest`
// puts the secret into this same variable, so the code is identical. The browser never sees it:
// every Google request below is made here, with the key in the X-Goog-Api-Key header.
const KEY = process.env.GOOGLE_MAPS_API_KEY?.trim();
const PROVIDER = ["free", "google", "off"].includes(String(process.env.MAPS_PROVIDER).trim().toLowerCase())
  ? String(process.env.MAPS_PROVIDER).trim().toLowerCase()
  : "free";
const FREE = PROVIDER === "free";
/** Whether live map data is on: always for the free provider, with a key for Google. */
const LIVE = FREE || (PROVIDER === "google" && !!KEY);
const PORT = Number(process.env.API_PORT || process.env.PORT || 8787);
const TTL_MS = Number(process.env.CACHE_TTL_HOURS || 24) * 3600 * 1000;
const root = path.dirname(fileURLToPath(import.meta.url));
// On Vercel only /tmp can be written (and it is emptied now and then: the cache simply starts again).
const CACHE_DIR = process.env.CACHE_DIR || (process.env.VERCEL ? "/tmp/day-stamp-cache" : path.join(root, "..", ".cache"));

export const app = express();
app.disable("x-powered-by");
// Behind a proxy (Firebase Hosting, Cloud Run), trust that many hops for the client IP used by the rate limit.
app.set("trust proxy", Number(process.env.TRUST_PROXY_HOPS ?? 1));
app.use(express.json({ limit: "64kb" }));
app.use((_req, res, next) => {
  res.set({ "X-Content-Type-Options": "nosniff", "Referrer-Policy": "strict-origin-when-cross-origin" });
  next();
});

// ---------- rate limit (protects the Maps bill) ----------
// A small fixed window per client IP: RATE_LIMIT_PER_MIN requests a minute to /api (default 60).
const RATE = Number(process.env.RATE_LIMIT_PER_MIN || 60);
const hits = new Map();
app.use("/api", (req, res, next) => {
  if (req.path === "/health") return next();
  const now = Date.now();
  const ip = req.ip || "unknown";
  const h = hits.get(ip);
  if (!h || now - h.at > 60_000) hits.set(ip, { at: now, n: 1 });
  else if (++h.n > RATE) {
    res.set("Retry-After", "60");
    return res.status(429).json({ error: "rate_limited", message: "Too many requests. Wait a minute and try again." });
  }
  if (hits.size > 10_000) for (const [k, v] of hits) if (now - v.at > 60_000) hits.delete(k);
  next();
});

// ---------- cache (memory + disk) ----------
const mem = new Map();
const cacheFile = (k) => path.join(CACHE_DIR, createHash("sha1").update(k).digest("hex") + ".json");

async function cached(key, fn) {
  const hit = mem.get(key);
  if (hit && Date.now() - hit.at < TTL_MS) return hit.value;
  try {
    const disk = JSON.parse(await readFile(cacheFile(key), "utf8"));
    if (Date.now() - disk.at < TTL_MS) {
      mem.set(key, disk);
      return disk.value;
    }
  } catch {}
  const value = await fn();
  // A partial answer (a free service was busy) is used once but not kept, so the next search tries again.
  if (value && typeof value === "object" && value.partial) return value;
  const entry = { at: Date.now(), value };
  mem.set(key, entry);
  if (mem.size > 2000) mem.delete(mem.keys().next().value);
  try {
    await mkdir(CACHE_DIR, { recursive: true });
    await writeFile(cacheFile(key), JSON.stringify(entry));
  } catch {}
  return value;
}

// ---------- errors ----------
class Unavailable extends Error {
  constructor(message, status = 503, code = "maps_unavailable") {
    super(message);
    this.status = status;
    this.code = code;
  }
}

function requireKey() {
  if (PROVIDER === "off") throw new Unavailable("Live map data is turned off on this server (MAPS_PROVIDER=off).");
  if (PROVIDER !== "google") throw new Unavailable("This needs Google Maps, which this server doesn't use (MAPS_PROVIDER isn't google).");
  if (!KEY) throw new Unavailable("Live map data isn't set up on this server yet (GOOGLE_MAPS_API_KEY is missing).");
}

const route = (fn) => async (req, res) => {
  try {
    res.json(await fn(req, res));
  } catch (e) {
    const status = e.status || 502;
    if (status >= 500) console.warn("[api]", req.path, e.message);
    res.status(status).json({ error: e.code || "upstream_error", message: e.status ? e.message : "The map service didn't answer. Try again in a minute." });
  }
};

// ---------- Google helpers ----------
async function google(url, init = {}) {
  requireKey();
  const r = await fetch(url, { signal: AbortSignal.timeout(15000), ...init });
  const body = await r.json().catch(() => ({}));
  if (!r.ok) {
    const msg = body?.error?.message || r.statusText;
    throw new Unavailable(`Google Maps returned an error: ${msg}`, 502, "upstream_error");
  }
  return body;
}

const PLACE_FIELDS = [
  "places.id", "places.displayName", "places.location", "places.types", "places.primaryType",
  "places.rating", "places.userRatingCount", "places.regularOpeningHours.weekdayDescriptions",
  "places.priceLevel", "places.photos", "places.shortFormattedAddress", "places.businessStatus",
].join(",");

export async function textSearch(textQuery, center, max = 8) {
  const body = { textQuery, maxResultCount: max, languageCode: "en" };
  if (center) body.locationBias = { circle: { center: { latitude: center.lat, longitude: center.lng }, radius: 25000 } };
  return cached(`text2:${textQuery}:${center?.lat?.toFixed(3)}:${center?.lng?.toFixed(3)}:${max}`, async () => {
    const j = await google("https://places.googleapis.com/v1/places:searchText", {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Goog-Api-Key": KEY, "X-Goog-FieldMask": PLACE_FIELDS },
      body: JSON.stringify(body),
    });
    return j.places ?? [];
  });
}

// Finding the place: Nominatim for the free provider, Places Text Search for Google.
async function geocode(q) {
  if (FREE) return cached(`fgeo3:${q.toLowerCase()}`, () => freeGeocode(q));
  return googleGeocode(q);
}

// Places Text Search, so the key travels only in a header.
async function googleGeocode(q) {
  return cached(`geo2:${q.toLowerCase()}`, async () => {
    const j = await google("https://places.googleapis.com/v1/places:searchText", {
      method: "POST",
      headers: {
        "Content-Type": "application/json", "X-Goog-Api-Key": KEY,
        "X-Goog-FieldMask": "places.displayName,places.formattedAddress,places.location,places.addressComponents",
      },
      body: JSON.stringify({ textQuery: q, maxResultCount: 1 }),
    });
    const r = j.places?.[0];
    if (!r?.location) throw new Unavailable(`We couldn't find "${q}". Check the spelling or add the state or country.`, 404, "not_found");
    const city = r.addressComponents?.find((c) => c.types?.includes("locality"));
    return { label: city?.longText || r.displayName?.text || q, address: r.formattedAddress, lat: r.location.latitude, lng: r.location.longitude };
  });
}

/** The place's photo; null (kept) when it has none, a partial marker (not kept) when Wikimedia was busy. */
async function freeCityPhoto(where) {
  try {
    return (await cityPhotoFree(where)) ?? null;
  } catch {
    return { partial: true };
  }
}

// ---------- routes ----------
app.get("/api/health", (_req, res) => res.json({ maps: LIVE, source: LIVE ? PROVIDER : undefined }));

// Which moods the place offers, from what is there (free provider). Google returns null: the app uses its own lists.
app.get("/api/features", route(async (req) => {
  const place = String(req.query.place || "").trim().slice(0, 120);
  if (!place) throw new Unavailable("Type a place first.", 400, "bad_request");
  if (!FREE) return { moods: null };
  const where = await geocode(place);
  const f = await cached(`ffeat5:${where.lat.toFixed(3)},${where.lng.toFixed(3)}`, () => freeFeatures(where));
  return { label: where.label, moods: f.moods, partial: f.partial || undefined };
}));

app.get("/api/geocode", route(async (req) => {
  const q = String(req.query.q || "").trim().slice(0, 120);
  if (!q) throw new Unavailable("Type a place first.", 400, "bad_request");
  return geocode(q);
}));

app.get("/api/candidates", route(async (req) => {
  const place = String(req.query.place || "").trim().slice(0, 120);
  const moods = String(req.query.moods || "").split(",").filter(Boolean);
  const hotel = String(req.query.hotel || "").trim().slice(0, 120);
  if (!place) throw new Unavailable("Type a place first.", 400, "bad_request");
  if (PROVIDER === "off") requireKey();
  const where = await geocode(place);
  if (FREE) {
    let hotelAt;
    if (hotel) {
      try {
        const h = await geocode(`${hotel}, ${where.label}`);
        if (Math.abs(h.lat - where.lat) < 0.5 && Math.abs(h.lng - where.lng) < 0.5) hotelAt = { label: hotel, lat: h.lat, lng: h.lng };
      } catch {}
    }
    const wanted = [...new Set(moods)].sort().join(",");
    const { candidates, partial } = await cached(`fcand7:${where.lat.toFixed(3)},${where.lng.toFixed(3)}:${wanted}`, () => freeCandidates({ where, moods }));
    if (candidates.length < 3) throw new Unavailable(`OpenStreetMap and Wikipedia have too few places for ${where.label} to build a plan.`, 404, "not_found");
    const photo = await cached(`fphoto2:${where.label.toLowerCase()}`, () => freeCityPhoto(where));
    return {
      label: where.label, center: { lat: where.lat, lng: where.lng }, hotel: hotelAt, candidates, photo: photo?.name ? photo : undefined,
      source: "free", partial: partial || undefined,
    };
  }
  let hotelAt;
  if (hotel) {
    try {
      const h = await textSearch(`${hotel}, ${where.label}`, where, 1);
      if (h[0]) hotelAt = { label: h[0].displayName?.text || hotel, lat: h[0].location.latitude, lng: h[0].location.longitude };
    } catch {}
  }
  const candidates = await buildCandidates({ place: where.label, center: where, moods, search: textSearch });
  if (candidates.length < 3) throw new Unavailable(`Google Maps has too few places for ${where.label} to build a plan.`, 404, "not_found");
  const cityPhoto = (await textSearch(where.label, where, 1).catch((e) => {
    if (e.code === "maps_unavailable") throw e;
    return [];
  }))[0]?.photos?.[0];
  return {
    label: where.label,
    center: { lat: where.lat, lng: where.lng },
    hotel: hotelAt,
    candidates,
    photo: photoInfo(cityPhoto),
  };
}));

// A photo taken at a stop that has none (free provider only): asked by the app for stops in a plan.
app.get("/api/placephoto", route(async (req) => {
  const lat = Number(req.query.lat), lng = Number(req.query.lng);
  const name = String(req.query.name || "").trim().slice(0, 120);
  const type = String(req.query.type || "");
  if (!FREE) throw new Unavailable("Not available.", 404, "not_found");
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180 || !name || !["sight", "food", "view", "walk"].includes(type)) {
    throw new Unavailable("Bad place.", 400, "bad_request");
  }
  // Remembered for a day, including "none found"; a failed lookup isn't remembered.
  const place = String(req.query.place || "").trim().slice(0, 80);
  // A photo taken at the place; else one found by its name (food places only nearby, so a dish photo isn't from elsewhere).
  const p = await cached(`pph4:${lat.toFixed(4)},${lng.toFixed(4)}:${type}:${name.toLowerCase()}`, async () =>
    (await commonsNear({ lat, lng }, name, type)) ?? (type === "food" ? null : (await commonsByName({ lat, lng }, name, place)) ?? null));
  if (!p?.name) throw new Unavailable("No photo found.", 404, "not_found");
  return p;
}));

app.get("/api/cityphoto", route(async (req) => {
  const q = String(req.query.q || "").trim().slice(0, 120);
  if (FREE) {
    const where = await geocode(q);
    const p = await cached(`fphoto2:${where.label.toLowerCase()}`, () => freeCityPhoto(where));
    if (!p?.name) throw new Unavailable("No photo found.", 404, "not_found");
    return p;
  }
  const p = photoInfo((await textSearch(q, undefined, 1))[0]?.photos?.[0]);
  if (!p) throw new Unavailable("No photo found.", 404, "not_found");
  return p;
}));

const MODES = { walk: "WALK", drive: "DRIVE" };
app.post("/api/legs", route(async (req) => {
  const legs = Array.isArray(req.body?.legs) ? req.body.legs.slice(0, 40) : [];
  // The free provider has no route service: the app keeps its own estimates.
  if (FREE) return { legs: legs.map(() => null) };
  const out = await Promise.all(legs.map(async (l) => {
    const mode = MODES[l.mode] ? l.mode : "drive";
    const k = `leg:${mode}:${[l.from.lat, l.from.lng, l.to.lat, l.to.lng].map((n) => Number(n).toFixed(4)).join(",")}`;
    try {
      return await cached(k, async () => {
        const j = await google("https://routes.googleapis.com/directions/v2:computeRoutes", {
          method: "POST",
          headers: { "Content-Type": "application/json", "X-Goog-Api-Key": KEY, "X-Goog-FieldMask": "routes.duration,routes.distanceMeters" },
          body: JSON.stringify({
            origin: { location: { latLng: { latitude: l.from.lat, longitude: l.from.lng } } },
            destination: { location: { latLng: { latitude: l.to.lat, longitude: l.to.lng } } },
            travelMode: MODES[mode],
          }),
        });
        const r = j.routes?.[0];
        if (!r) return null;
        return { mode, km: Math.round(r.distanceMeters / 100) / 10, minutes: Math.max(1, Math.round(parseInt(r.duration) / 60)) };
      });
    } catch (e) {
      if (e.code === "maps_unavailable") throw e;
      return null;
    }
  }));
  return { legs: out };
}));

const NEARBY_TYPES = ["cafe", "restaurant", "bakery", "book_store", "market", "park", "tourist_attraction", "art_gallery"];
app.get("/api/nearby", route(async (req) => {
  const lat = Number(req.query.lat), lng = Number(req.query.lng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) throw new Unavailable("Bad location.", 400, "bad_request");
  if (FREE) return { places: await cached(`fnear:${lat.toFixed(3)},${lng.toFixed(3)}`, () => freeNearby({ lat, lng })) };
  const places = await cached(`near:${lat.toFixed(4)},${lng.toFixed(4)}`, async () => {
    const j = await google("https://places.googleapis.com/v1/places:searchNearby", {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Goog-Api-Key": KEY, "X-Goog-FieldMask": PLACE_FIELDS },
      body: JSON.stringify({
        includedTypes: NEARBY_TYPES,
        maxResultCount: 12,
        rankPreference: "DISTANCE",
        locationRestriction: { circle: { center: { latitude: lat, longitude: lng }, radius: 1500 } },
      }),
    });
    return j.places ?? [];
  });
  const checkedOn = new Date().toISOString().slice(0, 10);
  return {
    places: places.map((p) => ({
      id: p.id,
      name: p.displayName?.text,
      kind: (p.primaryType || p.types?.[0] || "place").replace(/_/g, " "),
      lat: p.location.latitude,
      lng: p.location.longitude,
      rating: p.rating ? { value: `${p.rating} ★ (${p.userRatingCount ?? 0})`, source: "Google Places", checkedOn } : undefined,
    })),
  };
}));

// Photos: the server fetches the image with the key and serves the bytes from this domain,
// so the browser never talks to Google with a key and never hotlinks a Google URL.
// Images are cached on disk and in the browser for PHOTO_CACHE_HOURS (default 24).
const PHOTO_TTL_MS = Number(process.env.PHOTO_CACHE_HOURS ?? 24) * 3600 * 1000;
const PHOTO_WIDTHS = [160, 480, 900, 1200];
// Wikimedia serves its standard thumbnail sizes reliably and limits other sizes, so Commons photos use these.
const COMMONS_WIDTHS = [120, 250, 330, 500, 960, 1280];
const PHOTO_MAX_BYTES = 4 * 1024 * 1024;
const photoMem = new Map(); // key -> { at, type, buf }

async function photoBytes(name, w, download = googlePhoto) {
  const k = `img:${name}:${w}`;
  const file = path.join(CACHE_DIR, createHash("sha1").update(k).digest("hex"));
  const fresh = (at) => Date.now() - at < PHOTO_TTL_MS;
  const hit = photoMem.get(k);
  if (hit && fresh(hit.at)) return hit;
  try {
    const meta = JSON.parse(await readFile(file + ".json", "utf8"));
    if (fresh(meta.at)) {
      const entry = { ...meta, buf: await readFile(file + ".img") };
      photoMem.set(k, entry);
      return entry;
    }
  } catch {}
  const r = await download(name, w);
  const type = r.headers.get("content-type") || "";
  if (!r.ok || !/^image\/(jpeg|png|webp)$/.test(type.split(";")[0])) throw new Unavailable("Photo not available.", 502, "upstream");
  const buf = Buffer.from(await r.arrayBuffer());
  if (buf.length > PHOTO_MAX_BYTES) throw new Unavailable("Photo too large.", 502, "upstream");
  const entry = { at: Date.now(), type: type.split(";")[0], buf };
  photoMem.set(k, entry);
  if (photoMem.size > 300) photoMem.delete(photoMem.keys().next().value);
  if (PHOTO_TTL_MS > 0) {
    try {
      await mkdir(CACHE_DIR, { recursive: true });
      await writeFile(file + ".img", buf);
      await writeFile(file + ".json", JSON.stringify({ at: entry.at, type: entry.type }));
    } catch {}
  }
  return entry;
}

const googlePhoto = (name, w) =>
  fetch(`https://places.googleapis.com/v1/${name}/media?maxWidthPx=${w}`, { redirect: "follow", headers: { "X-Goog-Api-Key": KEY } });
const commonsPhoto = async (name, w) =>
  fetchCommonsImage(await cached(`thumb:${name}:${w}`, () => commonsThumbUrl(name.slice("commons:".length), w)));
// A Commons file name: no slashes or control characters, an image extension, a sane length.
const COMMONS_NAME = /^commons:[^/\\\u0000-\u001f]{1,200}\.(?:jpe?g|png|webp)$/i;

app.get("/api/photo", async (req, res) => {
  try {
    const name = String(req.query.name || "");
    const isCommons = name.startsWith("commons:");
    if (isCommons ? !COMMONS_NAME.test(name) : !/^places\/[\w-]+\/photos\/[\w-]+$/.test(name)) throw new Unavailable("Bad photo name.", 400, "bad_request");
    if (isCommons ? PROVIDER === "off" : PROVIDER !== "google" || !KEY) throw new Unavailable("Maps is not connected.", 404, "no_key");
    const asked = Number(req.query.w) || 900;
    const widths = isCommons ? COMMONS_WIDTHS : PHOTO_WIDTHS;
    const w = widths.find((x) => x >= asked) ?? widths.at(-1);
    const p = await photoBytes(name, w, isCommons ? commonsPhoto : googlePhoto);
    res.set("Content-Type", p.type).set("Cache-Control", `public, max-age=${Math.floor(PHOTO_TTL_MS / 1000)}`).send(p.buf);
  } catch (e) {
    res.status(e.status || 502).end();
  }
});

// Static map for the check-in screen only. Maps Static takes the key in the URL, so this request
// is made here and only the image goes to the browser.
app.get("/api/staticmap", async (req, res) => {
  try {
    requireKey();
    const pts = String(req.query.pts || "").split("|").slice(0, 12).map((p) => p.split(",").map(Number)).filter((p) => p.length === 2 && p.every(Number.isFinite));
    if (!pts.length) throw new Unavailable("No points.", 400, "bad_request");
    const here = Number(req.query.here);
    const markers = pts.map(([a, b], i) =>
      `markers=${encodeURIComponent(`size:mid|color:${i === here ? "0xffcf4a" : "0x14152a"}|label:${i + 1}|${a.toFixed(5)},${b.toFixed(5)}`)}`,
    ).join("&");
    const pathParam = `path=${encodeURIComponent(`color:0x14152acc|weight:3|${pts.map(([a, b]) => `${a.toFixed(5)},${b.toFixed(5)}`).join("|")}`)}`;
    const style = ["feature:poi|visibility:off", "feature:transit|visibility:off", "element:labels.icon|visibility:off"].map((s) => `style=${encodeURIComponent(s)}`).join("&");
    const url = `https://maps.googleapis.com/maps/api/staticmap?size=640x320&scale=2&${markers}&${pathParam}&${style}&key=${KEY}`;
    const k = `static:${createHash("sha1").update(url).digest("hex")}`;
    const b64 = await cached(k, async () => {
      const r = await fetch(url, { signal: AbortSignal.timeout(15000) });
      if (!r.ok) throw new Unavailable("Map image unavailable.", 502, "upstream_error");
      return Buffer.from(await r.arrayBuffer()).toString("base64");
    });
    res.set("Content-Type", "image/png").set("Cache-Control", "public, max-age=86400").send(Buffer.from(b64, "base64"));
  } catch (e) {
    res.status(e.status || 502).end();
  }
});

// ---------- production: serve the built web app ----------
const dist = path.join(root, "..", "dist");
if (process.env.NODE_ENV === "production" && existsSync(dist)) {
  app.use(express.static(dist));
  app.get(/^(?!\/api\/).*/, (_req, res) => res.sendFile(path.join(dist, "index.html")));
}

// Listen only when run directly (npm run dev / npm start / Cloud Run), not when a test imports the app.
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  app.listen(PORT, () => {
    const how = PROVIDER === "free" ? "on (free: OpenStreetMap + Wikipedia, no key needed)"
      : PROVIDER === "google" ? (KEY ? "on (Google Maps)" : "off (MAPS_PROVIDER=google but GOOGLE_MAPS_API_KEY is missing)")
      : "off (MAPS_PROVIDER=off)";
    console.log(`[api] http://localhost:${PORT}  live maps: ${how}`);
    if (PROVIDER === "free" && !process.env.FREE_MAPS_CONTACT?.trim()) {
      console.warn("[maps] No FREE_MAPS_CONTACT set. Wikipedia and Wikimedia limit apps that give no contact, so plans get fewer places and photos.");
      console.warn("[maps] Fix: make a file called .env in this folder with one line, e.g.  FREE_MAPS_CONTACT=https://github.com/your-name/day-stamp");
    }
  });
}
