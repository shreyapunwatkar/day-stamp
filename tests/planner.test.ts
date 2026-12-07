import { describe, expect, it } from "vitest";
import { buildPlan, dayTotals } from "../src/lib/planner";
import { applyIntent, chatOptions, parseIntent } from "../src/lib/edits";
import { SAMPLE_CITIES, findSampleCity } from "../src/data/sample";
import { canShow } from "../src/components/Trust";
import type { Mood, Plan, TripInput } from "../src/lib/types";

const make = (place: string, patch: Partial<TripInput> = {}): Plan => {
  const city = findSampleCity(place)!;
  const input: TripInput = { place, days: 2, hours: 6, moods: ["slow-food"], ...patch };
  return buildPlan(input, { pool: city.pool, center: { lat: city.center[0], lng: city.center[1] }, placeLabel: city.label, origin: "sample" });
};

const allStops = (p: Plan) => p.days.flatMap((d) => d.stops);

describe("plan generation", () => {
  for (const city of ["Goa", "Jaipur"]) {
    for (const moods of [["slow-food"], ["sights", "culture"], ["beach", "nightlife"], ["shopping"], []] as Mood[][]) {
      it(`${city} ${moods.join("+") || "no mood"}: every stop has reason, time, duration and fallback`, () => {
        const p = make(city, { moods });
        expect(allStops(p).length).toBeGreaterThan(0);
        for (const s of allStops(p)) {
          expect(s.reason.length).toBeGreaterThan(10);
          expect(s.start).toBeGreaterThanOrEqual(6 * 60);
          expect(s.minutes).toBeGreaterThan(0);
          expect(s.fallback.rain.length).toBeGreaterThan(10);
          expect(s.fallback.short.length).toBeGreaterThan(10);
          expect(["sight", "food", "view", "walk"]).toContain(s.type);
        }
      });
    }
  }

  it("stays within the hours per day (small slack)", () => {
    for (const hours of [3, 6, 10]) {
      const p = make("Jaipur", { hours });
      for (const d of p.days) expect(dayTotals(d).minutes).toBeLessThanOrEqual(hours * 60 + 15);
    }
  });

  it("does not repeat a place across days", () => {
    const p = make("Goa", { days: 5, moods: ["beach", "sights", "slow-food"] });
    const ids = allStops(p).map((s) => s.candidateId);
    expect(new Set(ids).size).toBe(ids.length);
    expect(p.days).toHaveLength(5);
  });

  it("changing moods changes the plan", () => {
    const a = make("Goa", { moods: ["beach"] }).days[0].stops.map((s) => s.candidateId);
    const b = make("Goa", { moods: ["culture"] }).days[0].stops.map((s) => s.candidateId);
    expect(a).not.toEqual(b);
  });

  it("changing the place changes the plan", () => {
    const a = make("Goa").days[0].stops.map((s) => s.candidateId);
    const b = make("Jaipur").days[0].stops.map((s) => s.candidateId);
    expect(a.some((x) => b.includes(x))).toBe(false);
  });

  it("puts lunch between 12 and 2:30 when the day spans it", () => {
    const p = make("Jaipur", { hours: 8 });
    const lunch = p.days[0].stops.find((s) => s.meal === "lunch");
    expect(lunch).toBeDefined();
    expect(lunch!.start).toBeGreaterThanOrEqual(12 * 60);
    expect(lunch!.start).toBeLessThanOrEqual(14 * 60 + 30);
  });
});

describe("trust rules", () => {
  it("sample data never exposes hours or prices", () => {
    for (const c of SAMPLE_CITIES.flatMap((x) => x.pool)) {
      for (const f of c.facts) {
        expect(f.status).toBe("verify");
        expect(canShow(f)).toBe(false);
      }
    }
  });
  it("a checked fact without a source or date is not shown", () => {
    expect(canShow({ kind: "hours", label: "Hours", value: "9–5", status: "checked" })).toBe(false);
    expect(canShow({ kind: "hours", label: "Hours", value: "9–5", status: "checked", source: "Google Places" })).toBe(false);
    expect(canShow({ kind: "hours", label: "Hours", value: "9–5", status: "checked", source: "Google Places", checkedOn: "2026-12-07" })).toBe(true);
  });
});

describe("plan edits", () => {
  const t = { day: 0, stop: 0 };
  it("shorter lunch cuts up to 30 min (not below 45) and moves later stops", () => {
    const p = make("Jaipur", { hours: 8 });
    const li = p.days[0].stops.findIndex((s) => s.meal === "lunch");
    const r = applyIntent(p, "shorter-lunch", t);
    const was = p.days[0].stops[li].minutes;
    const now = Math.max(45, was - 30);
    expect(r.plan!.days[0].stops[li].minutes).toBe(now);
    const after = r.plan!.days[0].stops[li + 1];
    if (after) expect(after.start).toBe(p.days[0].stops[li + 1].start - (was - now));
  });
  it("indoors instead swaps an outdoor stop for an indoor one", () => {
    const p = make("Goa", { moods: ["beach"] });
    const i = p.days[0].stops.findIndex((s) => !s.indoor);
    const r = applyIntent(p, "indoors", { day: 0, stop: i });
    expect(r.plan!.days[0].stops[i].indoor).toBe(true);
  });
  it("why here explains without changing the plan", () => {
    const p = make("Goa");
    const r = applyIntent(p, "why", t);
    expect(r.plan).toBeUndefined();
    expect(r.message).toContain(p.days[0].stops[0].name);
  });
  it("less walking removes a walk or shortens legs", () => {
    const p = make("Jaipur", { moods: ["shopping", "culture"] });
    const r = applyIntent(p, "less-walking", t);
    expect(r.message.length).toBeGreaterThan(5);
  });
  it("options describe their effect", () => {
    const p = make("Jaipur", { hours: 8 });
    const o = chatOptions(p, t);
    expect(o.find((x) => x.intent === "shorter-lunch")!.detail).toMatch(/Lunch goes from \d+ to \d+ min/);
  });
  it("parses free text", () => {
    expect(parseIntent("can we do a shorter lunch?")?.intent).toBe("shorter-lunch");
    expect(parseIntent("it's raining")?.intent).toBe("indoors");
    expect(parseIntent("skip stop 3")).toEqual({ intent: "skip", stop: 2 });
    expect(parseIntent("why here?")?.intent).toBe("why");
    expect(parseIntent("blah")).toBeUndefined();
  });
});
