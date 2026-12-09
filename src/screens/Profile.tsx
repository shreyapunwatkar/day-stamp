import { BackButton } from "../components/BackButton";
import { useState } from "react";
import { useApp } from "../store";
import { TripList } from "../components/Trips";
import { NavBar } from "../components/NavBar";
import { THEMES, themeLabel, type Theme } from "../lib/themes";
import { authConfigured } from "../lib/firebase";

/** Name, account type, theme, last trip, past trips and Sign out. Sign out asks before deleting anything. */
export function Profile() {
  const { account, savedPlans, plan, deleteTrip, signOut, deviceTrips, theme, setTheme, go } = useApp();
  const [asking, setAsking] = useState(false);
  if (!account) return null;
  const initial = Array.from(account.name.trim())[0]?.toUpperCase() ?? "?";
  const guest = account.kind === "guest";
  const scope = guest ? "device" : "account";
  const past = savedPlans.filter((p) => p.id !== plan?.id);

  return (
    <main className="app has-tabs">
      <BackButton to="home" label="Home" />
      <section className="profile-card glass" aria-label="Profile" style={{ marginTop: 16 }}>
        <span className="avatar big" aria-hidden>{initial}</span>
        <div>
          <h1 className="serif profile-name">{account.name}</h1>
          <p className="small muted" style={{ margin: 0 }}>{guest ? "Guest on this device" : "Google account"}</p>
        </div>
      </section>

      <label className="glass field theme-field">
        <span className="eyebrow">Theme</span>
        <select value={theme} onChange={(e) => setTheme(e.target.value as Theme)}>
          {THEMES.map((t) => <option key={t} value={t}>{themeLabel(t)}</option>)}
        </select>
      </label>

      {plan && (
        <section aria-labelledby="last-title" style={{ marginTop: 26 }}>
          <h2 id="last-title" className="eyebrow" style={{ margin: "0 2px 10px" }}>Last trip</h2>
          <TripList trips={[plan]} onDelete={(p) => void deleteTrip(p)} scope={scope} empty="" />
        </section>
      )}
      <section aria-labelledby="trips-title" style={{ marginTop: plan ? 20 : 26 }}>
        {/* "No trips yet" only when there are no trips at all. */}
        {(past.length > 0 || !plan) && (
          <>
            <h2 id="trips-title" className="eyebrow" style={{ margin: "0 2px 10px" }}>Past trips</h2>
            <TripList trips={past} onDelete={(p) => void deleteTrip(p)} scope={scope} empty="No trips yet" />
          </>
        )}
        <p className="small muted" data-testid="delete-note" style={{ margin: "12px 2px 0" }}>
          {guest ? "Delete removes a trip from this device only." : "Delete removes a trip from your Google account, on all your devices."}
        </p>
        {guest && authConfigured && (
          <p className="small muted" data-testid="guest-note" style={{ margin: "6px 2px 0" }}>
            Guest trips stay on this device unless you continue with Google.
          </p>
        )}
      </section>

      <button type="button" className="btn block" style={{ marginTop: 26 }} onClick={() => (deviceTrips > 0 ? setAsking(true) : void signOut())}>
        Sign out
      </button>

      <nav className="legal-links" aria-label="Legal">
        <button type="button" className="linkish" onClick={() => go("privacy")}>Privacy policy</button>
        <button type="button" className="linkish" onClick={() => go("terms")}>Terms of use</button>
      </nav>

      {asking && (
        <>
          <div className="scrim" onClick={() => setAsking(false)} />
          <div className="sheet" role="alertdialog" aria-modal="true" aria-labelledby="so-title" aria-describedby="so-desc">
            <div className="handle" />
            <h2 id="so-title" className="serif">Sign out</h2>
            <p id="so-desc" className="small muted" style={{ margin: "8px 0 16px" }}>
              {guest ? "Your name will be removed from this device. " : ""}
              {deviceTrips} trip{deviceTrips === 1 ? " is" : "s are"} saved on this device. Keep {deviceTrips === 1 ? "it" : "them"}, or delete {deviceTrips === 1 ? "it" : "them"} from this device?
              {guest ? "" : " Your Google account isn't affected."}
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
      <NavBar />
    </main>
  );
}
