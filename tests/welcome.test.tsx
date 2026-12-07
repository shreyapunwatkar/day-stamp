// @vitest-environment jsdom
// The first screen: Welcome (Google on top, then a name-only guest option) → Setup greeting → save on this device.
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import App from "../src/App";
import { GUEST_KEY, GUEST_PLANS_KEY } from "../src/lib/guest";
import { buildPlan } from "../src/lib/planner";
import { findSampleCity } from "../src/data/sample";

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  location.hash = "";
  window.scrollTo = () => {};
  Element.prototype.scrollTo ??= function () {}; // jsdom has no element scrolling
  window.matchMedia ??= ((q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {} })) as never;
});
afterEach(cleanup);

describe("welcome screen", () => {
  it("opens first when nobody is signed in, whatever the link", async () => {
    for (const hash of ["", "#setup", "#plan", "#signin"]) {
      location.hash = hash;
      render(<App />);
      expect(await screen.findByRole("heading", { name: /plan a day/i })).toBeTruthy();
      expect(screen.queryByLabelText(/type a place/i)).toBeNull();
      cleanup();
    }
  });

  it("shows Google first, then a name-only guest form (no email or password)", () => {
    render(<App />);
    const google = screen.getByRole("button", { name: /continue with google/i });
    const guest = screen.getByRole("button", { name: /continue as guest/i });
    expect(google.compareDocumentPosition(guest) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    const inputs = [...document.querySelectorAll("main input")] as HTMLInputElement[];
    expect(inputs.map((i) => i.type)).toEqual(["text"]);
    expect(screen.getByLabelText(/your name/i)).toBe(inputs[0]);
    expect(document.querySelector('input[type="email"], input[type="password"], input[type="tel"]')).toBeNull();
  });

  it("an empty name shows an error and saves nothing", async () => {
    render(<App />);
    await userEvent.click(screen.getByRole("button", { name: /continue as guest/i }));
    expect(screen.getByRole("alert").textContent).toMatch(/type your name/i);
    expect(localStorage.getItem(GUEST_KEY)).toBeNull();
  });

  it("a guest name goes to Setup, greets by first name, and the header has no sign-in link", async () => {
    render(<App />);
    await userEvent.type(screen.getByLabelText(/your name/i), "Shreya Punwatkar");
    await userEvent.click(screen.getByRole("button", { name: /continue as guest/i }));
    expect(JSON.parse(localStorage.getItem(GUEST_KEY)!)).toEqual({ name: "Shreya Punwatkar" });
    expect((await screen.findByTestId("greeting")).textContent).toBe("Hi Shreya");
    expect(screen.getByLabelText(/type a place/i)).toBeTruthy();
    expect(screen.queryByRole("button", { name: /sign in/i })).toBeNull();
    expect(document.querySelector("header")!.textContent).not.toMatch(/sign in/i);
  });

  it("remembers the guest after a reload, and Not Shreya? goes back to Welcome", async () => {
    localStorage.setItem(GUEST_KEY, JSON.stringify({ name: "Shreya" }));
    location.hash = "#setup";
    render(<App />);
    expect(screen.getByTestId("greeting").textContent).toBe("Hi Shreya");
    await userEvent.click(screen.getByRole("button", { name: "Not Shreya?" }));
    expect(localStorage.getItem(GUEST_KEY)).toBeNull();
    expect(await screen.findByRole("button", { name: /continue as guest/i })).toBeTruthy();
  });

  it("a guest saves a plan on this device straight from the plan screen", async () => {
    localStorage.setItem(GUEST_KEY, JSON.stringify({ name: "Shreya" }));
    const c = findSampleCity("Goa")!;
    const p = buildPlan({ place: "Goa", days: 1, hours: 6, moods: ["sights"] }, { pool: c.pool, center: { lat: c.center[0], lng: c.center[1] }, placeLabel: "Goa", origin: "sample" });
    localStorage.setItem("dp.plan", JSON.stringify(p));
    location.hash = "#plan";
    render(<App />);
    await userEvent.click(screen.getByRole("button", { name: /save plan/i }));
    const saved = JSON.parse(localStorage.getItem(GUEST_PLANS_KEY)!);
    expect(saved.map((x: { id: string }) => x.id)).toEqual([p.id]);
    const postcard = document.querySelector(".postcard") as HTMLElement;
    expect(within(postcard).getByRole("button", { name: /saved/i })).toBeTruthy();
  });
});
