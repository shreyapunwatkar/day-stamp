// @vitest-environment jsdom
// The guest path through the real app: Sign-in → name → greeting → save on this device.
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
  location.hash = "#signin";
  window.scrollTo = () => {};
  Element.prototype.scrollTo ??= function () {}; // jsdom has no element scrolling
  window.matchMedia ??= ((q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {} })) as never;
});
afterEach(cleanup);

describe("guest sign-in path", () => {
  it("shows Google first, then a name-only guest form (no email or password)", () => {
    render(<App />);
    const google = screen.getByRole("button", { name: /continue with google/i });
    const guest = screen.getByRole("button", { name: /continue as guest/i });
    expect(google.compareDocumentPosition(guest) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    const inputs = [...document.querySelectorAll("main input")] as HTMLInputElement[];
    expect(inputs.map((i) => i.type)).toEqual(["text"]);
    expect(screen.getByLabelText(/your name/i)).toBe(inputs[0]);
    expect(document.querySelector('input[type="email"], input[type="password"]')).toBeNull();
  });

  it("an empty name shows an error and saves nothing", async () => {
    render(<App />);
    await userEvent.click(screen.getByRole("button", { name: /continue as guest/i }));
    expect(screen.getByRole("alert").textContent).toMatch(/type your name/i);
    expect(localStorage.getItem(GUEST_KEY)).toBeNull();
  });

  it("saves the name on this device and greets with it on Setup", async () => {
    render(<App />);
    await userEvent.type(screen.getByLabelText(/your name/i), "Shreya Punwatkar");
    await userEvent.click(screen.getByRole("button", { name: /continue as guest/i }));
    expect(JSON.parse(localStorage.getItem(GUEST_KEY)!)).toEqual({ name: "Shreya Punwatkar" });
    expect((await screen.findByTestId("greeting")).textContent).toBe("Hi Shreya");
    expect(screen.queryByRole("button", { name: /^sign in$/i })).toBeNull();
  });

  it("remembers the guest after a reload, and Not Shreya? forgets the name", async () => {
    localStorage.setItem(GUEST_KEY, JSON.stringify({ name: "Shreya" }));
    location.hash = "#setup";
    render(<App />);
    expect(screen.getByTestId("greeting").textContent).toBe("Hi Shreya");
    await userEvent.click(screen.getByRole("button", { name: "Not Shreya?" }));
    expect(screen.queryByTestId("greeting")).toBeNull();
    expect(localStorage.getItem(GUEST_KEY)).toBeNull();
  });

  it("Save plan as a guest stores the plan on this device", async () => {
    const c = findSampleCity("Goa")!;
    const p = buildPlan({ place: "Goa", days: 1, hours: 6, moods: ["sights"] }, { pool: c.pool, center: { lat: c.center[0], lng: c.center[1] }, placeLabel: "Goa", origin: "sample" });
    localStorage.setItem("dp.plan", JSON.stringify(p));
    location.hash = "#plan";
    render(<App />);
    // Not signed in yet: Save goes to Sign-in, the guest continues, and the plan is saved locally.
    await userEvent.click(screen.getByRole("button", { name: /save plan/i }));
    await userEvent.type(await screen.findByLabelText(/your name/i), "Shreya");
    await userEvent.click(screen.getByRole("button", { name: /continue as guest/i }));
    const saved = JSON.parse(localStorage.getItem(GUEST_PLANS_KEY)!);
    expect(saved.map((x: { id: string }) => x.id)).toEqual([p.id]);
    const postcard = document.querySelector(".postcard") as HTMLElement;
    expect(within(postcard).getByRole("button", { name: /saved/i })).toBeTruthy();
  });
});
