import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import App from "../src/App";

/** The app always opens on Welcome. A stored guest name is pre-filled, so one tap reaches Setup. */
export async function openAsGuest(name = "Test") {
  localStorage.setItem("dp.guest", JSON.stringify({ name }));
  render(<App />);
  await userEvent.click(screen.getByRole("button", { name: /continue as guest/i }));
  await screen.findByLabelText(/type a place/i);
}
