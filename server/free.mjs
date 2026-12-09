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
const nominatimQueue = queue(Number(process.env.NOMINATIM_GAP_MS ?? 1100));
const wikiQueue = queue(Number(process.env.WIKI_GAP_MS ?? 150));

async function getJson(url, service, q) {
  return q(async () => {
    let r;
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        r = await fetch(url, { headers: { "User-Agent": UA, Accept: "application/json", "Accept-Language": "en" } });
      } catch {
        throw new FreeMapError(`${service} didn't answer. Check your internet connection.`);
      }
      if (r.status !== 429 && r.status !== 503) break;
      // Busy: wait once, as the service asks, then give up.
      const after = Math.min(5, Number(r.headers.get("retry-after")) || 2);
      await new Promise((res) => setTimeout(res, after * 1000));
    }
    if (!r.ok) throw new FreeMapError(`${service} returned an error (${r.status}${r.status === 429 ? ": too many requests, try again in a minute" : ""}).`);
    try {
      return await r.json();
    } catch {
      throw new FreeMapError(`${service} sent an answer we couldn't read.`);
    }
  });
}

const nominatim = (params) =>
  getJson(`https://nominatim.openstreetmap.org/search?${new URLSearchParams({ format: "jsonv2", ...params })}`, "OpenStreetMap", nominatimQueue);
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
  const label = a.city || a.town || a.village || a.hamlet || a.suburb || r.name || q;
  return {
    label,
    address: r.display_name,
    lat: Number(r.lat),
    lng: Number(r.lon),
    wikipedia: typeof r.extratags?.wikipedia === "string" ? r.extratags.wikipedia : undefined,
  };
}

/** A box about `km` around a point, as Nominatim's viewbox (left,top,right,bottom). */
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
  const rows = await nominatim({ q: k.phrase, limit: String(limit), extratags: "1", addressdetails: "1", bounded: "1", viewbox: box(center, radiusKm) });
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

/** Download a Commons image. When Wikimedia is busy (429/503), wait as it asks and try up to twice more. */
export async function fetchCommonsImage(url) {
  return wikiQueue(async () => {
    let r;
    for (let attempt = 0; attempt < 3; attempt++) {
      r = await fetch(url, { headers: { "User-Agent": UA } });
      if (r.status !== 429 && r.status !== 503) break;
      const after = Math.min(5, Number(r.headers.get("retry-after")) || 2);
      await new Promise((res) => setTimeout(res, after * 1000));
    }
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
    ggsradius: type === "food" ? "100" : "400",
    ggsnamespace: "6",
    ggslimit: "20",
    prop: "imageinfo",
    iiprop: "extmetadata|mime",
    iiextmetadatafilter: "Artist|LicenseShortName",
  });
  const STOP = new Set(["the", "and", "near", "main", "city", "road", "street", "shop", "new", "old", "of", "de", "la", "le"]);
  const words = String(name).toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((w) => w.length >= 4 && !STOP.has(w));
  const FOODISH = /restaurant|cafe|café|coffee|food|dhaba|bakery|kitchen|thali|dosa|biryani|meal|juice|sweets|bhavan/i;
  const pages = (j.query?.pages ?? [])
    .filter((p) => p.imageinfo?.[0] && /^image\/(jpeg|png|webp)$/.test(p.imageinfo[0].mime) && !NOT_A_PHOTO.test(p.title))
    .sort((a, b) => (a.index ?? 0) - (b.index ?? 0));
  const named = pages.find((p) => words.some((w) => p.title.toLowerCase().includes(w)));
  const pick = named ?? (type === "food" ? pages.find((p) => FOODISH.test(p.title)) : pages[0]);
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
async function sightsNear(where) {
  // The list is optional (many towns have none); the nearby search is not.
  const listed = await wikiAttractions(where.label).catch(() => []);
  const nearby = await wikiNearby(where, 10);
  const town = where.label.toLowerCase();
  const seen = new Set();
  const out = [];
  for (const [pages, fromList] of [[listed, true], [nearby, false]]) {
    for (const p of pages) {
      if (seen.has(p.pageid)) continue;
      seen.add(p.pageid);
      const at = { lat: p.coordinates[0].lat, lng: p.coordinates[0].lon };
      const t = p.title.toLowerCase();
      if (t === town || t.startsWith(`${town},`) || km(where, at) > 30) continue;
      // A listed attraction counts as a sight even when its description is vague.
      const rule = classifyArticle(p.title, p.description) ?? (fromList && p.description && !SKIP.test(p.description.split(/\s+in\s+/i)[0]) ? RULES.at(-1) : undefined);
      if (rule) out.push({ p, rule, fromList, dist: km(where, at) });
    }
  }
  return out.sort((a, b) => Number(b.fromList) - Number(a.fromList) || Number(!!b.p.pageimage) - Number(!!a.p.pageimage) || a.dist - b.dist);
}

/**
 * Candidates for the planner, in the same shape the Google provider gives.
 * Sights come from Wikipedia (well-known places), food and markets from OpenStreetMap.
 */
export async function freeCandidates({ where, moods }) {
  const want = new Set(moods);
  const kinds = ["restaurant", "cafe"];
  if (want.has("shopping")) kinds.push("market");
  if (want.has("nightlife")) kinds.push("bar");
  if (want.has("beach")) kinds.push("beach");
  if (want.has("hills")) kinds.push("viewpoint");

  let partial = false;
  const [sights, ...osm] = await Promise.all([
    // If Wikipedia is busy, plan with OpenStreetMap places only, and don't keep that answer.
    sightsNear(where).catch(() => { partial = true; return []; }),
    // Beaches within about 8 km (Gokarna: Gokarna, Kudle, Om, Half Moon, Paradise), viewpoints 12, food 8.
    ...kinds.map((k) => osmByKind(where, k, k === "viewpoint" ? 12 : 8, k === "restaurant" || k === "cafe" ? 30 : 15).catch(() => { partial = true; return []; })),
  ]);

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
  const files = [...picked.map((x) => x.p.pageimage), ...places.map(photoOf)];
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
  for (const x of places) {
    const file = photoOf(x);
    add(fromOsm(x, where.label, file ? credits.get(file) : undefined));
  }
  return { candidates: out, partial };
}

/**
 * Which moods the place offers, from what is actually there.
 * Slow and food, Sights and Shopping are always offered; the others need the feature nearby.
 */
export async function freeFeatures(where) {
  let partial = false;
  const failed = () => { partial = true; return []; };
  const [sights, beaches, bars, views] = await Promise.all([
    sightsNear(where).catch(failed),
    osmByKind(where, "beach", 20, 5).catch(failed),
    osmByKind(where, "bar", 8, 10).catch(failed),
    osmByKind(where, "viewpoint", 20, 6).catch(failed),
  ]);
  const count = (m) => sights.filter((x) => x.rule.moods.includes(m)).length;
  const moods = ["slow-food", "sights", "shopping"];
  if (beaches.length || count("beach")) moods.push("beach");
  if (count("heritage") >= 2) moods.push("heritage");
  if (count("hills") + views.length >= 3) moods.push("hills");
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
