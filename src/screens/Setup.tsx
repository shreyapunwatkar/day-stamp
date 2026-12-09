import { BackButton } from "../components/BackButton";
import { useEffect, useState } from "react";
import { useApp } from "../store";
import { mapsSource, placeFeatures, type MapsSource } from "../lib/api";
import { findSampleCity } from "../data/sample";
import { BASIC_MOODS, moodsFor } from "../lib/moods";
import { MOODS, type Mood } from "../lib/types";
import { PhotoStamp } from "../components/Photo";
import { NavBar } from "../components/NavBar";

/** Every half hour from a to b, both included. */
const range = (a: number, b: number) => Array.from({ length: Math.floor((b - a) / 30) + 1 }, (_, i) => a + i * 30);

/** "9:00 am", "1:30 pm", "12:00 midnight". */
export function clock(min: number): string {
  if (min >= 24 * 60) return "12:00 midnight";
  const h = Math.floor(min / 60);
  const m = String(min % 60).padStart(2, "0");
  if (min === 12 * 60) return "12:00 noon";
  return `${h % 12 || 12}:${m} ${h < 12 ? "am" : "pm"}`;
}

export function Setup() {
  const { input, setInput, startPlan, setToast } = useApp();
  const place = input.place.trim();
  // Start and end of each day, in half hours. A day is 2 to 16 hours and ends by midnight.
  const start = input.start ?? 9 * 60;
  const end = start + input.hours * 60;
  const startOptions = range(5 * 60, 20 * 60);
  const endOptions = range(start + 2 * 60, Math.min(start + 16 * 60, 24 * 60));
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
      {/* The typed place's photo as a stamp (a default place before anything is typed). */}
      <PhotoStamp place={place} />
      <BackButton to="home" label="Home" />
      <p className="eyebrow" style={{ marginTop: 14 }}>New trip</p>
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

        <div className="time-row">
          <label className="glass field">
            <span className="eyebrow">Start</span>
            <select
              value={start}
              onChange={(e) => {
                const s = Number(e.target.value);
                // Keep the end time where it was when it still fits, else keep the length of the day.
                const keepEnd = end - s >= 2 * 60 && end - s <= 16 * 60 && end <= 24 * 60;
                const len = keepEnd ? (end - s) / 60 : Math.min(input.hours, (24 * 60 - s) / 60);
                setInput({ start: s, hours: Math.max(2, len) });
              }}
            >
              {startOptions.map((m) => <option key={m} value={m}>{clock(m)}</option>)}
            </select>
          </label>
          <label className="glass field">
            <span className="eyebrow">End</span>
            <select value={end} onChange={(e) => setInput({ start, hours: (Number(e.target.value) - start) / 60 })}>
              {endOptions.map((m) => <option key={m} value={m}>{clock(m)}</option>)}
            </select>
          </label>
        </div>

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
