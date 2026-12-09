import { BackButton } from "../components/BackButton";
import { StopThumb } from "../components/Photo";
import { useEffect, useState } from "react";
import { useApp } from "../store";
import type { Stop } from "../lib/types";
import { fmtTime } from "../lib/planner";
import { mapsSource, staticMapUrl } from "../lib/api";
import { legText } from "../components/Trust";
import { NavBar } from "../components/NavBar";
import { directionsUrl } from "../lib/directions";

/** Small map for the Today screen only. A Google static map with Google data, a schematic otherwise. */
function TodayMap({ stops, here }: { stops: Stop[]; here: number }) {
  const [live, setLive] = useState<boolean | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => { void mapsSource().then((s) => setLive(s === "google")); }, []);
  if (!stops.length || live === null) return <div className="map" aria-hidden />;

  if (live && !failed) {
    return (
      <div className="map">
        <img src={staticMapUrl(stops, here >= 0 ? here : undefined)} alt={`Map of today's ${stops.length} stops`} onError={() => setFailed(true)} />
        <span className="note">Map: Google</span>
      </div>
    );
  }
  const lats = stops.map((s) => s.lat), lngs = stops.map((s) => s.lng);
  const [minLat, maxLat, minLng, maxLng] = [Math.min(...lats), Math.max(...lats), Math.min(...lngs), Math.max(...lngs)];
  const W = 340, H = 180, pad = 28;
  const sx = (lng: number) => pad + ((lng - minLng) / (maxLng - minLng || 1)) * (W - pad * 2);
  const sy = (lat: number) => H - pad - ((lat - minLat) / (maxLat - minLat || 1)) * (H - pad * 2);
  // A general plan has no real locations: show the stops in order along a line instead.
  const flat = maxLat === minLat && maxLng === minLng;
  const pts = stops.map((s, i) => (flat ? [pad + (i / Math.max(1, stops.length - 1)) * (W - pad * 2), H / 2] as const : [sx(s.lng), sy(s.lat)] as const));
  return (
    <div className="map">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Sketch of today's ${stops.length} stops, not to scale`}>
        <polyline points={pts.map((p) => p.join(",")).join(" ")} fill="none" stroke="currentColor" strokeWidth="2.5" strokeDasharray="1 8" strokeLinecap="round" style={{ color: "var(--ink)" }} />
        {pts.map(([x, y], i) => (
          <g key={i}>
            <circle cx={x} cy={y} r={i === here ? 13 : 10} fill={i === here ? "var(--accent)" : "var(--strong)"} stroke="var(--ink)" strokeWidth={i === here ? 2 : 0} />
            <text x={x} y={y + 4} textAnchor="middle" fontSize="11" fontWeight="700" fill={i === here ? "#12131f" : "var(--on-strong)"}>{i + 1}</text>
          </g>
        ))}
      </svg>
      <span className="note">Sketch, not to scale</span>
    </div>
  );
}

export function CheckIn() {
  const { plan, day, checkIn, go } = useApp();
  if (!plan) return null;
  const d = plan.days[Math.min(day, plan.days.length - 1)];
  const hereIdx = d.stops.findIndex((s) => s.id === plan.checkedInStopId);
  const here = hereIdx >= 0 ? d.stops[hereIdx] : undefined;
  const next = here ? d.stops[hereIdx + 1] : undefined;
  const real = plan.origin !== "general";
  const pick = (id: string) => {
    checkIn(id);
    window.scrollTo?.({ top: 0, behavior: "smooth" });
  };

  return (
    <main className="app has-tabs">
      <BackButton to="plan" label="Plan" />
      <p className="eyebrow" style={{ margin: "18px 0 6px" }}>Day {d.index + 1} · check in</p>
      <h1 className="display inline" style={{ fontSize: 28 }}>Where are you <em>now?</em></h1>
      <p className="small muted" style={{ margin: "8px 0 18px" }}>
        Tap the stop you're at. You'll see your next stop, the way there and places close by. Nothing is tracked.
      </p>

      {here && (
        <section className="glass card here-card" aria-live="polite" aria-label="You're here">
          <div className="eyebrow">You're here</div>
          <h2 className="serif">{here.name}</h2>
          {next ? (
            <>
              <p className="next">Next: <b>{next.name}</b> at {fmtTime(next.start)}</p>
              {next.leg && <p className="small muted" style={{ margin: 0 }}>{legText(next.leg)}</p>}
            </>
          ) : (
            <p className="next">That's the last stop of the day. Nice work.</p>
          )}
          <TodayMap stops={d.stops} here={hereIdx} />
          <div className="here-actions">
            {next && real && (
              <a className="btn dark" href={directionsUrl(next, here)} target="_blank" rel="noopener noreferrer">Directions to next stop</a>
            )}
            <button className="btn" onClick={() => go("nearby")}>Places nearby</button>
          </div>
        </section>
      )}

      <div role="radiogroup" aria-label="Stop you're at">
        {d.stops.map((s, i) => (
          <button key={s.id} role="radio" aria-checked={s.id === plan.checkedInStopId} className="glass list-row" onClick={() => pick(s.id)}>
            <span className="radio" aria-hidden />
            <StopThumb photo={s.photo} type={s.type} />
            <span className="name">{s.name}</span>
            <span className="meta">{i === hereIdx ? "HERE" : `${fmtTime(s.start)}`}</span>
          </button>
        ))}
      </div>
      <NavBar />
    </main>
  );
}
