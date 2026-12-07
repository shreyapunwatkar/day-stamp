import { useState } from "react";
import { useApp } from "../store";
import { authConfigured, signInGoogle } from "../lib/firebase";
import { Stamp } from "../components/Stamps";
import { ThemeButton } from "./Setup";
import { normalizeParty, partyLabel } from "../lib/party";

const GoogleLogo = () => (
  <svg className="g-logo" viewBox="0 0 48 48" aria-hidden>
    <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
    <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
    <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
    <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
  </svg>
);

/** First screen: Google sign-in on top, then a name-only guest option. */
export function Welcome() {
  const { onSignedIn, continueAsGuest, user, account, plan, continueLastTrip, go } = useApp();
  // A returning guest finds their name already filled in.
  const [guestName, setGuestName] = useState(account?.kind === "guest" ? account.name : "");
  const [waiting, setWaiting] = useState(false); // "Continue last trip" tapped before choosing an option
  const [guestError, setGuestError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  const google = async () => {
    if (user) return go("setup"); // already signed in on this device
    setBusy(true);
    setError(undefined);
    try {
      onSignedIn(await signInGoogle());
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="app no-tabs welcome">
      <Stamp kind="sun" size="s2" style={{ top: 96, right: 22 }} />
      <Stamp kind="hills" size="s2" style={{ top: -26, left: 2 }} />
      <header className="header" style={{ marginTop: 30, zIndex: 4 }}>
        <span className="eyebrow">Day plan</span>
        <ThemeButton />
      </header>

      <h1 className="display" style={{ margin: "54px 0 10px" }}>
        Plan a day <em>that fits</em>
      </h1>
      <p className="small muted" style={{ margin: "0 0 22px" }}>
        Stops with times, rain options and a short-on-time version. Anything not yet checked carries a Verify tag.
      </p>

      {plan && (
        <section aria-label="Your last trip" style={{ marginBottom: 18 }}>
          <button
            type="button"
            className="glass last-trip"
            onClick={() => {
              if (continueLastTrip()) return;
              setWaiting(true);
              document.getElementById("guest-name")?.focus();
            }}
          >
            <span className="eyebrow">Your last trip</span>
            <span className="serif lt-place">{plan.placeLabel}</span>
            <span className="small muted">
              {plan.days.length} day{plan.days.length === 1 ? "" : "s"} · {partyLabel(normalizeParty(plan.input.party))}
            </span>
            <span className="lt-cta">Continue last trip <span aria-hidden>→</span></span>
          </button>
          {waiting && (
            <p className="notice" role="status">Continue with Google or as a guest, and your {plan.placeLabel} trip opens.</p>
          )}
        </section>
      )}

      {!authConfigured && !user && (
        <p className="notice" role="status">Google sign-in isn't connected yet. You can continue as a guest.</p>
      )}

      <button className="btn block" style={{ marginTop: 16 }} disabled={busy || (!authConfigured && !user)} onClick={google}>
        <GoogleLogo /> {busy ? "One moment…" : user ? `Continue as ${user.name.split(" ")[0]}` : "Continue with Google"}
      </button>
      {error && <p className="notice err" role="alert">{error}</p>}

      <div className="divider">or</div>

      {/* Guest: a name only. No email, no password, and nothing leaves this device. */}
      <form
        aria-labelledby="guest-title"
        onSubmit={(e) => {
          e.preventDefault();
          setGuestError(continueAsGuest(guestName));
        }}
      >
        <h2 id="guest-title" className="sr-only">Continue as guest</h2>
        <label className="glass field">
          <span className="eyebrow">Your name</span>
          <input
            id="guest-name"
            type="text"
            value={guestName}
            onChange={(e) => { setGuestName(e.target.value); setGuestError(undefined); }}
            placeholder="What should we call you?"
            autoComplete="given-name"
            maxLength={60}
            aria-invalid={!!guestError}
            aria-describedby={guestError ? "guest-error" : "guest-note"}
          />
        </label>
        {guestError && <p id="guest-error" className="notice err" role="alert">{guestError}</p>}
        <button className="btn dark block" style={{ marginTop: 14, height: 60 }} type="submit">
          Continue as guest
        </button>
        <p id="guest-note" className="small muted" style={{ marginTop: 12 }}>
          Your name is saved on this device only. As a guest, plans you save stay on this device.
        </p>
      </form>
      <p className="small muted" style={{ marginTop: 8 }}>With Google, plans you save are private to you and open on any device.</p>
    </main>
  );
}
