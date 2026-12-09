// @vitest-environment jsdom
// Start and end time for each day, chosen on Setup, used by the planner for every place.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { buildGeneralPlan, cleanInput } from "../src/lib/generate";
import { dayStartMinutes, dayTotals } from "../src/lib/planner";
import { clock } from "../src/screens/Setup";
import { openAsGuest } from "./helpers";

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  location.hash = "#setup";
  window.scrollTo = () => {};
  Element.prototype.scrollTo ??= function () {};
  window.matchMedia = ((q: string) => ({ matches: true, media: q, addEventListener() {}, removeEventListener() {} })) as never;
  vi.stubGlobal("fetch", vi.fn(() => Promise.reject(new Error("offline"))));
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe("start and end times", () => {
  it("reads times as people say them", () => {
    expect(clock(9 * 60)).toBe("9:00 am");
    expect(clock(12 * 60)).toBe("12:00 noon");
    expect(clock(12 * 60 + 30)).toBe("12:30 pm");
    expect(clock(19 * 60 + 30)).toBe("7:30 pm");
    expect(clock(24 * 60)).toBe("12:00 midnight");
  });

  it("the planner starts and ends each day at the chosen times", () => {
    const p = buildGeneralPlan({ place: "Xyzville", days: 2, hours: 6, start: 14 * 60, moods: [] }, [], "city");
    expect(dayStartMinutes(p.input)).toBe(14 * 60);
    for (const d of p.days) {
      const t = dayTotals(d);
      expect(t.start).toBeGreaterThanOrEqual(14 * 60);
      expect(t.end).toBeLessThanOrEqual(20 * 60 + 10);
    }
  });

  it("keeps the day before midnight and rounds to half hours", () => {
    expect(cleanInput({ place: "X", days: 1, hours: 10, start: 20 * 60 + 10, moods: [] })).toMatchObject({ start: 20 * 60, hours: 4 });
    expect(cleanInput({ place: "X", days: 1, hours: 6, moods: [] }).start).toBeUndefined();
  });

  it("Setup asks for a start and an end time, and the plan uses them", async () => {
    await openAsGuest();
    const startSel = screen.getByRole("combobox", { name: "Start" }) as HTMLSelectElement;
    const endSel = screen.getByRole("combobox", { name: "End" }) as HTMLSelectElement;
    expect(startSel.selectedOptions[0].textContent).toBe("9:00 am");
    expect(endSel.selectedOptions[0].textContent).toBe("5:00 pm");
    await userEvent.selectOptions(startSel, String(11 * 60));
    // The end time stays where it was.
    expect((screen.getByRole("combobox", { name: "End" }) as HTMLSelectElement).selectedOptions[0].textContent).toBe("5:00 pm");
    await userEvent.selectOptions(screen.getByRole("combobox", { name: "End" }), String(21 * 60));
    expect(JSON.parse(localStorage.getItem("dp.input") ?? "{}")).toMatchObject({ start: 11 * 60, hours: 10 });
    // The end list never offers a time less than 2 hours after the start.
    const ends = [...(screen.getByRole("combobox", { name: "End" }) as HTMLSelectElement).options].map((o) => Number(o.value));
    expect(Math.min(...ends)).toBe(13 * 60);
  });
});

describe("evening plans", () => {
  it("an evening day gets dinner even when the only restaurants are marked for lunch", async () => {
    const { buildPlan } = await import("../src/lib/planner");
    const base = { moods: ["sights"], area: "X", minutes: 75, shortMinutes: 30, shortTip: "", indoor: false, slot: "any", facts: [], tags: [], origin: "open" } as const;
    const pool = [
      ...Array.from({ length: 8 }, (_, i) => ({ ...base, id: `s${i}`, name: `Sight ${i}`, type: "sight", lat: 18.5 + i * 0.002, lng: 73.85, why: "A sight." })),
      ...Array.from({ length: 4 }, (_, i) => ({ ...base, id: `r${i}`, name: `Restaurant ${i}`, type: "food", moods: ["slow-food"], meal: "lunch", minutes: 90, indoor: true, lat: 18.501 + i * 0.002, lng: 73.851, why: "Food." })),
    ];
    const p = buildPlan({ place: "X", days: 1, hours: 8, start: 14 * 60, moods: ["sights"] }, { pool: pool as never, center: { lat: 18.5, lng: 73.85 }, placeLabel: "X", origin: "open" });
    const dinner = p.days[0].stops.find((s) => s.type === "food" && s.start >= 19 * 60);
    expect(dinner).toBeTruthy();
  });
});

describe("back buttons", () => {
  it("Setup has ← Home, which goes to Home", async () => {
    await openAsGuest();
    await userEvent.click(screen.getByRole("button", { name: "Back to Home" }));
    expect(await screen.findByRole("button", { name: /plan a new trip/i })).toBeTruthy();
    // Profile has one too.
    await userEvent.click(screen.getByRole("button", { name: "Profile" }));
    expect(screen.getByRole("button", { name: "Back to Home" })).toBeTruthy();
  });
});
