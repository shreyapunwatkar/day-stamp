import { describe, expect, it } from "vitest";
import {
  GUEST_KEY, GUEST_TRIPS_KEY, LAST_TRIPS_KEY, LEGACY_GUEST_PLANS_KEY, LEGACY_LAST_PLAN_KEY, UNCLAIMED, cleanName, clearGuest,
  deleteGuestPlan, deleteTripsFor, greeting, guestOwner, listGuestPlans, loadGuest, loadLastTrips, migrateLegacyTrips, nameError,
  saveGuest, saveGuestPlan,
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
    expect(listGuestPlans(throwing, guestOwner("A"))).toEqual([]);
  });
  const SHREYA = guestOwner("Shreya");
  const ASHA = guestOwner("Asha");

  it("matches a name regardless of case and extra spaces, but not a different name", () => {
    expect(guestOwner("  shreya ")).toBe(SHREYA);
    expect(guestOwner("SHREYA")).toBe(SHREYA);
    expect(guestOwner("Shreya P")).not.toBe(SHREYA);
  });

  it("saves plans per name, newest first, without duplicates", () => {
    const s = memory();
    const a = plan("Goa"), b = plan("Jaipur"), c = plan("Goa");
    saveGuestPlan(s, SHREYA, a);
    saveGuestPlan(s, SHREYA, b);
    saveGuestPlan(s, SHREYA, a);
    saveGuestPlan(s, ASHA, c);
    expect(listGuestPlans(s, SHREYA).map((p) => p.id)).toEqual([a.id, b.id]);
    expect(listGuestPlans(s, ASHA).map((p) => p.id)).toEqual([c.id]);
    expect(listGuestPlans(s, guestOwner("Ravi"))).toEqual([]);
  });

  it("deleting touches only that name's trip", () => {
    const s = memory();
    const a = plan("Goa"), b = plan("Goa");
    saveGuestPlan(s, SHREYA, a);
    saveGuestPlan(s, ASHA, b);
    deleteGuestPlan(s, SHREYA, b.id); // Asha's trip id, but asked as Shreya: nothing happens
    expect(listGuestPlans(s, ASHA)).toHaveLength(1);
    deleteGuestPlan(s, SHREYA, a.id);
    expect(listGuestPlans(s, SHREYA)).toEqual([]);
    expect(listGuestPlans(s, ASHA)).toHaveLength(1);
  });

  it("forgetting the name keeps trips; deleteTripsFor removes only that name's trips and last trip", () => {
    const s = memory();
    saveGuest(s, "Shreya");
    saveGuestPlan(s, SHREYA, plan());
    saveGuestPlan(s, ASHA, plan());
    s.setItem(LAST_TRIPS_KEY, JSON.stringify({ [SHREYA]: plan(), [ASHA]: plan() }));
    clearGuest(s);
    expect(loadGuest(s)).toBeNull();
    expect(listGuestPlans(s, SHREYA)).toHaveLength(1);
    deleteTripsFor(s, SHREYA);
    expect(listGuestPlans(s, SHREYA)).toEqual([]);
    expect(Object.keys(loadLastTrips(s))).toEqual([ASHA]);
    expect(listGuestPlans(s, ASHA)).toHaveLength(1);
  });

  it("moves trips saved before names were tracked to the name saved on the device", () => {
    const s = memory();
    const a = plan("Goa"), last = plan("Jaipur");
    s.setItem(LEGACY_GUEST_PLANS_KEY, JSON.stringify([a]));
    s.setItem(LEGACY_LAST_PLAN_KEY, JSON.stringify(last));
    migrateLegacyTrips(s, SHREYA);
    expect(listGuestPlans(s, SHREYA).map((p) => p.id)).toEqual([a.id]);
    expect(loadLastTrips(s)[SHREYA].id).toBe(last.id);
    expect(s.data.has(LEGACY_GUEST_PLANS_KEY) || s.data.has(LEGACY_LAST_PLAN_KEY)).toBe(false);
  });

  it("with no name saved, older trips are kept but shown to nobody", () => {
    const s = memory();
    s.setItem(LEGACY_GUEST_PLANS_KEY, JSON.stringify([plan()]));
    migrateLegacyTrips(s, undefined);
    expect(JSON.parse(s.getItem(GUEST_TRIPS_KEY)!)[0].owner).toBe(UNCLAIMED);
    expect(listGuestPlans(s, guestOwner("Anyone"))).toEqual([]);
  });
});
