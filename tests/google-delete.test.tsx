// @vitest-environment jsdom
// What Delete does for a Google account trip. Firebase is replaced by a stand-in, since it isn't connected here.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { buildPlan } from "../src/lib/planner";
import { findSampleCity } from "../src/data/sample";
import { LAST_TRIPS_KEY, googleOwner } from "../src/lib/guest";
import type { Plan } from "../src/lib/types";

const makePlan = (place: "Goa" | "Jaipur"): Plan => {
  const c = findSampleCity(place)!;
  return buildPlan({ place, days: 1, hours: 6, moods: ["sights"] }, { pool: c.pool, center: { lat: c.center[0], lng: c.center[1] }, placeLabel: place, origin: "sample" });
};
const goa = makePlan("Goa");
const jaipur = makePlan("Jaipur");

const fb = vi.hoisted(() => ({
  deletePlan: vi.fn(async (_uid: string, _id: string) => {}),
  listPlans: vi.fn(async (_uid: string) => [] as unknown[]),
  signOut: vi.fn(async () => {}),
}));
vi.mock("../src/lib/firebase", () => ({
  authConfigured: true,
  watchUser: (cb: (u: unknown) => void) => { cb({ uid: "u1", name: "Shreya P", email: "" }); return () => {}; },
  signInGoogle: vi.fn(),
  redirectError: async () => undefined,
  savePlan: vi.fn(async () => {}),
  listPlans: fb.listPlans,
  deletePlan: fb.deletePlan,
  signOut: fb.signOut,
}));
const { default: App } = await import("../src/App");

beforeEach(() => {
  localStorage.clear();
  location.hash = "";
  window.scrollTo = () => {};
  Element.prototype.scrollTo ??= function () {};
  window.matchMedia ??= ((q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {} })) as never;
  fb.deletePlan.mockClear();
  fb.listPlans.mockResolvedValue([goa, jaipur]);
});
afterEach(cleanup);

describe("Google account: Delete", () => {
  it("deletes the trip from the account (all devices), and from this device's last trip", async () => {
    localStorage.setItem(LAST_TRIPS_KEY, JSON.stringify({ [googleOwner("u1")]: goa }));
    render(<App />);
    await userEvent.click(await screen.findByRole("button", { name: "Profile" }));
    expect(screen.getByText("Google account")).toBeTruthy();
    expect(screen.getByTestId("delete-note").textContent).toBe("Delete removes a trip from your Google account, on all your devices.");
    expect(screen.queryByTestId("guest-note")).toBeNull();

    await userEvent.click(await screen.findByRole("button", { name: "Delete Goa" }));
    const ask = screen.getByRole("group", { name: /delete your goa trip/i });
    expect(ask.textContent).toMatch(/from your google account\? it will be gone on all your devices/i);
    await userEvent.click(within(ask).getByRole("button", { name: "Delete" }));

    expect(fb.deletePlan).toHaveBeenCalledTimes(1);
    expect(fb.deletePlan).toHaveBeenCalledWith("u1", goa.id); // users/u1/plans/<id> in Firestore
    expect(await screen.findByText(/deleted your goa trip from your account/i)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Open Goa" })).toBeNull();
    expect(screen.getByRole("button", { name: "Open Jaipur" })).toBeTruthy();
    expect(JSON.parse(localStorage.getItem(LAST_TRIPS_KEY)!)).toEqual({});
  });

  it("if the account delete fails, the trip stays and the error is shown", async () => {
    fb.deletePlan.mockRejectedValueOnce(new Error("No connection."));
    render(<App />);
    await userEvent.click(await screen.findByRole("button", { name: "Profile" }));
    await userEvent.click(await screen.findByRole("button", { name: "Delete Jaipur" }));
    await userEvent.click(within(screen.getByRole("group", { name: /delete your jaipur trip/i })).getByRole("button", { name: "Delete" }));
    expect(await screen.findByText(/couldn't delete: no connection/i)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Open Jaipur" })).toBeTruthy();
  });
});
