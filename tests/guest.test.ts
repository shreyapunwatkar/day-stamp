import { describe, expect, it } from "vitest";
import {
  GUEST_KEY, GUEST_PLANS_KEY, cleanName, clearGuest, greeting, listGuestPlans, loadGuest, nameError, saveGuest, saveGuestPlan,
  type KeyValueStore,
} from "../src/lib/guest";
import { buildPlan } from "../src/lib/planner";
import { findSampleCity } from "../src/data/sample";

const memory = (): KeyValueStore & { data: Map<string, string> } => {
  const data = new Map<string, string>();
  return { data, getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v), removeItem: (k) => void data.delete(k) };
};
const plan = (place = "Goa") => {
  const c = findSampleCity(place)!;
  return buildPlan({ place, days: 1, hours: 6, moods: ["sights"] }, { pool: c.pool, center: { lat: c.center[0], lng: c.center[1] }, placeLabel: c.label, origin: "sample" });
};

describe("guest name", () => {
  it("greets with the first name", () => {
    expect(greeting("Shreya")).toBe("Hi Shreya");
    expect(greeting("  Shreya   Punwatkar ")).toBe("Hi Shreya");
  });
  it("accepts a plain name and rejects empty, long, email-like or markup input", () => {
    expect(nameError("Shreya")).toBeUndefined();
    expect(nameError("Anne-Marie O'Neil")).toBeUndefined();
    expect(nameError("   ")).toMatch(/Type your name/);
    expect(nameError("x".repeat(41))).toMatch(/40 characters/);
    expect(nameError("me@example.com")).toMatch(/no email/);
    expect(nameError("<b>hi</b>")).toBeDefined();
  });
  it("cleans hidden characters and extra spaces", () => {
    expect(cleanName(" Shre​ya\n  P ")).toBe("Shreya P");
  });
});

describe("guest storage (this device only)", () => {
  it("saves only the name, and loads it back", () => {
    const s = memory();
    saveGuest(s, "  Shreya ");
    expect([...s.data.keys()]).toEqual([GUEST_KEY]);
    expect(JSON.parse(s.data.get(GUEST_KEY)!)).toEqual({ name: "Shreya" }); // no email, no password, nothing else
    expect(loadGuest(s)).toEqual({ name: "Shreya" });
  });
  it("refuses a bad name and stores nothing", () => {
    const s = memory();
    expect(() => saveGuest(s, "")).toThrow(/Type your name/);
    expect(s.data.size).toBe(0);
  });
  it("ignores broken or tampered storage", () => {
    const s = memory();
    s.setItem(GUEST_KEY, "{not json");
    expect(loadGuest(s)).toBeNull();
    s.setItem(GUEST_KEY, JSON.stringify({ name: "x@y.z" }));
    expect(loadGuest(s)).toBeNull();
    const throwing: KeyValueStore = { getItem: () => { throw new Error("blocked"); }, setItem: () => {}, removeItem: () => {} };
    expect(loadGuest(throwing)).toBeNull();
    expect(listGuestPlans(throwing)).toEqual([]);
  });
  it("saves plans on the device, newest first, without duplicates", () => {
    const s = memory();
    const a = plan("Goa"), b = plan("Jaipur");
    saveGuestPlan(s, a);
    saveGuestPlan(s, b);
    saveGuestPlan(s, a);
    expect(listGuestPlans(s).map((p) => p.placeLabel)).toEqual(["Goa", "Jaipur"]);
  });
  it("forgetting the name keeps device plans unless asked", () => {
    const s = memory();
    saveGuest(s, "Shreya");
    saveGuestPlan(s, plan());
    clearGuest(s);
    expect(loadGuest(s)).toBeNull();
    expect(listGuestPlans(s)).toHaveLength(1);
    clearGuest(s, true);
    expect(s.data.has(GUEST_PLANS_KEY)).toBe(false);
  });
});
