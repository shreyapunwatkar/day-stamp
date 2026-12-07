// Rules-based day planner. Deterministic and pure: same input, same plan.
import type { Candidate, Day, Fallback, LatLng, Leg, Mood, Plan, Stop, TripInput } from "./types";
import { moodLabel } from "./types";

// ---------- geometry and estimates ----------

export function haversineKm(a: LatLng, b: LatLng): number {
  const R = 6371;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const s =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((a.lat * Math.PI) / 180) * Math.cos((b.lat * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(s));
}

const roundTo = (n: number, step: number) => Math.max(step, Math.round(n / step) * step);

/** Walk under ~1.2 km by road, otherwise drive. Always an estimate. */
export function estimateLeg(a: LatLng, b: LatLng, preferDrive = false): Leg {
  const km = Math.round(haversineKm(a, b) * 1.3 * 10) / 10; // straight line to rough road distance
  if (km <= 1.2 && !preferDrive) {
    return { mode: "walk", km, minutes: roundTo((km / 4.5) * 60, 5), source: "estimate" };
  }
  // City traffic for the first 10 km, open road after that.
  const drive = km <= 10 ? (km / 22) * 60 : (10 / 22) * 60 + ((km - 10) / 45) * 60;
  return { mode: "drive", km, minutes: roundTo(drive + 5, 5), source: "estimate" };
}

export const walkMinutes = (km: number) => Math.max(1, Math.round((km / 4.5) * 60));

// ---------- formatting ----------

export function fmtTime(min: number): string {
  const h = Math.floor(min / 60) % 24;
  const m = min % 60;
  return `${h}:${m.toString().padStart(2, "0")}`;
}

export function fmtDuration(min: number): string {
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return m ? `${h} h ${m} min` : `${h} h`;
}

// ---------- planning ----------

const LUNCH_FROM = 12 * 60 + 15;
const LUNCH_UNTIL = 14 * 60 + 30;
const DINNER_FROM = 19 * 60;

export function dayStartMinutes(input: TripInput): number {
  if (input.moods.includes("nightlife")) {
    // End the day at night: work back from about 11 pm.
    return Math.min(16 * 60, Math.max(9 * 60, 23 * 60 - input.hours * 60));
  }
  return input.moods.includes("slow-food") ? 9 * 60 + 30 : 9 * 60;
}

function moodScore(c: Candidate, moods: Mood[]): number {
  if (!moods.length) return 1;
  return c.moods.filter((m) => moods.includes(m)).length;
}

function slotFit(c: Candidate, t: number): number {
  const h = t / 60;
  switch (c.slot) {
    case "morning": return h < 11.5 ? 2 : h < 13 ? 0 : -3;
    case "midday": return h >= 11 && h < 15 ? 2 : 0;
    case "afternoon": return h >= 13 && h < 18 ? 2 : h >= 11 ? 0 : -1;
    case "evening": return h >= 16.5 ? 3 : h >= 15 ? 0 : -4;
    default: return 0;
  }
}

function matchedMoods(c: Candidate, moods: Mood[]): string[] {
  return c.moods.filter((m) => moods.includes(m)).map(moodLabel);
}

export interface PlanContext {
  pool: Candidate[];
  center: LatLng;
  hotel?: LatLng & { label: string };
}

interface Pick {
  c: Candidate;
  leg?: Leg;
  minutes: number;
  short: boolean;
}

/** Build every day of the trip from a pool of candidates. */
export function planDays(input: TripInput, ctx: PlanContext): { days: Day[]; notices: string[] } {
  const used = new Set<string>();
  const days: Day[] = [];
  const notices: string[] = [];
  for (let d = 0; d < input.days; d++) {
    const stops = planOneDay(input, ctx, used, d);
    days.push({ index: d, stops });
  }
  const lunchSpan = dayStartMinutes(input) <= 13 * 60 && dayStartMinutes(input) + input.hours * 60 >= 13 * 60 + 30;
  const noLunch = lunchSpan ? days.filter((d) => d.stops.length > 1 && !d.stops.some((s) => s.type === "food" && s.meal !== "dinner")) : [];
  if (noLunch.length) {
    notices.push(`No lunch stop on day ${noLunch.map((d) => d.index + 1).join(", ")}: we ran out of lunch places nearby. Use "Change it" to add a food stop.`);
  }
  const thin = days.filter((d) => d.stops.length < 2).length;
  if (thin) {
    notices.push(
      `${thin === 1 ? "One day has" : `${thin} days have`} few stops: we ran out of places that fit your moods. Add a mood or shorten the trip.`,
    );
  }
  return { days, notices };
}

function planOneDay(input: TripInput, ctx: PlanContext, used: Set<string>, dayIndex: number): Stop[] {
  const { pool, hotel } = ctx;
  const start = dayStartMinutes(input);
  const end = start + input.hours * 60;
  const wantsFood = input.moods.includes("slow-food");
  let t = start;
  let here: LatLng | undefined = hotel;
  let hadLunch = false;
  let hadDinner = false;
  let snacks = 0;
  const picks: Pick[] = [];

  const free = (c: Candidate) => !used.has(c.id);

  const choose = (filter: (c: Candidate) => boolean, allowShort: boolean): Pick | undefined => {
    let best: { p: Pick; s: number } | undefined;
    for (const c of pool) {
      if (!free(c) || !filter(c)) continue;
      const leg = here ? estimateLeg(here, c) : undefined;
      const travel = leg?.minutes ?? 0;
      let minutes = c.minutes;
      let short = false;
      if (t + travel + minutes > end + 10) {
        if (!allowShort || t + travel + c.shortMinutes > end + 10) continue;
        minutes = c.shortMinutes;
        short = true;
      }
      const km = leg?.km ?? 0;
      let s = moodScore(c, input.moods) * 10 + slotFit(c, t + travel) * 4 - km * 1.2 - (short ? 6 : 0);
      if (picks.length && picks[picks.length - 1].c.type === c.type) s -= 3; // vary the day
      if (!best || s > best.s || (s === best.s && c.id < best.p.c.id)) {
        best = { p: { c, leg, minutes, short }, s };
      }
    }
    return best?.p;
  };

  // Seed the day with the strongest unused non-food place so days cluster by area.
  if (!here) {
    const seed = choose((c) => c.type !== "food" && moodScore(c, input.moods) > 0, false) ??
      choose((c) => c.type !== "food", false);
    if (!seed) return [];
    here = seed.c;
  }

  for (let guard = 0; guard < 20 && t < end - 15; guard++) {
    let p: Pick | undefined;
    const lunchSpan = start <= 13 * 60 && end >= 13 * 60 + 30;
    if (!hadLunch && lunchSpan && t >= LUNCH_FROM && t <= LUNCH_UNTIL) {
      p = choose((c) => c.meal === "lunch", true) ?? choose((c) => c.type === "food" && c.meal !== "dinner", true);
      if (p) hadLunch = true;
    } else if (!hadDinner && t >= DINNER_FROM && end - t >= 60) {
      p = choose((c) => c.meal === "dinner" || (c.type === "food" && c.slot === "evening"), true);
      if (p) hadDinner = true;
    }
    if (!p) {
      const snackOk = wantsFood && snacks < 1 && t >= 15 * 60 && t < 18 * 60;
      p =
        choose((c) => (c.type !== "food" || (snackOk && c.meal === "snack")) && moodScore(c, input.moods) > 0, true) ??
        choose((c) => c.type !== "food", true);
      if (p?.c.meal === "snack") snacks++;
    }
    if (!p) break;
    used.add(p.c.id);
    picks.push(p);
    t += (p.leg?.minutes ?? 0) + p.minutes;
    here = p.c;
  }

  // Build stops with timing, reasons and fallbacks.
  let clock = start;
  return picks.map((p, i) => {
    const rawLeg = i === 0 && !hotel ? undefined : p.leg;
    const leg = rawLeg ? { ...rawLeg, fromId: i === 0 ? "hotel" : picks[i - 1].c.id } : undefined;
    clock += leg?.minutes ?? 0;
    const prev = picks[i - 1]?.c;
    const stop = toStop(p.c, {
      id: `d${dayIndex + 1}-s${i + 1}-${p.c.id}`,
      start: clock,
      minutes: p.minutes,
      leg,
      input,
      prev,
      fromHotel: i === 0 && hotel ? hotel.label : undefined,
      short: p.short,
      pool,
      used,
    });
    clock += p.minutes;
    return stop;
  });
}

interface StopOpts {
  id: string;
  start: number;
  minutes: number;
  leg?: Leg;
  input: TripInput;
  prev?: Candidate;
  fromHotel?: string;
  short?: boolean;
  pool: Candidate[];
  used?: Set<string>;
}

export function toStop(c: Candidate, o: StopOpts): Stop {
  const moods = matchedMoods(c, o.input.moods);
  const why: string[] = [c.why];
  if (moods.length) why.push(`It fits your ${moods.join(" and ")} mood${moods.length > 1 ? "s" : ""}.`);
  if (o.leg) {
    const from = o.fromHotel ? `your hotel area (${o.fromHotel})` : o.prev ? o.prev.name : "the last stop";
    why.push(
      `It is about ${o.leg.km} km from ${from}: a ${o.leg.minutes} min ${o.leg.mode} (estimate).`,
    );
  }
  if (c.meal === "lunch") why.push("It is placed at midday so lunch lands between 12 and 2.");
  if (c.slot === "evening") why.push("It is placed late in the day for the evening light.");
  if (c.slot === "morning") why.push("It is placed early, when it is cooler and quieter.");
  if (o.short) why.push(`It is the short version (${o.minutes} min) so the day fits your hours.`);

  return {
    id: o.id,
    candidateId: c.id,
    name: c.name,
    type: c.type,
    area: c.area,
    indoor: c.indoor,
    meal: c.meal,
    lat: c.lat,
    lng: c.lng,
    start: o.start,
    minutes: o.minutes,
    reason: c.why,
    why,
    fallback: makeFallback(c, o.pool, o.used),
    facts: c.facts,
    leg: o.leg,
  };
}

/** A rain fallback (nearest indoor alternative) and a short-time version. */
export function makeFallback(c: Candidate, pool: Candidate[], used?: Set<string>): Fallback {
  const short = `Short on time: ${c.shortTip.charAt(0).toLowerCase()}${c.shortTip.slice(1)} (${c.shortMinutes} min).`;
  if (c.indoor) return { rain: "Rain is fine: this one is mostly indoors.", short };
  const alt = nearestIndoor(c, pool, used, c.type === "food");
  if (!alt) return { rain: "If it rains: take a covered break nearby and keep the next stop.", short };
  const leg = estimateLeg(c, alt);
  return {
    rain: `If it rains: ${alt.name}, ~${leg.km} km away (estimate), mostly indoors.`,
    rainCandidateId: alt.id,
    short,
  };
}

export function nearestIndoor(c: Candidate | LatLng, pool: Candidate[], used?: Set<string>, food = false): Candidate | undefined {
  let best: { c: Candidate; km: number } | undefined;
  for (const p of pool) {
    if (!p.indoor || ("id" in c && p.id === c.id)) continue;
    if (used?.has(p.id)) continue;
    if (food !== (p.type === "food")) continue;
    const km = haversineKm(c, p);
    if (!best || km < best.km) best = { c: p, km };
  }
  return best?.c;
}

/** Recompute start times and legs after an edit. Google route legs are kept when the previous stop is unchanged. */
export function retime(day: Day, dayStart: number, hotel?: LatLng & { label: string }): Day {
  if (!day.stops[0]) return day;
  let clock = dayStart;
  const stops = day.stops.map((s, i) => {
    const prevId = i === 0 ? "hotel" : day.stops[i - 1].candidateId;
    const from: LatLng | undefined = i === 0 ? hotel : day.stops[i - 1];
    const keep = s.leg && s.leg.source === "google-routes" && s.leg.fromId === prevId;
    const leg = keep ? s.leg : from ? { ...estimateLeg(from, s), fromId: prevId } : undefined;
    clock += leg?.minutes ?? 0;
    const next = { ...s, leg, start: clock };
    clock += s.minutes;
    return next;
  });
  return { ...day, stops };
}

export function dayTotals(day: Day) {
  const first = day.stops[0];
  const last = day.stops[day.stops.length - 1];
  if (!first || !last) return { minutes: 0, start: 0, end: 0 };
  const start = first.start - (first.leg?.minutes ?? 0);
  const end = last.start + last.minutes;
  return { minutes: end - start, start, end };
}

export function newPlanId(): string {
  return `p_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

export function buildPlan(
  input: TripInput,
  ctx: PlanContext & { placeLabel: string; origin: Plan["origin"]; notices?: string[]; photo?: Plan["photo"] },
): Plan {
  const { days, notices } = planDays(input, ctx);
  return {
    id: newPlanId(),
    input,
    placeLabel: ctx.placeLabel,
    center: ctx.center,
    hotel: ctx.hotel,
    days,
    pool: ctx.pool,
    origin: ctx.origin,
    createdAt: new Date().toISOString(),
    notices: [...(ctx.notices ?? []), ...notices],
    photo: ctx.photo,
    savedNearby: [],
  };
}
