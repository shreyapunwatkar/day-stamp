// @vitest-environment jsdom
// "Share this plan": a link with only the trip's choices; opening it makes the same plan on the friend's phone.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import App from "../src/App";
import { decodeTrip, encodeTrip, shareUrl } from "../src/lib/share";

const trip = { place: "Goa", days: 2, hours: 15, start: 23 * 60, hotel: "Taj Fort Aguada", moods: ["beach", "nightlife"] as const };

beforeEach(() => {
  localStorage.clear(); sessionStorage.clear(); history.replaceState(null, "", "/");
  // Reduced motion: no waiting on the loading animation.
  window.matchMedia = ((q: string) => ({ matches: true, media: q, addEventListener() {}, removeEventListener() {} })) as never;
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe("share link", () => {
  it("holds place, days, times and moods, never the hotel", () => {
    const back = decodeTrip(`?trip=${encodeTrip({ ...trip, moods: [...trip.moods] })}`)!;
    expect(back).toEqual({ place: "Goa", days: 2, hours: 15, start: 23 * 60, hotel: "", moods: ["beach", "nightlife"] });
    expect(shareUrl({ ...trip, moods: [...trip.moods] }, "https://day.stamp/")).not.toMatch(/Taj/);
  });

  it("ignores a broken or odd link", () => {
    expect(decodeTrip("?trip=%%%")).toBeUndefined();
    expect(decodeTrip("")).toBeUndefined();
    const odd = btoa(JSON.stringify({ p: "<b>Goa</b>", d: 99, h: 100, s: -5, m: ["beach", "hack"] }));
    expect(decodeTrip(`?trip=${odd}`)).toEqual({ place: "bGoa/b", days: 30, hours: 24, start: 0, hotel: "", moods: ["beach"] });
  });

  it("a friend on a first visit adds a name, then gets the plan", { timeout: 20000 }, async () => {
    history.replaceState(null, "", `/?trip=${encodeTrip({ ...trip, moods: [...trip.moods] })}`);
    render(<App />);
    expect(await screen.findByText(/shared a day plan for/i)).toBeTruthy();
    await userEvent.type(screen.getByRole("textbox"), "Riya");
    await userEvent.click(screen.getByRole("button", { name: /start planning|continue as guest/i }));
    expect(await screen.findByRole("heading", { name: /postcard from goa/i }, { timeout: 8000 })).toBeTruthy();
    expect(location.search).toBe(""); // a reload doesn't make it again
  });

  it("the plan screen has a Share button that copies the link when there is no share menu", { timeout: 20000 }, async () => {
    const writeText = vi.fn(async () => {});
    const m = Object.assign(document.createElement("link"), { rel: "manifest", href: "manifest.webmanifest" });
    document.head.append(m); // the live site, not the preview
    Object.assign(navigator, { clipboard: { writeText } });
    localStorage.setItem("dp.guest", JSON.stringify({ name: "Riya" }));
    history.replaceState(null, "", `/?trip=${encodeTrip({ ...trip, moods: [...trip.moods] })}`);
    render(<App />);
    await userEvent.click(await screen.findByRole("button", { name: /share this plan for goa/i }, { timeout: 8000 }));
    expect(writeText).toHaveBeenCalledWith(expect.stringMatching(/\?trip=/));
    expect(await screen.findByText(/link copied/i)).toBeTruthy();
    m.remove();
  });
});
