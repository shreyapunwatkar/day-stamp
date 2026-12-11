// Client for the Day Plan API. Responses are cached in sessionStorage too.
import type { Candidate, LatLng, Mood, PlacePhotoRef } from "./types";

export class DataUnavailable extends Error {
  constructor(message: string, public code: string = "maps_unavailable") {
    super(message);
  }
}

/** How long the app waits for each kind of answer before going on without it. */
const WAIT_MS: [RegExp, number][] = [[/^\/api\/health/, 6000], [/^\/api\/features/, 25000], [/^\/api\/candidates/, 55000]];
const waitFor = (url: string) => WAIT_MS.find(([re]) => re.test(url))?.[1] ?? 30000;

async function call<T>(url: string, init?: RequestInit, cacheKey?: string): Promise<T> {
  const k = cacheKey ? `dp.c.${cacheKey}` : undefined;
  if (k) {
    try {
      const hit = sessionStorage.getItem(k);
      if (hit) return JSON.parse(hit) as T;
    } catch {}
  }
  let r: Response;
  const ms = waitFor(url);
  const signal = typeof AbortSignal !== "undefined" && "timeout" in AbortSignal ? AbortSignal.timeout(ms) : undefined;
  try {
    r = await fetch(url, { ...init, signal: init?.signal ?? signal });
  } catch (e) {
    if ((e as Error)?.name === "TimeoutError") throw new DataUnavailable("The map services are slow right now, so this plan uses what we know about the place.", "timeout");
    throw new DataUnavailable("You seem to be offline, so live map data is unavailable.", "offline");
  }
  const body = await r.json().catch(() => ({}));
  if (!r.ok) throw new DataUnavailable(body.message || "Live map data is unavailable right now.", body.error || "upstream_error");
  // A partial answer (a free map service was busy) isn't kept, so the next try asks again.
  if (k && !(body as { partial?: boolean }).partial) {
    try { sessionStorage.setItem(k, JSON.stringify(body)); } catch {}
  }
  return body as T;
}

/** Where live map data comes from: "free" (OpenStreetMap + Wikipedia), "google", or undefined when it is off. */
export type MapsSource = "free" | "google";
let health: Promise<{ maps: boolean; source?: MapsSource }> | undefined;
const healthInfo = () => (health ??= call<{ maps: boolean; source?: MapsSource }>("/api/health").catch(() => ({ maps: false })));
export const mapsAvailable = () => healthInfo().then((h) => h?.maps === true);
export const mapsSource = (): Promise<MapsSource | undefined> =>
  healthInfo().then((h) => (h?.maps === true ? (h.source === "free" ? "free" : "google") : undefined));

/** The moods a place offers, from what is actually there (free map data). null: the server has no answer. */
export const placeFeatures = (place: string) =>
  call<{ label?: string; moods: Mood[] | null; partial?: boolean }>(`/api/features?place=${encodeURIComponent(place)}`, undefined, `feat:${place.trim().toLowerCase()}`);

export interface CandidatesResponse {
  label: string;
  center: LatLng;
  hotel?: LatLng & { label: string };
  candidates: Candidate[];
  photo?: PlacePhotoRef;
  source?: MapsSource;
  /** A free service was busy, so there may be fewer places than usual. */
  partial?: boolean;
}

export const getCandidates = (place: string, moods: string[], hotel?: string) => {
  const q = new URLSearchParams({ place, moods: moods.join(","), hotel: hotel ?? "" });
  return call<CandidatesResponse>(`/api/candidates?${q}`, undefined, `cand:${q}`);
};

export const geocode = (q: string) =>
  call<{ label: string; lat: number; lng: number }>(`/api/geocode?q=${encodeURIComponent(q)}`, undefined, `geo:${q.toLowerCase()}`);


/** A free photo taken at this spot, for a stop that has none (free map data only). */
export const placePhoto = (s: { lat: number; lng: number; name: string; type: string; place?: string }) =>
  call<PlacePhotoRef>(
    `/api/placephoto?lat=${s.lat.toFixed(5)}&lng=${s.lng.toFixed(5)}&name=${encodeURIComponent(s.name)}&type=${s.type}${s.place ? `&place=${encodeURIComponent(s.place)}` : ""}`,
    undefined,
    `pph:${s.lat.toFixed(4)},${s.lng.toFixed(4)}:${s.type}:${s.name.toLowerCase()}`,
  );

export const cityPhoto = (q: string) =>
  call<PlacePhotoRef>(`/api/cityphoto?q=${encodeURIComponent(q)}`, undefined, `photo:${q.toLowerCase()}`);

export interface LegReq { from: LatLng; to: LatLng; mode: "walk" | "drive" }
export const getLegs = (legs: LegReq[]) =>
  call<{ legs: ({ mode: "walk" | "drive"; km: number; minutes: number } | null)[] }>("/api/legs", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ legs }),
  });

export interface NearbyPlace {
  id: string;
  name: string;
  kind: string;
  lat: number;
  lng: number;
  rating?: { value: string; source: string; checkedOn: string };
}
export const getNearby = (p: LatLng) =>
  call<{ places: NearbyPlace[] }>(`/api/nearby?lat=${p.lat.toFixed(4)}&lng=${p.lng.toFixed(4)}`, undefined, `near:${p.lat.toFixed(4)},${p.lng.toFixed(4)}`);

/** A photo's address. "local:" photos ship with the app (the sample places); others come through the server. */
export const photoUrl = (name: string, w = 800) =>
  name.startsWith("local:") ? name.slice(6) : `/api/photo?name=${encodeURIComponent(name)}&w=${w}`;
export const staticMapUrl = (pts: LatLng[], here?: number) =>
  `/api/staticmap?pts=${pts.map((p) => `${p.lat.toFixed(5)},${p.lng.toFixed(5)}`).join("|")}${here != null ? `&here=${here}` : ""}`;
