// @vitest-environment jsdom
// A Google account and a guest name on the same device each keep their own trips.
// Firebase is replaced by a stand-in that behaves like Auth plus a per-user Firestore (users/{uid}/plans).
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { buildPlan } from "../src/lib/planner";
import { findSampleCity } from "../src/data/sample";
import { GUEST_TRIPS_KEY, guestOwner } from "../src/lib/guest";
import type { Plan } from "../src/lib/types";

const makePlan = (place: "Goa" | "Jaipur"): Plan => {
  const c = findSampleCity(place)!;
  return buildPlan({ place, days: 1, hours: 6, moods: ["sights"] }, { pool: c.pool, center: { lat: c.center[0], lng: c.center[1] }, placeLabel: place, origin: "sample" });
};

const fake = vi.hoisted(() => {
  type U = { uid: string; name: string; email: string } | null;
  const state = { user: null as U, listeners: [] as ((u: U) => void)[], db: new Map<string, Map<string, unknown>>() };
  const emit = () => state.listeners.forEach((cb) => cb(state.user));
  return {
    state,
    api: {
      authConfigured: true,
      watchUser: (cb: (u: U) => void) => { state.listeners.push(cb); cb(state.user); return () => { state.listeners = state.listeners.filter((x) => x !== cb); }; },
      signInGoogle: vi.fn(async () => { state.user = { uid: "g-shreya", name: "Shreya P", email: "" }; emit(); return state.user; }),
      redirectError: async () => undefined,
      signOut: vi.fn(async () => { state.user = null; emit(); }),
      // Firestore stand-in: one collection per uid, like users/{uid}/plans.
      savePlan: vi.fn(async (uid: string, plan: { id: string }) => { if (!state.db.has(uid)) state.db.set(uid, new Map()); state.db.get(uid)!.set(plan.id, plan); }),
      listPlans: vi.fn(async (uid: string) => [...(state.db.get(uid)?.values() ?? [])]),
      deletePlan: vi.fn(async (uid: string, id: string) => { state.db.get(uid)?.delete(id); }),
    },
  };
});
vi.mock("../src/lib/firebase", () => fake.api);
const { default: App } = await import("../src/App");

const goa = makePlan("Goa");
const jaipur = makePlan("Jaipur");

beforeEach(() => {
  localStorage.clear();
  location.hash = "";
  window.scrollTo = () => {};
  Element.prototype.scrollTo ??= function () {};
  window.matchMedia = ((q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {} })) as never;
  vi.stubGlobal("fetch", vi.fn(() => Promise.reject(new Error("offline"))));
  fake.state.user = null;
  fake.state.listeners = [];
  fake.state.db = new Map([["g-shreya", new Map([[jaipur.id, jaipur]])]]); // the Google account has Jaipur
  // The guest "Shreya" has Goa, on this device only.
  localStorage.setItem("dp.guest", JSON.stringify({ name: "Shreya" }));
  localStorage.setItem(GUEST_TRIPS_KEY, JSON.stringify([{ owner: guestOwner("Shreya"), plan: goa }]));
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

const profileTrips = async () => {
  await userEvent.click(await screen.findByRole("button", { name: "Profile", exact: true } as never));
  return [...document.querySelectorAll(".trip-list li .name")].map((n) => n.firstChild?.textContent);
};

describe("Google account and guest name keep their own trips", () => {
  it("the guest sees Goa only; after Google sign-in the account sees Jaipur only; back as the guest, Goa only again", async () => {
    render(<App />);
    expect(await profileTrips()).toEqual(["Goa"]);

    // Sign out the guest, keeping their trips on this device.
    await userEvent.click(screen.getByRole("button", { name: /^sign out$/i }));
    const ask = screen.queryByRole("button", { name: "Sign out, keep trips" });
    if (ask) await userEvent.click(ask);
    // With sign-in set up, Google comes first and the guest form second.
    const googleBtn = await screen.findByRole("button", { name: /continue with google/i });
    expect(googleBtn.compareDocumentPosition(screen.getByRole("button", { name: /continue as guest/i })) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    await userEvent.click(googleBtn);
    expect(fake.api.signInGoogle).toHaveBeenCalledTimes(1);

    expect(await profileTrips()).toEqual(["Jaipur"]);
    expect(screen.getByText("Google account")).toBeTruthy();
    expect(fake.api.listPlans).toHaveBeenCalledWith("g-shreya");

    // Opening a trip saves it under the account's uid only, never under the guest.
    await userEvent.click(screen.getByRole("button", { name: "Open Jaipur" }));
    expect(fake.api.savePlan.mock.calls.every(([uid]) => uid === "g-shreya")).toBe(true);
    const guestTrips = JSON.parse(localStorage.getItem(GUEST_TRIPS_KEY) ?? "[]") as { owner: string; plan: Plan }[];
    expect(guestTrips.map((t) => [t.owner, t.plan.placeLabel])).toEqual([[guestOwner("Shreya"), "Goa"]]);

    // Sign out of Google and come back as the guest: Goa only.
    await userEvent.click(await screen.findByRole("button", { name: "Profile", exact: true } as never));
    await userEvent.click(screen.getByRole("button", { name: /^sign out$/i }));
    const ask2 = screen.queryByRole("button", { name: "Sign out, keep trips" });
    if (ask2) await userEvent.click(ask2);
    expect(fake.api.signOut).toHaveBeenCalled();
    await userEvent.type(await screen.findByLabelText(/your name/i), "Shreya");
    await userEvent.click(screen.getByRole("button", { name: /continue as guest/i }));
    expect(await profileTrips()).toEqual(["Goa"]);
    expect([...fake.state.db.get("g-shreya")!.keys()]).toEqual([jaipur.id]); // the account's trips untouched
  });

  it("signing out clears the New trip form, so the next person doesn't see the last place typed", async () => {
    localStorage.setItem("dp.input", JSON.stringify({ place: "himachal", days: 3, hours: 6, hotel: "Hotel Snow", moods: ["sights"] }));
    render(<App />);
    await userEvent.click(await screen.findByRole("button", { name: "Profile", exact: true } as never));
    await userEvent.click(screen.getByRole("button", { name: /^sign out$/i }));
    await userEvent.click(await screen.findByRole("button", { name: "Sign out and delete trips" }));
    const saved = JSON.parse(localStorage.getItem("dp.input") ?? "{}");
    expect(saved).toMatchObject({ place: "", hotel: "", days: 2, moods: ["slow-food"] });
    await userEvent.type(await screen.findByLabelText(/your name/i), "Asha");
    await userEvent.click(screen.getByRole("button", { name: /continue as guest/i }));
    const plan = screen.queryByRole("button", { name: /plan a new trip/i });
    if (plan) await userEvent.click(plan);
    expect((await screen.findByLabelText(/type a place/i) as HTMLInputElement).value).toBe("");
    expect(document.body.textContent).not.toMatch(/himachal|Hotel Snow/i);
  });
});
