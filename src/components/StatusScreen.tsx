import { Component, type ErrorInfo, type ReactNode } from "react";
import { useApp } from "../store";
import { NavBar } from "./NavBar";

/** A broken route: two stops with a gap where the connection should be. */
const OfflineArt = () => (
  <svg viewBox="0 0 240 120" className="status-art" aria-hidden>
    <path d="M24 92 C60 92 70 40 104 40" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" strokeDasharray="1 11" />
    <path d="M140 40 C176 40 184 92 216 92" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" strokeDasharray="1 11" />
    <circle cx="24" cy="92" r="10" fill="currentColor" />
    <circle cx="216" cy="92" r="11" fill="var(--accent)" stroke="currentColor" strokeWidth="3" />
    <path d="M112 30 l16 20 M128 30 l-16 20" stroke="currentColor" strokeWidth="4" strokeLinecap="round" />
  </svg>
);

/** A postcard with a torn corner. */
const CrashArt = () => (
  <svg viewBox="0 0 240 120" className="status-art" aria-hidden>
    <path d="M62 14 H178 V70 L160 82 L170 92 L152 106 H62 Z" fill="var(--card-strong)" stroke="currentColor" strokeWidth="3" strokeLinejoin="round" />
    <path d="M186 78 L198 88 L182 102" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
    <path d="M80 40 H140 M80 56 H124 M80 72 H132" stroke="currentColor" strokeWidth="4" strokeLinecap="round" opacity=".55" />
    <rect x="148" y="26" width="18" height="22" rx="2" fill="var(--accent)" stroke="currentColor" strokeWidth="2" />
  </svg>
);

interface Action { label: string; onClick: () => void }

/** One message, one primary button, an optional way back. */
export function StatusView({ kind, title, text, primary, secondary, tabs }: {
  kind: "offline" | "crash";
  title: string;
  text: string;
  primary: Action;
  secondary?: Action;
  tabs?: ReactNode;
}) {
  return (
    <main className={`app ${tabs ? "has-tabs" : "no-tabs"}`}>
      <div className="status" role={kind === "crash" ? "alert" : "status"}>
        {kind === "offline" ? <OfflineArt /> : <CrashArt />}
        <h1 className="serif">{title}</h1>
        <p className="small muted">{text}</p>
        <button type="button" className="btn dark block" onClick={primary.onClick}>{primary.label}</button>
        {secondary && <button type="button" className="btn block" style={{ marginTop: 10 }} onClick={secondary.onClick}>{secondary.label}</button>}
      </div>
      {tabs}
    </main>
  );
}

/** "No connection": shown when something that needs the internet was asked for while offline. */
export function OfflineScreen() {
  const { account, retryConnection, leaveOffline, setToast } = useApp();
  return (
    <StatusView
      kind="offline"
      title="No connection"
      text="This needs the internet. Your trips on this device still open, and Goa, Jaipur and general plans work offline."
      primary={{ label: "Try again", onClick: () => { if (!retryConnection()) setToast("Still offline. Check your Wi-Fi or mobile data."); } }}
      secondary={{ label: account ? "Back" : "Back to start", onClick: leaveOffline }}
      tabs={account ? <NavBar /> : undefined}
    />
  );
}

/** "Something went wrong" with a way out. Used by the error boundary and by a failed plan. */
export function CrashView({ onRetry, retryLabel = "Try again" }: { onRetry: () => void; retryLabel?: string }) {
  const { account, go } = useApp();
  return (
    <StatusView
      kind="crash"
      title="Something went wrong"
      text="Sorry, that didn't work. Your saved trips are safe. Try again, or go back to Home."
      primary={{ label: retryLabel, onClick: onRetry }}
      secondary={{ label: account ? "Go to Home" : "Back to start", onClick: () => go(account ? "home" : "welcome") }}
      tabs={account ? <NavBar /> : undefined}
    />
  );
}

/**
 * Catches a screen that fails to render and shows "Something went wrong" instead of a blank page.
 * `fallback` gets a reset function; `resetKey` changing (a new screen) clears the error.
 */
export class ErrorBoundary extends Component<
  { children: ReactNode; resetKey?: string; fallback: (reset: () => void) => ReactNode },
  { failed: boolean; key?: string }
> {
  state = { failed: false, key: this.props.resetKey };
  static getDerivedStateFromError() { return { failed: true }; }
  static getDerivedStateFromProps(p: { resetKey?: string }, s: { failed: boolean; key?: string }) {
    return p.resetKey !== s.key ? { failed: false, key: p.resetKey } : null;
  }
  componentDidCatch(e: Error, info: ErrorInfo) {
    // No reporting service: keep it in the browser console only.
    console.error("[day-plan]", e.message, info.componentStack);
  }
  render() {
    return this.state.failed ? this.props.fallback(() => this.setState({ failed: false })) : this.props.children;
  }
}

/** Last resort outside the app state: a plain page with a reload button. */
export function FatalFallback() {
  return (
    <main className="app no-tabs">
      <div className="status" role="alert">
        <CrashArt />
        <h1 className="serif">Something went wrong</h1>
        <p className="small muted">Sorry, the app couldn't start. Your saved trips are safe on this device.</p>
        <button type="button" className="btn dark block" onClick={() => location.reload()}>Reload</button>
      </div>
    </main>
  );
}
