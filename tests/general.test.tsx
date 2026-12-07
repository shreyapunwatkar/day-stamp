// @vitest-environment jsdom
// General plans: a place with no sample and no Google data gets a plan built from its type,
// never an error screen, and never a real place name.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { buildGeneralPlan, generatePlan } from "../src/lib/generate";
import { PLACE_KINDS, generalBanner, guessKind, type PlaceKind } from "../src/lib/general";
import { applyIntent } from "../src/lib/edits";
import { SAMPLE_CITIES } from "../src/data/sample";
import { canShow } from "../src/components/Trust";
import { dayTotals } from "../src/lib/planner";
import type { Plan, TripInput } from "../src/lib/types";
import { openAsGuest } from "./helpers";

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  location.hash = "#setup";
  window.scrollTo = () => {};
  Element.prototype.scrollTo ??= function () {};
  // Reduced motion keeps the planning screen short.
  window.matchMedia = ((q: string) => ({ matches: true, media: q, addEventListener() {}, removeEventListener() {} })) as never;
  // Maps not connected: /api/health fails.
  vi.stubGlobal("fetch", vi.fn(() => Promise.reject(new Error("offline"))));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const input = (place: string, patch: Partial<TripInput> = {}): TripInput => ({ place, days: 2, hours: 8, moods: [], ...patch });
const stops = (p: Plan) => p.days.flatMap((d) => d.stops);
const SAMPLE_NAMES = SAMPLE_CITIES.flatMap((c) => c.pool.map((x) => x.name));

describe("guessing the place type", () => {
  it.each([
    ["Bengaluru", "city"], ["Gokarna", "coastal"], ["Udaipur, Rajasthan", "heritage"], ["Munnar", "hill"],
    ["Somewhere Bay", "coastal"], ["Rajgarh", "heritage"], ["Green Hills", "hill"],
  ])("%s is a %s", (place, kind) => {
    expect(guessKind(place)).toEqual({ kind, matched: true });
  });

  it("falls back to City when the name gives no hint", () => {
    expect(guessKind("Xyzville")).toEqual({ kind: "city", matched: false });
  });
});

describe("general plans", () => {
  it.each(PLACE_KINDS.map((k) => k.id))("%s: generic stops only, every fact unchecked, no real distances", (kind) => {
    const p = buildGeneralPlan(input("Xyzville", { placeKind: kind as PlaceKind, moods: ["sights", "slow-food"] }));
    expect(p.origin).toBe("general");
    expect(p.general).toEqual({ kind, guessed: false });
    expect(p.placeLabel).toBe("Xyzville");
    for (const d of p.days) {
      expect(d.stops.length).toBeGreaterThanOrEqual(3);
      // No name twice in one day.
      expect(new Set(d.stops.map((s) => s.name)).size).toBe(d.stops.length);
      expect(dayTotals(d).minutes).toBeLessThanOrEqual(8 * 60 + 10);
      d.stops.forEach((s, i) => {
        expect(s.name).toMatch(/^An? [a-z]/); // a kind of place, not a proper name
        expect(SAMPLE_NAMES).not.toContain(s.name);
        expect(s.facts.length).toBeGreaterThan(0);
        expect(s.facts.some(canShow)).toBe(false); // so the card shows Verify
        expect(s.fallback.rainVerify).toBe(true);
        if (i === 0) expect(s.leg).toBeUndefined();
        else expect(s.leg).toMatchObject({ source: "allowance", km: 0 });
        expect(s.reason + s.why.join(" ")).not.toMatch(/\bkm\b/);
      });
    }
  });

  it("a coastal plan has a beach, seafood and a sunset; a heritage plan has a fort", () => {
    const coast = stops(buildGeneralPlan(input("Xyzville", { placeKind: "coastal", days: 1, hours: 12 }))).map((s) => s.name);
    expect(coast).toEqual(expect.arrayContaining(["A beach stop", "A seafood lunch", "A sunset spot"]));
    const fort = stops(buildGeneralPlan(input("Xyzville", { placeKind: "heritage", days: 1, hours: 10 }))).map((s) => s.name);
    expect(fort).toContain("A fort");
  });

  it("can't place a hotel without map data, and says so", () => {
    const p = buildGeneralPlan(input("Bengaluru", { hotel: "Indiranagar" }));
    expect(p.hotel).toBeUndefined();
    expect(p.notices.join(" ")).toMatch(/can't place "Indiranagar"/);
    expect(JSON.stringify(p.days)).not.toMatch(/Indiranagar/);
  });

  it("edits stay generic: same day's stops, right time of day, no distances", () => {
    const p = buildGeneralPlan(input("Xyzville", { placeKind: "coastal", hours: 10 }));
    const day = p.days[0].stops;
    // Swap the café break: the only other food stops are meals, so the day keeps one of each name.
    for (let i = 0; i < day.length; i++) {
      const r = applyIntent(p, "swap", { day: 0, stop: i });
      if (!r.plan) continue;
      const names = r.plan.days[0].stops.map((s) => s.name);
      expect(new Set(names).size).toBe(names.length);
      expect(r.plan.days[0].stops[i].name).not.toBe("A sunset spot"); // never moved into the daytime
      expect(r.message).not.toMatch(/km/);
    }
    const beach = day.findIndex((s) => s.name === "A beach stop");
    const r = applyIntent(p, "indoors", { day: 0, stop: beach });
    expect(r.message).not.toMatch(/km/);
    // The covered stop (the heritage stop) is already on this day, so there is nothing to swap in: it says so.
    expect(r.plan).toBeUndefined();
    expect(r.message).toMatch(/couldn't find/);
    // On Bengaluru's city plan the museum is free, so the park becomes the museum.
    const city = buildGeneralPlan(input("Bengaluru", { hours: 6, moods: ["slow-food"] }));
    const park = city.days[0].stops.findIndex((s) => s.name === "A park or garden");
    const r2 = applyIntent(city, "indoors", { day: 0, stop: park });
    expect(r2.plan!.days[0].stops[park].name).toBe("A museum");
    expect(r2.message).not.toMatch(/km/);
    expect(r2.plan!.days[0].stops.slice(1).every((s) => s.leg?.source === "allowance")).toBe(true);
  });

  it("evening stops stay in the evening and museums stay in the day", () => {
    for (const k of PLACE_KINDS) for (const hours of [6, 10, 12]) for (const moods of [[], ["nightlife"], ["slow-food"]] as TripInput["moods"][]) {
      for (const s of stops(buildGeneralPlan(input("Xyzville", { placeKind: k.id, hours, moods })))) {
        if (/sunset|evening|dinner/i.test(s.name)) expect(s.start).toBeGreaterThanOrEqual(16 * 60 + 30);
        if (s.type === "sight") expect(s.start).toBeLessThan(17 * 60);
      }
    }
  });

  it("generatePlan builds a general plan for an unknown place instead of failing", async () => {
    const p = await generatePlan(input("Bengaluru"));
    expect(p.origin).toBe("general");
    expect(p.general).toEqual({ kind: "city", guessed: true });
    expect(generalBanner("coastal")).toBe("This is a general plan for a coastal town. Real places and hours aren't checked yet.");
  });

  it("Goa and Jaipur still use their sample plans", async () => {
    for (const place of ["Goa", "Jaipur"]) {
      const p = await generatePlan(input(place, { placeKind: "hill" }));
      expect(p.origin).toBe("sample");
      expect(p.general).toBeUndefined();
      expect(stops(p).every((s) => !s.candidateId.startsWith("gen-"))).toBe(true);
    }
  });
});

describe("general plans on screen", () => {
  it("Setup shows the guessed type, lets you change it, and the plan shows the banner and Verify on every stop", async () => {
    await openAsGuest();
    await userEvent.type(screen.getByLabelText(/type a place/i), "Bengaluru");
    const group = await screen.findByRole("group", { name: /closest place type/i });
    expect(screen.getByText(/closest place type, guessed from the name/i)).toBeTruthy();
    expect(within(group).getByRole("button", { name: "City" }).getAttribute("aria-pressed")).toBe("true");
    await userEvent.click(within(group).getByRole("button", { name: "Coastal town" }));
    expect(within(group).getByRole("button", { name: "Coastal town" }).getAttribute("aria-pressed")).toBe("true");
    expect(screen.queryByText(/guessed from the name/i)).toBeNull();

    await userEvent.click(screen.getByRole("button", { name: /plan bengaluru/i }));
    const banner = await screen.findByRole("status", { name: /general plan/i }, { timeout: 3000 });
    expect(banner.textContent).toContain("This is a general plan for a coastal town. Real places and hours aren't checked yet.");
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.getByRole("heading", { name: /postcard from bengaluru/i })).toBeTruthy();
    const cards = document.querySelectorAll(".ticket");
    expect(cards.length).toBeGreaterThan(2);
    cards.forEach((c) => expect(within(c as HTMLElement).getAllByText("Verify").length).toBeGreaterThan(0));

    // Change the type on the plan: rebuilt in place, still one trip.
    const select = within(banner).getByRole("combobox", { name: /place type/i }) as HTMLSelectElement;
    expect(select.value).toBe("coastal");
    await userEvent.selectOptions(select, "hill");
    expect(screen.getByRole("status", { name: /general plan/i }).textContent).toContain("a general plan for a hill town");
    expect(document.querySelector(".ticket h3")?.textContent).toMatch(/^An? /);
    const trips = JSON.parse(localStorage.getItem("dp.guestTrips") ?? "[]");
    expect(trips).toHaveLength(1);
  });

  it("Setup asks for no type for Goa", async () => {
    await openAsGuest();
    await userEvent.type(screen.getByLabelText(/type a place/i), "Goa");
    await new Promise((r) => setTimeout(r, 50));
    expect(screen.queryByRole("group", { name: /closest place type/i })).toBeNull();
  });
});
