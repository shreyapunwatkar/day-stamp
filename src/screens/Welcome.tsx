import { useEffect, useState } from "react";
import { useApp } from "../store";
import { StampSet } from "../components/Photo";
import { GetApp } from "../components/GetApp";
import { authConfigured, redirectError, signInGoogle } from "../lib/firebase";

const GoogleLogo = () => (
  <svg className="g-logo" viewBox="0 0 48 48" aria-hidden>
    <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
    <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
    <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
    <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
  </svg>
);

/**
 * First screen: Google sign-in on top (only once it is set up), then a name-only guest option.
 * Until Firebase is configured there is nothing to sign in to, so only the name box shows.
 */
export function Welcome() {
  const { onSignedIn, continueAsGuest, user, account, go, needConnection, shared } = useApp();
  // A returning guest finds their name already filled in.
  const [guestName, setGuestName] = useState(account?.kind === "guest" ? account.name : "");
  const [guestError, setGuestError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  // Back from a redirect sign-in that failed: say why.
  useEffect(() => { let on = true; void redirectError().then((m) => on && m && setError(m)); return () => { on = false; }; }, []);

  const google = async () => {
    if (user) return go("home"); // already signed in on this device
    if (navigator.onLine === false) return needConnection(() => void google());
    setBusy(true);
    setError(undefined);
    try {
      const u = await signInGoogle();
      if (u) onSignedIn(u); // null: the page is going to Google and will come back signed in
    } catch (e) {
      if (!navigator.onLine || /no connection/i.test((e as Error).message)) return needConnection(() => void google());
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  // With Google on offer, the other way in is "as guest"; without it, it is simply the way in.
  const guestLabel = authConfigured || user ? "Continue as guest" : "Start planning";
  return (
    <main className="app no-tabs welcome">
      <StampSet page="welcome" />
      {/* The app's own icon, the same one people get on their home screen. */}
      <p className="brand" style={{ marginTop: 28 }}>
        <img className="brand-icon" src="icon.svg" alt="day.stamp" width={108} height={108} />
      </p>

      <h1 className="display" style={{ margin: "26px 0 10px" }}>
        Plan a day <em>that fits</em>
      </h1>
      {shared ? (
        <p className="notice shared-note" role="status" style={{ margin: "0 0 22px" }}>
          Someone shared a day plan for <b>{shared.place.split(",")[0]}</b> with you. Add your name below to open it.
        </p>
      ) : (
        <p className="small muted" style={{ margin: "0 0 22px" }}>
          Stops with times, rain options and a short-on-time version. Anything not yet checked carries a Verify tag.
        </p>
      )}


      {(authConfigured || user) && (
        <>
          <button className="btn block" style={{ marginTop: 16 }} disabled={busy} onClick={google}>
            <GoogleLogo /> {busy ? "One moment…" : user ? `Continue as ${user.name.split(" ")[0]}` : "Continue with Google"}
          </button>
          {error && <p className="notice err" role="alert">{error}</p>}
          <div className="divider">or</div>
        </>
      )}

      {/* Guest: a name only. No email, no password, and nothing leaves this device. */}
      <form
        aria-labelledby="guest-title"
        onSubmit={(e) => {
          e.preventDefault();
          setGuestError(continueAsGuest(guestName));
        }}
      >
        <h2 id="guest-title" className="sr-only">{guestLabel}</h2>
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
        <button className="btn dark block" style={{ marginTop: 14 }} type="submit">
          {guestLabel}
        </button>
        <p id="guest-note" className="small muted" style={{ marginTop: 12 }}>
          Your name and trips stay on this device.
        </p>
      </form>
      {authConfigured && <p className="small muted" style={{ marginTop: 6 }}>With Google, your trips are private to you and open on any device.</p>}
      {/* Installing should not wait until after sign-in: offer it on the very first screen too. */}
      <div className="welcome-getapp"><GetApp /></div>
      <nav className="legal-links" aria-label="Legal">
        <button type="button" className="linkish" onClick={() => go("privacy")}>Privacy policy</button>
        <button type="button" className="linkish" onClick={() => go("terms")}>Terms of use</button>
      </nav>
    </main>
  );
}
