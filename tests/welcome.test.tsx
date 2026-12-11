// @vitest-environment jsdom
// First visit → Welcome → Setup. Returning user → Home (last trip, past trips) → Profile (open, delete, sign out).
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import App from "../src/App";
import { openLastTrip } from "./helpers";
import { GUEST_KEY, GUEST_TRIPS_KEY, LAST_TRIPS_KEY, guestOwner } from "../src/lib/guest";
import { buildPlan } from "../src/lib/planner";
import { findSampleCity } from "../src/data/sample";
import type { Plan } from "../src/lib/types";

const makePlan = (place: "Goa" | "Jaipur", days = 1): Plan => {
  const c = findSampleCity(place)!;
  return buildPlan(
    { place, days, hours: 6, moods: ["sights"] },
    { pool: c.pool, center: { lat: c.center[0], lng: c.center[1] }, placeLabel: place, origin: "sample" },
  );
};
const setGuest = (name = "Shreya") => localStorage.setItem(GUEST_KEY, JSON.stringify({ name }));
const store = (k: string, v: unknown) => localStorage.setItem(k, JSON.stringify(v));
const read = (k: string) => JSON.parse(localStorage.getItem(k) ?? "null");
/** Trips saved on this device under a guest name. */
const tripsFor = (name: string, plans: Plan[]) =>
  store(GUEST_TRIPS_KEY, [...(read(GUEST_TRIPS_KEY) ?? []), ...plans.map((plan) => ({ owner: guestOwner(name), plan }))]);
const savedFor = (name: string): Plan[] =>
  (read(GUEST_TRIPS_KEY) ?? []).filter((t: { owner: string }) => t.owner === guestOwner(name)).map((t: { plan: Plan }) => t.plan);
/** The last open trip of a guest name on this device. */
const lastFor = (name: string, plan: Plan) => store(LAST_TRIPS_KEY, { ...(read(LAST_TRIPS_KEY) ?? {}), [guestOwner(name)]: plan });
const lastOf = (name: string): Plan | undefined => (read(LAST_TRIPS_KEY) ?? {})[guestOwner(name)];

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  location.hash = "";
  window.scrollTo = () => {};
  Element.prototype.scrollTo ??= function () {}; // jsdom has no element scrolling
  window.matchMedia ??= ((q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {} })) as never;
});
afterEach(cleanup);

describe("first visit", () => {
  it("opens on Welcome whatever the link, with a name-only guest form and no Google button until sign-in is set up", () => {
    for (const hash of ["", "#home", "#setup", "#plan", "#profile", "#signin"]) {
      location.hash = hash;
      render(<App />);
      expect(screen.getByRole("heading", { name: /plan a day/i })).toBeTruthy();
      // Firebase isn't configured in tests: no Google button, no "isn't connected" box, no "or".
      expect(screen.queryByRole("button", { name: /continue with google/i })).toBeNull();
      expect(screen.queryByText(/sign-in isn't connected/i)).toBeNull();
      expect(screen.queryByText(/^or$/)).toBeNull();
      expect(screen.getByRole("button", { name: /start planning/i })).toBeTruthy();
      expect([...document.querySelectorAll("main input")].map((i) => (i as HTMLInputElement).type)).toEqual(["text"]);
      expect(document.querySelector('input[type="email"], input[type="password"], input[type="tel"]')).toBeNull();
      cleanup();
    }
  });

  it("an empty name shows an error and saves nothing", async () => {
    render(<App />);
    await userEvent.click(screen.getByRole("button", { name: /start planning/i }));
    expect(screen.getByRole("alert").textContent).toMatch(/type your name/i);
    expect(localStorage.getItem(GUEST_KEY)).toBeNull();
  });

  it("a guest name goes straight to Setup, which has no header buttons, only the bottom bar", async () => {
    render(<App />);
    await userEvent.type(screen.getByLabelText(/your name/i), "Shreya Punwatkar");
    await userEvent.click(screen.getByRole("button", { name: /start planning/i }));
    expect(read(GUEST_KEY)).toEqual({ name: "Shreya Punwatkar" });
    expect(await screen.findByLabelText(/type a place/i)).toBeTruthy();
    expect(document.querySelector("header")).toBeNull();
    const nav = screen.getByRole("navigation", { name: "Main" });
    expect([...nav.querySelectorAll("button")].map((b) => b.textContent)).toEqual(["Home", "Plan", "Profile"]);
    expect(screen.queryByRole("button", { name: /sign in|theme/i })).toBeNull();
    expect(document.querySelector(".stamp-set .pile-stamp")).not.toBeNull();
    expect(document.querySelectorAll(".stamp-set img")).toHaveLength(2); // one postcard and one stamp beside the heading, whatever is typed
  });
});

describe("returning user: home", () => {
  it("a saved guest name opens Home, not Welcome or the last plan", () => {
    setGuest();
    lastFor("Shreya", makePlan("Goa"));
    location.hash = "#plan";
    render(<App />);
    expect(screen.getByRole("heading", { name: /welcome back, shreya/i })).toBeTruthy();
    expect(screen.queryByRole("button", { name: /start planning/i })).toBeNull();
    expect(document.querySelector(".ticket")).toBeNull();
    expect(location.hash).toBe(""); // Home lives at the plain address
  });

  it("Home shows only Plan a new trip; the last trip and past trips are in Profile", async () => {
    setGuest();
    lastFor("Shreya", makePlan("Goa"));
    tripsFor("Shreya", [makePlan("Jaipur", 2)]);
    render(<App />);
    expect(screen.getByRole("button", { name: "Plan a new trip" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: /continue last trip/i })).toBeNull();
    expect(screen.queryByRole("heading", { name: /past trips|last trip/i })).toBeNull();
    expect(screen.queryByRole("listitem")).toBeNull();
    expect(screen.queryByText(/Goa|Jaipur/)).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Open Profile" }));
    expect(within(screen.getByRole("heading", { name: "Last trip" }).parentElement!).getByText("Goa")).toBeTruthy();
    expect(within(screen.getByRole("heading", { name: "Past trips" }).parentElement!).getByText("Jaipur")).toBeTruthy();
  });

  it("opens the last trip from Profile", async () => {
    setGuest();
    lastFor("Shreya", makePlan("Goa"));
    render(<App />);
    await openLastTrip();
    expect(await screen.findByRole("heading", { name: /postcard from goa/i })).toBeTruthy();
  });

  it("Profile lists past trips, newest first, and opens one", async () => {
    setGuest();
    tripsFor("Shreya", [makePlan("Jaipur", 2), makePlan("Goa")]);
    render(<App />);
    await userEvent.click(screen.getByRole("button", { name: "Profile" }));
    const list = screen.getByRole("heading", { name: /past trips/i }).parentElement!;
    const rows = within(list).getAllByRole("listitem");
    expect(rows.map((r) => r.textContent)).toEqual([expect.stringMatching(/^Jaipur2 days/), expect.stringMatching(/^Goa1 day/)]);
    await userEvent.click(within(rows[0]).getByRole("button", { name: "Open Jaipur" }));
    expect(await screen.findByRole("heading", { name: /postcard from jaipur/i })).toBeTruthy();
  });

  it("with no trips at all, Home has no link to trips and Profile says only: No trips yet", async () => {
    setGuest();
    render(<App />);
    expect(screen.queryByRole("button", { name: "Open Profile" })).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Profile" }));
    expect(screen.getByRole("heading", { name: /past trips/i }).parentElement!.textContent).toMatch(/^Past tripsNo trips yet/);
  });

  it("every planned trip is kept automatically: no Save button, and it shows in Profile", async () => {
    setGuest();
    const p = makePlan("Goa");
    lastFor("Shreya", p);
    render(<App />);
    await openLastTrip();
    await screen.findByRole("heading", { name: /postcard from goa/i });
    expect(screen.queryByRole("button", { name: /save plan|saved/i })).toBeNull();
    expect(savedFor("Shreya").map((x) => x.id)).toEqual([p.id]);
    await userEvent.click(screen.getByRole("button", { name: "Profile" }));
    expect(within(screen.getByRole("heading", { name: "Last trip" }).parentElement!).getByText("Goa")).toBeTruthy();
  });

  it("← New trip clears the current plan but keeps saved trips", async () => {
    setGuest();
    const p = makePlan("Goa");
    lastFor("Shreya", p);
    tripsFor("Shreya", [p]);
    render(<App />);
    await openLastTrip();
    await userEvent.click(await screen.findByRole("button", { name: /new trip/i }));
    expect(await screen.findByLabelText(/type a place/i)).toBeTruthy();
    expect(lastOf("Shreya")).toBeUndefined();
    expect(savedFor("Shreya")).toHaveLength(1);
    cleanup();
    render(<App />);
    await userEvent.click(screen.getByRole("button", { name: "Profile" }));
    expect(screen.queryByRole("heading", { name: "Last trip" })).toBeNull();
    expect(within(screen.getByRole("heading", { name: "Past trips" }).parentElement!).getByText("Goa")).toBeTruthy();
  });
});

describe("profile", () => {
  const openProfile = async () => {
    render(<App />);
    await userEvent.click(screen.getByRole("button", { name: "Profile" }));
    return screen.getByRole("region", { name: /profile/i });
  };

  it("shows the name, past trips with Open and Delete, and Sign out", async () => {
    setGuest();
    tripsFor("Shreya", [makePlan("Goa")]);
    const card = await openProfile();
    expect(within(card).getByRole("heading").textContent).toBe("Shreya");
    expect(card.textContent).toMatch(/guest on this device/i);
    expect(screen.getByRole("combobox", { name: /theme/i })).toBeTruthy();
    expect(screen.getByTestId("delete-note").textContent).toBe("Delete removes a trip from this device only.");
    // No mention of Google when Google sign-in isn't set up.
    expect(screen.queryByTestId("guest-note")).toBeNull();
    expect(document.body.textContent).not.toMatch(/Google/);
    expect(screen.getByRole("button", { name: "Open Goa" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Delete Goa" })).toBeTruthy();
    expect(screen.getByRole("button", { name: /^sign out$/i })).toBeTruthy();
  });

  it("Open opens the trip", async () => {
    setGuest();
    tripsFor("Shreya", [makePlan("Jaipur", 2)]);
    await openProfile();
    await userEvent.click(screen.getByRole("button", { name: "Open Jaipur" }));
    expect(await screen.findByRole("heading", { name: /postcard from jaipur/i })).toBeTruthy();
  });

  it("Delete asks once, Keep cancels, Delete removes only that trip (and the last trip if it is the same)", async () => {
    setGuest();
    const goa = makePlan("Goa");
    const jaipur = makePlan("Jaipur");
    tripsFor("Shreya", [goa, jaipur]);
    lastFor("Shreya", goa);
    await openProfile();
    await userEvent.click(screen.getByRole("button", { name: "Delete Goa" }));
    const ask = screen.getByRole("group", { name: /delete your goa trip/i });
    await userEvent.click(within(ask).getByRole("button", { name: "Keep" }));
    expect(savedFor("Shreya")).toHaveLength(2);
    await userEvent.click(screen.getByRole("button", { name: "Delete Goa" }));
    await userEvent.click(within(screen.getByRole("group", { name: /delete your goa trip/i })).getByRole("button", { name: "Delete" }));
    expect(savedFor("Shreya").map((p: Plan) => p.id)).toEqual([jaipur.id]);
    expect(lastOf("Shreya")).toBeUndefined();
    expect(screen.queryByRole("button", { name: "Open Goa" })).toBeNull();
  });

  it("Sign out with no trips clears the name and returns to Welcome without asking", async () => {
    setGuest();
    await openProfile();
    await userEvent.click(screen.getByRole("button", { name: /^sign out$/i }));
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(localStorage.getItem(GUEST_KEY)).toBeNull();
    expect(await screen.findByRole("button", { name: /start planning/i })).toBeTruthy();
  });

  it("Sign out asks before deleting trips: Cancel does nothing, Keep keeps them", async () => {
    setGuest();
    const p = makePlan("Goa");
    tripsFor("Shreya", [p]);
    lastFor("Shreya", makePlan("Jaipur"));
    await openProfile();
    await userEvent.click(screen.getByRole("button", { name: /^sign out$/i }));
    const dialog = screen.getByRole("alertdialog", { name: /sign out/i });
    expect(dialog.textContent).toMatch(/2 trips are saved on this device/);
    await userEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
    expect(localStorage.getItem(GUEST_KEY)).not.toBeNull();

    await userEvent.click(screen.getByRole("button", { name: /^sign out$/i }));
    await userEvent.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: /keep trips/i }));
    expect(localStorage.getItem(GUEST_KEY)).toBeNull();
    expect(savedFor("Shreya").map((x) => x.placeLabel).sort()).toEqual(["Goa", "Jaipur"]); // the last trip is listed too
    expect(lastOf("Shreya")).toBeTruthy();
    expect(await screen.findByRole("button", { name: /start planning/i })).toBeTruthy();
  });

  it("Sign out and delete trips removes the name, saved trips and the last trip", async () => {
    setGuest();
    tripsFor("Shreya", [makePlan("Goa")]);
    lastFor("Shreya", makePlan("Jaipur"));
    await openProfile();
    await userEvent.click(screen.getByRole("button", { name: /^sign out$/i }));
    await userEvent.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: /delete trips/i }));
    expect(localStorage.getItem(GUEST_KEY)).toBeNull();
    expect(savedFor("Shreya")).toEqual([]);
    expect(lastOf("Shreya")).toBeUndefined();
    // Next visit is a first visit again.
    cleanup();
    render(<App />);
    expect(screen.getByRole("button", { name: /start planning/i })).toBeTruthy();
  });

  it("the same name gets their kept trips back; a different name sees none of them", async () => {
    tripsFor("Shreya", [makePlan("Goa")]);
    lastFor("Shreya", makePlan("Jaipur"));
    render(<App />);
    await userEvent.type(screen.getByLabelText(/your name/i), "Asha");
    await userEvent.click(screen.getByRole("button", { name: /start planning/i }));
    // Asha has no trips: straight to Setup, and Home shows nothing of Shreya's.
    expect(await screen.findByLabelText(/type a place/i)).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: "Home" }));
    expect(screen.getByRole("heading", { name: /welcome back, asha/i })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Open Profile" })).toBeNull();
    expect(screen.queryByText(/Goa|Jaipur/)).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Profile" }));
    expect(screen.getByText("No trips yet")).toBeTruthy();
    expect(screen.queryByText(/Goa|Jaipur/)).toBeNull();
    // Sign Asha out (no trips, so no question) and come back as Shreya, in other letter case.
    await userEvent.click(screen.getByRole("button", { name: /^sign out$/i }));
    await userEvent.type(await screen.findByLabelText(/your name/i), "shreya");
    await userEvent.click(screen.getByRole("button", { name: /start planning/i }));
    expect(await screen.findByRole("heading", { name: /welcome back, shreya/i })).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: "Profile" }));
    expect(within(screen.getByRole("heading", { name: "Last trip" }).parentElement!).getByText("Jaipur")).toBeTruthy();
    expect(screen.getAllByRole("listitem").map((li) => li.textContent?.split(/\d/)[0])).toEqual(["Jaipur", "Goa"]);
  });

  it("a trip Asha opens is kept as hers only, and Shreya's trips are untouched", async () => {
    tripsFor("Shreya", [makePlan("Goa")]);
    setGuest("Asha");
    const p = makePlan("Jaipur");
    lastFor("Asha", p);
    render(<App />);
    await openLastTrip();
    await screen.findByRole("heading", { name: /postcard from jaipur/i });
    expect(savedFor("Asha").map((x) => x.id)).toEqual([p.id]);
    expect(savedFor("Shreya").map((x) => x.placeLabel)).toEqual(["Goa"]);
  });

  it("signing out and deleting trips removes only that name's trips", async () => {
    tripsFor("Asha", [makePlan("Jaipur")]);
    lastFor("Asha", makePlan("Goa"));
    setGuest("Shreya");
    tripsFor("Shreya", [makePlan("Goa")]);
    render(<App />);
    await userEvent.click(screen.getByRole("button", { name: "Profile" }));
    await userEvent.click(screen.getByRole("button", { name: /^sign out$/i }));
    expect(screen.getByRole("alertdialog").textContent).toMatch(/1 trip is saved on this device/);
    await userEvent.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: /delete trips/i }));
    expect(savedFor("Shreya")).toEqual([]);
    expect(savedFor("Asha")).toHaveLength(1);
    expect(lastOf("Asha")).toBeTruthy();
  });

  it("guest Profile says Delete is for this device only", async () => {
    setGuest();
    tripsFor("Shreya", [makePlan("Goa")]);
    render(<App />);
    await userEvent.click(screen.getByRole("button", { name: "Profile" }));
    expect(screen.getByTestId("delete-note").textContent).toMatch(/^Delete removes a trip from this device only\.$/);
    await userEvent.click(screen.getByRole("button", { name: "Delete Goa" }));
    expect(screen.getByRole("group", { name: /delete your goa trip/i }).textContent).toMatch(/from this device\?/);
  });
});
