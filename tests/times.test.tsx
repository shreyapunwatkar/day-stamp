// @vitest-environment jsdom
// Start and end time for each day, chosen on Setup, used by the planner for every place.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, screen, within } from "@testing-library/react";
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
    expect(clock(25 * 60 + 30)).toBe("1:30 am");
  });

  it("a night out: start at 11 pm, end after midnight, only night spots and late food", async () => {
    const p = buildGeneralPlan({ place: "Xyzville", days: 1, hours: 4, start: 23 * 60, moods: ["nightlife"] }, [], "city");
    for (const s of p.days[0].stops) expect(s.start).toBeGreaterThanOrEqual(23 * 60);
    expect(p.notices.join(" ")).toMatch(/Late at night/);
  });

  it("the time sheet offers late starts and times after midnight", async () => {
    await openAsGuest();
    await userEvent.click(screen.getByRole("button", { name: "Start time, 9:00 am" }));
    const sheet = screen.getByRole("dialog", { name: "Start time" });
    expect(within(sheet).getByRole("group", { name: "Night" })).toBeTruthy();
    expect(within(sheet).getByRole("group", { name: "Early morning" })).toBeTruthy();
    await userEvent.click(within(sheet).getByRole("button", { name: "11:00 pm" }));
    // The 8-hour day keeps its length and now ends the next morning.
    await userEvent.click(screen.getByRole("button", { name: "End time, 7:00 am next day" }));
    const endSheet = screen.getByRole("dialog", { name: "End time" });
    // Start at 11 pm, end at 2 pm the next day.
    await userEvent.click(within(within(endSheet).getByRole("group", { name: "Next day" })).getByRole("button", { name: "2:00 pm" }));
    expect(JSON.parse(localStorage.getItem("dp.input") ?? "{}")).toMatchObject({ start: 23 * 60, hours: 15 });
    expect(screen.getByRole("button", { name: "End time, 2:00 pm next day" })).toBeTruthy();
  });

  it("a day from 11 pm to 2 pm: night spots, a pause overnight, then the morning from 7 am", async () => {
    const { generatePlan } = await import("../src/lib/generate");
    const { fmtTime } = await import("../src/lib/planner");
    const p = await generatePlan({ place: "Goa", days: 1, hours: 15, start: 23 * 60, moods: ["nightlife", "beach"] });
    const stops = p.days[0].stops;
    const late = stops.filter((s) => s.start % 1440 >= 22 * 60 || s.start % 1440 < 5 * 60);
    const day = stops.filter((s) => s.start >= 24 * 60 + 7 * 60);
    expect(late.length).toBeGreaterThan(0);
    expect(day.length).toBeGreaterThan(0);
    // Nothing between 3 am and 7 am, and the day ends by 2 pm the next day.
    expect(stops.some((s) => s.start > 24 * 60 + 3 * 60 && s.start < 24 * 60 + 7 * 60)).toBe(false);
    expect(Math.max(...stops.map((s) => s.start + s.minutes))).toBeLessThanOrEqual(24 * 60 + 14 * 60 + 10);
    expect(p.notices.join(" ")).toMatch(/pauses/);
    expect(stops.map((s) => fmtTime(s.start))[0]).toBe("23:00");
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

  it("lets a day run past midnight into the next day, up to 24 hours, and rounds to half hours", () => {
    expect(cleanInput({ place: "X", days: 1, hours: 10, start: 20 * 60 + 10, moods: [] })).toMatchObject({ start: 20 * 60, hours: 10 });
    expect(cleanInput({ place: "X", days: 1, hours: 15, start: 23 * 60 + 10, moods: [] })).toMatchObject({ start: 23 * 60, hours: 15 });
    expect(cleanInput({ place: "X", days: 1, hours: 30, start: 8 * 60, moods: [] })).toMatchObject({ hours: 24 });
    expect(cleanInput({ place: "X", days: 1, hours: 6, moods: [] }).start).toBeUndefined();
  });

  it("Setup shows the day's start and end in the app's own card, picked from an in-app sheet", async () => {
    await openAsGuest();
    // No phone dropdowns.
    expect(screen.queryByRole("combobox", { name: /start|end/i })).toBeNull();
    expect(screen.getByRole("button", { name: "Start time, 9:00 am" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "End time, 5:00 pm" })).toBeTruthy();
    expect(within(screen.getByRole("region", { name: "Your day" })).getByText("8 h")).toBeTruthy();

    await userEvent.click(screen.getByRole("button", { name: "Start time, 9:00 am" }));
    const sheet = screen.getByRole("dialog", { name: "Start time" });
    expect(within(sheet).getByRole("button", { name: "9:00 am", pressed: true })).toBeTruthy();
    expect(within(sheet).getByRole("group", { name: "Morning" })).toBeTruthy();
    await userEvent.click(within(sheet).getByRole("button", { name: "11:00 am" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    // The end time stays where it was.
    expect(screen.getByRole("button", { name: "End time, 5:00 pm" })).toBeTruthy();

    await userEvent.click(screen.getByRole("button", { name: "End time, 5:00 pm" }));
    const endSheet = screen.getByRole("dialog", { name: "End time" });
    // Never less than 2 hours after the start.
    const times = within(endSheet).getAllByRole("button").map((b) => b.textContent).filter((t) => /\d/.test(t ?? ""));
    expect(times[0]).toBe("1:00 pm");
    await userEvent.click(within(endSheet).getByRole("button", { name: "9:00 pm" }));
    expect(JSON.parse(localStorage.getItem("dp.input") ?? "{}")).toMatchObject({ start: 11 * 60, hours: 10 });
    expect(screen.getByRole("button", { name: "End time, 9:00 pm" })).toBeTruthy();

    // Escape closes the sheet without changing anything.
    await userEvent.click(screen.getByRole("button", { name: "Start time, 11:00 am" }));
    await userEvent.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).toBeNull();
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
