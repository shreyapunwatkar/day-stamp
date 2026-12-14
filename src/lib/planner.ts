// Rules-based day planner. Deterministic and pure: same input, same plan.
import type { Candidate, Day, Fallback, LatLng, Leg, Mood, Plan, Stop, TripInput } from "./types";
import { moodLabel, PLAN_VERSION } from "./types";
import { TRAVEL_ALLOWANCE, isGeneralId } from "./general";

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

/** A general plan has no real locations: leave a flat time between stops instead of a route. */
export const allowanceLeg = (): Leg => ({ mode: "walk", km: 0, minutes: TRAVEL_ALLOWANCE, source: "allowance" });

/** The leg between two stops: an allowance for general stops, else an estimate from coordinates. */
export const legBetween = (a: LatLng, b: LatLng & { id?: string; candidateId?: string }): Leg =>
  isGeneralId(b.candidateId ?? b.id ?? "") ? allowanceLeg() : estimateLeg(a, b);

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
/** From 10 pm most sights, shops and lunch places are shut: only night spots and late food fit. */
const LATE = 22 * 60;
/** Minutes after midnight on whatever day: a day that runs past midnight goes on to 1500 (1 am the next day) and beyond. */
const tod = (t: number) => ((t % 1440) + 1440) % 1440;
/** Late at night: 10 pm to 5 am. */
const isLate = (t: number) => tod(t) >= LATE || tod(t) < 5 * 60;
/** The small hours, 2:30 to 7 am: nothing is planned then, not even night spots. */
const asleep = (t: number) => tod(t) >= 2 * 60 + 30 && tod(t) < 7 * 60;
/** Whether the day from a to b includes the clock time m (on its first or second day). */
const covers = (a: number, b: number, from: number, to: number) => [0, 1440].some((k) => a <= from + k && b >= to + k);
const lateOk = (c: Candidate) =>
  !/sunset/i.test(c.name) && (c.moods.includes("nightlife") || (c.type === "food" && c.meal !== "lunch"));

export function dayStartMinutes(input: TripInput): number {
  // The start time the person chose. Trips saved before there was a choice fall back to the old guess.
  if (typeof input.start === "number") return input.start;
  if (input.moods.includes("nightlife")) {
    // End the day at night: work back from about 11 pm.
    return Math.min(16 * 60, Math.max(9 * 60, 23 * 60 - input.hours * 60));
  }
  return input.moods.includes("slow-food") ? 9 * 60 + 30 : 9 * 60;
}

/** The hours of one day: its own, when set on the plan screen, else the usual hours of the trip. */
export function dayWindow(input: TripInput, dayIndex: number): { start: number; hours: number } {
  const own = input.dayTimes?.[dayIndex];
  if (own && Number.isFinite(own.start) && Number.isFinite(own.hours)) return { start: own.start, hours: own.hours };
  return { start: dayStartMinutes(input), hours: input.hours };
}

function moodScore(c: Candidate, moods: Mood[]): number {
  if (!moods.length) return 1;
  return c.moods.filter((m) => moods.includes(m)).length;
}

function slotFit(c: Candidate, t: number): number {
  const h = tod(t) / 60;
  switch (c.slot) {
    case "morning": return h < 11.5 ? 2 : h < 13 ? 0 : -3;
    case "midday": return h >= 11 && h < 15 ? 2 : 0;
    case "afternoon": return h >= 13 && h < 18 ? 2 : h >= 11 ? 0 : -1;
    case "evening": return h >= 16.5 ? 3 : h >= 15 ? 0 : -4;
    default: return 0;
  }
}

/** General stops have no real hours to go on, so their time of day is a hard rule ("a sunset spot" only in the evening). */
export function generalSlotOk(c: Candidate, t: number): boolean {
  const h = tod(t) / 60;
  switch (c.slot) {
    case "morning": return h < 12;
    case "afternoon": return h >= 12 && h < 18;
    case "evening": return h >= 16.5;
    default: return c.type === "food" || h < (c.type === "sight" ? 17 : 19); // no museum after 5, nothing outdoor late at night
  }
}

function matchedMoods(c: Candidate, moods: Mood[]): string[] {
  return c.moods.filter((m) => moods.includes(m)).map(moodLabel);
}

export interface PlanContext {
  pool: Candidate[];
  center: LatLng;
  hotel?: LatLng & { label: string };
  /** Only these candidates may be used on a given day (general plans keep one set per day). */
  allow?: (c: Candidate, dayIndex: number) => boolean;
}

interface Pick {
  c: Candidate;
  /** Minutes paused overnight before going to this stop. */
  wait?: number;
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
  const lunchSpan = covers(dayStartMinutes(input), dayStartMinutes(input) + input.hours * 60, 13 * 60, 13 * 60 + 30);
  const noLunch = lunchSpan ? days.filter((d) => d.stops.length > 1 && !d.stops.some((s) => s.type === "food" && s.meal !== "dinner")) : [];
  if (noLunch.length) {
    notices.push(`Day ${noLunch.map((d) => d.index + 1).join(", ")} has no lunch stop nearby. Tap "Change it" to add one.`);
  }
  const s0 = dayStartMinutes(input);
  if (Array.from({ length: input.hours * 2 }, (_, i) => s0 + i * 30).some(isLate)) {
    notices.push("Late at night, check each stop's hours and plan a safe ride back.");
  }
  if (input.hours >= 8 && Array.from({ length: input.hours * 2 }, (_, i) => s0 + i * 30).some((m) => tod(m) === 3 * 60)) {
    notices.push("The plan pauses from 2:30 to 7 am, while places are shut.");
  }
  const thin = days.filter((d) => d.stops.length < 2).length;
  if (thin) {
    notices.push(
      `${thin === 1 ? "One day has" : `${thin} days have`} few stops. Add a mood for more places.`,
    );
  }
  return { days, notices };
}

export function planOneDay(input: TripInput, ctx: PlanContext, used: Set<string>, dayIndex: number): Stop[] {
  const { pool, hotel } = ctx;
  const { start, hours } = dayWindow(input, dayIndex);
  const end = start + hours * 60;
  const wantsFood = input.moods.includes("slow-food");
  let t = start;
  let here: LatLng | undefined = hotel;
  let hadLunch = false;
  let hadDinner = false;
  let snacks = 0;
  const picks: Pick[] = [];

  const free = (c: Candidate) => !used.has(c.id) && (!ctx.allow || ctx.allow(c, dayIndex));

  const choose = (filter: (c: Candidate) => boolean, allowShort: boolean): Pick | undefined => {
    let best: { p: Pick; s: number } | undefined;
    for (const c of pool) {
      if (!free(c) || !filter(c)) continue;
      // A general day's first stop has no travel before it (there is no hotel to come from).
      const leg = here && !(c.origin === "general" && !picks.length && !hotel) ? legBetween(here, c) : undefined;
      const travel = leg?.minutes ?? 0;
      if (c.origin === "general" && !generalSlotOk(c, t + travel)) continue;
      if (asleep(t + travel) || (isLate(t + travel) && !lateOk(c))) continue;
      let minutes = c.minutes;
      const shortMin = c.shortMinutes;
      let short = false;
      if (t + travel + minutes > end + 10) {
        if (!allowShort || t + travel + shortMin > end + 10) continue;
        minutes = shortMin;
        short = true;
      }
      // With no hotel the first stop has no leg: judge it by its distance from the centre of the place instead.
      const km = leg?.km ?? (here ? 0 : haversineKm(ctx.center, c) * 1.3);
      // Well-known places first: those with a photo (most famous sights have one) and a Wikipedia article.
      const fame = c.origin === "open" ? (c.photo ? 5 : 0) + (c.id.startsWith("wiki:") ? 3 : 0) : 0;
      let s = moodScore(c, input.moods) * 10 + slotFit(c, t + travel) * 4 + fame - km * 1.2 - (short ? 6 : 0);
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
    // None fits at this hour (a day starting late at night): start from the centre and pick as the hours allow.
    if (seed) here = seed.c;
  }

  let wait = 0; // minutes paused overnight before the next stop
  for (let guard = 0; guard < 40 && t < end - 15; guard++) {
    let p: Pick | undefined;
    const lunchSpan = covers(start, end, 13 * 60, 13 * 60 + 30);
    if (!hadLunch && lunchSpan && tod(t) >= LUNCH_FROM && tod(t) <= LUNCH_UNTIL) {
      p = choose((c) => c.meal === "lunch", true) ?? choose((c) => c.type === "food" && c.meal !== "dinner", true);
      if (p) hadLunch = true;
    } else if (!hadDinner && tod(t) >= (pool[0]?.origin === "general" ? 18 * 60 : DINNER_FROM) && end - t >= 60) {
      // A dinner place first; else any restaurant (free map data marks restaurants as lunch places).
      p = choose((c) => c.meal === "dinner" || (c.type === "food" && c.slot === "evening"), true) ??
        choose((c) => c.type === "food" && c.meal === "lunch", true);
      if (p) hadDinner = true;
    }
    if (!p) {
      // General plans always allow one afternoon break, so the day can reach its evening stops.
      const snackOk = (wantsFood || pool[0]?.origin === "general") && snacks < 1 && tod(t) >= 15 * 60 && tod(t) < 18 * 60;
      p =
        choose((c) => (c.type !== "food" || (snackOk && c.meal === "snack")) && moodScore(c, input.moods) > 0, true) ??
        choose((c) => c.type !== "food", true);
      if (p?.c.meal === "snack") snacks++;
    }
    if (!p && (isLate(t) || asleep(t))) {
      // Nothing is open this late: pause until 7 am, when places open again, if the day goes on that long.
      const morning = t + ((7 * 60 - tod(t) + 1440) % 1440);
      if (morning < end - 60) { wait += morning - t; t = morning; continue; }
    }
    if (!p) break;
    used.add(p.c.id);
    picks.push({ ...p, wait });
    wait = 0;
    t += (p.leg?.minutes ?? 0) + p.minutes;
    here = p.c;
  }

  // Build stops with timing, reasons and fallbacks.
  let clock = start;
  return picks.map((p, i) => {
    clock += p.wait ?? 0;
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

const TYPE_NOUN: Record<Candidate["type"], string> = { sight: "A sight", food: "A food stop", view: "A viewpoint", walk: "A walk" };

/**
 * The card's reason. Sample places carry no description, so the reason is built only
 * from the plan: kind of stop, area, matched moods and the estimated distance.
 */
function reasonFor(c: Candidate, moods: string[], o: StopOpts): string {
  if (c.why) return c.why;
  const kind = c.meal === "lunch" ? "A lunch stop" : c.meal === "dinner" ? "A dinner stop" : c.meal === "snack" ? "A break" : TYPE_NOUN[c.type];
  const fit = moods.length ? ` for your ${moods.join(" and ")} mood${moods.length > 1 ? "s" : ""}` : "";
  const near = o.leg && o.prev && o.leg.source !== "allowance" ? `, ~${o.leg.km} km from ${o.prev.name} (estimate)` : "";
  return `${kind} in ${c.area}${fit}${near}.`;
}

export function toStop(c: Candidate, o: StopOpts): Stop {
  const moods = matchedMoods(c, o.input.moods);
  const why: string[] = c.why ? [c.why] : [];
  if (moods.length) why.push(`It fits your ${moods.join(" and ")} mood${moods.length > 1 ? "s" : ""}.`);
  if (o.leg?.source === "allowance") {
    why.push(`It leaves about ${o.leg.minutes} min to get here from the last stop: a rough allowance, not a route.`);
  } else if (o.leg) {
    const from = o.fromHotel ? `your hotel area (${o.fromHotel})` : o.prev ? o.prev.name : "the last stop";
    why.push(
      `It is about ${o.leg.km} km from ${from}: a ${o.leg.minutes} min ${o.leg.mode} (estimate).`,
    );
  }
  if (c.meal === "lunch") why.push("It is placed at midday so lunch lands between 12 and 2.");
  if (c.slot === "evening") why.push("It is placed late in the day.");
  if (c.slot === "morning") why.push("It is placed early in the day.");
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
    reason: reasonFor(c, moods, o),
    why: why.length ? why : ["It fits the time and route of this day."],
    fallback: makeFallback(c, o.pool, o.used),
    facts: c.facts,
    leg: o.leg,
    photo: c.photo ?? (c.photoName ? { name: c.photoName, credit: c.photoCredit } : undefined),
  };
}

/** Rain options and "Indoors instead" both stay within about 5 km by road (estimate). */
export const MAX_RAIN_KM = 5;

/**
 * A rain option and a short-time version. "indoor" is an unchecked hint, so any rain
 * option that relies on it is marked rainVerify and shown with a Verify tag.
 */
export function makeFallback(c: Candidate, pool: Candidate[], used?: Set<string>): Fallback {
  const short = `Short on time: ${c.shortTip.charAt(0).toLowerCase()}${c.shortTip.slice(1)} (${c.shortMinutes} min).`;
  if (c.origin === "general") {
    if (c.indoor) return { rain: "If it rains: this kind of stop is often covered.", rainVerify: true, short };
    return { rain: "If it rains: swap in a covered stop, such as a museum or a café.", rainVerify: true, short };
  }
  if (c.indoor) return { rain: "If it rains: this may be a covered option.", rainVerify: true, short };
  const alt = nearestIndoor(c, pool, used, c.type === "food");
  const leg = alt ? estimateLeg(c, alt) : undefined;
  // Same reach as "Indoors instead": a rain option farther than ~5 km is no real option.
  if (!alt || !leg || leg.km > MAX_RAIN_KM) {
    return { rain: "If it rains: take a break somewhere covered, then keep the next stop.", rainVerify: false, short };
  }
  return {
    rain: `If it rains: ${alt.name}, ~${leg.km} km away (estimate), a possible indoor option.`,
    rainCandidateId: alt.id,
    rainVerify: true,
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
    const general = isGeneralId(s.candidateId);
    const leg = keep ? s.leg : general ? (i === 0 ? undefined : { ...allowanceLeg(), fromId: prevId }) : from ? { ...estimateLeg(from, s), fromId: prevId } : undefined;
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

/**
 * Recompute every rain option once the whole trip is known, so an option never
 * points at a place that is already a stop on any day.
 */
export function withTripFallbacks(days: Day[], pool: Candidate[]): Day[] {
  const used = new Set(days.flatMap((d) => d.stops.map((s) => s.candidateId)));
  return days.map((d) => ({
    ...d,
    stops: d.stops.map((s) => {
      const c = pool.find((p) => p.id === s.candidateId);
      return c ? { ...s, fallback: makeFallback(c, pool, used) } : s;
    }),
  }));
}

export function buildPlan(
  input: TripInput,
  ctx: PlanContext & { placeLabel: string; origin: Plan["origin"]; notices?: string[]; photo?: Plan["photo"]; general?: Plan["general"] },
): Plan {
  const planned = planDays(input, ctx);
  const days = withTripFallbacks(planned.days, ctx.pool);
  const notices = planned.notices;
  return {
    version: PLAN_VERSION,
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
    general: ctx.general,
    savedNearby: [],
  };
}
