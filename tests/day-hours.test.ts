// Each day can have its own hours, set on the plan screen. Only that day is planned again.
import { describe, expect, it } from "vitest";
import { buildPlan, dayTotals, dayWindow } from "../src/lib/planner";
import { applyIntent, setDayHours } from "../src/lib/edits";
import { cleanInput } from "../src/lib/generate";
import { findSampleCity } from "../src/data/sample";
import type { Plan, TripInput } from "../src/lib/types";

const make = (patch: Partial<TripInput> = {}): Plan => {
  const city = findSampleCity("Goa")!;
  const input: TripInput = { place: "Goa", days: 3, hours: 8, start: 9 * 60, moods: ["slow-food"], ...patch };
  return buildPlan(input, { pool: city.pool, center: { lat: city.center[0], lng: city.center[1] }, placeLabel: city.label, origin: "sample" });
};
const ids = (p: Plan, d: number) => p.days[d].stops.map((s) => s.id);

describe("one day's own hours", () => {
  it("re-plans only that day, inside its new hours", () => {
    const p = make();
    const r = setDayHours(p, 1, 11 * 60, 4);
    expect(r.plan).toBeDefined();
    const q = r.plan!;
    expect(ids(q, 0)).toEqual(ids(p, 0));
    expect(ids(q, 2)).toEqual(ids(p, 2));
    const t = dayTotals(q.days[1]);
    expect(t.start).toBeGreaterThanOrEqual(11 * 60);
    expect(t.end).toBeLessThanOrEqual(15 * 60 + 15);
    expect(q.input.dayTimes?.[1]).toEqual({ start: 11 * 60, hours: 4 });
    expect(r.message).toMatch(/^Day 2 now runs 11:00–15:00/);
  });

  it("never repeats a place from another day", () => {
    const q = setDayHours(make(), 0, 7 * 60, 12).plan!;
    const all = q.days.flatMap((d) => d.stops.map((s) => s.candidateId));
    expect(new Set(all).size).toBe(all.length);
  });

  it("going back to the usual hours clears the day's own hours", () => {
    const q = setDayHours(make(), 1, 11 * 60, 4).plan!;
    const back = setDayHours(q, 1, 9 * 60, 8).plan!;
    expect(back.input.dayTimes).toBeUndefined();
    expect(dayWindow(back.input, 1)).toEqual({ start: 9 * 60, hours: 8 });
  });

  it("keeps stamps on places still in the day", () => {
    const p = make();
    const first = p.days[2].stops[0];
    const stamped: Plan = { ...p, days: p.days.map((d) => (d.index === 2 ? { ...d, stops: d.stops.map((s, i) => (i === 0 ? { ...s, stamped: true } : s)) } : d)) };
    const q = setDayHours(stamped, 2, 9 * 60, 9).plan!;
    const again = q.days[2].stops.find((s) => s.candidateId === first.candidateId);
    if (again) expect(again.stamped).toBe(true);
  });

  it("a new trip is planned with each day's own hours", () => {
    const p = make({ dayTimes: [null, { start: 14 * 60, hours: 4 }, null] });
    expect(dayTotals(p.days[0]).start).toBeLessThan(10 * 60);
    expect(dayTotals(p.days[1]).start).toBeGreaterThanOrEqual(14 * 60);
  });

  it("Start later is remembered, so the next edit keeps it", () => {
    const p = make();
    const later = applyIntent(p, "start-later", { day: 1, stop: 0 }).plan!;
    expect(dayWindow(later.input, 1).start).toBe(10 * 60);
    const lunch = applyIntent(later, "skip", { day: 1, stop: 1 }).plan!;
    expect(dayTotals(lunch.days[1]).start).toBeGreaterThanOrEqual(10 * 60);
  });

  it("cleanInput keeps sane day hours and drops broken ones", () => {
    const i = cleanInput({ place: "Goa", days: 2, hours: 8, start: 540, moods: [], dayTimes: [{ start: 600, hours: 5 }, { start: -5, hours: 99 }, { start: 600, hours: 4 }] });
    expect(i.dayTimes).toEqual([{ start: 600, hours: 5 }, null]);
    expect(cleanInput({ place: "Goa", days: 2, hours: 8, start: 540, moods: [] }).dayTimes).toBeUndefined();
  });
});
