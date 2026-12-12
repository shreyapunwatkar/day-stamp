// @vitest-environment jsdom
// "Get the app" when the app is already on the phone but opened in the browser.
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

afterEach(cleanup);

describe("Get the app, already installed", () => {
  it("says it is already on the phone instead of showing install steps", async () => {
    Object.defineProperty(navigator, "getInstalledRelatedApps", { configurable: true, value: async () => [{ platform: "webapp" }] });
    const { setupInstall } = await import("../src/lib/install");
    const { GetApp } = await import("../src/components/GetApp");
    setupInstall();
    await new Promise((r) => setTimeout(r, 0));
    render(<GetApp />);
    await userEvent.click(screen.getByRole("button", { name: /open the app/i }));
    const sheet = screen.getByRole("dialog", { name: /already on your phone/i });
    expect(sheet.textContent).toMatch(/home screen/);
    expect(sheet.textContent).not.toMatch(/Install app/);
  });
});
