// Free map data: no key, no card, no bill.
//   - OpenStreetMap Nominatim: finding the place, and food, markets, bars, beaches and viewpoints by type.
//   - Wikipedia "nearby" search: the well-known sights (forts, temples, museums, caves, palaces...).
//   - Wikimedia Commons: freely licensed photos, with the author and licence shown in the app.
// Every request is made here on the server; the browser only talks to /api.
// Usage policies: Nominatim allows at most 1 request a second and asks for an identifying User-Agent;
// Wikimedia asks for a User-Agent too. Both are honoured below, and answers are cached (see index.mjs).

// Wikimedia and Nominatim ask apps to say who they are. FREE_MAPS_CONTACT (optional, in your own .env)
// adds a contact such as a web address or email; it is sent only to those two services.
const CONTACT = process.env.FREE_MAPS_CONTACT?.trim().replace(/[^\w@.:/+-]/g, "").slice(0, 100);
const UA = `DayPlan/0.2 (personal, non-commercial trip planner${CONTACT ? `; ${CONTACT}` : ""})`;

export class FreeMapError extends Error {
  constructor(message, status = 502, code = "upstream_error") {
    super(message);
    this.status = status;
    this.code = code;
  }
}

// ---------- polite request queues ----------
/** Runs tasks one at a time with at least `gapMs` between starts. */
function queue(gapMs) {
  let last = 0;
  let chain = Promise.resolve();
  return (task) => {
    const run = chain.then(async () => {
      const wait = last + gapMs - Date.now();
      if (wait > 0) await new Promise((r) => setTimeout(r, wait));
      last = Date.now();
      return task();
    });
    chain = run.catch(() => {});
    return run;
  };
}
/**
 * Remembers an answer for a while (15 minutes), shared by every request on this server: the mood question and the
 * plan ask for the same sights, so the plan reuses what the mood question already found. Failures aren't kept.
 */
const memoStore = new Map();
function memo(key, fn) {
  const ttl = Number(process.env.FREE_MEMO_MS ?? (process.env.VITEST ? 0 : 900_000));
  const hit = memoStore.get(key);
  if (hit && Date.now() - hit.at < ttl) return hit.p;
  const p = fn();
  memoStore.set(key, { at: Date.now(), p });
  p.catch(() => { if (memoStore.get(key)?.p === p) memoStore.delete(key); });
  if (memoStore.size > 300) memoStore.delete(memoStore.keys().next().value);
  return p;
}
const spot = ({ lat, lng }) => `${lat.toFixed(3)},${lng.toFixed(3)}`;

const nominatimQueue = queue(Number(process.env.NOMINATIM_GAP_MS ?? 1100));
// About 170 requests a minute at most: under Wikimedia's 200 a minute for identified apps.
const wikiQueue = queue(Number(process.env.WIKI_GAP_MS ?? 350));

/** Says in the terminal when a map service refuses, at most once a minute per service, so the cause is visible. */
const lastLog = new Map();
function logRefusal(service, status) {
  if (process.env.VITEST) return;
  const now = Date.now();
  if (now - (lastLog.get(service) ?? 0) < 60_000) return;
  lastLog.set(service, now);
  const why = status === 429 ? "too many requests" : status === 403 ? "refused" : "error";
  console.warn(status === "no answer" ? `[maps] ${service} didn't answer in time${groupOf(service) === "wikimedia" ? "; skipping it for half a minute" : ""}.` : `[maps] ${service} answered ${status} (${why}).${CONTACT ? "" : " Tip: set FREE_MAPS_CONTACT in .env (see .env.example)."}`);
}

// When a service says it is busy, it is left alone for as long as it asks (30 s when it doesn't say, at most
// 2 minutes), and every request meanwhile gives up at once. Waiting on each request made plans take a minute.
const pausedUntil = new Map();
const groupOf = (service) => (/wiki/i.test(service) ? "wikimedia" : service);
const isPaused = (service) => Date.now() < (pausedUntil.get(groupOf(service)) ?? 0);
function pause(service, r) {
  const asked = Number(r.headers.get("retry-after"));
  const secs = Math.min(120, Number.isFinite(asked) && asked >= 0 ? asked : 30);
  pausedUntil.set(groupOf(service), Date.now() + secs * 1000);
  return secs;
}
const busyError = (service) => new FreeMapError(`${service} returned an error (429: too many requests, try again in a minute).`);

/** `optional`: a search the plan can do without; it waits at most 3 seconds and isn't asked twice. */
async function getJson(url, service, q, optional = false) {
  return q(async () => {
    let r;
    for (let attempt = 0; attempt < 2; attempt++) {
      if (isPaused(service)) throw busyError(service);
      try {
        // Never wait long on one answer: a service that hangs would hold up every request behind it.
        r = await fetch(url, {
          headers: { "User-Agent": UA, Accept: "application/json", "Accept-Language": "en" },
          signal: AbortSignal.timeout(Math.min(Number(process.env.FREE_TIMEOUT_MS ?? 10000), optional ? 3000 : Infinity)),
        });
      } catch {
        // No answer in time. Wikimedia (photos, extra sights) is optional, so it is left alone for half a minute;
        // OpenStreetMap finds the place itself, so it is always asked again.
        if (groupOf(service) === "wikimedia") pausedUntil.set("wikimedia", Date.now() + 30_000);
        else if (attempt === 0 && !optional) continue; // one more try: without OpenStreetMap there is no plan
        logRefusal(service, "no answer");
        throw new FreeMapError(`${service} didn't answer. Check your internet connection.`);
      }
      if (![429, 503, 629].includes(r.status)) break; // 629: OpenStreetMap's own "too many requests"
      // Busy: try once more only after a short wait it asked for; otherwise give up now.
      const secs = pause(service, r);
      if (secs > 2) break;
      await new Promise((res) => setTimeout(res, secs * 1000));
    }
    if (!r.ok) {
      logRefusal(service, r.status);
      throw new FreeMapError(`${service} returned an error (${r.status}${r.status === 429 || r.status === 629 ? ": too many requests, try again in a minute" : ""}).`);
    }
    try {
      return await r.json();
    } catch {
      throw new FreeMapError(`${service} sent an answer we couldn't read.`);
    }
  });
}

const nominatim = (params, optional = false) =>
  getJson(`https://nominatim.openstreetmap.org/search?${new URLSearchParams({ format: "jsonv2", ...params })}`, "OpenStreetMap", nominatimQueue, optional);
const wikipedia = (params) =>
  getJson(`https://en.wikipedia.org/w/api.php?${new URLSearchParams({ action: "query", format: "json", formatversion: "2", ...params })}`, "Wikipedia", wikiQueue);
const commons = (params) =>
  getJson(`https://commons.wikimedia.org/w/api.php?${new URLSearchParams({ action: "query", format: "json", formatversion: "2", ...params })}`, "Wikimedia Commons", wikiQueue);

// ---------- finding the place ----------
const AREA_TYPES = new Set(["country", "state", "state_district", "region", "county", "province"]);
const TOWN_TYPES = new Set(["city", "town", "village", "hamlet", "municipality", "suburb"]);

/**
 * The best match: Nominatim's first answer, unless that is a state or district and a city or town
 * with the same name is also listed ("Puducherry" the territory is centred near Karaikal, 130 km
 * from Puducherry the city).
 */
export function pickPlace(rows, q) {
  const first = rows[0];
  if (!first) return undefined;
  const isArea = first.category === "boundary" && AREA_TYPES.has(first.addresstype ?? first.type);
  if (!isArea) return first;
  const name = String(q).split(",")[0].trim().toLowerCase();
  const town = rows.find((r) => r.category === "place" && TOWN_TYPES.has(r.type) && String(r.name ?? "").toLowerCase() === name);
  return town ?? first;
}

export async function freeGeocode(q) {
  const r = pickPlace(await nominatim({ q, limit: "5", addressdetails: "1", extratags: "1" }), q);
  if (!r) throw new FreeMapError(`We couldn't find "${q}". Check the spelling or add the state or country.`, 404, "not_found");
  const a = r.address ?? {};
  // A village or town found by name is named as itself, not by the district town Nominatim also lists.
  const label = (r.category === "place" && r.name) || a.city || a.town || a.village || a.hamlet || a.suburb || r.name || q;
  return {
    label,
    address: r.display_name,
    lat: Number(r.lat),
    lng: Number(r.lon),
    wikipedia: typeof r.extratags?.wikipedia === "string" ? r.extratags.wikipedia : undefined,
    country: typeof a.country_code === "string" ? a.country_code.toLowerCase() : undefined,
  };
}

// ---------- tidy place names ----------
const GENERIC = /^(stream|river|waterfall|falls|peak|hill|temple|church|mosque|park|garden|lake|pond|viewpoint|view point|dam|cave|museum|fort|beach|valley|forest|shrine|monument|ruins|attraction|tourist spot)\s*\d*$/i;
/**
 * A place's name fit to show, or undefined for names that aren't names: "glass house park", "I Love Lakhimpur",
 * "Beautiful viewpoint over the valley!", "Stream". "DEENDAYAL PARK" becomes "Deendayal Park"; "Ratkot Tibba रतकोट तिब्बा"
 * keeps its English part.
 */
export function tidyName(raw) {
  let n = String(raw ?? "").replace(/\s+/g, " ").trim();
  if (/[A-Za-z]/.test(n)) n = n.split(" ").filter((w) => /[A-Za-z0-9&'().,-]/.test(w) || !/\p{L}/u.test(w)).join(" ").trim();
  else return undefined; // no English name to show
  if (n.length < 3 || n.length > 60 || GENERIC.test(n)) return undefined;
  if (/^[a-z]/.test(n) || /!|\?|^i\s+love\b|instagram|https?:|www\.|@|\d{6,}/i.test(n)) return undefined;
  if (n === n.toUpperCase() && /[A-Z]{3}/.test(n)) n = n.toLowerCase().replace(/\b\p{L}/gu, (c) => c.toUpperCase());
  return n;
}

/** Country names, to spot a Wikipedia article about a place across a border ("Tourist spot in Sylhet, Bangladesh"). */
const COUNTRY_NAMES = (() => {
  const names = new Map();
  try {
    const dn = new Intl.DisplayNames(["en"], { type: "region" });
    for (let a = 65; a < 91; a++) for (let b = 65; b < 91; b++) {
      const code = String.fromCharCode(a, b);
      const n = dn.of(code);
      if (n && n !== code && !/unknown/i.test(n)) names.set(code.toLowerCase(), n);
    }
  } catch {}
  return names;
})();
export function inOtherCountry(text, country) {
  if (!country || !text) return false;
  const ours = COUNTRY_NAMES.get(country);
  for (const [code, n] of COUNTRY_NAMES) {
    if (code === country || n === ours || n.length < 4) continue;
    if (new RegExp(`\\b${n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`).test(text)) return true;
  }
  return false;
}

/** A box about `km` around a point, as Nominatim's viewbox (left,top,right,bottom). */
// OpenStreetMap's full map data (Overpass): every named viewpoint, waterfall, peak, fort, lake and temple near a place,
// including small towns that Wikipedia barely covers. Several public servers; the first that answers is used.
const OVERPASS = (process.env.OVERPASS_URLS || "https://overpass-api.de/api/interpreter,https://overpass.kumi.systems/api/interpreter,https://overpass.private.coffee/api/interpreter")
  .split(",").map((u) => u.trim()).filter((u) => u.startsWith("https://"));
const overpassQueue = queue(Number(process.env.OVERPASS_GAP_MS ?? 1000));
// A mirror that failed is skipped for 10 minutes, so one slow server doesn't slow every plan.
const overpassDown = new Map();
export async function overpass(query) {
  return overpassQueue(() => {
    const cool = Number(process.env.OVERPASS_COOLDOWN_MS ?? 600_000);
    const live = OVERPASS.filter((u) => Date.now() - (overpassDown.get(u) ?? 0) >= cool);
    if (!live.length) return Promise.reject(new FreeMapError(`OpenStreetMap's place search ${OVERPASS.length ? "is busy" : "isn't set up"}. Try again in a minute.`));
    // The first server is asked; if it hasn't answered in a few seconds (or fails), the next is asked too,
    // and the first good answer is used. One slow server no longer holds up the plan.
    const hedge = Number(process.env.OVERPASS_HEDGE_MS ?? 4000);
    const stop = new AbortController();
    let last = "didn't answer";
    const ask = async (url) => {
      const r = await fetch(url, {
        method: "POST",
        headers: { "User-Agent": UA, Accept: "application/json", "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ data: query }),
        signal: AbortSignal.any([stop.signal, AbortSignal.timeout(Number(process.env.OVERPASS_TIMEOUT_MS ?? 10000))]),
      });
      if (!r.ok) { last = `returned an error (${r.status})`; logRefusal("OpenStreetMap place search", r.status); throw new Error(last); }
      const j = await r.json(); // a server with a broken database answers with a web page, not data
      if (!Array.isArray(j?.elements) || (!j.elements.length && /error/i.test(String(j.remark ?? "")))) throw new Error("no data");
      return j;
    };
    return new Promise((resolve, reject) => {
      let i = 0, running = 0, done = false;
      const next = () => {
        if (done) return;
        if (i >= live.length) {
          if (!running) { done = true; reject(new FreeMapError(`OpenStreetMap's place search ${last}. Try again in a minute.`)); }
          return;
        }
        const url = live[i++];
        running++;
        const timer = setTimeout(next, hedge);
        ask(url).then(
          (j) => { if (done) return; done = true; clearTimeout(timer); stop.abort(); resolve(j); },
          () => {
            running--;
            clearTimeout(timer);
            if (done) return;
            overpassDown.set(url, Date.now()); // skipped for 10 minutes
            next();
          },
        );
      };
      next();
    });
  });
}

/** The main photo Wikidata has for each item (property P18), as Commons file names. */
export async function wikidataPhotos(ids) {
  const out = new Map();
  const list = [...new Set(ids.filter((x) => /^Q\d+$/.test(x ?? "")))];
  for (let i = 0; i < list.length; i += 50) {
    const batch = list.slice(i, i + 50);
    const j = await getJson(`https://www.wikidata.org/w/api.php?${new URLSearchParams({ action: "wbgetentities", ids: batch.join("|"), props: "claims", format: "json" })}`, "Wikidata", wikiQueue);
    for (const [id, e] of Object.entries(j.entities ?? {})) {
      const file = e.claims?.P18?.[0]?.mainsnak?.datavalue?.value;
      if (typeof file === "string" && !NOT_A_PHOTO.test(file)) out.set(id, file.replace(/ /g, "_"));
    }
  }
  return out;
}

function box({ lat, lng }, radiusKm) {
  const dLat = radiusKm / 111;
  const dLng = radiusKm / (111 * Math.max(0.2, Math.cos((lat * Math.PI) / 180)));
  return [lng - dLng, lat + dLat, lng + dLng, lat - dLat].map((n) => n.toFixed(4)).join(",");
}

// ---------- places by type (OpenStreetMap) ----------
const OSM_KINDS = {
  restaurant: { phrase: "restaurant", type: "food", moods: ["slow-food"], meal: "lunch" },
  cafe: { phrase: "cafe", type: "food", moods: ["slow-food"], meal: "snack" },
  bar: { phrase: "bar", type: "food", moods: ["nightlife"], meal: "dinner" },
  market: { phrase: "marketplace", type: "walk", moods: ["shopping"] },
  beach: { phrase: "beach", type: "view", moods: ["beach"] },
  viewpoint: { phrase: "viewpoint", type: "view", moods: ["hills", "sights"] },
};

export async function osmByKind(center, kind, radiusKm = 10, limit = 15) {
  const k = OSM_KINDS[kind];
  const rows = await memo(`kind:${spot(center)}:${kind}:${radiusKm}:${limit}`, () => nominatim({ q: k.phrase, limit: String(limit), extratags: "1", addressdetails: "1", bounded: "1", viewbox: box(center, radiusKm) }));
  // Nearest first: Nominatim's own order inside the box is arbitrary.
  const dist = (r) => km(center, { lat: Number(r.lat), lng: Number(r.lon) });
  return rows
    .filter((r) => r.name && r.name.trim().length > 1 && !/^(market|temple|restaurant|cafe|bar|beach|viewpoint)$/i.test(r.name.trim()))
    // Names that are adverts rather than names: social handles, links, phone numbers, or very long.
    .filter((r) => r.name.trim().length <= 48 && !/instagram|facebook|whats\s*app|https?:|www\.|@|\d{6,}/i.test(r.name))
    .sort((a, b) => dist(a) - dist(b))
    .map((r) => ({ kind, row: r }));
}

// ---------- well-known sights (Wikipedia) ----------
// Sorted from the description Wikipedia gives each article. Things that aren't places to visit are left out.
const SKIP = /\b(city|town|municipality|state|country|region|theat(?:re|er)|auditorium|cinema|multiplex|village|school|college|university|institute|seminary|station|constituency|hospital|suburb|neighbou?rhood|locality|battle|company|district|taluka|tehsil|airport|stadium|road|street|bridge|bank|hotel|cemetery|office|court|metro|railway|census|ward|municipal|organi[sz]ation|film|song|novel|newspaper|election|river|area of|city in|town in|city of|town of|capital of|panchayat|assembly|lok sabha|library|club|society|journal|cricket|football|person|politician|actor|writer|born)\b/i;
const RULES = [
  { re: /\b(beach)\b/i, type: "view", moods: ["beach"], tags: ["beach"] },
  { re: /\b(fort|fortification|palace|wada|haveli|mahal|caves?|monument|tomb|mausoleum|ruins?|stepwell|archaeolog\w*|heritage|historic\w*|memorial|citadel|castle|gateway)\b/i, type: "sight", moods: ["heritage", "sights"], tags: ["historical_landmark"] },
  { re: /\b(museum|gallery)\b/i, type: "sight", moods: ["heritage", "sights"], tags: ["museum"], indoor: true },
  { re: /\b(temple|mandir|mosque|masjid|church|cathedral|basilica|gurdwara|gurudwara|dargah|shrine|monastery|synagogue|math)\b/i, type: "sight", moods: ["sights"], tags: ["place_of_worship"], indoor: true },
  { re: /\b(hill station|hill|peak|mountain|viewpoint|ghat|waterfall|falls|valley|plateau)\b/i, type: "view", moods: ["hills", "sights"], tags: ["hiking_area"] },
  { re: /\b(lake|dam|reservoir|lagoon|backwaters?)\b/i, type: "view", moods: ["sights"], tags: ["lake"] },
  { re: /\b(garden|park|zoo|sanctuary|botanical)\b/i, type: "walk", moods: ["sights"], tags: ["park"] },
  { re: /\b(market|bazaar|mandai|shopping)\b/i, type: "walk", moods: ["shopping"], tags: ["market"] },
  { re: /\b(restaurant|caf[eé]|eatery|bakery)\b/i, type: "food", moods: ["slow-food"], tags: ["restaurant"], meal: "lunch" },
  { re: /\b(attraction|landmark|tourist)\b/i, type: "sight", moods: ["sights"], tags: ["tourist_attraction"] },
];

/**
 * What a Wikipedia article is, from the head of its description: "Historical fortification in the city of Pune"
 * is a fortification (kept); "Research institute in Pune" is an institute (left out).
 */
export function classifyArticle(title, description = "") {
  const head = description.split(/\s+(?:in|of|at|near|on|located|based|from|for|built|dedicated)\s+|[,;(]/i)[0].trim();
  if (!head || SKIP.test(head)) return undefined;
  return RULES.find((r) => r.re.test(head)) ?? (RULES.find((r) => r.re.test(title) && r.tags[0] !== "tourist_attraction"));
}

export async function wikiNearby(center, radiusKm = 10) {
  const j = await wikipedia({
    generator: "geosearch",
    ggscoord: `${center.lat}|${center.lng}`,
    ggsradius: String(Math.min(10000, Math.round(radiusKm * 1000))),
    ggslimit: "100",
    prop: "coordinates|pageimages|description",
    colimit: "max",
    coprop: "country",
    piprop: "name",
    pilimit: "max",
  });
  return (j.query?.pages ?? []).filter((p) => p.coordinates?.[0]);
}

// ---------- photos (Wikimedia Commons) ----------
const PHOTO_FILE = /\.(jpe?g|png|webp)$/i;
const strip = (html = "") => String(html).replace(/<[^>]*>/g, "").replace(/\s+/g, " ").trim();

/** Author, licence and link for Commons files. Files that aren't on Commons (not freely licensed) are left out. */
export async function commonsCredits(files) {
  const out = new Map();
  const list = [...new Set(files.filter((f) => f && PHOTO_FILE.test(f)))];
  for (let i = 0; i < list.length; i += 50) {
    const batch = list.slice(i, i + 50);
    const j = await commons({
      titles: batch.map((f) => `File:${f}`).join("|"),
      prop: "imageinfo",
      iiprop: "extmetadata|mime",
      iiextmetadatafilter: "Artist|LicenseShortName",
    });
    for (const p of j.query?.pages ?? []) {
      const info = p.imageinfo?.[0];
      if (p.missing || !info || !/^image\/(jpeg|png|webp)$/.test(info.mime)) continue;
      const file = p.title.replace(/^File:/, "").replace(/ /g, "_");
      const author = strip(info.extmetadata?.Artist?.value).slice(0, 80) || undefined;
      const license = strip(info.extmetadata?.LicenseShortName?.value).slice(0, 40) || undefined;
      out.set(file, {
        name: `commons:${file}`,
        source: "commons",
        credit: author,
        license,
        creditUri: `https://commons.wikimedia.org/wiki/File:${encodeURIComponent(file)}`,
      });
    }
  }
  return out;
}

/** The image URL for a Commons file at about this width (the server fetches it; the browser never does). */
export async function commonsThumbUrl(file, width) {
  const j = await commons({ titles: `File:${file}`, prop: "imageinfo", iiprop: "url|mime", iiurlwidth: String(width) });
  const info = j.query?.pages?.[0]?.imageinfo?.[0];
  const url = info?.thumburl || info?.url;
  // Only Wikimedia's own image servers (thumb. is the newer one, upload. the older).
  if (!url || !/^https:\/\/(?:thumb|upload)\.wikimedia\.org\//.test(url)) throw new FreeMapError("Photo not available.", 404, "not_found");
  return url;
}

/** Download a Commons image. When Wikimedia is busy it is left alone for a while (see pause); the drawing shows instead. */
export async function fetchCommonsImage(url) {
  return wikiQueue(async () => {
    if (isPaused("Wikimedia photos")) return new Response(null, { status: 429 });
    let r;
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        r = await fetch(url, { headers: { "User-Agent": UA }, signal: AbortSignal.timeout(Number(process.env.FREE_TIMEOUT_MS ?? 10000) + 5000) });
      } catch {
        pausedUntil.set(groupOf("Wikimedia photos"), Date.now() + 30_000);
        return new Response(null, { status: 504 });
      }
      if (![429, 503, 629].includes(r.status)) break; // 629: OpenStreetMap's own "too many requests"
      const secs = pause("Wikimedia photos", r);
      if (secs > 2) break;
      await new Promise((res) => setTimeout(res, secs * 1000));
    }
    if (!r.ok) logRefusal("Wikimedia photos", r.status);
    return r;
  });
}

/**
 * A freely licensed Commons photo taken at this spot, for a place that has no photo of its own.
 * Commons files carry the camera position; this searches near the place and picks:
 * a file whose title shares a word with the place name first; for food only that, or a file that
 * is plainly of a restaurant or café (a random street photo would mislead); for others the nearest.
 */
export async function commonsNear(at, name, type) {
  const j = await commons({
    generator: "geosearch",
    ggscoord: `${Number(at.lat).toFixed(5)}|${Number(at.lng).toFixed(5)}`,
    ggsradius: type === "food" ? "100" : type === "view" ? "2000" : "800",
    ggsnamespace: "6",
    ggslimit: "20",
    prop: "imageinfo",
    iiprop: "extmetadata|mime",
    iiextmetadatafilter: "Artist|LicenseShortName",
  });
  const STOP = PHOTO_STOP_WORDS;
  const words = String(name).toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((w) => w.length >= 4 && !STOP.has(w));
  const FOODISH = /restaurant|cafe|café|coffee|food|dhaba|bakery|kitchen|thali|dosa|biryani|meal|juice|sweets|bhavan/i;
  const pages = (j.query?.pages ?? [])
    .filter((p) => p.imageinfo?.[0] && /^image\/(jpeg|png|webp)$/.test(p.imageinfo[0].mime) && !NOT_A_PHOTO.test(p.title))
    .sort((a, b) => (a.index ?? 0) - (b.index ?? 0));
  const named = pages.find((p) => words.some((w) => p.title.toLowerCase().includes(w)));
  // Only a photo named after the place (or, for food, one of food): the nearest unnamed photo can be anything,
  // a sea slug on a beach or a stranger's car.
  const pick = named ?? (type === "food" ? pages.find((p) => FOODISH.test(p.title)) : undefined);
  if (!pick) return undefined;
  const info = pick.imageinfo[0];
  const file = pick.title.replace(/^File:/, "").replace(/ /g, "_");
  return {
    name: `commons:${file}`,
    source: "commons",
    credit: strip(info.extmetadata?.Artist?.value).slice(0, 80) || undefined,
    license: strip(info.extmetadata?.LicenseShortName?.value).slice(0, 40) || undefined,
    creditUri: `https://commons.wikimedia.org/wiki/File:${encodeURIComponent(file)}`,
  };
}

/** Words too common to tell one place from another ("Nivati Fort" must not match a photo of another fort). */
const PHOTO_STOP_WORDS = new Set(["the", "and", "near", "main", "city", "road", "street", "shop", "new", "old", "of", "de", "la", "le",
  "fort", "beach", "temple", "mandir", "lake", "falls", "waterfall", "peak", "park", "garden", "church", "mosque", "masjid", "museum",
  "point", "view", "viewpoint", "valley", "dam", "cave", "caves", "hill", "hills", "river", "national", "wildlife", "sanctuary", "shri", "shree", "sri"]);

/** A Commons photo found by the place's name (and town), taken within 15 km of it: for places with no photo nearby. */
export async function commonsByName(at, name, place = "") {
  const words = String(name).replace(/[^\p{L}\p{N} ]+/gu, " ").trim();
  if (words.length < 3) return undefined;
  const j = await commons({
    generator: "search",
    gsrsearch: `${words}${place ? ` ${place.split(",")[0]}` : ""} filetype:bitmap`,
    gsrnamespace: "6",
    gsrlimit: "10",
    prop: "imageinfo|coordinates",
    iiprop: "extmetadata|mime",
    iiextmetadatafilter: "Artist|LicenseShortName",
  });
  const key = words.toLowerCase().split(/\s+/).filter((w) => w.length >= 4 && !PHOTO_STOP_WORDS.has(w));
  if (!key.length) return undefined;
  const pick = (j.query?.pages ?? [])
    .sort((a, b) => (a.index ?? 0) - (b.index ?? 0))
    .find((p) => {
      const info = p.imageinfo?.[0];
      if (!info || !/^image\/(jpeg|png|webp)$/.test(info.mime) || NOT_A_PHOTO.test(p.title)) return false;
      const c = p.coordinates?.[0];
      const near = c ? km(at, { lat: c.lat, lng: c.lon }) <= 15 : false;
      const named = key.some((w) => p.title.toLowerCase().includes(w));
      return named && (near || !c);
    });
  if (!pick) return undefined;
  const info = pick.imageinfo[0];
  const file = pick.title.replace(/^File:/, "").replace(/ /g, "_");
  return {
    name: `commons:${file}`,
    source: "commons",
    credit: strip(info.extmetadata?.Artist?.value).slice(0, 80) || undefined,
    license: strip(info.extmetadata?.LicenseShortName?.value).slice(0, 40) || undefined,
    creditUri: `https://commons.wikimedia.org/wiki/File:${encodeURIComponent(file)}`,
  };
}

/** Maps, flags, seals and logos aren't photos of the place. */
const NOT_A_PHOTO = /(map|locator|location|flag|seal|logo|emblem|coat[_ ]of[_ ]arms|\.svg)/i;

/**
 * The lead photo of each Wikipedia article, by title (redirects followed).
 * Returns title as asked -> Commons file name. Up to 50 titles per request.
 */
export async function wikiPhotosByTitle(titles) {
  const out = new Map();
  const list = [...new Set(titles.filter(Boolean))];
  for (let i = 0; i < list.length; i += 50) {
    const batch = list.slice(i, i + 50);
    const j = await wikipedia({ titles: batch.join("|"), prop: "pageimages", piprop: "name", redirects: "1" });
    // Follow "normalized" and "redirects" back to the title we asked for.
    const back = new Map();
    for (const n of j.query?.normalized ?? []) back.set(n.to, n.from);
    for (const r of j.query?.redirects ?? []) back.set(r.to, back.get(r.from) ?? r.from);
    for (const p of j.query?.pages ?? []) {
      if (!p.pageimage || NOT_A_PHOTO.test(p.pageimage)) continue;
      out.set(back.get(p.title) ?? p.title, p.pageimage.replace(/ /g, "_"));
    }
  }
  return out;
}

/** The place's own photo: the town's article first, then the article OpenStreetMap links (often the district). */
export async function cityPhotoFree(where) {
  const linked = where.wikipedia?.startsWith("en:") ? where.wikipedia.slice(3) : undefined;
  const titles = [where.label, linked].filter(Boolean);
  const files = await wikiPhotosByTitle(titles);
  const file = titles.map((t) => files.get(t)).find(Boolean);
  if (!file) return undefined;
  return (await commonsCredits([file])).get(file);
}

// ---------- shaping candidates for the planner ----------
const DURATION = { sight: [75, 30], food: [75, 40], view: [45, 20], walk: [60, 30] };
const TIP = { food: "Order one dish and go", view: "A quick photo stop", walk: "Walk one loop only", sight: "See the highlights only" };
const today = () => new Date().toISOString().slice(0, 10);
const round = (n) => Math.round(n * 1e5) / 1e5;

function osmFacts(row, type) {
  const checkedOn = today();
  const t = row.extratags ?? {};
  const facts = [];
  facts.push(t.opening_hours
    ? { kind: "hours", label: "Opening hours", value: t.opening_hours, status: "checked", source: "OpenStreetMap", checkedOn }
    : { kind: "hours", label: "Opening hours", status: "verify" });
  facts.push({ kind: "price", label: type === "food" ? "Price for two" : "Entry fee", status: "verify" });
  const a = row.address ?? {};
  const street = [a.road, a.suburb || a.neighbourhood].filter(Boolean).join(", ");
  if (street) facts.push({ kind: "address", label: "Address", value: street, status: "checked", source: "OpenStreetMap", checkedOn });
  return facts;
}

/** The Commons file an OpenStreetMap place points to (its wikimedia_commons or image tag), if any. */
export function osmPhotoFile(row) {
  const t = row.extratags ?? {};
  for (const v of [t.wikimedia_commons, t.image]) {
    if (typeof v !== "string") continue;
    const m = v.match(/^File:(.+)$/) ?? v.match(/^https:\/\/commons\.wikimedia\.org\/wiki\/File:(.+)$/) ?? v.match(/^https:\/\/upload\.wikimedia\.org\/wikipedia\/commons\/(?:thumb\/)?[0-9a-f]\/[0-9a-f]{2}\/([^/]+)/);
    if (m) {
      try { return decodeURIComponent(m[1]).replace(/ /g, "_"); } catch { return undefined; }
    }
  }
  return undefined;
}

function fromOsm({ kind, row }, place, photo) {
  const k = OSM_KINDS[kind];
  const type = k.type;
  const [minutes, shortMinutes] = DURATION[type];
  const a = row.address ?? {};
  const meal = k.meal;
  return {
    id: `osm:${row.osm_type}/${row.osm_id}`,
    name: row.name.trim(),
    type,
    moods: [...k.moods],
    area: a.suburb || a.neighbourhood || a.city_district || place,
    lat: round(Number(row.lat)),
    lng: round(Number(row.lon)),
    minutes: kind === "beach" ? 90 : meal === "snack" ? 45 : meal === "lunch" ? 90 : minutes,
    shortMinutes: meal === "snack" ? 20 : shortMinutes,
    shortTip: TIP[type],
    indoor: type === "food",
    slot: kind === "bar" ? "evening" : kind === "beach" ? "afternoon" : "any",
    meal,
    why:
      kind === "restaurant" ? "A local restaurant, placed so lunch needs no detour."
      : kind === "cafe" ? "A local café for a slow break."
      : kind === "bar" ? `A bar in ${place} for the evening.`
      : kind === "market" ? "A local market to walk around."
      : kind === "beach" ? `A beach near ${place}.`
      : `A viewpoint near ${place}.`,
    facts: osmFacts(row, type),
    tags: [kind === "market" ? "market" : kind === "viewpoint" ? "scenic_spot" : kind],
    photo,
    origin: "open",
  };
}

function fromWiki(p, rule, place, photo) {
  const [minutes, shortMinutes] = DURATION[rule.type];
  const beach = rule.tags.includes("beach");
  const desc = p.description.replace(/\.$/, "");
  return {
    id: `wiki:${p.pageid}`,
    name: p.title.replace(/\s*\((?:[^)]*)\)\s*$/, "").replace(/,\s*[^,]+$/, (m) => (m.includes(place) ? "" : m)),
    type: rule.type,
    moods: [...rule.moods],
    area: place,
    lat: round(p.coordinates[0].lat),
    lng: round(p.coordinates[0].lon),
    minutes: beach ? 90 : rule.meal === "lunch" ? 90 : minutes,
    shortMinutes,
    shortTip: TIP[rule.type],
    indoor: !!rule.indoor || rule.type === "food",
    slot: beach ? "afternoon" : "any",
    meal: rule.meal,
    why: `${desc.charAt(0).toUpperCase()}${desc.slice(1)}.`,
    facts: [
      { kind: "hours", label: "Opening hours", status: "verify" },
      { kind: "price", label: rule.type === "food" ? "Price for two" : "Entry fee", status: "verify" },
      { kind: "note", label: "About", value: `${desc} (Wikipedia)`, status: "checked", source: "Wikipedia", checkedOn: today() },
    ],
    tags: rule.tags,
    photo,
    origin: "open",
  };
}

/** Wikipedia's own list for the place ("Tourist attractions in Mumbai"), where it has one. */
export async function wikiAttractions(label) {
  const j = await wikipedia({
    generator: "categorymembers",
    gcmtitle: `Category:Tourist attractions in ${label}`,
    gcmnamespace: "0",
    gcmlimit: "100",
    prop: "coordinates|pageimages|description",
    colimit: "max",
    coprop: "country",
    piprop: "name",
    pilimit: "max",
  });
  return (j.query?.pages ?? []).filter((p) => p.coordinates?.[0]);
}

/** Straight-line km between two points. */
export function km(a, b) {
  const rad = Math.PI / 180;
  const x = (b.lng - a.lng) * rad * Math.cos(((a.lat + b.lat) / 2) * rad);
  const y = (b.lat - a.lat) * rad;
  return Math.sqrt(x * x + y * y) * 6371;
}

/**
 * Wikipedia sights for the place, best first: the place's attraction list, then articles near its centre;
 * within each, those with a photo, then nearer ones. Anything over 30 km away is left out.
 */
const sightsNear = (where, wide = false) => memo(`wiki:${spot(where)}:${where.label}:${wide}`, () => sightsNearNow(where, wide));
async function sightsNearNow(where, wide) {
  // The list is optional (many towns have none); the nearby search is not.
  const listed = await wikiAttractions(where.label).catch(() => []);
  const nearby = [...(await wikiNearby(where, 10)), ...(wide ? await wikiRing(where, 30) : [])];
  const town = where.label.toLowerCase();
  const seen = new Set();
  const out = [];
  for (const [pages, fromList] of [[listed, true], [nearby, false]]) {
    for (const p of pages) {
      if (seen.has(p.pageid)) continue;
      seen.add(p.pageid);
      const at = { lat: p.coordinates[0].lat, lng: p.coordinates[0].lon };
      const t = p.title.toLowerCase();
      if (t === town || t.startsWith(`${town},`) || km(where, at) > (wide ? 40 : 30)) continue;
      const cc = String(p.coordinates[0].country ?? "").toLowerCase();
      if ((cc && where.country && cc !== where.country) || inOtherCountry(`${p.title} ${p.description ?? ""}`, where.country)) continue;
      // A listed attraction counts as a sight even when its description is vague.
      const rule = classifyArticle(p.title, p.description) ?? (fromList && p.description && !SKIP.test(p.description.split(/\s+in\s+/i)[0]) ? RULES.at(-1) : undefined);
      if (rule) out.push({ p, rule, fromList, dist: km(where, at) });
    }
  }
  return out.sort((a, b) => Number(b.fromList) - Number(a.fromList) || Number(!!b.p.pageimage) - Number(!!a.p.pageimage) || a.dist - b.dist);
}

// ---------- every named place to visit (Overpass) ----------
/** What an OpenStreetMap place is, from its tags. Undefined: not a place to visit. */
export function kindFromTags(t) {
  const n = t.natural, tour = t.tourism, h = t.historic;
  if (n === "beach") return { type: "view", moods: ["beach"], tags: ["beach"], slot: "afternoon", minutes: 90, why: "A beach" };
  if (n === "waterfall" || t.waterway === "waterfall") return { type: "view", moods: ["hills", "sights"], tags: ["waterfall"], why: "A waterfall" };
  if (n === "peak" || n === "glacier" || n === "cape" || tour === "viewpoint") return { type: "view", moods: ["hills", "sights"], tags: ["scenic_spot"], why: n === "peak" ? "A peak with a view" : "A viewpoint" };
  if (n === "hot_spring") return { type: "view", moods: ["sights"], tags: ["hot_spring"], why: "A hot spring" };
  if (n === "cave_entrance") return { type: "sight", moods: ["sights"], tags: ["cave"], why: "A cave" };
  if (n === "water" || n === "bay") return { type: "view", moods: ["sights"], tags: ["lake"], why: n === "bay" ? "A bay" : "A lake" };
  if (tour === "museum" || tour === "gallery") return { type: "sight", moods: ["heritage", "sights"], tags: ["museum"], indoor: true, why: tour === "museum" ? "A museum" : "A gallery" };
  if (["fort", "castle", "palace", "ruins", "archaeological_site", "monument", "city_gate", "tomb", "memorial"].includes(h)) {
    return { type: "sight", moods: ["heritage", "sights"], tags: ["historical_landmark"], why: h === "fort" || h === "castle" ? "A fort" : h === "palace" ? "A palace" : h === "ruins" || h === "archaeological_site" ? "Old ruins" : "A monument" };
  }
  if (t.amenity === "place_of_worship") return { type: "sight", moods: ["sights"], tags: ["place_of_worship"], indoor: true, why: "A place of worship" };
  if (["zoo", "theme_park", "aquarium"].includes(tour)) return { type: "sight", moods: ["sights"], tags: [tour], why: tour === "zoo" ? "A zoo" : tour === "aquarium" ? "An aquarium" : "A theme park" };
  if (["garden", "park", "nature_reserve"].includes(t.leisure) || t.boundary === "protected_area" || tour === "picnic_site") {
    return { type: "walk", moods: ["sights"], tags: ["park"], why: t.leisure === "garden" ? "A garden" : t.leisure === "park" ? "A park" : tour === "picnic_site" ? "A picnic spot" : "A nature reserve" };
  }
  if (tour === "attraction") return { type: "sight", moods: ["sights"], tags: ["tourist_attraction"], why: "A local sight" };
  return undefined;
}

const sightQuery = ({ lat, lng }, r) => {
  const a = `(around:${Math.round(r * 1000)},${lat.toFixed(5)},${lng.toFixed(5)})[name]`;
  return `[out:json][timeout:40];(
nwr${a}[tourism~"^(attraction|viewpoint|museum|gallery|zoo|theme_park|aquarium|picnic_site)$"];
nwr${a}[natural~"^(peak|waterfall|beach|cave_entrance|bay|cape|hot_spring|glacier)$"];
nwr${a}[waterway=waterfall];
nwr${a}[historic~"^(fort|castle|palace|ruins|archaeological_site|monument|city_gate|tomb|memorial)$"];
nwr${a}[amenity=place_of_worship][~"^(wikidata|tourism|historic|heritage)$"~"."];
nwr${a}[natural=water][~"^(wikidata|wikipedia|tourism)$"~"."];
nwr${a}[leisure~"^(garden|park|nature_reserve)$"][~"^(wikidata|wikipedia|tourism)$"~"."];
nwr${a}[boundary=protected_area][~"^(wikidata|wikipedia)$"~"."];
);out center tags 400;`;
};

/** Named places to visit near a point from OpenStreetMap, best first: well-known ones (with Wikidata), then nearer. */
export async function overpassSights(where, radiusKm) {
  const j = await memo(`osm:${spot(where)}:${radiusKm}`, () => overpass(sightQuery(where, radiusKm)));
  const out = [];
  for (const e of j.elements ?? []) {
    const t = e.tags ?? {};
    const name = tidyName(t["name:en"] || t.name);
    const at = e.center ?? (e.lat != null ? { lat: e.lat, lon: e.lon } : undefined);
    if (!at || !name) continue;
    const kind = kindFromTags(t);
    if (!kind) continue;
    // An unnamed-looking peak ("Peak 4521") or a bare tag value isn't worth a stop.
    if (/^(peak|hill|temple|church|mosque|park|garden|lake|viewpoint|waterfall)\s*\d*$/i.test(name)) continue;
    out.push({ e, t, name, kind, lat: at.lat, lng: at.lon, dist: km(where, { lat: at.lat, lng: at.lon }) });
  }
  const known = (x) => (x.t.wikidata ? 2 : 0) + (x.t.wikipedia ? 1 : 0) + (x.t.tourism ? 1 : 0);
  return out.sort((a, b) => known(b) - known(a) || a.dist - b.dist);
}

/** Named restaurants and cafés from OpenStreetMap, for small places Nominatim's search misses. */
export async function overpassFood(where, radiusKm) {
  const a = `(around:${Math.round(radiusKm * 1000)},${where.lat.toFixed(5)},${where.lng.toFixed(5)})[name]`;
  const j = await overpass(`[out:json][timeout:30];(nwr${a}[amenity~"^(restaurant|cafe|fast_food)$"];);out center tags 120;`);
  return (j.elements ?? [])
    .map((e) => ({ e, t: e.tags ?? {}, at: e.center ?? { lat: e.lat, lon: e.lon } }))
    .filter((x) => x.at?.lat != null && x.t.name && x.t.name.trim().length <= 48 && !/instagram|https?:|www\.|@|\d{6,}/i.test(x.t.name))
    .map((x) => ({
      kind: x.t.amenity === "cafe" ? "cafe" : "restaurant",
      row: {
        osm_type: x.e.type, osm_id: x.e.id, name: x.t["name:en"] || x.t.name, lat: x.at.lat, lon: x.at.lon,
        extratags: x.t, address: { road: x.t["addr:street"], suburb: x.t["addr:suburb"] },
      },
    }))
    .sort((a, b) => km(where, { lat: a.row.lat, lng: a.row.lon }) - km(where, { lat: b.row.lat, lng: b.row.lon }));
}

/** The same named places from OpenStreetMap's search, by type, for when Overpass is unavailable. */
const SEARCH_TYPES = ["waterfall", "peak", "viewpoint", "lake", "fort", "palace", "temple", "museum", "park", "beach", "monastery", "dam", "cave"];
// The kinds worth searching for each mood, most useful first (OpenStreetMap allows one search a second).
const TYPES_FOR = {
  hills: ["viewpoint", "waterfall", "peak", "lake"],
  beach: ["beach"],
  heritage: ["museum", "palace", "fort", "temple"],
  sights: ["museum", "temple", "lake", "park", "waterfall"],
};
const BASE_TYPES = ["temple", "palace", "lake", "waterfall", "peak", "park", "fort"];
const typesFor = (moods) => {
  const out = ["museum"]; // nearly every town has one, and its name is usually in English
  for (const m of ["hills", "beach", "heritage", "sights"]) if (moods.includes(m)) out.push(...TYPES_FOR[m]);
  // Then the sights every place has, so a small village still gets enough; at most 9 searches.
  out.push(...BASE_TYPES);
  return [...new Set(out)].filter((t) => SEARCH_TYPES.includes(t)).slice(0, 10);
};
export async function nominatimSights(where, radiusKm, until = Infinity, moods, enough = () => false) {
  const rows = [];
  for (const phrase of moods ? typesFor(moods) : SEARCH_TYPES) {
    if (Date.now() > until || enough()) break; // out of time, or enough found elsewhere: plan with what there is
    try {
      rows.push(...(await memo(`type:${spot(where)}:${radiusKm}:${phrase}`, () =>
        nominatim({ q: phrase, limit: "12", extratags: "1", addressdetails: "1", bounded: "1", viewbox: box(where, radiusKm) }, true))));
    } catch {}
  }
  const seen = new Set();
  const out = [];
  for (const r of rows) {
    const key = `${r.osm_type}/${r.osm_id}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const t = { ...(r.extratags ?? {}), [r.category]: r.type, name: r.name };
    const name = tidyName(r.extratags?.["name:en"] || r.name);
    const kind = kindFromTags(t);
    if (!kind || !name) continue;
    // Only places in the same country (Mawlynnong sits on the border with Bangladesh).
    if (where.country && r.address?.country_code && r.address.country_code.toLowerCase() !== where.country) continue;
    const at = { lat: Number(r.lat), lng: Number(r.lon) };
    out.push({ e: { type: r.osm_type, id: r.osm_id }, t, name, kind, lat: at.lat, lng: at.lng, dist: km(where, at) });
  }
  const known = (x) => (x.t.wikidata ? 2 : 0) + (x.t.wikipedia ? 1 : 0) + (x.t.tourism ? 1 : 0);
  return out.sort((a, b) => known(b) - known(a) || a.dist - b.dist);
}

/** Wikipedia articles in a wider ring around a small place (its search reaches only 10 km from one point). */
export async function wikiRing(where, radiusKm) {
  const pts = [0, 60, 120, 180, 240, 300].map((deg) => {
    const a = (deg * Math.PI) / 180;
    return { lat: where.lat + (radiusKm * 0.6 * Math.cos(a)) / 111, lng: where.lng + (radiusKm * 0.6 * Math.sin(a)) / (111 * Math.max(0.2, Math.cos((where.lat * Math.PI) / 180))) };
  });
  const pages = [];
  for (const pt of pts) pages.push(...(await wikiNearby(pt, 10).catch(() => [])));
  return pages;
}

function fromTags(x, place, photo) {
  const k = x.kind;
  const [minutes, shortMinutes] = DURATION[k.type];
  const t = x.t;
  const facts = [
    t.opening_hours
      ? { kind: "hours", label: "Opening hours", value: t.opening_hours, status: "checked", source: "OpenStreetMap", checkedOn: today() }
      : { kind: "hours", label: "Opening hours", status: "verify" },
    { kind: "price", label: "Entry fee", status: "verify" },
  ];
  if (t.ele && x.t.natural === "peak") facts.push({ kind: "note", label: "Height", value: `${Math.round(Number(t.ele))} m`, status: "checked", source: "OpenStreetMap", checkedOn: today() });
  const far = x.dist >= 3 ? `, about ${Math.round(x.dist)} km from ${place}` : ` in ${place}`;
  return {
    id: `osm:${x.e.type}/${x.e.id}`,
    name: x.name,
    type: k.type,
    moods: [...k.moods],
    area: t["addr:suburb"] || t["addr:city"] || t["is_in"] || place,
    lat: round(x.lat),
    lng: round(x.lng),
    minutes: k.minutes ?? minutes,
    shortMinutes,
    shortTip: TIP[k.type],
    indoor: !!k.indoor,
    slot: k.slot ?? "any",
    why: `${k.why}${far}.`,
    facts,
    tags: k.tags,
    photo,
    origin: "open",
  };
}

/**
 * Candidates for the planner, in the same shape the Google provider gives.
 * Sights come from Wikipedia (well-known places), food and markets from OpenStreetMap.
 */
export async function freeCandidates({ where, moods }) {
  // A plan should be ready in about half a minute: the extra searches stop when time runs out.
  const t0 = Date.now();
  const budget = Number(process.env.PLAN_BUDGET_MS ?? 20000);
  const timeLeft = () => budget - (Date.now() - t0);
  const want = new Set(moods);
  const kinds = ["restaurant", "cafe"];
  if (want.has("shopping")) kinds.push("market");
  if (want.has("nightlife")) kinds.push("bar");
  if (want.has("beach")) kinds.push("beach");
  if (want.has("hills")) kinds.push("viewpoint");

  let partial = false;
  // Every named place to visit on OpenStreetMap, asked at once (the mood question usually asked already,
  // so this is often instant). Small places get a wider search below.
  let extra = [];
  const key = (x) => `${x.e.type}/${x.e.id}`;
  const overDone = overpassSights(where, 20).then((x) => {
    const have = new Set(x.map(key));
    extra = [...x, ...extra.filter((e) => !have.has(key(e)))];
    return true;
  }, () => false);
  const [sights, ...osm] = await Promise.all([
    // If Wikipedia is busy, plan with OpenStreetMap places only, and don't keep that answer.
    sightsNear(where).catch(() => { partial = true; return []; }),
    // Beaches within about 8 km (Gokarna: Gokarna, Kudle, Om, Half Moon, Paradise), viewpoints 12, food 8.
    ...kinds.map((k) => osmByKind(where, k, k === "viewpoint" ? 12 : 8, k === "restaurant" || k === "cafe" ? 30 : 15).catch(() => { partial = true; return []; })),
  ]);

  // When Wikipedia gave few sights, OpenStreetMap's search by type starts now, alongside the full-data search
  // below (they use different servers), so a slow answer from one doesn't use up the other's time.
  // It stops as soon as there are enough places from anywhere.
  const enough = () => extra.length + sights.length >= 14;
  const byType = sights.length < 4
    ? nominatimSights(where, 25, t0 + budget - 4000, moods, enough).catch(() => [])
    : undefined;

  // A small place: a wider search, so a hill village still gets its peaks, waterfalls, lakes and temples
  // a short drive away.
  // If it is slow, the searches below go ahead without it (it still counts if it answers in time).
  const overOk = await Promise.race([overDone, wait(3000).then(() => false)]);
  if (overOk && extra.length + sights.length < 12 && timeLeft() > 12000) {
    try {
      const wide = await overpassSights(where, 45);
      if (wide.length > extra.length) extra = wide;
    } catch {} // the searches below stand in for it
  }
  // A small place, or Overpass unavailable: Wikipedia in a wider ring, and OpenStreetMap's search by type.
  if (!byType && extra.length + sights.length < 12 && timeLeft() > 10000) {
    const ring = await sightsNear(where, true).catch(() => []);
    const have = new Set(sights.map((x) => x.p.pageid));
    sights.push(...ring.filter((x) => !have.has(x.p.pageid)));
  }
  const addFound = (found) => {
    const have = new Set(extra.map(key));
    extra.push(...found.filter((x) => !have.has(key(x))));
  };
  if (byType) addFound(await byType);
  else if (extra.length + sights.length < 12) {
    // Almost no sights yet: always allow a few searches.
    const until = extra.length + sights.length < 6 ? Math.max(t0 + budget - 8000, Date.now() + 10000) : t0 + budget - 8000;
    addFound(await nominatimSights(where, 20, until, moods, enough).catch(() => []));
  }
  // Food: OpenStreetMap's own data when the search found little (villages, treks, small islands).
  const foodCount = osm.filter((l) => ["restaurant", "cafe"].includes(l[0]?.kind)).reduce((n, l) => n + l.length, 0);
  if (foodCount < 6 && timeLeft() > 8000) {
    try {
      const more = await overpassFood(where, foodCount ? 15 : 25);
      osm.push(more.filter((x) => x.kind === "restaurant").slice(0, 20), more.filter((x) => x.kind === "cafe").slice(0, 12));
    } catch {} // optional: the search above already gave what it could
  }

  const picked = sights.slice(0, 30);
  // Enough food for a week of lunches and breaks; fewer of the other kinds so they don't crowd out the sights.
  const places = osm.flatMap((list) => list.slice(0, ["restaurant", "cafe"].includes(list[0]?.kind) ? 25 : 8));
  // Places with no photo of their own on OpenStreetMap: the photo of their Wikipedia article, if they have one
  // (the article OpenStreetMap links; for beaches, viewpoints and markets also an article with the same name).
  const articleOf = (x) => {
    const w = x.row.extratags?.wikipedia;
    if (typeof w === "string" && w.startsWith("en:")) return w.slice(3);
    return ["beach", "viewpoint", "market"].includes(x.kind) ? x.row.name?.trim() : undefined;
  };
  const byTitle = await wikiPhotosByTitle(places.filter((x) => !osmPhotoFile(x.row)).map(articleOf)).catch(() => { partial = true; return new Map(); });
  const photoOf = (x) => osmPhotoFile(x.row) ?? byTitle.get(articleOf(x));
  const extraPicked = extra.slice(0, 40);
  // Their photos: the one OpenStreetMap names, else the main photo on Wikidata, else their Wikipedia article's.
  const qids = timeLeft() < 4000 ? new Map() : await wikidataPhotos(extraPicked.filter((x) => !osmPhotoFile({ extratags: x.t })).map((x) => x.t.wikidata)).catch(() => new Map()); // optional, as above
  const wikiOf = (x) => (typeof x.t.wikipedia === "string" && x.t.wikipedia.startsWith("en:") ? x.t.wikipedia.slice(3) : undefined);
  const byArticle = await wikiPhotosByTitle(extraPicked.map(wikiOf)).catch(() => new Map());
  const extraPhoto = (x) => osmPhotoFile({ extratags: x.t }) ?? qids.get(x.t.wikidata) ?? byArticle.get(wikiOf(x));
  const files = [...picked.map((x) => x.p.pageimage), ...places.map(photoOf), ...extraPicked.map(extraPhoto)];
  const credits = await commonsCredits(files).catch(() => { partial = true; return new Map(); });
  const out = [];
  const seen = new Set();
  const add = (c) => {
    const key = c.name.toLowerCase();
    if (seen.has(key)) return;
    // The same place mapped twice under other names (a beach in English, Tamil and French):
    // keep the first, which is the one with a Wikipedia article or the nearest.
    const near = c.type === "view" ? 1 : 0.08;
    if (out.some((o) => o.type === c.type && km(o, c) < near)) return;
    seen.add(key);
    out.push(c);
  };
  for (const { p, rule } of picked) add(fromWiki(p, rule, where.label, p.pageimage ? credits.get(p.pageimage.replace(/ /g, "_")) : undefined));
  for (const x of extraPicked) {
    const file = extraPhoto(x);
    add(fromTags(x, where.label, file ? credits.get(file) : undefined));
  }
  for (const x of places) {
    const file = photoOf(x);
    add(fromOsm(x, where.label, file ? credits.get(file) : undefined));
  }
  return { candidates: out, partial };
}

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const OSM_FIRST = [["beach", 20, 5], ["bar", 8, 10], ["viewpoint", 20, 6]];
/** Asks, in the background, for what nearly every plan for this place will need. Answers are remembered (memo). */
function warmUp(where, wiki) {
  if (process.env.VITEST) return;
  for (const k of ["restaurant", "cafe"]) osmByKind(where, k, 8, 30).catch(() => {});
  // A small place with few Wikipedia sights: its plan searches by type, so those searches start now.
  wiki.then((s) => { if (s.length < 4) nominatimSights(where, 25, Date.now() + 20000, ["sights"]).catch(() => {}); });
}

/**
 * Which moods the place offers, from what is actually there.
 * Slow and food, Sights and Shopping are always offered; the others need the feature nearby.
 */
export async function freeFeatures(where) {
  let partial = false;
  const failed = () => { partial = true; return []; };
  const wiki = sightsNear(where).catch(failed);
  const all = OSM_FIRST.map(([k, r, n]) => osmByKind(where, k, r, n).catch(failed));
  const osmAll = overpassSights(where, 20).catch(() => []); // the plan reuses it
  // While the person picks their moods, the searches every plan needs start now, so the plan finds them ready.
  warmUp(where, wiki);
  const [sights, beaches, bars, views] = await Promise.all([wiki, ...all]);
  // OpenStreetMap's full data is optional here: when its servers are slow, the moods don't wait long for it.
  const more = await Promise.race([osmAll, wait(2500).then(() => [])]);
  const count = (m) => sights.filter((x) => x.rule.moods.includes(m)).length + more.filter((x) => x.kind.moods.includes(m)).length;
  const moods = ["slow-food", "sights", "shopping"];
  // Real features only: two beaches within about 12 km (not one river bank), several hills or viewpoints.
  const nearBeaches = beaches.filter((b) => km(where, { lat: Number(b.row.lat), lng: Number(b.row.lon) }) <= 12);
  if (nearBeaches.length >= 2 || count("beach") >= 2) moods.push("beach");
  if (count("heritage") >= 2) moods.push("heritage");
  if (count("hills") + views.length >= 5) moods.push("hills");
  if (bars.length >= 5) moods.push("nightlife");
  return { moods, partial };
}

/** Places to eat or rest near a point, for the "Nearby" screen. */
export async function freeNearby(at) {
  const [cafes, food] = await Promise.all([osmByKind(at, "cafe", 1.5, 10), osmByKind(at, "restaurant", 1.5, 10)]);
  return [...cafes, ...food].map(({ kind, row }) => ({
    id: `osm:${row.osm_type}/${row.osm_id}`,
    name: row.name.trim(),
    kind: kind === "cafe" ? "café" : "restaurant",
    lat: Number(row.lat),
    lng: Number(row.lon),
  }));
}
