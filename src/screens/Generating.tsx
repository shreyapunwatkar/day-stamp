import { useEffect } from "react";
import { useApp } from "../store";
import { STEPS } from "../lib/generate";
import { NavBar } from "../components/NavBar";
import { CrashView } from "../components/StatusScreen";

export function Generating() {
  const { gen, input, retry, online, needConnection } = useApp();
  const name = gen.target.split(",")[0] || "your trip";
  const pct = Math.round(((gen.step + 1) / STEPS.length) * 100);
  const still = typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches;
  const route = "M24 150 C60 130 80 70 120 64 S170 120 220 112 S270 40 330 26";
  // Offline: the "No connection" screen, which tries again once back online.
  useEffect(() => {
    if (gen.error && !online) needConnection(() => void retry());
  }, [gen.error, online]); // eslint-disable-line react-hooks/exhaustive-deps
  if (gen.error) return online ? <CrashView onRetry={() => void retry()} /> : null;
  return (
    <main className="app has-tabs">
      <div className="gen" aria-live="polite">
        <svg viewBox="0 0 354 180" aria-hidden>
          <path className="route" d={route} />
          <circle className="node" cx="24" cy="150" r="9" />
          <circle className="node" cx="120" cy="64" r="9" />
          <circle className="node" cx="220" cy="112" r="9" />
          <circle className="goal" cx="330" cy="26" r="10" />
          {!still && (
            <circle className="traveller" r="6">
              <animateMotion dur="2.6s" repeatCount="indefinite" path={route} />
            </circle>
          )}
        </svg>
        <h1 className="serif">Planning {name}</h1>
          <>
            <p className="small muted" style={{ margin: 0 }}>{STEPS[gen.step]}</p>
            <div className="progress" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Planning progress">
              <span style={{ width: `${pct}%` }} />
            </div>
            <p className="small muted" style={{ margin: "34px 24px 0" }}>
              {input.days} day{input.days > 1 ? "s" : ""} planned. Each stop comes with its reason and a rain fallback.
            </p>
          </>
      </div>
      <NavBar />
    </main>
  );
}
