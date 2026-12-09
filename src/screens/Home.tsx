import { useApp } from "../store";
import { StampSet } from "../components/Photo";
import { NavBar } from "../components/NavBar";
import { GetApp } from "../components/GetApp";

/** Returning users open here. The one thing on Home is Plan a new trip; trips live in Profile. */
export function Home() {
  const { account, savedPlans, plan, go } = useApp();
  if (!account) return null;
  const first = account.name.trim().split(/\s+/)[0];
  return (
    <main className="app has-tabs">
      {/* Postcards of real places in the page's empty spaces, clear of every word and control. */}
      <StampSet page="home" />
      <p className="brand" style={{ marginTop: 28 }}><img className="brand-icon" src="icon.svg" alt="day.stamp" width={96} height={96} /></p>
      <h1 className="display" style={{ margin: "34px 0 12px" }}>
        Welcome back, <em>{first}</em>
      </h1>
      <p className="muted" style={{ margin: "0 2px 26px", fontSize: 14, lineHeight: 1.5 }}>
        Tell us where and for how long, and you'll get a day plan that fits.
      </p>

      <button type="button" className="btn dark block" style={{ height: 60 }} onClick={() => go("setup")}>
        Plan a new trip
      </button>
      <GetApp />

      {savedPlans.length > 0 && (
        <p className="small muted" style={{ margin: "18px 2px 0", textAlign: "center" }}>
          Your last trip and past trips are in Profile.{" "}
          <button type="button" className="linkish inline" onClick={() => go("profile")}>Open Profile</button>
        </p>
      )}
      <NavBar />
    </main>
  );
}
