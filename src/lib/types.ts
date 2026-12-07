// Shared plan model. Pure data: no DOM or React, so a native app can reuse it.
import type { PlaceKind } from "./general";

export type StopType = "sight" | "food" | "view" | "walk";
export type Mood = "slow-food" | "sights" | "beach" | "culture" | "shopping" | "nightlife";
export type Slot = "morning" | "midday" | "afternoon" | "evening" | "any";
export type Meal = "lunch" | "dinner" | "snack";

export const MOODS: { id: Mood; label: string }[] = [
  { id: "slow-food", label: "Slow & food" },
  { id: "sights", label: "Sights" },
  { id: "beach", label: "Beach" },
  { id: "culture", label: "Culture" },
  { id: "shopping", label: "Shopping" },
  { id: "nightlife", label: "Nightlife" },
];

export const moodLabel = (m: Mood) => MOODS.find((x) => x.id === m)?.label ?? m;

/**
 * A fact about a place. Trust rule: a value is only shown when status is
 * "checked" AND a source and date are present. "verify" facts show the label
 * with a Verify tag and never the value.
 */
export interface Fact {
  kind: "hours" | "price" | "rating" | "note" | "address";
  label: string;
  value?: string;
  status: "checked" | "verify";
  source?: string;
  checkedOn?: string; // ISO date
}

export interface LatLng {
  lat: number;
  lng: number;
}

/** A place the planner may use. */
export interface Candidate extends LatLng {
  id: string;
  name: string;
  type: StopType;
  moods: Mood[];
  area: string;
  minutes: number; // typical visit length
  shortMinutes: number; // a quick version when short on time
  shortTip: string;
  indoor: boolean;
  slot: Slot;
  meal?: Meal;
  why: string; // one-line reason it is worth it
  facts: Fact[];
  tags?: string[]; // Google place types (live data only)
  photoName?: string; // Google Places photo resource name
  photoCredit?: string;
  origin: "sample" | "google" | "general";
}

export interface Leg {
  mode: "walk" | "drive";
  km: number;
  minutes: number;
  /** "allowance": a general plan has no real locations, so this is a flat time between stops, not a route. */
  source: "estimate" | "google-routes" | "allowance";
  fromId?: string; // candidate id of the stop (or "hotel") this leg starts at
}

export interface Fallback {
  rain: string;
  rainCandidateId?: string;
  /** The rain option relies on an unchecked "indoor" hint, so it is shown with a Verify tag. */
  rainVerify: boolean;
  short: string;
}

export interface Stop extends LatLng {
  id: string; // unique within a plan
  candidateId: string;
  name: string;
  type: StopType;
  area: string;
  indoor: boolean;
  meal?: Meal;
  start: number; // minutes after midnight
  minutes: number;
  reason: string;
  why: string[]; // longer explanation for "Why here?"
  fallback: Fallback;
  facts: Fact[];
  leg?: Leg; // from the previous stop (or hotel)
  stamped?: boolean;
}

export interface Day {
  index: number;
  stops: Stop[];
}

export interface TripInput {
  place: string;
  days: number;
  hours: number;
  hotel?: string;
  moods: Mood[];
  /** The closest place type, picked by the user. Used only for a general plan. */
  placeKind?: PlaceKind;
}


/** A Google Places photo and its author attribution. */
export interface PlacePhotoRef {
  name: string;
  credit?: string;
  creditUri?: string;
}

export interface SavedNearby {
  id: string;
  name: string;
  km: number;
  walkMinutes: number;
  nearStopId: string;
}

/** Bump when stored plans must be rebuilt (e.g. wording rules changed). */
export const PLAN_VERSION = 2;

export interface Plan {
  version?: number;
  id: string;
  input: TripInput;
  placeLabel: string;
  center: LatLng;
  hotel?: LatLng & { label: string };
  days: Day[];
  pool: Candidate[]; // every candidate considered, used for edits and fallbacks
  origin: "sample" | "google" | "general";
  /** Set on a general plan: the place type it was built for, and whether that type was guessed from the name. */
  general?: { kind: PlaceKind; guessed: boolean };
  createdAt: string;
  notices: string[];
  photo?: PlacePhotoRef;
  savedNearby: SavedNearby[];
  checkedInStopId?: string;
}
