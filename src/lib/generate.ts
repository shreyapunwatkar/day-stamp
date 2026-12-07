// Build a plan from live Google data when available, else from the stored samples.
import { DataUnavailable, cityPhoto, geocode, getCandidates, getLegs, mapsAvailable, type LegReq } from "./api";
import { buildPlan, dayStartMinutes, haversineKm, retime } from "./planner";
import { findSampleCity, KNOWN_CITIES } from "../data/sample";
import type { LatLng, Plan, StartLeg, TripInput } from "./types";

export const STEPS = ["Finding places", "Checking hours and dates", "Working out routes", "Adding rain fallbacks"] as const;

export async function generatePlan(input: TripInput, onStep: (i: number) => void = () => {}): Promise<Plan> {
  const place = input.place.trim();
  if (!place) throw new DataUnavailable("Type a place first.", "bad_request");
  onStep(0);
  const live = await mapsAvailable();
  const sample = findSampleCity(place);
  const notices: string[] = [];
  let plan: Plan | undefined;

  if (live) {
    try {
      const r = await getCandidates(place, input.moods, input.hotel);
      onStep(1);
      if (input.hotel && !r.hotel) notices.push(`We couldn't find "${input.hotel}" on the map, so each day starts at the first stop.`);
      plan = buildPlan(input, {
        pool: r.candidates, center: r.center, hotel: r.hotel, placeLabel: r.label,
        origin: "google", notices, photo: r.photo,
      });
    } catch (e) {
      if (!sample) throw e;
      notices.push(`Live Google data is unavailable (${(e as Error).message}), so this plan uses the stored sample for ${sample.label}.`);
    }
  } else if (!sample) {
    throw new DataUnavailable(
      `Live place data is unavailable right now, and we only have stored samples for Goa and Jaipur. Try one of those, or try ${place} again later.`,
    );
  } else {
    notices.push(`Live Google data is off, so this plan uses the stored sample for ${sample.label}. Check every fact marked Verify.`);
  }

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
      if (!hotel) notices.push(`We couldn't place "${input.hotel}", so each day starts at the first stop.`);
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
  if (live) plan = await withGoogleLegs(plan);
  if (input.from?.trim()) plan.startLeg = await startLeg(input.from.trim(), plan.center, plan.placeLabel, live);
  onStep(3);
  return plan;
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
    return { ...plan, days: days.map((d) => retime(d, dayStartMinutes(plan.input), plan.hotel)) };
  } catch {
    return { ...plan, notices: [...plan.notices, "Route times from Google are unavailable, so travel times are rough estimates."] };
  }
}

async function startLeg(from: string, to: LatLng, toLabel: string, live: boolean): Promise<StartLeg | undefined> {
  if (live) {
    try {
      const a = await geocode(from);
      const { legs } = await getLegs([{ from: a, to, mode: "drive" }]);
      if (legs[0]) return { from: a.label, km: legs[0].km, minutes: legs[0].minutes, source: "google-routes" };
    } catch {}
  }
  const known = KNOWN_CITIES[from.toLowerCase().split(",")[0].trim()];
  if (!known || from.toLowerCase().startsWith(toLabel.toLowerCase())) return undefined;
  const km = Math.round(haversineKm({ lat: known[0], lng: known[1] }, to) * 1.25);
  return { from: from.split(",")[0].trim(), km, minutes: Math.round((km / 50) * 60), source: "estimate" };
}
