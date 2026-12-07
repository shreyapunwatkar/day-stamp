import { useApp } from "../store";
import { Stamp } from "../components/Stamps";
import { GuestNote, LastTripCard, ProfileButton, TripList } from "../components/Trips";
import { ThemeButton } from "./Setup";

/** Returning users open here: the last trip, a new trip, and past trips. */
export function Home() {
  const { account, savedPlans, plan, continueLastTrip, go } = useApp();
  if (!account) return null;
  const first = account.name.trim().split(/\s+/)[0];
  return (
    <main className="app no-tabs">
      <Stamp kind="hills" size="s2" style={{ top: -26, left: 2 }} />
      <header className="header" style={{ marginTop: 30, zIndex: 4 }}>
        <span className="eyebrow">Day plan</span>
        <span className="header-actions">
          <ThemeButton />
          <ProfileButton />
        </span>
      </header>

      <h1 className="display" style={{ margin: "40px 0 22px" }}>
        Welcome back, <em>{first}</em>
      </h1>

      {plan && <LastTripCard onOpen={() => continueLastTrip()} />}

      <button type="button" className="btn dark block" style={{ marginTop: plan ? 14 : 0, height: 60 }} onClick={() => go("setup")}>
        Plan a new trip
      </button>

      <section aria-labelledby="past-title" style={{ marginTop: 30 }}>
        <h2 id="past-title" className="eyebrow" style={{ margin: "0 2px 10px" }}>Past trips</h2>
        <TripList trips={savedPlans} empty="No saved trips yet. Make a plan and tap Save plan, and it shows up here." />
        <GuestNote />
      </section>
    </main>
  );
}
