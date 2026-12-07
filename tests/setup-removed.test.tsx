// @vitest-environment jsdom
// Removed from Setup: the "From" start city and "Who's going?". Neither shapes a plan any more.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, screen } from "@testing-library/react";
import { cleanInput, generatePlan } from "../src/lib/generate";
import { buildPlan } from "../src/lib/planner";
import { findSampleCity } from "../src/data/sample";
import { guestOwner, LAST_TRIPS_KEY } from "../src/lib/guest";
import App from "../src/App";
import { render } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { openAsGuest } from "./helpers";
import type { TripInput } from "../src/lib/types";

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  location.hash = "#setup";
  window.scrollTo = () => {};
  Element.prototype.scrollTo ??= function () {};
  window.matchMedia ??= ((q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {} })) as never;
  // Maps not connected: /api/health fails, so plans come from the stored samples.
  vi.stubGlobal("fetch", vi.fn(() => Promise.reject(new Error("offline"))));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("Setup without a start city", () => {
  it("has no From field and no Use my city button", async () => {
    await openAsGuest();
    expect(screen.getByLabelText(/type a place/i)).toBeTruthy();
    expect(screen.queryByText(/^from$/i)).toBeNull();
    expect(screen.queryByLabelText(/starting from/i)).toBeNull();
    expect(screen.queryByPlaceholderText(/your city/i)).toBeNull();
    expect(screen.queryByRole("button", { name: /use my city/i })).toBeNull();
    const labels = [...document.querySelectorAll("main .field .eyebrow")].map((e) => e.textContent?.toLowerCase() ?? "");
    expect(labels.some((l) => l.startsWith("type a place"))).toBe(true);
    expect(labels.some((l) => l.includes("from"))).toBe(false);
  });

  it("drops a start city saved by an older version", async () => {
    localStorage.setItem("dp.input", JSON.stringify({ place: "Goa", from: "Mumbai", days: 1, hours: 6, hotel: "", moods: [] }));
    await openAsGuest();
    expect((screen.getByLabelText(/type a place/i) as HTMLInputElement).value).toBe("Goa");
    expect(JSON.parse(localStorage.getItem("dp.input")!)).not.toHaveProperty("from");
  });

  it("plans ignore a start city and have no start leg", async () => {
    const input = { place: "Jaipur", from: "Mumbai", days: 2, hours: 6, moods: ["sights"] } as TripInput;
    const plan = await generatePlan(input);
    expect(plan).not.toHaveProperty("startLeg");
    expect(JSON.stringify(plan)).not.toMatch(/Mumbai/);
  });
});

describe("Setup without Who's going?", () => {
  it("has no Who's going row, no Solo/Couple/Family/Friends and no people count", async () => {
    await openAsGuest();
    expect(screen.queryByRole("group", { name: /who's going/i })).toBeNull();
    for (const n of ["Solo", "Couple", "Family", "Friends", "More people", "Fewer people"]) {
      expect(screen.queryByRole("button", { name: n })).toBeNull();
    }
    expect(screen.queryByText(/people/i)).toBeNull();
    expect(document.querySelector("fieldset")).toBeNull();
  });

  it("drops a Who's going choice saved by an older version", async () => {
    localStorage.setItem("dp.input", JSON.stringify({ place: "Goa", days: 1, hours: 6, hotel: "", moods: [], party: { kind: "family", people: 6 } }));
    await openAsGuest();
    expect(JSON.parse(localStorage.getItem("dp.input")!)).not.toHaveProperty("party");
  });

  it("plans ignore an old party and are the same as without one", () => {
    const raw = { place: "Jaipur", days: 2, hours: 8, moods: ["sights", "slow-food"], party: { kind: "friends", people: 6 } } as unknown as TripInput;
    expect(cleanInput(raw)).not.toHaveProperty("party");
    const c = findSampleCity("Jaipur")!;
    const ctx = { pool: c.pool, center: { lat: c.center[0], lng: c.center[1] }, placeLabel: "Jaipur", origin: "sample" as const };
    const a = buildPlan(cleanInput(raw), ctx);
    const b = buildPlan({ place: "Jaipur", days: 2, hours: 8, moods: ["sights", "slow-food"] }, ctx);
    const shape = (p: typeof a) => p.days.map((d) => d.stops.map((s) => [s.candidateId, s.start, s.minutes]));
    expect(shape(a)).toEqual(shape(b));
    expect(JSON.stringify(a)).not.toMatch(/partyNote|table for|good for groups/i);
  });

  it("an old saved plan with family or group notes shows no such notes on its cards", async () => {
    const c = findSampleCity("Goa")!;
    const p = buildPlan({ place: "Goa", days: 1, hours: 6, moods: ["sights", "slow-food"] }, { pool: c.pool, center: { lat: c.center[0], lng: c.center[1] }, placeLabel: "Goa", origin: "sample" });
    const old = { ...p, input: { ...p.input, party: { kind: "friends", people: 6 } },
      days: p.days.map((d) => ({ ...d, stops: d.stops.map((s) => ({ ...s, partyNote: { label: "Group", text: "ask for a table for 6 before you go.", verify: true } })) })) };
    localStorage.setItem("dp.guest", JSON.stringify({ name: "Test" }));
    localStorage.setItem(LAST_TRIPS_KEY, JSON.stringify({ [guestOwner("Test")]: old }));
    render(<App />);
    await userEvent.click(await screen.findByRole("button", { name: /continue last trip/i }));
    await screen.findByRole("heading", { name: /postcard from goa/i });
    expect(document.querySelector(".ticket")).not.toBeNull();
    expect(document.body.textContent).not.toMatch(/Group:|Family:|table for 6|Friends|6 friends/);
  });
});
