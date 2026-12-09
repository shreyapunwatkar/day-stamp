import { useEffect, useMemo, useState } from "react";
import { useApp } from "../store";
import { getNearby, mapsAvailable } from "../lib/api";
import { haversineKm, walkMinutes } from "../lib/planner";
import type { LatLng, Plan } from "../lib/types";
import { NavBar } from "../components/NavBar";
import { BackButton } from "../components/BackButton";
import { directionsUrl } from "../lib/directions";

interface Item {
  id: string;
  name: string;
  kind: string;
  lat: number;
  lng: number;
  km: number;
  min: number;
  rating?: { value: string; source: string; checkedOn: string };
  verify?: boolean; // from stored sample data: nothing about it is checked
}

const roadKm = (a: LatLng, b: LatLng) => Math.round(haversineKm(a, b) * 1.3 * 10) / 10;

const NEAR_KM = 5;

/** Places from the plan's own data. If none is within ~5 km, the three closest, flagged as farther. */
function fromPlanData(plan: Plan, at: LatLng): { items: Item[]; farther: boolean } {
  const inPlan = new Set(plan.days.flatMap((d) => d.stops.map((s) => s.candidateId)));
  const all = plan.pool
    .filter((c) => !inPlan.has(c.id))
    .map((c) => ({ id: c.id, name: c.name, kind: c.type, lat: c.lat, lng: c.lng, km: roadKm(at, c), verify: c.origin === "sample" }))
    .sort((a, b) => a.km - b.km);
  const near = all.filter((x) => x.km <= NEAR_KM);
  const pick = near.length ? near.slice(0, 8) : all.slice(0, 3);
  return { items: pick.map((x) => ({ ...x, min: walkMinutes(x.km) })), farther: !near.length && pick.length > 0 };
}

export function Nearby() {
  const { plan, day, stopIdx, toggleNearby, setToast } = useApp();
  const [items, setItems] = useState<Item[] | null>(null);
  const [notice, setNotice] = useState<string>();

  const anchor = useMemo(() => {
    if (!plan) return undefined;
    const all = plan.days.flatMap((d) => d.stops);
    const d = plan.days[Math.min(day, plan.days.length - 1)];
    return all.find((s) => s.id === plan.checkedInStopId) ?? d.stops[stopIdx] ?? d.stops[0];
  }, [plan, day, stopIdx]);

  useEffect(() => {
    if (!plan || !anchor || plan.origin === "general") return;
    let off = false;
    setItems(null);
    setNotice(undefined);
    (async () => {
      if (await mapsAvailable()) {
        try {
          const { places } = await getNearby(anchor);
          const list = places
            .filter((p) => p.name && p.name !== anchor.name)
            .map((p) => ({ id: p.id, name: p.name, kind: p.kind, lat: p.lat, lng: p.lng, km: roadKm(anchor, p), min: 0, rating: p.rating }))
            .map((x) => ({ ...x, min: walkMinutes(x.km) }))
            .sort((a, b) => a.km - b.km)
            .slice(0, 8);
          if (!off) setItems(list);
          return;
        } catch (e) {
          if (!off) setNotice(`Live nearby data is unavailable (${(e as Error).message}). Showing places from your plan's data.`);
        }
      }
      if (off) return;
      const { items: list, farther } = fromPlanData(plan, anchor);
      if (farther) setNotice((n) => `${n ? n + " " : ""}Nothing else is within about ${NEAR_KM} km of this stop, so these are the closest.`);
      setItems(list);
    })();
    return () => { off = true; };
  }, [plan?.id, anchor?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!plan) return null;
  const saved = new Set(plan.savedNearby.map((s) => s.id));
  const save = (it: Item) => {
    if (!anchor) return;
    const was = saved.has(it.id);
    toggleNearby({ id: it.id, name: it.name, km: it.km, walkMinutes: it.min, nearStopId: anchor.id, lat: it.lat, lng: it.lng });
    setToast(was ? `Removed ${it.name}.` : `Saved. ${it.name} is on your plan, under Saved places.`);
  };

  return (
    <main className="app has-tabs">
      <BackButton to="checkin" label="Your stop" />
      <p className="eyebrow" style={{ margin: "18px 0 6px" }}>Near {anchor ? anchor.name : "your stop"}</p>
      <h1 className="display inline" style={{ fontSize: 28 }}>Places <em>nearby</em></h1>
      {plan.origin !== "general" && (
        <p className="small muted" style={{ margin: "8px 0 4px" }}>
          Places close to your stop that aren't in your plan. Tap Directions to walk there, or Save to keep it on your plan for later.
        </p>
      )}

      {notice && <p className="notice" role="status">{notice}</p>}
      {plan.origin === "general" ? (
        <p className="notice" role="status">
          This is a general plan, so there are no real places to list yet. Look around your stop, and check anything before you go.
        </p>
      ) : items === null ? (
        <p className="small muted" style={{ marginTop: 20 }}>Looking around…</p>
      ) : items.length === 0 ? (
        <p className="notice">Nothing found near this stop.</p>
      ) : (
        <div style={{ marginTop: 14 }}>
          {items.map((it) => {
            const isSaved = saved.has(it.id);
            return (
              <section key={it.id} className="glass card near-item">
                <div className="info">
                  <span className="eyebrow">{KIND[it.kind] ?? it.kind}</span>
                  <h3>{it.name}</h3>
                  <p>{it.km} km · about {it.min} min walk</p>
                  {(it.verify || it.rating) && (
                    <div className="tags" style={{ marginTop: 6 }}>
                      {it.verify && <span className="tag verify">Verify</span>}
                      {it.rating && <span className="tag checked">✓ {it.rating.value} · {it.rating.source} · {it.rating.checkedOn}</span>}
                    </div>
                  )}
                </div>
                <div className="near-actions">
                  <a className="btn" href={directionsUrl(it, anchor)} target="_blank" rel="noopener noreferrer" aria-label={`Directions to ${it.name}`}>Directions</a>
                  <button className={`btn${isSaved ? " saved" : " dark"}`} aria-pressed={isSaved} aria-label={`${isSaved ? "Unsave" : "Save"} ${it.name}`} onClick={() => save(it)}>
                    {isSaved ? "Saved ✓" : "Save"}
                  </button>
                </div>
              </section>
            );
          })}
          <p className="small muted" style={{ margin: "12px 2px 0" }}>Distances are estimates. Check opening hours before you go.</p>
        </div>
      )}
      <NavBar />
    </main>
  );
}

const KIND: Record<string, string> = { food: "Food", sight: "Sight", view: "View", walk: "Walk" };
