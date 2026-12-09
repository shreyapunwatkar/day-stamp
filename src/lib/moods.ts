// Which moods a place offers. A mood is shown only where the place has that feature.
//
// | Mood               | Shown for                                             |
// | ------------------ | ----------------------------------------------------- |
// | Slow and food      | every place                                           |
// | Sights, Shopping   | every place (most cities have both)                   |
// | Beach              | coastal places only                                   |
// | Forts and heritage | fort and heritage cities                              |
// | Hills and views    | hill towns                                            |
// | Nightlife          | the cities in NIGHTLIFE below                         |
//
// Goa and Jaipur use their stored samples, so their moods are fixed (SAMPLE_MOODS).
// A place with no data (no sample, and Google Maps not connected) gets only the three basics,
// because nothing about its features is known.
import { findSampleCity } from "../data/sample";
import { KNOWN, WORDS } from "./general";
import { normalizeMoods, type Mood, type Plan } from "./types";

/** Every place: these need no special feature. */
export const BASIC_MOODS: Mood[] = ["slow-food", "sights", "shopping"];

/** The stored samples. Jaipur has forts and no coast; Goa has beaches. Both have evening stops. */
export const SAMPLE_MOODS: Record<string, Mood[]> = {
  goa: [...BASIC_MOODS, "beach", "nightlife"],
  jaipur: [...BASIC_MOODS, "heritage", "nightlife"],
};

/** Cities with a nightlife worth planning an evening around. */
export const NIGHTLIFE = [
  "goa", "jaipur", "mumbai", "bombay", "delhi", "new delhi", "gurugram", "gurgaon", "bengaluru", "bangalore", "pune",
  "hyderabad", "kolkata", "chennai", "chandigarh", "kochi", "cochin",
];

// Big cities with a coast or forts that the general-plan lists file as plain cities.
const EXTRA: Partial<Record<Mood, string[]>> = {
  beach: ["mumbai", "bombay", "chennai", "kochi", "cochin"],
  heritage: ["delhi", "new delhi", "hyderabad", "kochi", "cochin"],
};

const key = (place: string) => place.trim().toLowerCase().split(",")[0].trim().replace(/\s+/g, " ");

const has = (mood: Mood, kind: keyof typeof KNOWN, p: string) =>
  KNOWN[kind].includes(p) || (EXTRA[mood] ?? []).includes(p) || WORDS.some(([k, re]) => k === kind && re.test(p));

/**
 * The moods to offer for a place, in display order.
 * `live`: Google Maps data is available for places other than the samples.
 */
export function moodsFor(place: string, { live }: { live: boolean }): Mood[] {
  const sample = findSampleCity(place);
  if (sample) return SAMPLE_MOODS[sample.key] ?? BASIC_MOODS;
  if (!live) return BASIC_MOODS; // no data: nothing is known about the place's features
  const p = key(place);
  const out = [...BASIC_MOODS];
  if (has("beach", "coastal", p)) out.push("beach");
  if (has("heritage", "heritage", p)) out.push("heritage");
  if (has("hills", "hill", p)) out.push("hills");
  if (NIGHTLIFE.includes(p)) out.push("nightlife");
  return out;
}

/** The moods to offer when changing an existing plan, from where its data came from. */
export function moodsForPlan(plan: Pick<Plan, "origin" | "placeLabel" | "input" | "offers">): Mood[] {
  if (plan.offers?.length) return plan.offers;
  if (plan.origin === "sample") return moodsFor(plan.placeLabel, { live: false });
  if (plan.origin === "general") return BASIC_MOODS;
  return moodsFor(plan.input.place, { live: true });
}

/** Keep only the moods this place offers (and map old "culture" to "heritage"). */
export const keepAvailable = (moods: readonly string[], available: readonly Mood[]): Mood[] =>
  normalizeMoods(moods).filter((m) => available.includes(m));

/**
 * What the map check found, plus what is known about the place's type (coast, hills, heritage, nightlife).
 * So a busy map service never hides Beach from a coastal town. Order follows BASIC_MOODS, then the rest.
 */
export function withPlaceHints(place: string, found: readonly Mood[] | null | undefined): Mood[] {
  const out: Mood[] = [...moodsFor(place, { live: true })];
  for (const m of found ?? []) if (!out.includes(m)) out.push(m);
  return out;
}
