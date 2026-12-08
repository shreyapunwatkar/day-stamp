// @vitest-environment jsdom
// Every stop card has a picture: its own photo, or a drawing sized like one. No green "checked" tag on the card.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { StopPhoto, StopThumb } from "../src/components/Photo";

beforeEach(() => { vi.stubGlobal("fetch", vi.fn(() => Promise.reject(new Error("offline")))); });
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe("stop pictures", () => {
  it("shows the stop's photo when it has one", () => {
    const { container } = render(<StopPhoto name="Om Beach" type="view" photo={{ name: "commons:Om.jpg", source: "commons" }} />);
    expect(container.querySelector(".stop-photo img")?.getAttribute("alt")).toBe("Photo of Om Beach");
  });

  it("shows a drawing labelled Illustration, the same size as a photo, when it has none", () => {
    for (const type of ["sight", "food", "view", "walk"] as const) {
      const { container, unmount } = render(<StopPhoto name="X" type={type} />);
      expect(container.querySelector(".stop-photo.art svg")).toBeTruthy();
      expect(screen.getByText("Illustration")).toBeTruthy();
      unmount();
    }
  });

  it("lists show a small photo, or an icon", () => {
    const { container } = render(<><StopThumb type="food" /><StopThumb type="sight" photo={{ name: "commons:A.jpg", source: "commons" }} /></>);
    expect(container.querySelectorAll(".trip-thumb svg")).toHaveLength(1);
    expect(container.querySelectorAll(".trip-thumb img")).toHaveLength(1);
  });
});
