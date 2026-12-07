import { useEffect, useMemo, useState } from "react";
import { useApp } from "../store";
import { getNearby, mapsAvailable } from "../lib/api";
import { haversineKm, walkMinutes } from "../lib/planner";
import { findSampleCity } from "../data/sample";
import type { LatLng, Plan } from "../lib/types";
import { Tabs } from "../components/Tabs";

interface Item {
  id: string;
  name: string;
  kind: string;
  km: number;
  min: number;
  rating?: { value: string; source: string; checkedOn: string };
}

const roadKm = (a: LatLng, b: LatLng) => Math.round(haversineKm(a, b) * 1.3 * 10) / 10;

function fromPlanData(plan: Plan, at: LatLng): Item[] {
  const inPlan = new Set(plan.days.flatMap((d) => d.stops.map((s) => s.candidateId)));
  const pool = plan.pool
    .filter((c) => !inPlan.has(c.id))
    .map((c) => ({ id: c.id, name: c.name, kind: c.type, km: roadKm(at, c) }));
  const extras = (findSampleCity(plan.placeLabel)?.extras ?? []).map((e) => ({
    id: `x-${e.name}`, name: e.name, kind: "nearby", km: roadKm(at, { lat: e.at[0], lng: e.at[1] }),
  }));
  return [...pool, ...extras]
    .filter((x) => x.km <= 5)
    .sort((a, b) => a.km - b.km)
    .slice(0, 8)
    .map((x) => ({ ...x, min: walkMinutes(x.km) }));
}

export function Nearby() {
  const { plan, day, stopIdx, toggleNearby } = useApp();
  const [items, setItems] = useState<Item[] | null>(null);
  const [notice, setNotice] = useState<string>();

  const anchor = useMemo(() => {
    if (!plan) return undefined;
    const all = plan.days.flatMap((d) => d.stops);
    const d = plan.days[Math.min(day, plan.days.length - 1)];
    return all.find((s) => s.id === plan.checkedInStopId) ?? d.stops[stopIdx] ?? d.stops[0];
  }, [plan, day, stopIdx]);

  useEffect(() => {
    if (!plan || !anchor) return;
    let off = false;
    setItems(null);
    setNotice(undefined);
    (async () => {
      if (await mapsAvailable()) {
        try {
          const { places } = await getNearby(anchor);
          const list = places
            .filter((p) => p.name && p.name !== anchor.name)
            .map((p) => ({ id: p.id, name: p.name, kind: p.kind, km: roadKm(anchor, p), min: 0, rating: p.rating }))
            .map((x) => ({ ...x, min: walkMinutes(x.km) }))
            .sort((a, b) => a.km - b.km)
            .slice(0, 8);
          if (!off) setItems(list);
          return;
        } catch (e) {
          if (!off) setNotice(`Live nearby data is unavailable (${(e as Error).message}). Showing places from your plan's data.`);
        }
      } else if (!off) {
        setNotice("Google Maps isn't connected yet. Showing places from your plan's stored data.");
      }
      if (!off) setItems(fromPlanData(plan, anchor));
    })();
    return () => { off = true; };
  }, [plan?.id, anchor?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!plan) return null;
  const max = Math.max(0.5, ...(items ?? []).map((i) => i.km));
  const saved = new Set(plan.savedNearby.map((s) => s.id));

  return (
    <main className="app">
      <p className="eyebrow" style={{ margin: "40px 0 6px" }}>Near your stop{anchor ? `: ${anchor.name}` : ""}</p>
      <h1 className="display inline" style={{ fontSize: 36, marginBottom: 18 }}>Nearby <em>finds</em></h1>

      {notice && <p className="notice" role="status">{notice}</p>}
      {items === null ? (
        <p className="small muted" style={{ marginTop: 20 }}>Looking around…</p>
      ) : items.length === 0 ? (
        <p className="notice">Nothing found within about 5 km of this stop.</p>
      ) : (
        <div style={{ marginTop: 16 }}>
          {items.map((it) => {
            const isSaved = saved.has(it.id);
            return (
              <section key={it.id} className="glass card">
                <div className="near-card">
                  <div className="info">
                    <h3>{it.name}</h3>
                    <p>{it.km} km · {it.min} min walk (estimate)</p>
                    {it.rating && (
                      <div className="tags" style={{ marginTop: 6 }}>
                        <span className="tag checked">✓ {it.rating.value} · {it.rating.source} · {it.rating.checkedOn}</span>
                      </div>
                    )}
                  </div>
                  <button
                    className="save-btn"
                    aria-pressed={isSaved}
                    aria-label={`${isSaved ? "Unsave" : "Save"} ${it.name}`}
                    onClick={() => anchor && toggleNearby({ id: it.id, name: it.name, km: it.km, walkMinutes: it.min, nearStopId: anchor.id })}
                  >
                    {isSaved ? "Saved" : "Save"}
                  </button>
                </div>
                <div className="bar" aria-hidden><span style={{ width: `${Math.max(6, (1 - it.km / (max * 1.15)) * 100)}%` }} /></div>
              </section>
            );
          })}
        </div>
      )}
      <p className="small muted" style={{ margin: "16px 2px 0" }}>
        Bars show relative distance: longer is closer. Estimates only, so check hours before you go.
      </p>
      {plan.savedNearby.length > 0 && (
        <section style={{ marginTop: 22 }}>
          <div className="eyebrow" style={{ marginBottom: 8 }}>Saved ({plan.savedNearby.length})</div>
          <p className="small">{plan.savedNearby.map((s) => `${s.name} (~${s.km} km)`).join(" · ")}</p>
        </section>
      )}
      <Tabs />
    </main>
  );
}
