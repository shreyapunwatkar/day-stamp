import { useEffect, useState } from "react";
import { useApp } from "../store";
import { mapsAvailable } from "../lib/api";
import { findSampleCity } from "../data/sample";
import { PLACE_KINDS, kindFor } from "../lib/general";
import { MOODS, type Mood } from "../lib/types";
import { Stamp } from "../components/Stamps";
import { ProfileButton } from "../components/Trips";

export function Setup() {
  const { input, setInput, startPlan, go, setToast } = useApp();
  const place = input.place.trim();
  const fill = ((input.hours - 2) / 10) * 100;
  const [live, setLive] = useState<boolean>();
  useEffect(() => { let on = true; mapsAvailable().then((v) => on && setLive(v)); return () => { on = false; }; }, []);
  // No sample and no Google: the plan will be general, so ask for the closest place type (guessed from the name).
  const general = !!place && live === false && !findSampleCity(place);
  const { kind, guessed } = kindFor(input);

  const toggleMood = (m: Mood) =>
    setInput({ moods: input.moods.includes(m) ? input.moods.filter((x) => x !== m) : [...input.moods, m] });

  return (
    <main className="app no-tabs">
      <header className="header" style={{ marginTop: 26 }}>
        <button type="button" className="pill small" onClick={() => go("home")}>← Home</button>
        <ProfileButton />
      </header>

      {/* The one decorative element: right of the heading, clear of the header and the form. */}
      <Stamp kind="hills" size="s2" className="deco" style={{ top: 104, right: 18 }} />
      <h1 className="display" style={{ margin: "18px 0 16px" }}>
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
            onChange={(e) => setInput({ place: e.target.value, placeKind: undefined })}
            placeholder="Jaipur, Goa, Kochi"
            autoComplete="off"
            enterKeyHint="go"
          />
        </label>

        {general && (
          <fieldset className="glass field kind-field">
            <legend className="eyebrow">Closest place type{guessed ? ", guessed from the name" : ""}</legend>
            <p className="small muted" style={{ margin: "2px 0 10px" }}>
              We have no place data for {place.split(",")[0]} yet, so you'll get a general plan for this type.
            </p>
            <div className="chips compact">
              {PLACE_KINDS.map((k) => (
                <button key={k.id} type="button" className="chip" aria-pressed={kind === k.id} onClick={() => setInput({ placeKind: k.id })}>
                  {k.label}
                </button>
              ))}
            </div>
          </fieldset>
        )}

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
          {MOODS.map((m) => (
            <button key={m.id} type="button" className="chip" aria-pressed={input.moods.includes(m.id)} onClick={() => toggleMood(m.id)}>
              {m.label}
            </button>
          ))}
        </div>

        <div style={{ height: 96 }} aria-hidden />
        <div className="cta-wrap">
          <button className="cta" type="submit">
            <span>{place ? `Plan ${place.split(",")[0]}` : "Plan your trip"}</span>
            <span className="go" aria-hidden>→</span>
          </button>
        </div>
      </form>
    </main>
  );
}
