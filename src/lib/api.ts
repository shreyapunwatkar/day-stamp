// Client for the Day Plan API. Responses are cached in sessionStorage too.
import type { Candidate, LatLng } from "./types";

export class DataUnavailable extends Error {
  constructor(message: string, public code: string = "maps_unavailable") {
    super(message);
  }
}

async function call<T>(url: string, init?: RequestInit, cacheKey?: string): Promise<T> {
  const k = cacheKey ? `dp.c.${cacheKey}` : undefined;
  if (k) {
    try {
      const hit = sessionStorage.getItem(k);
      if (hit) return JSON.parse(hit) as T;
    } catch {}
  }
  let r: Response;
  try {
    r = await fetch(url, init);
  } catch {
    throw new DataUnavailable("You seem to be offline, so live map data is unavailable.", "offline");
  }
  const body = await r.json().catch(() => ({}));
  if (!r.ok) throw new DataUnavailable(body.message || "Live map data is unavailable right now.", body.error || "upstream_error");
  if (k) {
    try { sessionStorage.setItem(k, JSON.stringify(body)); } catch {}
  }
  return body as T;
}

let health: Promise<boolean> | undefined;
export const mapsAvailable = () =>
  (health ??= call<{ maps: boolean }>("/api/health").then((h) => h?.maps === true).catch(() => false));

export interface CandidatesResponse {
  label: string;
  center: LatLng;
  hotel?: LatLng & { label: string };
  candidates: Candidate[];
  photo?: { name: string; credit?: string };
}

export const getCandidates = (place: string, moods: string[], hotel?: string) => {
  const q = new URLSearchParams({ place, moods: moods.join(","), hotel: hotel ?? "" });
  return call<CandidatesResponse>(`/api/candidates?${q}`, undefined, `cand:${q}`);
};

export const geocode = (q: string) =>
  call<{ label: string; lat: number; lng: number }>(`/api/geocode?q=${encodeURIComponent(q)}`, undefined, `geo:${q.toLowerCase()}`);

export const reverseCity = (lat: number, lng: number) =>
  call<{ label: string }>(`/api/reverse?lat=${lat.toFixed(2)}&lng=${lng.toFixed(2)}`);

export const cityPhoto = (q: string) =>
  call<{ name: string; credit?: string }>(`/api/cityphoto?q=${encodeURIComponent(q)}`, undefined, `photo:${q.toLowerCase()}`);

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

export const photoUrl = (name: string, w = 800) => `/api/photo?name=${encodeURIComponent(name)}&w=${w}`;
export const staticMapUrl = (pts: LatLng[], here?: number) =>
  `/api/staticmap?pts=${pts.map((p) => `${p.lat.toFixed(5)},${p.lng.toFixed(5)}`).join("|")}${here != null ? `&here=${here}` : ""}`;
