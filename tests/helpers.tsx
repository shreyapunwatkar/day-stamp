import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import App from "../src/App";

/** A returning guest opens on Home; "Plan a new trip" reaches Setup. */
export async function openAsGuest(name = "Test") {
  localStorage.setItem("dp.guest", JSON.stringify({ name }));
  render(<App />);
  await userEvent.click(await screen.findByRole("button", { name: /plan a new trip/i }));
  await screen.findByLabelText(/type a place/i);
}
