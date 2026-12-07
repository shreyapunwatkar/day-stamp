import { useApp } from "../store";

/** The same bottom bar on Home, Plan (and its check-in and nearby pages) and Profile. */
export function NavBar() {
  const { screen, go, plan } = useApp();
  const current = screen === "home" ? "home" : screen === "profile" ? "profile" : "plan";
  const item = (id: "home" | "plan" | "profile", label: string, onClick: () => void) => (
    <button type="button" aria-current={current === id ? "page" : undefined} onClick={onClick}>
      {label}
    </button>
  );
  return (
    <nav className="tabs-wrap" aria-label="Main">
      <div className="tabs">
        {item("home", "Home", () => go("home"))}
        {/* Plan opens the current trip, or Setup when there is none. */}
        {item("plan", "Plan", () => go(plan ? "plan" : "setup"))}
        {item("profile", "Profile", () => go("profile"))}
      </div>
    </nav>
  );
}
