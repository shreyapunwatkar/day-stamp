import { useApp } from "../store";
import { MOODS, type Mood } from "../lib/types";
import { themeLabel } from "../lib/themes";
import { greeting } from "../lib/guest";
import { Stamp } from "../components/Stamps";
import { ProfileButton } from "../components/Trips";

export function ThemeButton() {
  const { theme, cycleTheme } = useApp();
  return (
    <button className="pill" onClick={cycleTheme} aria-label={`Theme: ${themeLabel(theme)}. Change theme`}>
      Theme: {themeLabel(theme)}
    </button>
  );
}

export function Setup() {
  const { input, setInput, startPlan, account, go, setToast } = useApp();
  const place = input.place.trim();
  const fill = ((input.hours - 2) / 10) * 100;


  const toggleMood = (m: Mood) =>
    setInput({ moods: input.moods.includes(m) ? input.moods.filter((x) => x !== m) : [...input.moods, m] });


  return (
    <main className="app no-tabs">
      <Stamp kind="hills" size="s2" style={{ top: -26, left: 2 }} />
      <Stamp kind="sun" size="s2" style={{ top: 82, right: 16, zIndex: 2 }} />

      <header className="header" style={{ marginTop: 30, zIndex: 4 }}>
        {/* Home and the profile replace the old "Your trips" list here. */}
        <span>
          <button type="button" className="eyebrow home-link" onClick={() => go("home")}>← Home</button>
          {account && <span className="greet" data-testid="greeting">{greeting(account.name)}</span>}
        </span>
        <span className="header-actions">
          <ThemeButton />
          <ProfileButton />
        </span>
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
