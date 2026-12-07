// Turn Google Places results into planner candidates.
// Every fact that comes from Google is tagged Checked with its source and date.

const QUERIES = {
  base: [
    { q: "top tourist attractions in {p}", moods: ["sights"] },
    { q: "best local lunch restaurants in {p}", moods: ["slow-food"], food: "lunch" },
    { q: "scenic viewpoint in {p}", moods: ["sights"], view: true },
    { q: "museum in {p}", moods: ["heritage"] },
  ],
  "slow-food": [
    { q: "cafes in {p}", moods: ["slow-food"], food: "snack" },
    { q: "famous local food in {p}", moods: ["slow-food"], food: "lunch" },
    { q: "dinner restaurants in {p}", moods: ["slow-food"], food: "dinner" },
  ],
  sights: [{ q: "landmarks in {p}", moods: ["sights"] }],
  beach: [{ q: "beaches in {p}", moods: ["beach"], view: true }],
  heritage: [
    { q: "forts and palaces in {p}", moods: ["heritage", "sights"] },
    { q: "heritage sites temples in {p}", moods: ["heritage"] },
    { q: "art gallery in {p}", moods: ["heritage"] },
  ],
  hills: [
    { q: "scenic viewpoints in {p}", moods: ["hills", "sights"], view: true },
    { q: "nature walks and trails near {p}", moods: ["hills"], walk: true },
  ],
  shopping: [{ q: "markets and shopping streets in {p}", moods: ["shopping"], walk: true }],
  nightlife: [
    { q: "bars and nightlife in {p}", moods: ["nightlife"], food: "dinner" },
    { q: "sunset point in {p}", moods: ["nightlife", "sights"], view: true },
  ],
};

const FOOD_TYPES = new Set(["restaurant", "cafe", "bakery", "bar", "meal_takeaway", "food_court", "coffee_shop", "tea_house", "pub", "night_club"]);
const INDOOR_TYPES = new Set(["museum", "art_gallery", "shopping_mall", "restaurant", "cafe", "bakery", "bar", "library", "aquarium", "movie_theater", "book_store", "church", "hindu_temple", "food_court", "coffee_shop", "tea_house"]);
const WALK_TYPES = new Set(["market", "shopping_mall", "park", "garden", "plaza", "historical_landmark_district", "pedestrian_street", "flea_market"]);
const VIEW_TYPES = new Set(["beach", "observation_deck", "scenic_spot", "lake", "national_park", "hiking_area"]);

const PRICE = {
  PRICE_LEVEL_FREE: "Free",
  PRICE_LEVEL_INEXPENSIVE: "₹ (inexpensive)",
  PRICE_LEVEL_MODERATE: "₹₹ (moderate)",
  PRICE_LEVEL_EXPENSIVE: "₹₹₹ (expensive)",
  PRICE_LEVEL_VERY_EXPENSIVE: "₹₹₹₹ (very expensive)",
};

function classify(p, hint) {
  const types = new Set(p.types ?? []);
  const primary = p.primaryType;
  const isFood = [...types].some((t) => FOOD_TYPES.has(t)) || primary?.endsWith("_restaurant");
  if (hint.food && isFood) return "food";
  if (isFood && !types.has("tourist_attraction")) return "food";
  if (hint.view || [...types].some((t) => VIEW_TYPES.has(t))) return "view";
  if (hint.walk || [...types].some((t) => WALK_TYPES.has(t))) return "walk";
  return "sight";
}

const DURATION = { sight: [75, 30], food: [75, 40], view: [45, 20], walk: [60, 30] };

function whyFor(type, p, hint, place) {
  const n = p.userRatingCount ?? 0;
  const popular = n > 5000 ? "One of the most visited" : n > 1000 ? "A popular" : "A local";
  const kind = (p.primaryType || type).replace(/_/g, " ");
  if (type === "food") {
    if (hint.food === "snack") return `${popular} ${kind} for a slow break.`;
    if (hint.food === "dinner") return `${popular} ${kind} for the evening.`;
    return `${popular} ${kind}, placed so lunch needs no detour.`;
  }
  if (type === "view") return (p.types ?? []).includes("beach") ? `${popular} beach in ${place}.` : `${popular} spot for views over ${place}.`;
  if (type === "walk") return `${popular} ${kind} to walk around.`;
  return `${popular} ${kind} in ${place}.`;
}

function factsFor(p, type, checkedOn) {
  const src = { source: "Google Places", checkedOn };
  const facts = [];
  const hours = p.regularOpeningHours?.weekdayDescriptions;
  facts.push(hours?.length
    ? { kind: "hours", label: "Opening hours", value: hours.join("\n"), status: "checked", ...src }
    : { kind: "hours", label: "Opening hours", status: "verify" });
  if (p.priceLevel && PRICE[p.priceLevel]) facts.push({ kind: "price", label: "Price level", value: PRICE[p.priceLevel], status: "checked", ...src });
  else facts.push({ kind: "price", label: type === "food" ? "Price for two" : "Entry fee", status: "verify" });
  if (p.rating) facts.push({ kind: "rating", label: "Rating", value: `${p.rating} ★ from ${p.userRatingCount ?? 0} reviews`, status: "checked", ...src });
  if (p.shortFormattedAddress) facts.push({ kind: "address", label: "Address", value: p.shortFormattedAddress, status: "checked", ...src });
  return facts;
}

/** Photo reference plus the author attribution Google asks us to show with it. */
export function photoInfo(p) {
  if (!p?.name) return undefined;
  const a = p.authorAttributions?.[0];
  const uri = typeof a?.uri === "string" && /^https:\/\//.test(a.uri) ? a.uri : undefined;
  return { name: p.name, credit: a?.displayName || undefined, creditUri: uri };
}

export async function buildCandidates({ place, center, moods, search }) {
  const groups = [QUERIES.base, ...moods.map((m) => QUERIES[m] ?? [])].flat();
  const checkedOn = new Date().toISOString().slice(0, 10);
  const results = await Promise.all(groups.map((g) => search(g.q.replace("{p}", place), center, 8).then((r) => ({ g, r })).catch((e) => {
    if (e.code === "maps_unavailable") throw e;
    return { g, r: [] };
  })));
  const byId = new Map();
  for (const { g, r } of results) {
    for (const p of r) {
      if (!p.location || p.businessStatus === "CLOSED_PERMANENTLY") continue;
      const existing = byId.get(p.id);
      if (existing) {
        for (const m of g.moods) if (!existing.moods.includes(m)) existing.moods.push(m);
        continue;
      }
      const type = classify(p, g);
      const [minutes, shortMinutes] = DURATION[type];
      const types = p.types ?? [];
      const beach = types.includes("beach");
      const evening = g.food === "dinner" || types.includes("bar") || types.includes("night_club") || g.q.startsWith("sunset");
      byId.set(p.id, {
        id: p.id,
        name: p.displayName?.text ?? "Unnamed place",
        type,
        moods: [...g.moods],
        area: (p.shortFormattedAddress || place).split(",").slice(-2, -1)[0]?.trim() || place,
        lat: p.location.latitude,
        lng: p.location.longitude,
        minutes: beach ? 90 : g.food === "snack" ? 45 : g.food === "lunch" ? 90 : minutes,
        shortMinutes: g.food === "snack" ? 20 : shortMinutes,
        shortTip: type === "food" ? "Order one dish and go" : type === "view" ? "A quick photo stop" : type === "walk" ? "Walk one loop only" : "See the highlights only",
        indoor: types.some((t) => INDOOR_TYPES.has(t)),
        slot: evening ? "evening" : beach ? "afternoon" : "any",
        meal: type === "food" ? (g.food || (types.includes("cafe") ? "snack" : "lunch")) : undefined,
        why: whyFor(type, p, g, place),
        facts: factsFor(p, type, checkedOn),
        tags: types.slice(0, 12), // Google place types, used to pick a postcard scene
        photo: photoInfo(p.photos?.[0]), // shown on the stop's stamp, with its attribution
        origin: "google",
      });
    }
  }
  return [...byId.values()];
}
