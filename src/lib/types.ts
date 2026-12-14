// Shared plan model. Pure data: no DOM or React, so a native app can reuse it.

export type StopType = "sight" | "food" | "view" | "walk";
export type Mood = "slow-food" | "sights" | "shopping" | "beach" | "heritage" | "hills" | "nightlife";
export type Slot = "morning" | "midday" | "afternoon" | "evening" | "any";
export type Meal = "lunch" | "dinner" | "snack";

export const MOODS: { id: Mood; label: string }[] = [
  { id: "slow-food", label: "Slow and food" },
  { id: "sights", label: "Sights" },
  { id: "shopping", label: "Shopping" },
  { id: "beach", label: "Beach" },
  { id: "heritage", label: "Forts and heritage" },
  { id: "hills", label: "Hills and views" },
  { id: "nightlife", label: "Nightlife" },
];

/** Older versions had a "culture" mood; it is now "heritage" (Forts and heritage). */
export const normalizeMood = (m: string): Mood | undefined =>
  m === "culture" ? "heritage" : MOODS.some((x) => x.id === m) ? (m as Mood) : undefined;
export const normalizeMoods = (ms: readonly string[] = []): Mood[] =>
  [...new Set(ms.map(normalizeMood).filter((m): m is Mood => !!m))];

export const moodLabel = (m: Mood) => MOODS.find((x) => x.id === normalizeMood(m))?.label ?? m;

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
  photo?: PlacePhotoRef; // Google Places photo and its author (live data only)
  /** @deprecated older saved data; read through stopPhoto(). */
  photoName?: string;
  /** @deprecated older saved data. */
  photoCredit?: string;
  origin: "sample" | "google" | "general" | "open";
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
  photo?: PlacePhotoRef; // Google Places photo (live data only)
}

export interface Day {
  index: number;
  stops: Stop[];
}

export interface TripInput {
  place: string;
  days: number;
  /** Length of each day, in hours (end time minus start time). */
  hours: number;
  /** Start time each day, in minutes after midnight (540 = 9:00). Older trips have none. */
  start?: number;
  hotel?: string;
  moods: Mood[];
  /** Hours for single days that differ from the usual ones, by day index (null: the usual hours). Set on the plan screen. */
  dayTimes?: (DayTime | null)[];
}

/** One day's own start time (minutes after midnight) and length (hours). */
export interface DayTime {
  start: number;
  hours: number;
}


/** A Google Places photo and its author attribution. */
export interface PlacePhotoRef {
  name: string;
  credit?: string;
  creditUri?: string;
  /** "commons": a freely licensed Wikimedia Commons photo (shown with its licence). Absent: Google Places. */
  source?: "google" | "commons";
  license?: string;
}

export interface SavedNearby {
  id: string;
  name: string;
  km: number;
  walkMinutes: number;
  nearStopId: string;
  /** Where it is, for directions (older saved trips may not have it). */
  lat?: number;
  lng?: number;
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
  /** "open": free map data (OpenStreetMap places, Wikipedia sights, Wikimedia Commons photos). */
  origin: "sample" | "google" | "general" | "open";
  /** The moods this place offers, when they came from the map data (see lib/moods.ts). */
  offers?: Mood[];
  /** Set on a general plan: the place type it was built for, and whether that type was guessed from the name. */
  general?: { kind: "coastal" | "heritage" | "hill" | "city"; guessed: boolean };
  createdAt: string;
  notices: string[];
  photo?: PlacePhotoRef;
  savedNearby: SavedNearby[];
  checkedInStopId?: string;
}

/** The longest trip the planner accepts, in days. */
export const MAX_DAYS = 30;
