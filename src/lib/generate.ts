// Build a plan from live map data when available (free OpenStreetMap + Wikipedia, or Google), else from the stored samples.
import { DataUnavailable, cityPhoto, geocode, getCandidates, getLegs, mapsSource, placeFeatures, type LegReq } from "./api";
import { buildPlan, dayWindow, retime } from "./planner";
import { findSampleCity } from "../data/sample";
import { generalDayOf, generalPool, guessKind, type PlaceKind } from "./general";
import { keepAvailable, moodsFor, withPlaceHints } from "./moods";
import { normalizeMoods } from "./types";
import type { LatLng, Plan, TripInput } from "./types";

export const STEPS = ["Finding places", "Checking hours and dates", "Working out routes", "Adding rain fallbacks"] as const;

/** Keep only the fields the planner uses (drops a start city or "Who's going?" stored by older versions). */
export function cleanInput(i: TripInput): TripInput {
  const start = typeof i.start === "number" && i.start >= 0 && i.start < 24 * 60 ? Math.round(i.start / 30) * 30 : undefined;
  const out: TripInput = { place: i.place, days: i.days, hours: i.hours, hotel: i.hotel, moods: normalizeMoods(i.moods) };
  if (start !== undefined) {
    out.start = start;
    // A day can run past midnight into the next day, up to 24 hours.
    out.hours = Math.min(Math.max(2, i.hours), 24);
  }
  // Single days with their own hours (set on the plan screen), kept only when sane.
  const own = (i.dayTimes ?? []).slice(0, i.days).map((t) =>
    t && Number.isFinite(t.start) && Number.isFinite(t.hours) && t.start >= 0 && t.start < 24 * 60 && t.hours >= 2 && t.hours <= 24
      ? { start: Math.round(t.start / 30) * 30, hours: Math.round(t.hours * 2) / 2 }
      : null);
  if (own.some(Boolean)) out.dayTimes = own;
  return out;
}

export async function generatePlan(raw: TripInput, onStep: (i: number) => void = () => {}): Promise<Plan> {
  const input = cleanInput(raw);
  const place = input.place.trim();
  if (!place) throw new DataUnavailable("Type a place first.", "bad_request");
  onStep(0);
  const source = await mapsSource();
  const live = !!source;
  const sample = findSampleCity(place);
  // Only moods this place offers (no Beach for Jaipur; the basics only for a place with no data).
  // With free map data, what the place actually has decides (beaches, forts, viewpoints, bars nearby).
  let offers = moodsFor(place, { live });
  if (source === "free" && !sample) {
    try {
      // Usually already checked on the setup screen; never hold the plan up for it.
      const f = await Promise.race([placeFeatures(place), new Promise<never>((_, no) => setTimeout(() => no(new Error("slow")), 8000))]);
      offers = withPlaceHints(place, f.moods);
    } catch {}
  }
  input.moods = keepAvailable(input.moods, offers);
  const notices: string[] = [];
  let plan: Plan | undefined;

  // Goa and Jaipur keep their hand-picked stops (with photos) even online; live data is for everywhere else.
  if (live && !sample) {
    try {
      const r = await getCandidates(place, input.moods, input.hotel);
      if (!r.candidates.length) throw new DataUnavailable(`No places found for ${place}.`, "no_places");
      onStep(1);
      const open = r.source === "free" || source === "free";
      // Where the data comes from is in the small credit line under the plan; only a busy service needs a note.
      if (open && r.partial) notices.push("A free map service was busy, so this plan may have fewer places than usual. Make the plan again later for more.");
      if (input.hotel && !r.hotel) notices.push(`Couldn't find "${input.hotel}" on the map, so days start at the first stop.`);
      plan = buildPlan(input, {
        pool: r.candidates, center: r.center, hotel: r.hotel, placeLabel: r.label,
        origin: open ? "open" : "google", notices, photo: r.photo,
      });
      if (open) plan = { ...plan, offers };
    } catch {
      // Too few mapped places (or the map service is down): a general plan, whose one banner says so.
      return withCover(buildGeneralPlan(input, notices), place);
    }
  } else if (!sample) {
    onStep(1);
    const p = buildGeneralPlan(input, notices);
    onStep(3);
    return p;
  }
  // Without live map data a sample city simply uses its stored places; each card says "Sample data".

  if (!plan && sample) {
    onStep(1);
    let hotel: Plan["hotel"];
    if (input.hotel) {
      const h = input.hotel.toLowerCase();
      const area = Object.keys(sample.areas).find((a) => h.includes(a));
      if (area) hotel = { label: input.hotel, lat: sample.areas[area][0], lng: sample.areas[area][1] };
      else if (live) {
        try {
          const g = await geocode(`${input.hotel}, ${sample.label}`);
          hotel = { label: input.hotel, lat: g.lat, lng: g.lng };
        } catch {}
      }
      // Without live map data an unknown area simply isn't used; with it, say so.
      if (!hotel && live) notices.push(`We couldn't place "${input.hotel}", so each day starts at the first stop.`);
    }
    let photo: Plan["photo"];
    if (live) photo = await cityPhoto(sample.label).catch(() => undefined);
    plan = buildPlan(input, {
      pool: sample.pool, center: { lat: sample.center[0], lng: sample.center[1] }, hotel,
      placeLabel: sample.label, origin: "sample", notices, photo,
    });
  }
  if (!plan) throw new DataUnavailable("We couldn't build a plan right now.");

  onStep(2);
  // Only Google has a route service; with free data the travel times stay estimates.
  if (source === "google") plan = await withGoogleLegs(plan);
  onStep(3);
  return plan;
}

/** A general plan still gets the town's own photo on its postcard when the map service has one. */
async function withCover(plan: Plan, place: string): Promise<Plan> {
  const photo = await cityPhoto(place).catch(() => undefined);
  return photo?.name ? { ...plan, photo } : plan;
}

/** Title-case the first part of what was typed: "bengaluru, india" becomes "Bengaluru". */
export function placeName(place: string): string {
  return place.split(",")[0].trim().replace(/\s+/g, " ").replace(/(^|[\s-])(\p{L})/gu, (_, a: string, b: string) => a + b.toUpperCase());
}

/**
 * A general plan from the place's type, for a place with no sample and no Google data.
 * Stops name only a kind of place, every fact is "verify" and travel is a flat allowance.
 */
export function buildGeneralPlan(input: TripInput, notices: string[] = [], kindOverride?: PlaceKind): Plan {
  // The type is guessed from the name (City when there is no hint); it shapes the stops, not the moods.
  const kind = kindOverride ?? guessKind(input.place).kind;
  const guessed = !kindOverride;
  // The moods its type offers (Udaipur: forts and heritage; Gokarna: beach; Manali: hills).
  input = { ...input, moods: keepAvailable(input.moods, moodsFor(input.place, { live: false })) };
  // Only the banner: a general plan has no map, so the hotel simply isn't used, without a separate note.
  const n = [...notices];
  return buildPlan(input, {
    pool: generalPool(kind, input.days),
    center: { lat: 0, lng: 0 },
    placeLabel: placeName(input.place),
    origin: "general",
    general: { kind, guessed },
    notices: n,
    allow: (c, d) => generalDayOf(c.id) === d,
  });
}

/** Replace estimated legs with Google Routes legs where Google answers. Still labelled estimates in the UI. */
export async function withGoogleLegs(plan: Plan): Promise<Plan> {
  const reqs: { d: number; s: number; req: LegReq }[] = [];
  plan.days.forEach((day, d) =>
    day.stops.forEach((stop, s) => {
      if (!stop.leg) return;
      const from: LatLng | undefined = s === 0 ? plan.hotel : day.stops[s - 1];
      if (from) reqs.push({ d, s, req: { from, to: stop, mode: stop.leg.mode } });
    }),
  );
  if (!reqs.length) return plan;
  try {
    const { legs } = await getLegs(reqs.map((r) => r.req));
    const days = plan.days.map((day) => ({ ...day, stops: day.stops.slice() }));
    reqs.forEach((r, i) => {
      const g = legs[i];
      const stop = days[r.d].stops[r.s];
      if (g && stop.leg) stop.leg = { ...stop.leg, km: g.km, minutes: g.minutes, source: "google-routes" };
    });
    // Re-time each day with the new leg lengths, keeping Google legs.
    return { ...plan, days: days.map((d) => retime(d, dayWindow(plan.input, d.index).start, plan.hotel)) };
  } catch {
    return { ...plan, notices: [...plan.notices, "Route times from Google are unavailable, so travel times are rough estimates."] };
  }
}
