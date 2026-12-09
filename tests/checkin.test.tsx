// @vitest-environment jsdom
// "I'm at a stop" and "Places nearby": each tap shows a clear result, and saved places reach the plan.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { openAsGuest } from "./helpers";
import { directionsUrl } from "../src/lib/directions";

beforeEach(() => {
  localStorage.clear();
  location.hash = "";
  window.scrollTo = () => {};
  Element.prototype.scrollTo ??= function () {};
  window.matchMedia = ((q: string) => ({ matches: true, media: q, addEventListener() {}, removeEventListener() {} })) as never;
  vi.stubGlobal("fetch", vi.fn(() => Promise.reject(new Error("offline"))));
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe("check in and nearby", () => {
  it("shows where you are, the next stop with directions, and saved places on the plan", async () => {
    await openAsGuest();
    await userEvent.type(screen.getByLabelText(/type a place/i), "Goa");
    await userEvent.click(screen.getByRole("button", { name: /plan goa/i }));
    await screen.findByRole("heading", { name: /postcard from goa/i }, { timeout: 3000 });
    // The sample plan no longer carries a "live map data isn't connected" line.
    expect(document.body.textContent).not.toMatch(/isn't connected/i);

    await userEvent.click(screen.getByRole("button", { name: "I'm at a stop" }));
    expect(screen.queryByRole("region", { name: "You're here" })).toBeNull();
    const second = screen.getAllByRole("radio")[1];
    await userEvent.click(second);
    const here = screen.getByRole("region", { name: "You're here" });
    expect(within(here).getByText(/^Next:/)).toBeTruthy();
    const link = within(here).getByRole("link", { name: "Directions to next stop" });
    expect(link.getAttribute("href")).toMatch(/^https:\/\/www\.google\.com\/maps\/dir\/\?api=1&origin=[\d.]+,[\d.]+&destination=[\d.]+,[\d.]+&travelmode=walking$/);
    expect(link.getAttribute("target")).toBe("_blank");

    await userEvent.click(within(here).getByRole("button", { name: "Places nearby" }));
    const save = (await screen.findAllByRole("button", { name: /^Save / }))[0];
    const name = save.getAttribute("aria-label")!.replace(/^Save /, "");
    expect(screen.getByRole("link", { name: `Directions to ${name}` })).toBeTruthy();
    await userEvent.click(save);
    expect(screen.getByRole("button", { name: `Unsave ${name}` }).getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByText(/is on your plan, under Saved places/)).toBeTruthy();

    await userEvent.click(screen.getByRole("button", { name: "Plan" }));
    const saved = screen.getByRole("region", { name: "Saved places" });
    expect(within(saved).getByText(name)).toBeTruthy();
    expect(screen.getByRole("article", { name: /you're here/i })).toBeTruthy();
    await userEvent.click(within(saved).getByRole("button", { name: `Remove ${name}` }));
    expect(screen.queryByRole("region", { name: "Saved places" })).toBeNull();
  });

  it("directions are a plain link with coordinates, and no key", () => {
    const u = directionsUrl({ lat: 15.5, lng: 73.83 });
    expect(u).toBe("https://www.google.com/maps/dir/?api=1&destination=15.50000,73.83000&travelmode=walking");
    expect(u).not.toMatch(/key=/);
  });
});
