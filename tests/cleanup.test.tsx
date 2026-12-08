// @vitest-environment jsdom
// The cleanup rules: one bottom bar, theme only in Profile, one primary button, no duplicated header items.
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import App from "../src/App";
import { openLastTrip } from "./helpers";
import { buildPlan } from "../src/lib/planner";
import { findSampleCity } from "../src/data/sample";
import { LAST_TRIPS_KEY, guestOwner } from "../src/lib/guest";

const goaPlan = () => {
  const c = findSampleCity("Goa")!;
  return buildPlan({ place: "Goa", days: 2, hours: 6, moods: ["sights", "slow-food"] }, { pool: c.pool, center: { lat: c.center[0], lng: c.center[1] }, placeLabel: "Goa", origin: "sample" });
};
const primaries = () => [...document.querySelectorAll("main .btn.dark, main .cta")].filter((b) => !b.closest(".sheet"));
const current = () => screen.getByRole("navigation", { name: "Main" }).querySelector('[aria-current="page"]')!.textContent;
const bar = () => within(screen.getByRole("navigation", { name: "Main" })).getAllByRole("button").map((b) => b.textContent);

beforeEach(() => {
  localStorage.clear();
  location.hash = "";
  window.scrollTo = () => {};
  Element.prototype.scrollTo ??= function () {};
  window.matchMedia ??= ((q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {} })) as never;
  localStorage.setItem("dp.guest", JSON.stringify({ name: "Shreya" }));
});
afterEach(cleanup);

describe("bottom bar", () => {
  it("is the same Home, Plan, Profile bar on Home, Plan and Profile, with the current one marked", async () => {
    localStorage.setItem(LAST_TRIPS_KEY, JSON.stringify({ [guestOwner("Shreya")]: goaPlan() }));
    render(<App />);
    expect(bar()).toEqual(["Home", "Plan", "Profile"]);
    expect(current()).toBe("Home");
    await userEvent.click(screen.getByRole("button", { name: "Plan" }));
    expect(await screen.findByRole("heading", { name: /postcard from goa/i })).toBeTruthy();
    expect(bar()).toEqual(["Home", "Plan", "Profile"]);
    expect(current()).toBe("Plan");
    await userEvent.click(screen.getByRole("button", { name: "Profile" }));
    expect(bar()).toEqual(["Home", "Plan", "Profile"]);
    expect(current()).toBe("Profile");
  });

  it("Plan opens Setup when there is no current trip; Setup has the bar too, with Plan current", async () => {
    render(<App />);
    await userEvent.click(screen.getByRole("button", { name: "Plan" }));
    expect(await screen.findByLabelText(/type a place/i)).toBeTruthy();
    expect(bar()).toEqual(["Home", "Plan", "Profile"]);
    expect(current()).toBe("Plan");
  });
});

describe("theme", () => {
  it("lives only in Profile, as one Theme setting that applies and is remembered", async () => {
    render(<App />);
    expect(screen.queryByRole("button", { name: /theme/i })).toBeNull(); // not on Home
    await userEvent.click(screen.getByRole("button", { name: "Plan a new trip" }));
    expect(screen.queryByRole("button", { name: /theme/i })).toBeNull(); // not on Setup
    await userEvent.click(screen.getByRole("button", { name: "Profile" }));
    const select = screen.getByRole("combobox", { name: /theme/i }) as HTMLSelectElement;
    expect([...select.options].map((o) => o.textContent)).toEqual(["Lavender", "Sand", "Mint", "Peach", "Sky", "Rose", "Dark", "Midnight"]);
    await userEvent.selectOptions(select, "dark");
    expect(document.documentElement.dataset.theme).toBe("dark");
    expect(localStorage.getItem("dp.theme")).toBe("dark");
  });

  it("is not on Welcome", () => {
    localStorage.clear();
    render(<App />);
    expect(screen.getByRole("button", { name: /start planning/i })).toBeTruthy();
    expect(screen.queryByRole("button", { name: /theme/i })).toBeNull();
    expect(screen.queryByRole("combobox")).toBeNull();
  });
});

describe("one primary button per screen", () => {
  it("Welcome, Home, Setup, Plan and Profile each have at most one", async () => {
    localStorage.setItem(LAST_TRIPS_KEY, JSON.stringify({ [guestOwner("Shreya")]: goaPlan() }));
    render(<App />);
    expect(primaries().map((b) => b.textContent)).toEqual(["Plan a new trip"]);
    await userEvent.click(screen.getByRole("button", { name: "Plan" }));
    await screen.findByRole("heading", { name: /postcard from goa/i });
    expect(primaries().map((b) => b.textContent)).toEqual(["Change it"]);
    await userEvent.click(screen.getByRole("button", { name: "Profile" }));
    expect(primaries()).toHaveLength(0);
    await userEvent.click(screen.getByRole("button", { name: "Home" }));
    await userEvent.click(screen.getByRole("button", { name: "Plan a new trip" }));
    expect(primaries()).toHaveLength(1);
    cleanup();
    localStorage.removeItem("dp.guest");
    render(<App />);
    expect(primaries().map((b) => b.textContent)).toEqual(["Start planning"]);
  });
});

describe("plan screen", () => {
  it("keeps the postcard, day tabs, stop cards, the two buttons and Verify tags, with nothing that repeats the header", async () => {
    localStorage.setItem(LAST_TRIPS_KEY, JSON.stringify({ [guestOwner("Shreya")]: goaPlan() }));
    render(<App />);
    await openLastTrip();
    const postcard = (await screen.findByRole("heading", { name: /postcard from goa/i })).closest(".postcard") as HTMLElement;
    expect(within(postcard).getByRole("button", { name: /new trip/i })).toBeTruthy();
    expect(postcard.textContent).not.toMatch(/planned|Day 1 of|Save plan|Saved|GOA\s*20\d\d/);
    expect(document.querySelector(".postmark, .stamp")).toBeNull();
    expect(within(screen.getByRole("group", { name: "Days" })).getAllByRole("button").map((b) => b.textContent)).toEqual(["Day 1", "Day 2"]);
    expect(document.querySelectorAll(".ticket").length).toBeGreaterThan(0);
    expect(document.querySelectorAll(".ticket .tag.verify").length).toBeGreaterThan(0);
    // No green "checked" summary on the cards: sources are inside "Hours, prices and sources".
    expect(document.querySelectorAll(".ticket .foot .tag.ok, .ticket .foot .tag.checked").length).toBe(0);
    expect(document.querySelector(".ticket .foot")?.textContent).not.toMatch(/checked/);
    expect(screen.getByRole("button", { name: "I'm at a stop" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Change it" })).toBeTruthy();
  });
});

describe("no leftover text from removed features", () => {
  it("never mentions Who's going, family, group, a sign-in link, Save plan or Your trips", async () => {
    localStorage.setItem(LAST_TRIPS_KEY, JSON.stringify({ [guestOwner("Shreya")]: goaPlan() }));
    render(<App />);
    const texts: string[] = [document.body.textContent ?? ""];
    await userEvent.click(screen.getByRole("button", { name: "Plan" }));
    await screen.findByRole("heading", { name: /postcard from goa/i });
    texts.push(document.body.textContent ?? "");
    await userEvent.click(screen.getByRole("button", { name: "Profile" }));
    texts.push(document.body.textContent ?? "");
    await userEvent.click(screen.getByRole("button", { name: "Home" }));
    await userEvent.click(screen.getByRole("button", { name: "Plan a new trip" }));
    texts.push(document.body.textContent ?? "");
    for (const t of texts) expect(t).not.toMatch(/who's going|family|friends|group|sign in|save plan|your trips|stamped ✓ saved/i);
  });
});
