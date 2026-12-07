// @vitest-environment jsdom
// First visit → Welcome → Setup. Returning user → Home (last trip, past trips) → Profile (open, delete, sign out).
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import App from "../src/App";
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
  it("opens on Welcome whatever the link, with Google first and a name-only guest form", () => {
    for (const hash of ["", "#home", "#setup", "#plan", "#profile", "#signin"]) {
      location.hash = hash;
      render(<App />);
      expect(screen.getByRole("heading", { name: /plan a day/i })).toBeTruthy();
      const google = screen.getByRole("button", { name: /continue with google/i });
      const guest = screen.getByRole("button", { name: /continue as guest/i });
      expect(google.compareDocumentPosition(guest) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
      expect([...document.querySelectorAll("main input")].map((i) => (i as HTMLInputElement).type)).toEqual(["text"]);
      expect(document.querySelector('input[type="email"], input[type="password"], input[type="tel"]')).toBeNull();
      cleanup();
    }
  });

  it("an empty name shows an error and saves nothing", async () => {
    render(<App />);
    await userEvent.click(screen.getByRole("button", { name: /continue as guest/i }));
    expect(screen.getByRole("alert").textContent).toMatch(/type your name/i);
    expect(localStorage.getItem(GUEST_KEY)).toBeNull();
  });

  it("a guest name goes straight to Setup, which has no header buttons, only the bottom bar", async () => {
    render(<App />);
    await userEvent.type(screen.getByLabelText(/your name/i), "Shreya Punwatkar");
    await userEvent.click(screen.getByRole("button", { name: /continue as guest/i }));
    expect(read(GUEST_KEY)).toEqual({ name: "Shreya Punwatkar" });
    expect(await screen.findByLabelText(/type a place/i)).toBeTruthy();
    expect(document.querySelector("header")).toBeNull();
    const nav = screen.getByRole("navigation", { name: "Main" });
    expect([...nav.querySelectorAll("button")].map((b) => b.textContent)).toEqual(["Home", "Plan", "Profile"]);
    expect(screen.queryByRole("button", { name: /sign in|theme/i })).toBeNull();
    expect(document.querySelector(".stamp")).not.toBeNull();
    expect(document.querySelectorAll(".stamp")).toHaveLength(1);
  });
});

describe("returning user: home", () => {
  it("a saved guest name opens Home, not Welcome or the last plan", () => {
    setGuest();
    lastFor("Shreya", makePlan("Goa"));
    location.hash = "#plan";
    render(<App />);
    expect(screen.getByRole("heading", { name: /welcome back, shreya/i })).toBeTruthy();
    expect(screen.queryByRole("button", { name: /continue as guest/i })).toBeNull();
    expect(document.querySelector(".ticket")).toBeNull();
    expect(location.hash).toBe("#home");
  });

  it("shows Continue last trip only when there is one, and opens it", async () => {
    setGuest();
    render(<App />);
    expect(screen.queryByRole("button", { name: /continue last trip/i })).toBeNull();
    cleanup();
    lastFor("Shreya", makePlan("Goa"));
    render(<App />);
    const card = screen.getByRole("button", { name: /continue last trip/i });
    expect(card.textContent).toMatch(/Goa.*1 day · 6 h a day/);
    await userEvent.click(card);
    expect(await screen.findByRole("heading", { name: /postcard from goa/i })).toBeTruthy();
  });

  it("lists past trips and opens one", async () => {
    setGuest();
    const goa = makePlan("Goa");
    const jaipur = makePlan("Jaipur", 2);
    tripsFor("Shreya", [jaipur, goa]);
    render(<App />);
    const list = screen.getByRole("heading", { name: /past trips/i }).parentElement!;
    const rows = within(list).getAllByRole("listitem");
    expect(rows.map((r) => r.textContent)).toEqual([expect.stringMatching(/^Jaipur2 days/), expect.stringMatching(/^Goa1 day/)]);
    await userEvent.click(within(rows[0]).getByRole("button"));
    expect(await screen.findByRole("heading", { name: /postcard from jaipur/i })).toBeTruthy();
  });

  it("with no trips at all, Past trips says only: No trips yet", () => {
    setGuest();
    render(<App />);
    const past = screen.getByRole("heading", { name: /past trips/i }).parentElement!;
    expect(past.textContent).toBe("Past tripsNo trips yet");
    expect(screen.queryByTestId("guest-note")).toBeNull(); // that line lives on Profile
  });

  it("every planned trip is kept automatically: no Save button, and it shows in Past trips", async () => {
    setGuest();
    const p = makePlan("Goa");
    lastFor("Shreya", p);
    render(<App />);
    await userEvent.click(screen.getByRole("button", { name: /continue last trip/i }));
    await screen.findByRole("heading", { name: /postcard from goa/i });
    expect(screen.queryByRole("button", { name: /save plan|saved/i })).toBeNull();
    expect(savedFor("Shreya").map((x) => x.id)).toEqual([p.id]);
    await userEvent.click(screen.getByRole("button", { name: "Home" }));
    expect(within(screen.getByRole("list")).getByText(/Goa/)).toBeTruthy();
  });

  it("← New trip clears the current plan but keeps saved trips", async () => {
    setGuest();
    const p = makePlan("Goa");
    lastFor("Shreya", p);
    tripsFor("Shreya", [p]);
    render(<App />);
    await userEvent.click(screen.getByRole("button", { name: /continue last trip/i }));
    await userEvent.click(await screen.findByRole("button", { name: /new trip/i }));
    expect(await screen.findByLabelText(/type a place/i)).toBeTruthy();
    expect(lastOf("Shreya")).toBeUndefined();
    expect(savedFor("Shreya")).toHaveLength(1);
    cleanup();
    render(<App />);
    expect(screen.queryByRole("button", { name: /continue last trip/i })).toBeNull();
    expect(screen.getByRole("listitem").textContent).toMatch(/Goa/);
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
    expect(screen.getByTestId("guest-note").textContent).toMatch(/^Guest trips stay on this device and won't sync until Google sign-in is connected\.$/);
    expect(screen.getByRole("button", { name: "Open Goa" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Delete Goa" })).toBeTruthy();
    expect(screen.getByRole("button", { name: /^sign out$/i })).toBeTruthy();
    expect(screen.getByTestId("guest-note")).toBeTruthy();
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
    expect(await screen.findByRole("button", { name: /continue as guest/i })).toBeTruthy();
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
    expect(await screen.findByRole("button", { name: /continue as guest/i })).toBeTruthy();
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
    expect(screen.getByRole("button", { name: /continue as guest/i })).toBeTruthy();
  });

  it("the same name gets their kept trips back; a different name sees none of them", async () => {
    tripsFor("Shreya", [makePlan("Goa")]);
    lastFor("Shreya", makePlan("Jaipur"));
    render(<App />);
    await userEvent.type(screen.getByLabelText(/your name/i), "Asha");
    await userEvent.click(screen.getByRole("button", { name: /continue as guest/i }));
    // Asha has no trips: straight to Setup, and Home shows nothing of Shreya's.
    expect(await screen.findByLabelText(/type a place/i)).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: "Home" }));
    expect(screen.getByRole("heading", { name: /welcome back, asha/i })).toBeTruthy();
    expect(screen.queryByRole("button", { name: /continue last trip/i })).toBeNull();
    expect(screen.queryByText(/Goa|Jaipur/)).toBeNull();
    expect(screen.getByText("No trips yet")).toBeTruthy();
    // Sign Asha out (no trips, so no question) and come back as Shreya, in other letter case.
    await userEvent.click(screen.getByRole("button", { name: "Profile" }));
    await userEvent.click(screen.getByRole("button", { name: /^sign out$/i }));
    await userEvent.type(await screen.findByLabelText(/your name/i), "shreya");
    await userEvent.click(screen.getByRole("button", { name: /continue as guest/i }));
    expect(await screen.findByRole("heading", { name: /welcome back, shreya/i })).toBeTruthy();
    expect(screen.getByRole("button", { name: /continue last trip/i }).textContent).toMatch(/Jaipur/);
    expect(screen.getAllByRole("listitem").map((li) => li.textContent?.split(/\d/)[0])).toEqual(["Jaipur", "Goa"]);
  });

  it("a trip Asha opens is kept as hers only, and Shreya's trips are untouched", async () => {
    tripsFor("Shreya", [makePlan("Goa")]);
    setGuest("Asha");
    const p = makePlan("Jaipur");
    lastFor("Asha", p);
    render(<App />);
    await userEvent.click(screen.getByRole("button", { name: /continue last trip/i }));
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
