import { useState } from "react";
import { useApp } from "../store";
import { GuestNote, TripList } from "../components/Trips";

/** Name, past trips (open or delete) and Sign out, which asks before deleting anything. */
export function Profile() {
  const { account, savedPlans, deleteTrip, signOut, deviceTrips, go } = useApp();
  const [asking, setAsking] = useState(false);
  if (!account) return null;
  const initial = Array.from(account.name.trim())[0]?.toUpperCase() ?? "?";
  const guest = account.kind === "guest";

  const startSignOut = () => {
    if (deviceTrips > 0) setAsking(true); // ask before anything on this device is deleted
    else void signOut();
  };

  return (
    <main className="app no-tabs">
      <div style={{ marginTop: 26 }}>
        <button className="pill small" onClick={() => go("home")}>← Home</button>
      </div>

      <section className="profile-card glass" aria-label="Profile">
        <span className="avatar big" aria-hidden>{initial}</span>
        <div>
          <h1 className="serif profile-name">{account.name}</h1>
          <p className="small muted" style={{ margin: 0 }}>
            {guest ? "Guest on this device · name only" : "Signed in with Google"}
          </p>
        </div>
      </section>

      <section aria-labelledby="trips-title" style={{ marginTop: 26 }}>
        <h2 id="trips-title" className="eyebrow" style={{ margin: "0 2px 10px" }}>Past trips</h2>
        <TripList trips={savedPlans} onDelete={(p) => void deleteTrip(p)} scope={guest ? "device" : "account"} empty="No saved trips yet." />
        <p className="small muted" data-testid="delete-note" style={{ margin: "12px 2px 0" }}>
          {guest
            ? `Delete removes a trip from this device only. These are the trips saved under "${account.name}"; trips saved under other names on this device aren't shown here and aren't affected.`
            : "Delete removes a trip from your Google account, not just this device, so it's gone on all your devices. It can't be undone."}
        </p>
        <GuestNote />
      </section>

      <button type="button" className="btn block" style={{ marginTop: 28 }} onClick={startSignOut}>
        Sign out
      </button>
      <p className="small muted" style={{ marginTop: 10 }}>
        {guest
          ? "Signing out removes your name from this device. We'll ask before deleting any trips."
          : "Signing out keeps your plans in your Google account. If a trip is open on this device, we'll ask whether to keep it here."}
      </p>

      {asking && (
        <>
          <div className="scrim" onClick={() => setAsking(false)} />
          <div className="sheet" role="alertdialog" aria-modal="true" aria-labelledby="so-title" aria-describedby="so-desc">
            <div className="handle" />
            <h2 id="so-title" className="serif">Sign out</h2>
            <p id="so-desc" className="small muted" style={{ margin: "8px 0 16px" }}>
              {guest ? "Your name will be removed from this device. " : ""}
              {deviceTrips} trip{deviceTrips === 1 ? " is" : "s are"} saved on this device. Keep {deviceTrips === 1 ? "it" : "them"} for next time, or delete {deviceTrips === 1 ? "it" : "them"} from this device?
              {guest ? "" : " Plans in your Google account aren't affected."}
            </p>
            <button type="button" className="btn dark block" onClick={() => { setAsking(false); void signOut({ deleteTrips: false }); }}>
              Sign out, keep trips
            </button>
            <button type="button" className="btn block danger" style={{ marginTop: 10 }} onClick={() => { setAsking(false); void signOut({ deleteTrips: true }); }}>
              Sign out and delete trips
            </button>
            <button type="button" className="btn block ghost" style={{ marginTop: 10 }} onClick={() => setAsking(false)}>
              Cancel
            </button>
          </div>
        </>
      )}
    </main>
  );
}
