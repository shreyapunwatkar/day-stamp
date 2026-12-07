// @vitest-environment jsdom
// Moods by feature: each mood is offered only where the place has that feature.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { BASIC_MOODS, moodsFor } from "../src/lib/moods";
import { generatePlan } from "../src/lib/generate";
import { MOODS, moodLabel, normalizeMoods } from "../src/lib/types";
import { openAsGuest } from "./helpers";

beforeEach(() => {
  localStorage.clear();
  location.hash = "";
  window.scrollTo = () => {};
  Element.prototype.scrollTo ??= function () {};
  window.matchMedia = ((q: string) => ({ matches: true, media: q, addEventListener() {}, removeEventListener() {} })) as never;
  // Maps not connected: /api/health fails, so only Goa and Jaipur have data.
  vi.stubGlobal("fetch", vi.fn(() => Promise.reject(new Error("offline"))));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const label = (ids: readonly string[]) => ids.map((id) => MOODS.find((m) => m.id === id)!.label);
const chips = () => within(screen.getByRole("group", { name: "Trip moods" })).getAllByRole("button").map((b) => b.textContent);
const typePlace = async (place: string) => {
  await userEvent.type(screen.getByLabelText(/type a place/i), place);
  await new Promise((r) => setTimeout(r, 30)); // let the Maps check settle
};

describe("Jaipur rule", () => {
  it("Jaipur has no Beach, and has Forts and heritage, with or without Maps", () => {
    for (const live of [false, true]) {
      const m = moodsFor("Jaipur", { live });
      expect(m).not.toContain("beach");
      expect(m).toContain("heritage");
      expect(label(m)).toEqual(["Slow and food", "Sights", "Shopping", "Forts and heritage", "Nightlife"]);
    }
  });

  it("Setup for Jaipur shows Forts and heritage and no Beach chip", async () => {
    await openAsGuest();
    await typePlace("Jaipur");
    expect(chips()).toEqual(["Slow and food", "Sights", "Shopping", "Forts and heritage", "Nightlife"]);
    expect(screen.queryByRole("button", { name: "Beach" })).toBeNull();
  });

  it("a Beach choice carried over from another place is dropped from a Jaipur plan", async () => {
    const p = await generatePlan({ place: "Jaipur", days: 1, hours: 8, moods: ["beach", "heritage"] });
    expect(p.input.moods).toEqual(["heritage"]);
  });
});

describe("Goa", () => {
  it("Goa has Beach and Nightlife, and no forts or hills", async () => {
    expect(label(moodsFor("Goa", { live: false }))).toEqual(["Slow and food", "Sights", "Shopping", "Beach", "Nightlife"]);
    await openAsGuest();
    await typePlace("Goa");
    expect(chips()).toEqual(["Slow and food", "Sights", "Shopping", "Beach", "Nightlife"]);
  });
});

describe("no-data rule", () => {
  it("a place with no data offers only Slow and food, Sights and Shopping", () => {
    for (const place of ["Xyzville", "Bengaluru", "Gokarna", "Munnar", "Udaipur"]) {
      expect(label(moodsFor(place, { live: false }))).toEqual(["Slow and food", "Sights", "Shopping"]);
    }
    expect(BASIC_MOODS).toEqual(["slow-food", "sights", "shopping"]);
  });

  it("Setup for an unknown city shows exactly those three moods and says why", async () => {
    await openAsGuest();
    await typePlace("Xyzville");
    expect(chips()).toEqual(["Slow and food", "Sights", "Shopping"]);
    expect(screen.getByText(/no place data for xyzville yet, so only these moods/i)).toBeTruthy();
    expect(screen.queryByText(/closest place type/i)).toBeNull();
  });

  it("a no-data plan keeps only the basic moods", async () => {
    const p = await generatePlan({ place: "Gokarna", days: 1, hours: 8, moods: ["beach", "nightlife", "sights"] });
    expect(p.origin).toBe("general");
    expect(p.input.moods).toEqual(["sights"]);
  });
});

describe("with Maps data", () => {
  it("each mood shows only where the place has the feature", () => {
    const has = (place: string) => moodsFor(place, { live: true });
    expect(has("Gokarna")).toContain("beach");
    expect(has("Udaipur")).toContain("heritage");
    expect(has("Munnar")).toContain("hills");
    expect(has("Bengaluru")).toContain("nightlife");
    expect(has("Udaipur")).not.toContain("beach");
    expect(has("Munnar")).not.toContain("nightlife");
    expect(has("Bengaluru")).not.toContain("beach");
    for (const place of ["Gokarna", "Udaipur", "Munnar", "Bengaluru", "Xyzville"]) {
      expect(has(place).slice(0, 3)).toEqual(BASIC_MOODS); // Slow and food, Sights, Shopping everywhere
    }
  });
});

describe("older saved moods", () => {
  it("Culture becomes Forts and heritage", () => {
    expect(normalizeMoods(["culture", "sights", "culture"])).toEqual(["heritage", "sights"]);
    expect(moodLabel("culture")).toBe("Forts and heritage");
  });
});
