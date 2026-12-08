import { useApp } from "../store";
import { PhotoStamp } from "../components/Photo";
import { NavBar } from "../components/NavBar";

/** Returning users open here. The one thing on Home is Plan a new trip; trips live in Profile. */
export function Home() {
  const { account, savedPlans, plan, go } = useApp();
  if (!account) return null;
  const first = account.name.trim().split(/\s+/)[0];
  return (
    <main className="app has-tabs">
      {/* The one decorative element, top right, clear of the heading and every control. */}
      {/* A photo of the last trip's place (or a default place) as a stamp, top right. */}
      <PhotoStamp place={(plan ?? savedPlans[0])?.placeLabel} photo={(plan ?? savedPlans[0])?.photo} />
      <p className="eyebrow" style={{ marginTop: 34 }}>Day plan</p>
      <h1 className="display" style={{ margin: "34px 0 12px" }}>
        Welcome back, <em>{first}</em>
      </h1>
      <p className="muted" style={{ margin: "0 2px 26px", fontSize: 15, lineHeight: 1.5 }}>
        Tell us where and for how long, and you'll get a day plan that fits.
      </p>

      <button type="button" className="btn dark block" style={{ height: 60 }} onClick={() => go("setup")}>
        Plan a new trip
      </button>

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
