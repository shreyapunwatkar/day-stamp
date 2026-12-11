// @vitest-environment jsdom
// "Get the app": the browser's install box when offered, else short steps; hidden when already installed.
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { GetApp } from "../src/components/GetApp";
import { setupInstall } from "../src/lib/install";

setupInstall();
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe("Get the app", () => {
  it("shows Android steps when the browser has no install offer", async () => {
    render(<GetApp />);
    await userEvent.click(screen.getByRole("button", { name: /get the app/i }));
    const sheet = screen.getByRole("dialog", { name: /get the app/i });
    expect(sheet.textContent).toMatch(/Install app/);
    expect(sheet.textContent).toMatch(/preview/); // no manifest here, like the one-file preview
  });

  it("uses the browser's own install box when it is offered", async () => {
    const prompt = vi.fn(async () => {});
    render(<GetApp />);
    const e = Object.assign(new Event("beforeinstallprompt"), { prompt, userChoice: Promise.resolve({ outcome: "accepted" }) });
    act(() => { window.dispatchEvent(e); });
    await userEvent.click(screen.getByRole("button", { name: /get the app/i }));
    expect(prompt).toHaveBeenCalled();
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("is hidden when opened from the home-screen icon", () => {
    const before = window.matchMedia;
    window.matchMedia = ((q: string) => ({ matches: q.includes("standalone") })) as unknown as typeof window.matchMedia;
    render(<GetApp />);
    window.matchMedia = before;
    expect(screen.queryByRole("button", { name: /get the app/i })).toBeNull();
  });
});

describe("Get the app on the first screen", () => {
  it("shows on Welcome, before anyone signs in, and the address has no #welcome", async () => {
    const { default: App } = await import("../src/App");
    localStorage.clear();
    location.hash = "";
    window.scrollTo = () => {};
    window.matchMedia ??= ((q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {} })) as never;
    render(<App />);
    expect(screen.getByRole("heading", { name: /plan a day/i })).toBeTruthy();
    expect(screen.getByRole("button", { name: /get the app/i })).toBeTruthy();
    expect(location.hash).toBe("");
    cleanup();
  });
});
