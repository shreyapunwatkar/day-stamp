// Plan edits for the "Change the plan" sheet. Pure functions over Plan.
import type { Candidate, Day, Plan, Stop, TripInput } from "./types";
import { MAX_RAIN_KM, dayStartMinutes, dayWindow, estimateLeg, fmtDuration, fmtTime, generalSlotOk, haversineKm, legBetween, planOneDay, retime, toStop, withTripFallbacks } from "./planner";
import { generalDayOf, isGeneralId } from "./general";
import { coveredNearbyUrl } from "./directions";

export type Intent =
  | "shorter-lunch"
  | "indoors"
  | "less-walking"
  | "why"
  | "start-later"
  | "start-earlier"
  | "swap"
  | "skip"
  | "add-food"
  | "shorter-day";

export interface EditTarget {
  day: number;
  stop: number; // index in the day
}

export interface EditResult {
  plan?: Plan; // undefined when nothing changed
  message: string;
}

export interface ChatOption {
  intent: Intent;
  title: string;
  detail: string;
  disabled?: boolean;
  verify?: boolean; // the option relies on an unchecked hint
  href?: string; // opens the map instead of changing the plan
}

const typeWord: Record<Stop["type"], string> = { sight: "sight", food: "food stop", view: "viewpoint", walk: "walk" };

function withDay(plan: Plan, dayIdx: number, stops: Stop[]): Plan {
  const day: Day = retime({ index: dayIdx, stops }, dayWindow(plan.input, dayIdx).start, plan.hotel);
  return { ...plan, days: plan.days.map((d, i) => (i === dayIdx ? day : d)) };
}

const usedIds = (plan: Plan) => new Set(plan.days.flatMap((d) => d.stops.map((s) => s.candidateId)));

function lunchIndex(day: Day) {
  const i = day.stops.findIndex((s) => s.meal === "lunch");
  return i >= 0 ? i : day.stops.findIndex((s) => s.type === "food");
}

function lastWalkIndex(day: Day) {
  for (let i = day.stops.length - 1; i >= 0; i--) if (day.stops[i].type === "walk") return i;
  return -1;
}

/** Swaps stay close: nothing farther than about 5 km by road (estimate). */
const MAX_SWAP_KM = MAX_RAIN_KM;

function bestReplacement(plan: Plan, t: EditTarget, filter: (c: Candidate) => boolean): Candidate | undefined {
  const stop = plan.days[t.day].stops[t.stop];
  const used = usedIds(plan);
  return plan.pool
    // General stops have no location: use only the same day's set, so a name never repeats within a day.
    .filter((c) => !used.has(c.id) && filter(c) && (isGeneralId(c.id) ? generalDayOf(c.id) === t.day && generalSlotOk(c, stop.start) : haversineKm(stop, c) * 1.3 <= MAX_SWAP_KM))
    .sort((a, b) => haversineKm(stop, a) - haversineKm(stop, b) || a.id.localeCompare(b.id))[0];
}

function replaceStop(plan: Plan, t: EditTarget, c: Candidate, minutes = c.minutes): Plan {
  const day = plan.days[t.day];
  const old = day.stops[t.stop];
  const prev = day.stops[t.stop - 1];
  const used = usedIds(plan);
  used.add(c.id);
  const stop = toStop(c, {
    id: `${old.id}-r${Date.now().toString(36)}`,
    start: old.start,
    minutes,
    leg: prev ? { ...legBetween(prev, c), fromId: prev.candidateId } : undefined,
    input: plan.input,
    prev: plan.pool.find((p) => p.id === prev?.candidateId),
    pool: plan.pool,
    used,
  });
  const stops = day.stops.slice();
  stops[t.stop] = stop;
  return withDay(plan, t.day, stops);
}

/** Option buttons with a preview of what each one will do. */
export function chatOptions(plan: Plan, t: EditTarget): ChatOption[] {
  const day = plan.days[t.day];
  const stop = day?.stops[t.stop];
  if (!stop) return [];
  const li = lunchIndex(day);
  const lunch = day.stops[li];
  const wi = lastWalkIndex(day);
  const indoorAlt = stop.indoor ? undefined : bestReplacement(plan, t, (c) => c.indoor && (c.type === "food") === (stop.type === "food"));
  const afterDrop = wi >= 0 ? day.stops.filter((_, i) => i !== wi) : [];
  const endsAt = afterDrop[afterDrop.length - 1];
  return [
    {
      intent: "shorter-lunch",
      title: "Shorter lunch",
      detail: lunch
        ? lunch.minutes > 45
          ? `Lunch goes from ${lunch.minutes} to ${Math.max(45, lunch.minutes - 30)} min`
          : `Lunch is already ${lunch.minutes} min`
        : "No lunch stop on this day",
      disabled: !lunch || lunch.minutes <= 45,
    },
    {
      intent: "indoors",
      title: "Indoors instead",
      detail: stop.indoor
        ? `Stop ${t.stop + 1} is already a possible indoor option`
        : indoorAlt
          ? `Stop ${t.stop + 1} becomes ${indoorAlt.name}, a possible indoor option`
          : "Find a café or museum near this stop on the map",
      disabled: stop.indoor,
      verify: stop.indoor || !!indoorAlt,
      href: !stop.indoor && !indoorAlt ? coveredNearbyUrl(stop) : undefined,
    },
    {
      intent: "less-walking",
      title: "Less walking",
      detail:
        wi >= 0 && endsAt
          ? `Drops the last walk, ends at the ${typeWord[endsAt.type]}`
          : "Long walking legs become short rides",
    },
    {
      intent: "why",
      title: `Why ${stop.meal === "lunch" ? "lunch" : "this stop"} here?`,
      detail: "Explains the placement, changes nothing",
    },
    { intent: "swap", title: "Swap this stop", detail: `Replaces ${stop.name} with the closest similar place` },
    { intent: "start-later", title: "Start later", detail: `Day ${t.day + 1} starts at ${fmtTime(day.stops[0].start - (day.stops[0].leg?.minutes ?? 0) + 60)}` },
  ];
}

/** Applies an edit, then refreshes rain options against the edited trip. */
export function applyIntent(plan: Plan, intent: Intent, t: EditTarget): EditResult {
  const r = applyIntentRaw(plan, intent, t);
  return r.plan ? { ...r, plan: refreshFallbacks(r.plan) } : r;
}

function applyIntentRaw(plan: Plan, intent: Intent, t: EditTarget): EditResult {
  const day = plan.days[t.day];
  const stop = day?.stops[t.stop];
  if (!day || !stop) return { message: "Pick a stop first." };

  switch (intent) {
    case "why": {
      return { message: `${stop.name}, ${fmtTime(stop.start)} for ${fmtDuration(stop.minutes)}. ${stop.why.join(" ")}` };
    }
    case "shorter-lunch": {
      const li = lunchIndex(day);
      if (li < 0) return { message: "There is no lunch stop on this day." };
      const l = day.stops[li];
      if (l.minutes <= 45) return { message: `Lunch is already ${l.minutes} min. I left it as is.` };
      const minutes = Math.max(45, l.minutes - 30);
      const stops = day.stops.map((s, i) => (i === li ? { ...s, minutes } : s));
      return { plan: withDay(plan, t.day, stops), message: `Lunch at ${l.name} is now ${minutes} min (was ${l.minutes}). Later stops move earlier.` };
    }
    case "indoors": {
      if (stop.indoor) return { message: `${stop.name} is already a possible indoor option. Verify that it's covered before you go.` };
      const alt = bestReplacement(plan, t, (c) => c.indoor && (c.type === "food") === (stop.type === "food"));
      if (!alt) return { message: `No covered place in this plan is near ${stop.name}. Tap "Indoors instead" to find a café or museum near it on the map.` };
      return {
        plan: replaceStop(plan, t, alt),
        message: isGeneralId(alt.id)
          ? `Stop ${t.stop + 1} is now ${alt.name.charAt(0).toLowerCase()}${alt.name.slice(1)}, often a covered option. Verify that the place you pick is covered.`
          : `Stop ${t.stop + 1} is now ${alt.name}, ~${estimateLeg(stop, alt).km} km from ${stop.name} (estimate). It's a possible indoor option: verify that it's covered before you go.`,
      };
    }
    case "less-walking": {
      const wi = lastWalkIndex(day);
      if (wi >= 0 && day.stops.length > 1) {
        const dropped = day.stops[wi];
        const stops = day.stops.filter((_, i) => i !== wi);
        const p = withDay(plan, t.day, stops);
        const last = stops[stops.length - 1];
        return { plan: p, message: `Dropped ${dropped.name}. The day now ends at ${last.name} at ${fmtTime(last.start + last.minutes)}.` };
      }
      // No walk stop: turn long walking legs into rides.
      let changed = 0;
      const stops = day.stops.map((s) => {
        if (s.leg?.mode === "walk" && s.leg.km > 0.6) {
          changed++;
          return { ...s, leg: { ...s.leg, mode: "drive" as const, minutes: Math.max(5, Math.round((s.leg.km / 22) * 60 + 5)), source: "estimate" as const } };
        }
        return s;
      });
      if (!changed) return { message: "There is very little walking on this day already." };
      return { plan: { ...plan, days: plan.days.map((d, i) => (i === t.day ? { ...d, stops } : d)) }, message: `${changed} longer walk${changed > 1 ? "s are" : " is"} now a short ride (estimate).` };
    }
    case "start-later":
    case "start-earlier": {
      const delta = intent === "start-later" ? 60 : -60;
      const stops = day.stops.map((s) => ({ ...s, start: s.start + delta }));
      const first = stops[0];
      // Remember the day's new start, so later edits keep it.
      const win = dayWindow(plan.input, t.day);
      const input = withDayTime(plan.input, t.day, { start: (win.start + delta + 1440) % 1440, hours: win.hours });
      return {
        plan: { ...plan, input, days: plan.days.map((d, i) => (i === t.day ? { ...d, stops } : d)) },
        message: `Day ${t.day + 1} now starts at ${fmtTime(first.start - (first.leg?.minutes ?? 0))}.`,
      };
    }
    case "swap": {
      const alt =
        bestReplacement(plan, t, (c) => c.type === stop.type) ?? bestReplacement(plan, t, (c) => (c.type === "food") === (stop.type === "food"));
      if (!alt) return { message: "I couldn't find another place like this in the plan's area." };
      return { plan: replaceStop(plan, t, alt), message: `Swapped ${stop.name} for ${alt.name}.` };
    }
    case "skip": {
      if (day.stops.length <= 1) return { message: "That's the only stop on this day, so I kept it." };
      const stops = day.stops.filter((_, i) => i !== t.stop);
      return { plan: withDay(plan, t.day, stops), message: `Removed ${stop.name}. Later stops move earlier.` };
    }
    case "add-food": {
      const alt = bestReplacement(plan, t, (c) => c.type === "food" && c.meal !== "dinner");
      if (!alt) return { message: "I couldn't find another food stop nearby." };
      const used = usedIds(plan);
      const s = toStop(alt, { id: `${stop.id}-f`, start: 0, minutes: alt.shortMinutes, input: plan.input, prev: plan.pool.find((p) => p.id === stop.candidateId), pool: plan.pool, used, leg: legBetween(stop, alt) });
      const stops = day.stops.slice();
      stops.splice(t.stop + 1, 0, s);
      return { plan: withDay(plan, t.day, stops), message: `Added ${alt.name} after ${stop.name} (${alt.shortMinutes} min).` };
    }
    case "shorter-day": {
      if (day.stops.length <= 1) return { message: "This day has only one stop." };
      const last = day.stops[day.stops.length - 1];
      return { plan: withDay(plan, t.day, day.stops.slice(0, -1)), message: `Removed the last stop, ${last.name}, so the day ends earlier.` };
    }
  }
}

/** Understands free text with simple keyword rules. Returns undefined when unsure. */
export function parseIntent(text: string): { intent: Intent; stop?: number } | undefined {
  const t = text.toLowerCase();
  const num = t.match(/stop\s*(\d+)/)?.[1];
  const stop = num ? Number(num) - 1 : undefined;
  const has = (...w: string[]) => w.some((x) => t.includes(x));
  if (has("why")) return { intent: "why", stop };
  if (has("lunch") && has("short", "quick", "less", "faster", "cut")) return { intent: "shorter-lunch", stop };
  if (has("rain", "indoor", "inside", "too hot", "heat", "covered")) return { intent: "indoors", stop };
  if (has("walk", "tired", "feet", "legs")) return { intent: "less-walking", stop };
  if (has("later", "sleep in", "lie in", "late start")) return { intent: "start-later", stop };
  if (has("earlier", "early start")) return { intent: "start-earlier", stop };
  if (has("skip", "remove", "drop", "delete")) return { intent: "skip", stop };
  if (has("swap", "replace", "different", "something else", "change this")) return { intent: "swap", stop };
  if (has("food", "eat", "snack", "hungry", "coffee", "chai")) return { intent: "add-food", stop };
  if (has("shorter day", "finish early", "end early", "less time", "tired")) return { intent: "shorter-day", stop };
  return undefined;
}

/** The trip's input with one day's own hours set, or cleared when they match the usual hours. */
export function withDayTime(input: TripInput, dayIdx: number, time: { start: number; hours: number }): TripInput {
  const usual = { start: dayStartMinutes(input), hours: input.hours };
  const list = Array.from({ length: input.days }, (_, i) => input.dayTimes?.[i] ?? null);
  list[dayIdx] = time.start === usual.start && time.hours === usual.hours ? null : { start: time.start, hours: time.hours };
  const { dayTimes: _old, ...rest } = input;
  return list.some(Boolean) ? { ...rest, dayTimes: list } : rest;
}

/**
 * New hours for one day: only that day is planned again, with places not used on the other days.
 * Stamps stay on places that are still in the day.
 */
export function setDayHours(plan: Plan, dayIdx: number, start: number, hours: number): EditResult {
  const old = plan.days[dayIdx];
  if (!old) return { message: "Pick a day first." };
  const input = withDayTime(plan.input, dayIdx, { start, hours });
  const used = new Set(plan.days.filter((_, i) => i !== dayIdx).flatMap((d) => d.stops.map((s) => s.candidateId)));
  const allow = plan.origin === "general" ? (c: Candidate, d: number) => generalDayOf(c.id) === d : undefined;
  const stamped = new Set(old.stops.filter((s) => s.stamped).map((s) => s.candidateId));
  const stops = planOneDay(input, { pool: plan.pool, center: plan.center, hotel: plan.hotel, allow }, used, dayIdx)
    .map((s) => (stamped.has(s.candidateId) ? { ...s, stamped: true } : s));
  if (!stops.length) return { message: `No places fit those hours on Day ${dayIdx + 1}. Try a longer day.` };
  const days = plan.days.map((d, i) => (i === dayIdx ? { index: dayIdx, stops } : d));
  const stillHere = days.some((d) => d.stops.some((s) => s.id === plan.checkedInStopId));
  const next = refreshFallbacks({ ...plan, input, days, checkedInStopId: stillHere ? plan.checkedInStopId : undefined });
  const w = dayWindow(input, dayIdx);
  return {
    plan: next,
    message: `Day ${dayIdx + 1} now runs ${fmtTime(w.start)}–${fmtTime((w.start + w.hours * 60) % 1440)}, with ${stops.length} stop${stops.length === 1 ? "" : "s"}.`,
  };
}

export function refreshFallbacks(plan: Plan): Plan {
  return { ...plan, days: withTripFallbacks(plan.days, plan.pool) };
}
