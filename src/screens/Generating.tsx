import { useApp } from "../store";
import { STEPS } from "../lib/generate";

export function Generating() {
  const { gen, input, go, retry } = useApp();
  const name = gen.target.split(",")[0] || "your trip";
  const pct = gen.error ? 100 : Math.round(((gen.step + 1) / STEPS.length) * 100);
  const still = typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches;
  const route = "M24 150 C60 130 80 70 120 64 S170 120 220 112 S270 40 330 26";
  return (
    <main className="app no-tabs">
      <div className="gen" aria-live="polite">
        <svg viewBox="0 0 354 180" aria-hidden>
          <path className="route" d={route} />
          <circle className="node" cx="24" cy="150" r="9" />
          <circle className="node" cx="120" cy="64" r="9" />
          <circle className="node" cx="220" cy="112" r="9" />
          <circle className="goal" cx="330" cy="26" r="10" />
          {!gen.error && !still && (
            <circle className="traveller" r="6">
              <animateMotion dur="2.6s" repeatCount="indefinite" path={route} />
            </circle>
          )}
        </svg>
        <h1 className="serif">Planning {name}</h1>
        {gen.error ? (
          <>
            <p className="notice err" role="alert">{gen.error}</p>
            <div className="stack" style={{ marginTop: 18 }}>
              <button className="btn dark block" onClick={() => void retry()}>Try again</button>
              <button className="btn block" onClick={() => go("setup")}>Change the place</button>
            </div>
          </>
        ) : (
          <>
            <p className="small muted" style={{ margin: 0 }}>{STEPS[gen.step]}</p>
            <div className="progress" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Planning progress">
              <span style={{ width: `${pct}%` }} />
            </div>
            <p className="small muted" style={{ margin: "34px 24px 0" }}>
              {input.days} day{input.days > 1 ? "s" : ""} planned. Each stop comes with its reason and a rain fallback.
            </p>
          </>
        )}
      </div>
    </main>
  );
}
