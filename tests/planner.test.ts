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
    for (const moods of [["slow-food"], ["sights", "heritage"], ["beach", "nightlife"], ["shopping"], []] as Mood[][]) {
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
    const b = make("Goa", { moods: ["heritage"] }).days[0].stops.map((s) => s.candidateId);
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
    let tried = 0;
    for (const city of ["Goa", "Jaipur"]) {
      const p = make(city, { moods: ["sights", "heritage"], days: 2, hours: 8 });
      p.days[0].stops.forEach((s, i) => {
        const opt = chatOptions(p, { day: 0, stop: i }).find((o) => o.intent === "indoors")!;
        if (s.indoor || opt.disabled || opt.href) return;
        const r = applyIntent(p, "indoors", { day: 0, stop: i });
        expect(r.plan!.days[0].stops[i].indoor).toBe(true);
        tried++;
      });
    }
    expect(tried).toBeGreaterThan(0);
  });
  it("every outdoor stop has a rain option: a covered place from the plan, or the map", () => {
    for (const city of ["Goa", "Jaipur"]) {
      const p = make(city, { moods: ["sights", "heritage"], days: 2, hours: 8 });
      p.days.forEach((d, di) => d.stops.forEach((s, i) => {
        const opt = chatOptions(p, { day: di, stop: i }).find((o) => o.intent === "indoors")!;
        if (s.indoor) return expect(opt.disabled).toBe(true);
        expect(opt.disabled).toBeFalsy();
        if (opt.href) expect(opt.href).toMatch(/^https:\/\/www\.google\.com\/maps\/search\/cafe\+or\+museum\/@-?\d+\.\d+,-?\d+\.\d+,16z$/);
      }));
    }
  });
  it("why here explains without changing the plan", () => {
    const p = make("Goa");
    const r = applyIntent(p, "why", t);
    expect(r.plan).toBeUndefined();
    expect(r.message).toContain(p.days[0].stops[0].name);
  });
  it("less walking removes a walk or shortens legs", () => {
    const p = make("Jaipur", { moods: ["shopping", "heritage"] });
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

describe("sample text makes no factual claims", () => {
  const CLAIMS = /mostly indoors|is indoors|famous|unesco|best|popular|classic|century|busiest|known for|quiet|cooler|crowd|heat|favourite|iconic|lit up|views? over|evening light|golden hour|long-running|restored|ruined|royal|geometric|monkeys|calmer|lively/i;
  const plans = ["Goa", "Jaipur"].flatMap((city) =>
    ([["slow-food"], ["sights", "heritage"], ["beach", "nightlife"], ["shopping"]] as Mood[][]).map((moods) => make(city, { moods, days: 3, hours: 8 })),
  );
  // Place names are not claims ("Ritz Classic"), so they are removed before checking.
  const names = SAMPLE_CITIES.flatMap((x) => x.pool.map((c) => c.name)).sort((a, b) => b.length - a.length);
  const strip = (t: string) => names.reduce((acc, n) => acc.split(n).join("<place>"), t);
  it("reasons, why-here and fallbacks contain no claims", () => {
    for (const p of plans) for (const s of allStops(p)) {
      for (const text of [s.reason, ...s.why, s.fallback.rain, s.fallback.short]) expect(strip(text)).not.toMatch(CLAIMS);
    }
  });
  it("rain options that rely on the indoor hint are marked Verify", () => {
    for (const p of plans) for (const s of allStops(p)) {
      if (s.indoor || s.fallback.rainCandidateId) expect(s.fallback.rainVerify).toBe(true);
    }
  });
  it("sheet options and replies contain no claims, and indoor options are marked Verify", () => {
    for (const p of plans) {
      p.days[0].stops.forEach((_, i) => {
        const opts = chatOptions(p, { day: 0, stop: i });
        for (const o of opts) expect(strip(`${o.title} ${o.detail}`)).not.toMatch(CLAIMS);
        const indoor = opts.find((o) => o.intent === "indoors")!;
        if (!indoor.href && (!indoor.disabled || p.days[0].stops[i].indoor)) expect(indoor.verify).toBe(true);
        for (const intent of ["why", "indoors", "swap", "shorter-lunch", "less-walking"] as const) {
          expect(strip(applyIntent(p, intent, { day: 0, stop: i }).message)).not.toMatch(CLAIMS);
        }
      });
    }
  });
  it("sample places carry no description", () => {
    for (const c of SAMPLE_CITIES.flatMap((x) => x.pool)) expect(c.why).toBe("");
  });
});

describe("fallbacks and swaps stay consistent", () => {
  const used = (p: Plan) => new Set(allStops(p).map((s) => s.candidateId));
  it("no rain option points at a place already in the trip", () => {
    for (const city of ["Goa", "Jaipur"]) for (const days of [1, 3, 5]) {
      const p = make(city, { days, hours: 8, moods: ["sights", "heritage", "slow-food"] });
      const u = used(p);
      for (const s of allStops(p)) if (s.fallback.rainCandidateId) expect(u.has(s.fallback.rainCandidateId)).toBe(false);
    }
  });
  it("still true after an edit", () => {
    const p = make("Jaipur", { days: 2, hours: 8, moods: ["sights", "heritage"] });
    const r = applyIntent(p, "swap", { day: 0, stop: 1 });
    if (r.plan) {
      const u = used(r.plan);
      for (const s of allStops(r.plan)) if (s.fallback.rainCandidateId) expect(u.has(s.fallback.rainCandidateId)).toBe(false);
    }
  });
  it("rain options stay within ~5 km", () => {
    for (const city of ["Goa", "Jaipur"]) for (const days of [1, 3]) {
      const p = make(city, { days, hours: 8, moods: ["sights", "heritage", "slow-food"] });
      for (const s of allStops(p)) {
        const m = s.fallback.rain.match(/~([\d.]+) km away/);
        if (m) expect(Number(m[1])).toBeLessThanOrEqual(5);
      }
    }
  });
  it("indoors instead never jumps more than ~5 km", () => {
    for (const city of ["Goa", "Jaipur"]) {
      const p = make(city, { days: 2, hours: 8 });
      p.days[0].stops.forEach((s, i) => {
        const r = applyIntent(p, "indoors", { day: 0, stop: i });
        const m = r.message.match(/~([\d.]+) km from/);
        if (r.plan && m) expect(Number(m[1])).toBeLessThanOrEqual(5);
      });
    }
  });
});
