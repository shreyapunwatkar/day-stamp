import { useState } from "react";
import { useApp } from "../store";
import { MOODS, type Mood } from "../lib/types";
import { themeLabel } from "../lib/themes";
import { reverseCity } from "../lib/api";
import { greeting } from "../lib/guest";
import { Stamp } from "../components/Stamps";

export function ThemeButton() {
  const { theme, cycleTheme } = useApp();
  return (
    <button className="pill" onClick={cycleTheme} aria-label={`Theme: ${themeLabel(theme)}. Change theme`}>
      Theme: {themeLabel(theme)}
    </button>
  );
}

export function Setup() {
  const { input, setInput, startPlan, account, savedPlans, openSaved, go, signOut, setToast } = useApp();
  const first = account ? greeting(account.name).replace(/^Hi /, "") : "";
  const [locating, setLocating] = useState(false);
  const place = input.place.trim();
  const fill = ((input.hours - 2) / 10) * 100;

  const toggleMood = (m: Mood) =>
    setInput({ moods: input.moods.includes(m) ? input.moods.filter((x) => x !== m) : [...input.moods, m] });

  const useMyCity = () => {
    if (!("geolocation" in navigator)) return setToast("Your browser can't share a location. Type your city instead.");
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        try {
          const c = await reverseCity(pos.coords.latitude, pos.coords.longitude);
          setInput({ from: c.label });
        } catch (e) {
          setToast((e as Error).message);
        } finally {
          setLocating(false);
        }
      },
      () => {
        setLocating(false);
        setToast("Location isn't available here. Type your city instead.");
      },
      { maximumAge: 600000, timeout: 10000 },
    );
  };

  return (
    <main className="app no-tabs">
      <Stamp kind="hills" size="s2" style={{ top: -26, left: 2 }} />
      <Stamp kind="sun" size="s2" style={{ top: 82, right: 16, zIndex: 2 }} />

      <header className="header" style={{ marginTop: 30, zIndex: 4 }}>
        <span>
          <span className="eyebrow">
            Day plan
            {!account && (
              <>
                {" · "}
                <button type="button" className="eyebrow" style={{ textDecoration: "underline", textUnderlineOffset: 3 }} onClick={() => go("signin")}>Sign in</button>
              </>
            )}
          </span>
          {account && <span className="greet" data-testid="greeting">{greeting(account.name)}</span>}
        </span>
        <ThemeButton />
      </header>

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
            onChange={(e) => setInput({ place: e.target.value })}
            placeholder="Jaipur, Goa, Kochi"
            autoComplete="off"
            enterKeyHint="go"
          />
          <span className="from-row">
            <span className="eyebrow" style={{ fontSize: 10 }}>From</span>
            <input
              type="text"
              value={input.from ?? ""}
              onChange={(e) => setInput({ from: e.target.value })}
              placeholder="Your city, optional"
              aria-label="Starting from, optional"
            />
            <button type="button" className="link-btn" onClick={useMyCity} disabled={locating}>
              {locating ? "Finding…" : "Use my city"}
            </button>
          </span>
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
          {MOODS.map((m) => (
            <button key={m.id} type="button" className="chip" aria-pressed={input.moods.includes(m.id)} onClick={() => toggleMood(m.id)}>
              {m.label}
            </button>
          ))}
        </div>

        <section style={{ marginTop: 80 }} className="saved-list">
          {account ? (
            <>
              <div className="stat-row" style={{ margin: "0 2px 10px" }}>
                <span className="eyebrow">Your trips{account.kind === "guest" ? " · this device" : ""}</span>
                <button type="button" className="link-btn" onClick={() => void signOut()}>
                  {account.kind === "guest" ? `Not ${first}?` : "Sign out"}
                </button>
              </div>
              {savedPlans.length ? (
                savedPlans.slice(0, 5).map((p) => (
                  <button type="button" key={p.id} className="glass list-row" onClick={() => openSaved(p)}>
                    <span className="name">
                      {p.placeLabel}
                      <small>{p.days.length} day{p.days.length > 1 ? "s" : ""} · {p.input.hours} h a day</small>
                    </span>
                    <span aria-hidden>→</span>
                  </button>
                ))
              ) : (
                <p className="small muted">No saved trips yet. Make a plan and tap Save.</p>
              )}
            </>
          ) : null}
        </section>

        <Stamp kind="star" size="s2" className="cta-stamp" style={{ position: "fixed", bottom: 78, left: "max(6px, calc(50% - 192px))", zIndex: 21, width: 54, height: 60 }} />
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
