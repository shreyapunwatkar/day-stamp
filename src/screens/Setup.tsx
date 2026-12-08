import { useEffect, useState } from "react";
import { useApp } from "../store";
import { mapsSource, placeFeatures, type MapsSource } from "../lib/api";
import { findSampleCity } from "../data/sample";
import { BASIC_MOODS, moodsFor } from "../lib/moods";
import { MOODS, type Mood } from "../lib/types";
import { Stamp } from "../components/Stamps";
import { NavBar } from "../components/NavBar";

export function Setup() {
  const { input, setInput, startPlan, setToast } = useApp();
  const place = input.place.trim();
  const fill = ((input.hours - 2) / 10) * 100;
  // null while we ask the server; then "free", "google" or undefined (no live map data).
  const [source, setSource] = useState<MapsSource | undefined | null>(null);
  useEffect(() => { let on = true; mapsSource().then((v) => on && setSource(v)); return () => { on = false; }; }, []);
  const live = source === null ? undefined : !!source;
  // No sample and no live data: nothing is known about the place, so only the basic moods are offered.
  const general = !!place && live === false && !findSampleCity(place);
  // With free map data, the moods come from what the place actually has (asked shortly after typing stops).
  const lookUp = source === "free" && !!place && !findSampleCity(place);
  const [feat, setFeat] = useState<{ place: string; moods: Mood[] | null }>();
  useEffect(() => {
    if (!lookUp) return;
    let on = true;
    const t = setTimeout(() => {
      placeFeatures(place)
        .then((f) => on && setFeat({ place, moods: f.moods }))
        .catch(() => on && setFeat({ place, moods: null }));
    }, 600);
    return () => { on = false; clearTimeout(t); };
  }, [lookUp, place]);
  const known = feat?.place === place ? feat : undefined;
  const checking = lookUp && !known;
  // Each mood shows only where the place has that feature (see lib/moods.ts).
  const available: Mood[] = lookUp
    ? known?.moods ?? (known ? moodsFor(place, { live: true }) : BASIC_MOODS)
    : moodsFor(place, { live: live ?? false });
  const shown = MOODS.filter((m) => available.includes(m.id));

  const toggleMood = (m: Mood) =>
    setInput({ moods: input.moods.includes(m) ? input.moods.filter((x) => x !== m) : [...input.moods, m] });

  return (
    <main className="app has-tabs">
      {/* The one decorative element, top right, clear of the heading and the form. */}
      <Stamp kind="hills" size="s2" className="deco" style={{ top: 18, right: 14 }} />
      <p className="eyebrow" style={{ marginTop: 18 }}>New trip</p>
      <h1 className="display" style={{ margin: "26px 0 16px" }}>
        Where are <em>you going?</em>
      </h1>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (place) void startPlan();
          else {
            setToast("Type a place first.");
            (document.getElementById("place-input") as HTMLInputElement | null)?.focus();
          }
        }}
      >
        <label className="glass field">
          <span className="eyebrow">Type a place</span>
          <input
            type="text"
            id="place-input"
            value={input.place}
            onChange={(e) => setInput({ place: e.target.value })}
            placeholder="Jaipur, Goa, Kochi"
            autoComplete="off"
            enterKeyHint="go"
          />
        </label>

        <div className="glass field">
          <div className="row">
            <div>
              <span className="eyebrow" id="days-l">Days</span>
              <div className="big-num" aria-live="polite" aria-labelledby="days-l">{input.days}</div>
            </div>
            <div className="steppers">
              <button type="button" className="round-btn" aria-label="Fewer days" disabled={input.days <= 1} onClick={() => setInput({ days: input.days - 1 })}>−</button>
              <button type="button" className="round-btn" aria-label="More days" disabled={input.days >= 14} onClick={() => setInput({ days: input.days + 1 })}>+</button>
            </div>
          </div>
        </div>

        <label className="glass field">
          <span className="eyebrow">Hours of plan each day: {input.hours} h</span>
          <input
            className="range"
            type="range"
            min={2}
            max={12}
            step={1}
            value={input.hours}
            style={{ ["--fill" as string]: `${fill}%` }}
            onChange={(e) => setInput({ hours: Number(e.target.value) })}
          />
        </label>

        <label className="glass field">
          <span className="eyebrow">Hotel or area, optional</span>
          <input type="text" value={input.hotel ?? ""} onChange={(e) => setInput({ hotel: e.target.value })} placeholder="Hotel name or area" autoComplete="off" />
        </label>

        <div className="chips" role="group" aria-label="Trip moods">
          {shown.map((m) => (
            <button key={m.id} type="button" className="chip" aria-pressed={input.moods.includes(m.id)} onClick={() => toggleMood(m.id)}>
              {m.label}
            </button>
          ))}
        </div>
        {checking && (
          <p className="small muted" style={{ margin: "6px 4px 0" }} aria-live="polite">
            Checking what {place.split(",")[0]} has…
          </p>
        )}
        {general && (
          <p className="small muted" style={{ margin: "6px 4px 0" }}>
            We have no place data for {place.split(",")[0]} yet, so only these moods are offered.
          </p>
        )}

        <div className="cta-wrap in-flow">
          <button className="cta" type="submit">
            <span>{place ? `Plan ${place.split(",")[0]}` : "Plan your trip"}</span>
            <span className="go" aria-hidden>→</span>
          </button>
        </div>
      </form>
      <NavBar />
    </main>
  );
}
