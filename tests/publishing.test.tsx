// @vitest-environment jsdom
// Opening screen, the bottom bar on every screen after Welcome, Profile's trips,
// the legal pages and "Something went wrong".
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import App from "../src/App";
import { buildPlan } from "../src/lib/planner";
import { findSampleCity } from "../src/data/sample";
import { GUEST_TRIPS_KEY, LAST_TRIPS_KEY, guestOwner } from "../src/lib/guest";
import { LEGAL, PLACEHOLDERS, legalHtml } from "../src/legal/content";
import type { Plan } from "../src/lib/types";

const makePlan = (place: "Goa" | "Jaipur"): Plan => {
  const c = findSampleCity(place)!;
  return buildPlan({ place, days: 1, hours: 6, moods: ["sights"] }, { pool: c.pool, center: { lat: c.center[0], lng: c.center[1] }, placeLabel: place, origin: "sample" });
};
const nav = () => screen.queryByRole("navigation", { name: "Main" });
const navItems = () => [...nav()!.querySelectorAll("button")].map((b) => b.textContent);
const current = () => nav()!.querySelector('[aria-current="page"]')?.textContent;
const asGuest = (name = "Shreya") => localStorage.setItem("dp.guest", JSON.stringify({ name }));

beforeEach(() => {
  localStorage.clear();
  location.hash = "";
  window.scrollTo = () => {};
  Element.prototype.scrollTo ??= function () {};
  window.matchMedia = ((q: string) => ({ matches: true, media: q, addEventListener() {}, removeEventListener() {} })) as never;
  vi.stubGlobal("fetch", vi.fn(() => Promise.reject(new Error("offline"))));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("opening screen", () => {
  it("shows Welcome on the first open, then Home on every later open", async () => {
    const first = render(<App />);
    expect(screen.getByRole("heading", { name: /plan a day that fits/i })).toBeTruthy();
    await userEvent.type(screen.getByLabelText(/your name/i), "Shreya");
    await userEvent.click(screen.getByRole("button", { name: /continue as guest/i }));
    expect(await screen.findByLabelText(/type a place/i)).toBeTruthy();
    first.unmount();

    // Opened again, even from an old #welcome or #setup link: straight to Home.
    for (const hash of ["", "#welcome", "#setup"]) {
      location.hash = hash;
      const again = render(<App />);
      expect(screen.getByRole("heading", { name: /welcome back, shreya/i })).toBeTruthy();
      expect(screen.queryByRole("heading", { name: /plan a day that fits/i })).toBeNull();
      again.unmount();
    }
  });

  it("shows Welcome after sign-out, and on the next open too", async () => {
    asGuest();
    const r = render(<App />);
    await userEvent.click(screen.getByRole("button", { name: "Profile" }));
    await userEvent.click(screen.getByRole("button", { name: /^sign out$/i }));
    expect(screen.getByRole("heading", { name: /plan a day that fits/i })).toBeTruthy();
    r.unmount();
    render(<App />);
    expect(screen.getByRole("heading", { name: /plan a day that fits/i })).toBeTruthy();
  });

  it("a signed-in user can't land back on Welcome", async () => {
    asGuest();
    render(<App />);
    location.hash = "#welcome";
    window.dispatchEvent(new HashChangeEvent("hashchange"));
    expect(await screen.findByRole("heading", { name: /welcome back, shreya/i })).toBeTruthy();
  });
});

describe("bottom bar", () => {
  it("is on every screen after Welcome, always Home, Plan and Profile", async () => {
    asGuest();
    render(<App />);
    expect(navItems()).toEqual(["Home", "Plan", "Profile"]);
    expect(current()).toBe("Home");

    await userEvent.click(screen.getByRole("button", { name: "Plan a new trip" }));
    expect(navItems()).toEqual(["Home", "Plan", "Profile"]); // Setup
    expect(current()).toBe("Plan");

    await userEvent.type(screen.getByLabelText(/type a place/i), "Goa");
    await userEvent.click(screen.getByRole("button", { name: /plan goa/i }));
    expect(navItems()).toEqual(["Home", "Plan", "Profile"]); // Planning…
    expect(await screen.findByRole("heading", { name: /postcard from goa/i }, { timeout: 3000 })).toBeTruthy();
    expect(navItems()).toEqual(["Home", "Plan", "Profile"]); // Plan

    await userEvent.click(screen.getByRole("button", { name: "I'm at a stop" }));
    expect(navItems()).toEqual(["Home", "Plan", "Profile"]); // Check-in
    await userEvent.click(screen.getAllByRole("radio")[0]);
    await userEvent.click(screen.getByRole("button", { name: /see what's nearby/i }));
    expect(navItems()).toEqual(["Home", "Plan", "Profile"]); // Nearby
    expect(current()).toBe("Plan");

    await userEvent.click(screen.getByRole("button", { name: "Profile" }));
    expect(current()).toBe("Profile");
    await userEvent.click(screen.getByRole("button", { name: "Privacy policy" }));
    expect(screen.getByRole("heading", { name: "Privacy policy", level: 1 })).toBeTruthy();
    expect(navItems()).toEqual(["Home", "Plan", "Profile"]);
    await userEvent.click(screen.getByRole("button", { name: "Terms of use" }));
    expect(screen.getByRole("heading", { name: "Terms of use", level: 1 })).toBeTruthy();
    expect(navItems()).toEqual(["Home", "Plan", "Profile"]);
  });

  it("is not on Welcome, and the legal pages opened from Welcome have a way back instead", async () => {
    render(<App />);
    expect(nav()).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Privacy policy" }));
    expect(screen.getByRole("heading", { name: "Privacy policy", level: 1 })).toBeTruthy();
    expect(nav()).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "← Back" }));
    expect(screen.getByRole("heading", { name: /plan a day that fits/i })).toBeTruthy();
  });
});

describe("Profile trips", () => {
  it("lists the last trip and past trips, each with Open and Delete", async () => {
    asGuest();
    const goa = makePlan("Goa");
    const jaipur = makePlan("Jaipur");
    localStorage.setItem(GUEST_TRIPS_KEY, JSON.stringify([goa, jaipur].map((plan) => ({ owner: guestOwner("Shreya"), plan }))));
    localStorage.setItem(LAST_TRIPS_KEY, JSON.stringify({ [guestOwner("Shreya")]: goa }));
    render(<App />);
    await userEvent.click(screen.getByRole("button", { name: "Profile" }));

    const last = screen.getByRole("heading", { name: "Last trip" }).parentElement!;
    const past = screen.getByRole("heading", { name: "Past trips" }).parentElement!;
    expect(within(last).getByText("Goa")).toBeTruthy();
    expect(within(last).queryByText("Jaipur")).toBeNull();
    expect(within(past).getByText("Jaipur")).toBeTruthy();
    expect(within(past).queryByText("Goa")).toBeNull(); // listed once, under Last trip
    for (const [box, name] of [[last, "Goa"], [past, "Jaipur"]] as const) {
      expect(within(box).getByRole("button", { name: `Open ${name}` })).toBeTruthy();
      expect(within(box).getByRole("button", { name: `Delete ${name}` })).toBeTruthy();
    }
    expect(screen.queryByText("No trips yet")).toBeNull();

    // Open a past trip: it becomes the last trip.
    await userEvent.click(screen.getByRole("button", { name: "Open Jaipur" }));
    expect(screen.getByRole("heading", { name: /postcard from jaipur/i })).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: "Profile" }));
    expect(within(screen.getByRole("heading", { name: "Last trip" }).parentElement!).getByText("Jaipur")).toBeTruthy();

    // Delete the last trip: it goes, and the other trip stays under Past trips.
    await userEvent.click(screen.getByRole("button", { name: "Delete Jaipur" }));
    await userEvent.click(within(screen.getByRole("group", { name: /delete your jaipur trip/i })).getByRole("button", { name: "Delete" }));
    expect(screen.queryByRole("heading", { name: "Last trip" })).toBeNull();
    expect(within(screen.getByRole("heading", { name: "Past trips" }).parentElement!).getByText("Goa")).toBeTruthy();

    await userEvent.click(screen.getByRole("button", { name: "Delete Goa" }));
    await userEvent.click(within(screen.getByRole("group", { name: /delete your goa trip/i })).getByRole("button", { name: "Delete" }));
    expect(screen.getByText("No trips yet")).toBeTruthy();
  });
});

describe("privacy policy and terms", () => {
  it("cover what the app keeps, Google's terms for map content, and name no real person", () => {
    const privacy = JSON.stringify(LEGAL.privacy);
    for (const words of ["localStorage", "Firestore", "Google Maps Platform", "24 hours", "location", "delete"]) {
      expect(privacy.toLowerCase()).toContain(words.toLowerCase().replace("localstorage", "browser's storage"));
    }
    expect(JSON.stringify(LEGAL.terms)).toContain("https://maps.google.com/help/terms_maps/");
    expect(JSON.stringify(LEGAL)).not.toMatch(/@|shreya|punwatkar/i);
    // Placeholders are still there until the owner fills them in (see the publishing checklist).
    for (const p of PLACEHOLDERS) expect(privacy + JSON.stringify(LEGAL.terms)).toContain(p);
  });

  it("static pages for hosting are complete HTML with links between them", () => {
    const html = legalHtml(LEGAL.privacy);
    expect(html.startsWith("<!doctype html>")).toBe(true);
    expect(html).toContain("<title>Privacy policy · Day Plan</title>");
    expect(html).toContain('href="terms.html"');
    expect(html).toContain('<a href="https://policies.google.com/privacy"');
    expect(legalHtml(LEGAL.terms)).toContain('href="privacy.html"');
  });
});

describe("something went wrong", () => {
  it("a screen that fails shows a way out instead of a blank page", async () => {
    asGuest();
    const broken = makePlan("Goa"); // a damaged stored trip: a stop lost its rain option
    (broken.days[0].stops[0] as unknown as { fallback: null }).fallback = null;
    localStorage.setItem(LAST_TRIPS_KEY, JSON.stringify({ [guestOwner("Shreya")]: broken }));
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    render(<App />);
    await userEvent.click(screen.getByRole("button", { name: /continue last trip/i }));
    const alert = await screen.findByRole("alert");
    expect(within(alert).getByRole("heading", { name: "Something went wrong" })).toBeTruthy();
    expect(within(alert).getByRole("button", { name: "Try again" })).toBeTruthy();
    expect(navItems()).toEqual(["Home", "Plan", "Profile"]);
    await userEvent.click(within(alert).getByRole("button", { name: "Go to Home" }));
    expect(screen.getByRole("heading", { name: /welcome back, shreya/i })).toBeTruthy();
    spy.mockRestore();
  });
});
