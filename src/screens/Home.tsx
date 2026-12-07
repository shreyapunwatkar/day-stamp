import { useApp } from "../store";
import { Stamp } from "../components/Stamps";
import { LastTripCard, TripList } from "../components/Trips";
import { NavBar } from "../components/NavBar";

/** Returning users open here. One primary button: Plan a new trip. */
export function Home() {
  const { account, savedPlans, plan, continueLastTrip, go } = useApp();
  if (!account) return null;
  const first = account.name.trim().split(/\s+/)[0];
  return (
    <main className="app has-tabs">
      {/* The one decorative element, top right, clear of the heading and every control. */}
      <Stamp kind="hills" size="s2" className="deco" style={{ top: 18, right: 14 }} />
      <p className="eyebrow" style={{ marginTop: 34 }}>Day plan</p>
      <h1 className="display" style={{ margin: "34px 0 22px" }}>
        Welcome back, <em>{first}</em>
      </h1>

      {plan && <LastTripCard onOpen={continueLastTrip} />}

      <button type="button" className="btn dark block" style={{ marginTop: plan ? 14 : 0, height: 60 }} onClick={() => go("setup")}>
        Plan a new trip
      </button>

      <section aria-labelledby="past-title" style={{ marginTop: 30 }}>
        <h2 id="past-title" className="eyebrow" style={{ margin: "0 2px 10px" }}>Past trips</h2>
        <TripList trips={savedPlans} empty="No trips yet" />
      </section>
      <NavBar />
    </main>
  );
}
