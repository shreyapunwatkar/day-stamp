// @vitest-environment jsdom
// Days on Setup: type a number so a 15-day trip is not 15 taps.
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { DaysField } from "../src/components/DaysField";
import { MAX_DAYS } from "../src/lib/types";

afterEach(cleanup);

function Harness({ spy }: { spy: (n: number) => void }) {
  const [days, setDays] = useState(2);
  return <DaysField days={days} max={MAX_DAYS} onChange={(n) => { setDays(n); spy(n); }} />;
}

describe("Days field", () => {
  it("lets you type 15 days", async () => {
    const spy = vi.fn();
    render(<Harness spy={spy} />);
    const input = screen.getByRole("textbox", { name: /^days$/i }) as HTMLInputElement;
    await userEvent.clear(input);
    await userEvent.type(input, "15");
    expect(spy).toHaveBeenLastCalledWith(15);
    expect(input.value).toBe("15");
  });

  it("the + and − buttons still work", async () => {
    const spy = vi.fn();
    render(<Harness spy={spy} />);
    await userEvent.click(screen.getByRole("button", { name: "More days" }));
    expect(spy).toHaveBeenLastCalledWith(3);
    await userEvent.click(screen.getByRole("button", { name: "Fewer days" }));
    expect(spy).toHaveBeenLastCalledWith(2);
  });

  it("keeps the number between 1 and the longest trip", async () => {
    const spy = vi.fn();
    render(<Harness spy={spy} />);
    const input = screen.getByRole("textbox", { name: /^days$/i }) as HTMLInputElement;
    await userEvent.clear(input);
    await userEvent.type(input, "99");
    expect(spy).toHaveBeenLastCalledWith(MAX_DAYS);
    await userEvent.clear(input);
    await userEvent.tab();
    expect(input.value).toBe(String(MAX_DAYS));
  });
});
