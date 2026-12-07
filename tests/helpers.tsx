import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import App from "../src/App";

/** A returning guest opens on Home; "Plan a new trip" reaches Setup. */
export async function openAsGuest(name = "Test") {
  localStorage.setItem("dp.guest", JSON.stringify({ name }));
  render(<App />);
  await userEvent.click(await screen.findByRole("button", { name: /plan a new trip/i }));
  await screen.findByLabelText(/type a place/i);
}

/** The last trip lives in Profile now: open the Profile tab, then Open under "Last trip". */
export async function openLastTrip() {
  await userEvent.click(await screen.findByRole("button", { name: "Profile" }));
  const last = screen.getByRole("heading", { name: "Last trip" }).parentElement!;
  await userEvent.click(within(last).getByRole("button", { name: /^Open / }));
}
