// @vitest-environment jsdom
// First visit → Welcome → Setup. Returning user → Home (last trip, past trips) → Profile (open, delete, sign out).
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import App from "../src/App";
import { GUEST_KEY, GUEST_PLANS_KEY } from "../src/lib/guest";
import { buildPlan } from "../src/lib/planner";
import { findSampleCity } from "../src/data/sample";
import type { Plan } from "../src/lib/types";

const makePlan = (place: "Goa" | "Jaipur", days = 1): Plan => {
  const c = findSampleCity(place)!;
  return buildPlan(
    { place, days, hours: 6, moods: ["sights"], party: { kind: "couple", people: 2 } },
    { pool: c.pool, center: { lat: c.center[0], lng: c.center[1] }, placeLabel: place, origin: "sample" },
  );
};
const setGuest = (name = "Shreya") => localStorage.setItem(GUEST_KEY, JSON.stringify({ name }));
const store = (k: string, v: unknown) => localStorage.setItem(k, JSON.stringify(v));
const read = (k: string) => JSON.parse(localStorage.getItem(k) ?? "null");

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

  it("a guest name goes straight to Setup with the greeting, and nothing else is stored", async () => {
    render(<App />);
    await userEvent.type(screen.getByLabelText(/your name/i), "Shreya Punwatkar");
    await userEvent.click(screen.getByRole("button", { name: /continue as guest/i }));
    expect(read(GUEST_KEY)).toEqual({ name: "Shreya Punwatkar" });
    expect((await screen.findByTestId("greeting")).textContent).toBe("Hi Shreya");
    expect(screen.getByLabelText(/type a place/i)).toBeTruthy();
    expect(screen.queryByRole("button", { name: /sign in/i })).toBeNull();
  });
});

describe("returning user: home", () => {
  it("a saved guest name opens Home, not Welcome or the last plan", () => {
    setGuest();
    store("dp.plan", makePlan("Goa"));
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
    store("dp.plan", makePlan("Goa"));
    render(<App />);
    const card = screen.getByRole("button", { name: /continue last trip/i });
    expect(card.textContent).toMatch(/Goa.*1 day · Couple/);
    await userEvent.click(card);
    expect(await screen.findByRole("heading", { name: /postcard from goa/i })).toBeTruthy();
  });

  it("lists past trips and opens one", async () => {
    setGuest();
    const goa = makePlan("Goa");
    const jaipur = makePlan("Jaipur", 2);
    store(GUEST_PLANS_KEY, [jaipur, goa]);
    render(<App />);
    const list = screen.getByRole("heading", { name: /past trips/i }).parentElement!;
    const rows = within(list).getAllByRole("listitem");
    expect(rows.map((r) => r.textContent)).toEqual([expect.stringMatching(/^Jaipur2 days/), expect.stringMatching(/^Goa1 day/)]);
    await userEvent.click(within(rows[0]).getByRole("button"));
    expect(await screen.findByRole("heading", { name: /postcard from jaipur/i })).toBeTruthy();
  });

  it("an empty list says how trips get there, and guests see the device-only note", () => {
    setGuest();
    render(<App />);
    expect(screen.getByText(/no saved trips yet/i)).toBeTruthy();
    expect(screen.getByTestId("guest-note").textContent).toMatch(/saved on this device only.*won't sync to your other devices until google sign-in is connected/i);
  });

  it("a guest saves a plan on this device, and it shows in Past trips", async () => {
    setGuest();
    const p = makePlan("Goa");
    store("dp.plan", p);
    render(<App />);
    await userEvent.click(screen.getByRole("button", { name: /continue last trip/i }));
    await userEvent.click(await screen.findByRole("button", { name: /save plan/i }));
    expect(read(GUEST_PLANS_KEY).map((x: Plan) => x.id)).toEqual([p.id]);
    expect(within(document.querySelector(".postcard") as HTMLElement).getByRole("button", { name: /saved/i })).toBeTruthy();
    history.back();
    cleanup();
    render(<App />);
    expect(within(screen.getByRole("list")).getByText(/Goa/)).toBeTruthy();
  });

  it("← New trip clears the current plan but keeps saved trips", async () => {
    setGuest();
    const p = makePlan("Goa");
    store("dp.plan", p);
    store(GUEST_PLANS_KEY, [p]);
    render(<App />);
    await userEvent.click(screen.getByRole("button", { name: /continue last trip/i }));
    await userEvent.click(await screen.findByRole("button", { name: /new trip/i }));
    expect(await screen.findByLabelText(/type a place/i)).toBeTruthy();
    expect(localStorage.getItem("dp.plan")).toBeNull();
    expect(read(GUEST_PLANS_KEY)).toHaveLength(1);
    cleanup();
    render(<App />);
    expect(screen.queryByRole("button", { name: /continue last trip/i })).toBeNull();
    expect(screen.getByRole("listitem").textContent).toMatch(/Goa/);
  });
});

describe("profile", () => {
  const openProfile = async () => {
    render(<App />);
    await userEvent.click(screen.getByRole("button", { name: /profile: shreya/i }));
    return screen.getByRole("region", { name: /profile/i });
  };

  it("shows the name, past trips with Open and Delete, and Sign out", async () => {
    setGuest();
    store(GUEST_PLANS_KEY, [makePlan("Goa")]);
    const card = await openProfile();
    expect(within(card).getByRole("heading").textContent).toBe("Shreya");
    expect(card.textContent).toMatch(/guest on this device/i);
    expect(screen.getByRole("button", { name: "Open Goa" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Delete Goa" })).toBeTruthy();
    expect(screen.getByRole("button", { name: /^sign out$/i })).toBeTruthy();
    expect(screen.getByTestId("guest-note")).toBeTruthy();
  });

  it("Open opens the trip", async () => {
    setGuest();
    store(GUEST_PLANS_KEY, [makePlan("Jaipur", 2)]);
    await openProfile();
    await userEvent.click(screen.getByRole("button", { name: "Open Jaipur" }));
    expect(await screen.findByRole("heading", { name: /postcard from jaipur/i })).toBeTruthy();
  });

  it("Delete asks once, Keep cancels, Delete removes only that trip (and the last trip if it is the same)", async () => {
    setGuest();
    const goa = makePlan("Goa");
    const jaipur = makePlan("Jaipur");
    store(GUEST_PLANS_KEY, [goa, jaipur]);
    store("dp.plan", goa);
    await openProfile();
    await userEvent.click(screen.getByRole("button", { name: "Delete Goa" }));
    const ask = screen.getByRole("group", { name: /delete your goa trip/i });
    await userEvent.click(within(ask).getByRole("button", { name: "Keep" }));
    expect(read(GUEST_PLANS_KEY)).toHaveLength(2);
    await userEvent.click(screen.getByRole("button", { name: "Delete Goa" }));
    await userEvent.click(within(screen.getByRole("group", { name: /delete your goa trip/i })).getByRole("button", { name: "Delete" }));
    expect(read(GUEST_PLANS_KEY).map((p: Plan) => p.id)).toEqual([jaipur.id]);
    expect(localStorage.getItem("dp.plan")).toBeNull();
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
    store(GUEST_PLANS_KEY, [p]);
    store("dp.plan", makePlan("Jaipur"));
    await openProfile();
    await userEvent.click(screen.getByRole("button", { name: /^sign out$/i }));
    const dialog = screen.getByRole("alertdialog", { name: /sign out/i });
    expect(dialog.textContent).toMatch(/2 trips are saved on this device/);
    await userEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
    expect(localStorage.getItem(GUEST_KEY)).not.toBeNull();

    await userEvent.click(screen.getByRole("button", { name: /^sign out$/i }));
    await userEvent.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: /keep trips/i }));
    expect(localStorage.getItem(GUEST_KEY)).toBeNull();
    expect(read(GUEST_PLANS_KEY)).toHaveLength(1);
    expect(localStorage.getItem("dp.plan")).not.toBeNull();
    expect(await screen.findByRole("button", { name: /continue as guest/i })).toBeTruthy();
  });

  it("Sign out and delete trips removes the name, saved trips and the last trip", async () => {
    setGuest();
    store(GUEST_PLANS_KEY, [makePlan("Goa")]);
    store("dp.plan", makePlan("Jaipur"));
    await openProfile();
    await userEvent.click(screen.getByRole("button", { name: /^sign out$/i }));
    await userEvent.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: /delete trips/i }));
    expect(localStorage.getItem(GUEST_KEY)).toBeNull();
    expect(localStorage.getItem(GUEST_PLANS_KEY)).toBeNull();
    expect(localStorage.getItem("dp.plan")).toBeNull();
    // Next visit is a first visit again.
    cleanup();
    render(<App />);
    expect(screen.getByRole("button", { name: /continue as guest/i })).toBeTruthy();
  });

  it("a returning guest who kept trips goes to Home after entering a name again", async () => {
    store(GUEST_PLANS_KEY, [makePlan("Goa")]);
    render(<App />);
    await userEvent.type(screen.getByLabelText(/your name/i), "Asha");
    await userEvent.click(screen.getByRole("button", { name: /continue as guest/i }));
    expect(await screen.findByRole("heading", { name: /welcome back, asha/i })).toBeTruthy();
  });
});
