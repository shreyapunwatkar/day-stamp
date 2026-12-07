// Which drawn postcard scene to show when there is no photo.
// Only Goa and Jaipur get drawings of their own landmarks. Every other place
// gets a generic coast, city or hills scene, chosen from its places' types.
import type { Candidate, Plan } from "./types";

export type Scene = "goa" | "jaipur" | "coast" | "city" | "hills";

const LANDMARK_SCENES: Record<string, Scene> = { goa: "goa", jaipur: "jaipur" };

const COAST_TYPES = new Set(["beach", "marina", "ferry_terminal"]);
const HILL_TYPES = new Set(["hiking_area", "national_park", "state_park", "mountain_peak", "ski_resort", "campground"]);
const COAST_WORDS = /\b(beach|bay|coast|seafront|sea face|promenade|harbour|harbor|lighthouse|backwaters?|marina|island)\b/i;
const HILL_WORDS = /\b(hills?|peak|valley|falls|waterfall|trek|tea (?:estate|garden)|ghat|pass|lake|glacier|summit|viewpoint|point)\b/i;

/** Landmark drawings only for an exact Goa or Jaipur label (so "Jaipur Road" does not count). */
export function landmarkScene(placeLabel: string): Scene | undefined {
  return LANDMARK_SCENES[placeLabel.trim().toLowerCase()];
}

/** Score the pool: Google types count double, names and the Beach mood count once. */
export function genericScene(pool: Candidate[]): "coast" | "city" | "hills" {
  let coast = 0;
  let hills = 0;
  for (const c of pool) {
    const tags = c.tags ?? [];
    if (tags.some((t) => COAST_TYPES.has(t))) coast += 2;
    else if (COAST_WORDS.test(c.name) || c.moods.includes("beach")) coast += 1;
    if (tags.some((t) => HILL_TYPES.has(t))) hills += 2;
    else if (HILL_WORDS.test(c.name)) hills += 1;
  }
  // A clear signal is needed; a stray beach or viewpoint in a big city stays "city".
  const enough = Math.max(3, Math.round(pool.length * 0.15));
  if (coast >= enough && coast >= hills) return "coast";
  if (hills >= enough) return "hills";
  return "city";
}

const KIND_SCENE = { coastal: "coast", hill: "hills", heritage: "city", city: "city" } as const;

export function sceneFor(plan: Pick<Plan, "placeLabel" | "pool"> & { general?: Plan["general"] }): Scene {
  if (plan.general) return KIND_SCENE[plan.general.kind];
  return landmarkScene(plan.placeLabel) ?? genericScene(plan.pool);
}

export const SCENE_LABEL: Record<Scene, string> = {
  goa: "Drawing of Goa: a white church, palms and the sea",
  jaipur: "Drawing of Jaipur: a pink palace façade below the hills",
  coast: "Drawn coast scene",
  city: "Drawn city scene",
  hills: "Drawn hills scene",
};
