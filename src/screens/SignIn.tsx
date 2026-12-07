import { useState } from "react";
import { useApp } from "../store";
import { authConfigured, signInEmail, signInGoogle, signUpEmail } from "../lib/firebase";
import { Stamp } from "../components/Stamps";

const GoogleLogo = () => (
  <svg className="g-logo" viewBox="0 0 48 48" aria-hidden>
    <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
    <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
    <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
    <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
  </svg>
);

export function SignIn() {
  const { onSignedIn, plan } = useApp();
  const [mode, setMode] = useState<"in" | "up">("in");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  const attempt = async (fn: () => Promise<Parameters<typeof onSignedIn>[0]>) => {
    setBusy(true);
    setError(undefined);
    try {
      onSignedIn(await fn());
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="app no-tabs">
      <Stamp kind="wave" size="s2" style={{ top: 70, right: 24 }} />
      <div style={{ marginTop: 26 }}>
        <button className="pill small" onClick={() => history.back()}>← Back</button>
      </div>
      <p className="eyebrow" style={{ margin: "56px 0 6px" }}>Day plan account</p>
      <h1 className="display" style={{ fontSize: 40 }}>Save your <em>plans</em></h1>
      <p className="small muted" style={{ margin: "12px 0 22px" }}>
        {plan ? `Sign in to save your ${plan.placeLabel} plan and open it on any device.` : "Sign in to save plans and open them on any device."}
      </p>

      {!authConfigured && (
        <p className="notice err" role="alert">
          Accounts aren't set up on this copy of Day Plan yet, so sign-in and saving are unavailable. (Add the VITE_FIREBASE_* settings.)
        </p>
      )}

      <button className="btn block" style={{ marginTop: 16 }} disabled={busy || !authConfigured} onClick={() => attempt(signInGoogle)}>
        <GoogleLogo /> Continue with Google
      </button>

      <div className="divider">or with email</div>

      <div className="seg" role="group" aria-label="Account">
        <button aria-pressed={mode === "in"} onClick={() => setMode("in")}>Sign in</button>
        <button aria-pressed={mode === "up"} onClick={() => setMode("up")}>Create account</button>
      </div>

      <form
        style={{ marginTop: 14 }}
        onSubmit={(e) => {
          e.preventDefault();
          attempt(() => (mode === "up" ? signUpEmail(name.trim(), email.trim(), password) : signInEmail(email.trim(), password)));
        }}
      >
        {mode === "up" && (
          <label className="glass field">
            <span className="eyebrow">Name</span>
            <input type="text" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" required placeholder="Your name" />
          </label>
        )}
        <label className="glass field">
          <span className="eyebrow">Email</span>
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" required placeholder="you@example.com" />
        </label>
        <label className="glass field">
          <span className="eyebrow">Password</span>
          <input
            type="password" value={password} onChange={(e) => setPassword(e.target.value)} required minLength={6}
            autoComplete={mode === "up" ? "new-password" : "current-password"} placeholder={mode === "up" ? "At least 6 characters" : "Password"}
          />
        </label>
        {error && <p className="notice err" role="alert">{error}</p>}
        <button className="btn dark block" style={{ marginTop: 18, height: 62 }} type="submit" disabled={busy || !authConfigured}>
          {busy ? "One moment…" : mode === "up" ? "Create account" : "Sign in"}
        </button>
      </form>
      <p className="small muted" style={{ marginTop: 16 }}>We only use your email for your account. Plans are private to you.</p>
    </main>
  );
}
