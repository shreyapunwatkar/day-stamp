// @vitest-environment jsdom
// The app with free map data (OpenStreetMap + Wikipedia): moods from what the place has,
// plans marked as free data with the OpenStreetMap credit, photos with author and licence, no Google calls.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import App from "../src/App";
import { generatePlan } from "../src/lib/generate";
import { moodsForPlan } from "../src/lib/moods";
import { LAST_TRIPS_KEY, guestOwner } from "../src/lib/guest";
import { openAsGuest } from "./helpers";
import type { Candidate } from "../src/lib/types";

const calls: string[] = [];
const cand = (id: string, name: string, type: Candidate["type"], lat: number, lng: number, extra: Partial<Candidate> = {}): Candidate => ({
  id, name, type, moods: ["sights"], area: "Pune", lat, lng, minutes: 60, shortMinutes: 30, shortTip: "See the highlights only",
  indoor: false, slot: "any", why: "A place in Pune.", facts: [{ kind: "hours", label: "Opening hours", status: "verify" }], origin: "open", ...extra,
});
const PUNE = [
  cand("wiki:1", "Shaniwar Wada", "sight", 18.5195, 73.8553, {
    moods: ["heritage", "sights"], why: "Historical fortification in the city of Pune, India.",
    photo: { name: "commons:Shaniwar_Wada.jpg", source: "commons", credit: "Asha R", license: "CC BY-SA 4.0", creditUri: "https://commons.wikimedia.org/wiki/File:Shaniwar_Wada.jpg" },
  }),
  cand("wiki:2", "Dagadusheth Halwai Ganapati Temple", "sight", 18.5164, 73.8561),
  cand("wiki:3", "Raja Dinkar Kelkar Museum", "sight", 18.5106, 73.8571, { moods: ["heritage", "sights"], indoor: true }),
  cand("wiki:4", "Mahatma Phule Mandai", "walk", 18.5134, 73.8557, { moods: ["shopping"] }),
  cand("osm:node/1", "Vohuman Cafe", "food", 18.5313, 73.8746, {
    moods: ["slow-food"], meal: "snack", indoor: true,
    facts: [{ kind: "hours", label: "Opening hours", value: "Mo-Su 06:00-18:30", status: "checked", source: "OpenStreetMap", checkedOn: "2026-12-08" }],
  }),
  cand("osm:node/2", "Shabree Restaurant", "food", 18.5167, 73.8412, { moods: ["slow-food"], meal: "lunch", indoor: true }),
  cand("osm:node/3", "Vaishali", "food", 18.5208, 73.8411, { moods: ["slow-food"], meal: "lunch", indoor: true }),
];

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  calls.length = 0;
  location.hash = "";
  window.scrollTo = () => {};
  Element.prototype.scrollTo ??= function () {};
  window.matchMedia = ((q: string) => ({ matches: true, media: q, addEventListener() {}, removeEventListener() {} })) as never;
  vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL) => {
    const url = String(input);
    calls.push(url);
    if (url.startsWith("/api/health")) return Response.json({ maps: true, source: "free" });
    if (url.startsWith("/api/features")) {
      const place = new URL(url, "http://x").searchParams.get("place")?.toLowerCase();
      if (place === "pune") return Response.json({ label: "Pune", moods: ["slow-food", "sights", "shopping", "heritage", "hills", "nightlife"] });
      return Response.json({ label: place, moods: ["slow-food", "sights", "shopping", "beach"] });
    }
    if (url.startsWith("/api/candidates")) {
      return Response.json({
        label: "Pune", center: { lat: 18.5214, lng: 73.8545 }, candidates: PUNE, source: "free",
        photo: { name: "commons:Pune_skyline.jpg", source: "commons", credit: "Ravi K", license: "CC BY 2.0" },
      });
    }
    return new Response("{}", { status: 404 });
  }));
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

const chips = () => within(screen.getByRole("group", { name: "Trip moods" })).getAllByRole("button").map((b) => b.textContent);

describe("free map data in the app", () => {
  it("Setup checks what Pune has and offers its moods; no 'no place data' note", async () => {
    await openAsGuest();
    await userEvent.type(screen.getByLabelText(/type a place/i), "Pune");
    expect(await screen.findByText(/checking what pune has/i)).toBeTruthy();
    await screen.findByRole("button", { name: "Forts and heritage" }, { timeout: 3000 });
    expect(chips()).toEqual(["Slow and food", "Sights", "Shopping", "Forts and heritage", "Hills and views", "Nightlife"]);
    expect(screen.queryByText(/no place data/i)).toBeNull();
    expect(screen.queryByText(/checking what/i)).toBeNull();
  });

  it("a plan from free data is marked open, keeps the place's moods, says where data comes from, and asks no route service", async () => {
    const p = await generatePlan({ place: "Pune", days: 1, hours: 8, moods: ["heritage", "beach", "slow-food"] });
    expect(p.origin).toBe("open");
    expect(p.input.moods).toEqual(["heritage", "slow-food"]); // Pune has no beaches
    expect(moodsForPlan(p)).toContain("hills");
    expect(p.notices).toEqual([]); // no box: the credit line under the plan says where the data comes from
    expect(p.days[0].stops.map((s) => s.name)).toContain("Shaniwar Wada");
    expect(calls.some((u) => u.startsWith("/api/legs"))).toBe(false);
    expect(calls.every((u) => u.startsWith("/api/"))).toBe(true); // the browser only talks to our server
  });

  it("the Plan screen shows the OpenStreetMap credit and photo author and licence", async () => {
    const plan = await generatePlan({ place: "Pune", days: 1, hours: 8, moods: ["heritage", "sights", "slow-food"] });
    localStorage.setItem("dp.guest", JSON.stringify({ name: "Shreya" }));
    localStorage.setItem(LAST_TRIPS_KEY, JSON.stringify({ [guestOwner("Shreya")]: plan }));
    render(<App />);
    await userEvent.click(await screen.findByRole("button", { name: "Plan" }));
    await screen.findByRole("heading", { name: /postcard from pune/i });
    const credit = screen.getByRole("link", { name: "OpenStreetMap contributors" });
    expect(credit.getAttribute("href")).toBe("https://www.openstreetmap.org/copyright");
    expect(document.body.textContent).toMatch(/Photo: Ravi K, CC BY 2\.0 · Wikimedia Commons/);
    expect(document.body.textContent).not.toMatch(/Photo: Google/);
  });
});
