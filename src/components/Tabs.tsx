import { useApp } from "../store";

export function Tabs() {
  const { screen, go } = useApp();
  const today = screen === "plan" || screen === "checkin";
  return (
    <nav className="tabs-wrap" aria-label="Trip">
      <div className="tabs">
        <button aria-current={today ? "page" : undefined} onClick={() => go("plan")}>Today</button>
        <button aria-current={screen === "nearby" ? "page" : undefined} onClick={() => go("nearby")}>Nearby</button>
      </div>
    </nav>
  );
}
