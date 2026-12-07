// @vitest-environment jsdom
// Setup has no "From" start-city row, and plans never carry a start city.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import App from "../src/App";
import { generatePlan } from "../src/lib/generate";
import type { TripInput } from "../src/lib/types";

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  location.hash = "#setup";
  localStorage.setItem("dp.guest", JSON.stringify({ name: "Test" })); // Setup needs an account or a guest name
  window.scrollTo = () => {};
  Element.prototype.scrollTo ??= function () {};
  window.matchMedia ??= ((q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {} })) as never;
  // Maps not connected: /api/health fails, so plans come from the stored samples.
  vi.stubGlobal("fetch", vi.fn(() => Promise.reject(new Error("offline"))));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("Setup without a start city", () => {
  it("has no From field and no Use my city button", () => {
    render(<App />);
    expect(screen.getByLabelText(/type a place/i)).toBeTruthy();
    expect(screen.queryByText(/^from$/i)).toBeNull();
    expect(screen.queryByLabelText(/starting from/i)).toBeNull();
    expect(screen.queryByPlaceholderText(/your city/i)).toBeNull();
    expect(screen.queryByRole("button", { name: /use my city/i })).toBeNull();
    const labels = [...document.querySelectorAll("main .field .eyebrow")].map((e) => e.textContent?.toLowerCase() ?? "");
    expect(labels.some((l) => l.startsWith("type a place"))).toBe(true);
    expect(labels.some((l) => l.includes("from"))).toBe(false);
  });

  it("drops a start city saved by an older version", () => {
    localStorage.setItem("dp.input", JSON.stringify({ place: "Goa", from: "Mumbai", days: 1, hours: 6, hotel: "", moods: [] }));
    render(<App />);
    expect((screen.getByLabelText(/type a place/i) as HTMLInputElement).value).toBe("Goa");
    expect(JSON.parse(localStorage.getItem("dp.input")!)).not.toHaveProperty("from");
  });

  it("plans ignore a start city and have no start leg", async () => {
    const input = { place: "Jaipur", from: "Mumbai", days: 2, hours: 6, moods: ["sights"] } as TripInput;
    const plan = await generatePlan(input);
    expect(plan).not.toHaveProperty("startLeg");
    expect(JSON.stringify(plan)).not.toMatch(/Mumbai/);
  });
});
