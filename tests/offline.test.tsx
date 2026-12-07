// @vitest-environment jsdom
// "No connection": Google sign-in while offline opens the screen; Try again works once back online.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

const fb = vi.hoisted(() => ({ signInGoogle: vi.fn() }));
vi.mock("../src/lib/firebase", () => ({
  authConfigured: true,
  watchUser: (cb: (u: unknown) => void) => { cb(null); return () => {}; },
  signInGoogle: fb.signInGoogle,
  redirectError: async () => undefined,
  savePlan: vi.fn(async () => {}),
  listPlans: vi.fn(async () => []),
  deletePlan: vi.fn(async () => {}),
  signOut: vi.fn(async () => {}),
}));
const { default: App } = await import("../src/App");

let online = true;
beforeEach(() => {
  localStorage.clear();
  location.hash = "";
  window.scrollTo = () => {};
  Element.prototype.scrollTo ??= function () {};
  window.matchMedia = ((q: string) => ({ matches: true, media: q, addEventListener() {}, removeEventListener() {} })) as never;
  online = true;
  Object.defineProperty(navigator, "onLine", { configurable: true, get: () => online });
  fb.signInGoogle.mockReset();
});
afterEach(cleanup);

describe("no connection", () => {
  it("opens when Google sign-in needs the internet, and retries once back online", async () => {
    online = false;
    render(<App />);
    await userEvent.click(screen.getByRole("button", { name: /continue with google/i }));
    expect(screen.getByRole("heading", { name: "No connection" })).toBeTruthy();
    expect(fb.signInGoogle).not.toHaveBeenCalled();
    expect(screen.queryByRole("navigation", { name: "Main" })).toBeNull(); // not signed in yet: no bar

    // Still offline: says so and stays.
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(screen.getByText(/still offline/i)).toBeTruthy();
    expect(screen.getByRole("heading", { name: "No connection" })).toBeTruthy();

    // Back online: sign-in runs again and the user is in.
    online = true;
    fb.signInGoogle.mockResolvedValue({ uid: "u1", name: "Shreya P", email: "" });
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(fb.signInGoogle).toHaveBeenCalledTimes(1);
    expect(await screen.findByLabelText(/type a place/i)).toBeTruthy();
  });

  it("a network error during sign-in opens it too, and Back returns to Welcome", async () => {
    fb.signInGoogle.mockRejectedValue(new Error("No connection. Try again when you're online."));
    render(<App />);
    await userEvent.click(screen.getByRole("button", { name: /continue with google/i }));
    expect(await screen.findByRole("heading", { name: "No connection" })).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: "Back to start" }));
    expect(screen.getByRole("heading", { name: /plan a day that fits/i })).toBeTruthy();
  });
});
