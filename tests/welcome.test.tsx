// @vitest-environment jsdom
// The first screen: Welcome (Google on top, then a name-only guest option) → Setup greeting → save on this device.
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import App from "../src/App";
import { GUEST_KEY, GUEST_PLANS_KEY } from "../src/lib/guest";
import { buildPlan } from "../src/lib/planner";
import { findSampleCity } from "../src/data/sample";

const goaPlan = () => {
  const c = findSampleCity("Goa")!;
  return buildPlan(
    { place: "Goa", days: 1, hours: 6, moods: ["sights"], party: { kind: "couple", people: 2 } },
    { pool: c.pool, center: { lat: c.center[0], lng: c.center[1] }, placeLabel: "Goa", origin: "sample" },
  );
};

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
  it("opens first, whatever the link", async () => {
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

  it("a new guest name goes to Setup, greets by first name, and the header has no sign-in link", async () => {
    render(<App />);
    await userEvent.type(screen.getByLabelText(/your name/i), "Shreya Punwatkar");
    await userEvent.click(screen.getByRole("button", { name: /continue as guest/i }));
    expect(JSON.parse(localStorage.getItem(GUEST_KEY)!)).toEqual({ name: "Shreya Punwatkar" });
    expect((await screen.findByTestId("greeting")).textContent).toBe("Hi Shreya");
    expect(screen.getByLabelText(/type a place/i)).toBeTruthy();
    expect(screen.queryByRole("button", { name: /sign in/i })).toBeNull();
    expect(document.querySelector("header")!.textContent).not.toMatch(/sign in/i);
  });

  it("remembers the guest name: Welcome fills it in, and Not Shreya? goes back to Welcome", async () => {
    localStorage.setItem(GUEST_KEY, JSON.stringify({ name: "Shreya" }));
    render(<App />);
    expect((screen.getByLabelText(/your name/i) as HTMLInputElement).value).toBe("Shreya");
    await userEvent.click(screen.getByRole("button", { name: /continue as guest/i }));
    expect((await screen.findByTestId("greeting")).textContent).toBe("Hi Shreya");
    await userEvent.click(screen.getByRole("button", { name: "Not Shreya?" }));
    expect(localStorage.getItem(GUEST_KEY)).toBeNull();
    expect(await screen.findByRole("button", { name: /continue as guest/i })).toBeTruthy();
  });

  it("a guest saves a plan on this device straight from the plan screen", async () => {
    localStorage.setItem(GUEST_KEY, JSON.stringify({ name: "Shreya" }));
    const p = goaPlan();
    localStorage.setItem("dp.plan", JSON.stringify(p));
    render(<App />);
    await userEvent.click(screen.getByRole("button", { name: /continue last trip/i }));
    await userEvent.click(await screen.findByRole("button", { name: /save plan/i }));
    const saved = JSON.parse(localStorage.getItem(GUEST_PLANS_KEY)!);
    expect(saved.map((x: { id: string }) => x.id)).toEqual([p.id]);
    const postcard = document.querySelector(".postcard") as HTMLElement;
    expect(within(postcard).getByRole("button", { name: /saved/i })).toBeTruthy();
  });
});

describe("last trip", () => {
  it("opens on Welcome, not the last plan, even with an account and a #plan link", async () => {
    localStorage.setItem(GUEST_KEY, JSON.stringify({ name: "Shreya" }));
    localStorage.setItem("dp.plan", JSON.stringify(goaPlan()));
    location.hash = "#plan";
    render(<App />);
    expect(screen.getByRole("heading", { name: /plan a day/i })).toBeTruthy();
    expect(document.querySelector(".ticket")).toBeNull();
    expect(location.hash).toBe("#welcome");
    expect(localStorage.getItem("dp.plan")).not.toBeNull(); // still saved
  });

  it("shows Continue last trip only when a last plan exists", () => {
    render(<App />);
    expect(screen.queryByRole("button", { name: /continue last trip/i })).toBeNull();
    cleanup();
    localStorage.setItem("dp.plan", JSON.stringify(goaPlan()));
    render(<App />);
    const card = screen.getByRole("button", { name: /continue last trip/i });
    expect(card.textContent).toMatch(/Goa/);
    expect(card.textContent).toMatch(/1 day · Couple/);
  });

  it("with an account, Continue last trip opens the plan", async () => {
    localStorage.setItem(GUEST_KEY, JSON.stringify({ name: "Shreya" }));
    localStorage.setItem("dp.plan", JSON.stringify(goaPlan()));
    render(<App />);
    await userEvent.click(screen.getByRole("button", { name: /continue last trip/i }));
    expect(await screen.findByRole("heading", { name: /postcard from goa/i })).toBeTruthy();
  });

  it("without an account, it asks for Google or a guest name first, then opens the plan", async () => {
    localStorage.setItem("dp.plan", JSON.stringify(goaPlan()));
    render(<App />);
    await userEvent.click(screen.getByRole("button", { name: /continue last trip/i }));
    expect(screen.getByText(/and your Goa trip opens/i).getAttribute("role")).toBe("status");
    expect(document.querySelector(".ticket")).toBeNull();
    expect(document.activeElement).toBe(screen.getByLabelText(/your name/i));
    await userEvent.type(screen.getByLabelText(/your name/i), "Shreya");
    await userEvent.click(screen.getByRole("button", { name: /continue as guest/i }));
    expect(await screen.findByRole("heading", { name: /postcard from goa/i })).toBeTruthy();
  });

  it("← New trip clears the current plan, keeps saved plans, and Welcome no longer offers it", async () => {
    localStorage.setItem(GUEST_KEY, JSON.stringify({ name: "Shreya" }));
    const p = goaPlan();
    localStorage.setItem("dp.plan", JSON.stringify(p));
    localStorage.setItem(GUEST_PLANS_KEY, JSON.stringify([p]));
    render(<App />);
    await userEvent.click(screen.getByRole("button", { name: /continue last trip/i }));
    await userEvent.click(await screen.findByRole("button", { name: /new trip/i }));
    expect(await screen.findByLabelText(/type a place/i)).toBeTruthy();
    expect(localStorage.getItem("dp.plan")).toBeNull();
    expect(JSON.parse(localStorage.getItem(GUEST_PLANS_KEY)!)).toHaveLength(1);
    cleanup();
    render(<App />);
    expect(screen.queryByRole("button", { name: /continue last trip/i })).toBeNull();
  });
});
