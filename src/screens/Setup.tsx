import { useApp } from "../store";
import { MOODS, type Mood } from "../lib/types";
import { themeLabel } from "../lib/themes";
import { greeting } from "../lib/guest";
import { MAX_PEOPLE, MIN_PEOPLE, PARTY_KINDS, isFamily, needsBigTable, normalizeParty, type Party, type PartyKind } from "../lib/party";

/** What the choice changes, in one line. */
function partyHint(p: Party): string | undefined {
  const parts: string[] = [];
  if (isFamily(p)) parts.push("Shaded or covered stops first in the hottest hours, at a slower pace");
  if (needsBigTable(p)) parts.push(isFamily(p) ? "food stops for a bigger table" : "Food stops for a bigger table");
  return parts.length ? parts.join(", and ") + "." : undefined;
}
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
  const place = input.place.trim();
  const fill = ((input.hours - 2) / 10) * 100;

  const party = normalizeParty(input.party);
  const fixedSize = party.kind === "solo" || party.kind === "couple";
  // Moving from Solo or Couple to a group starts at 4 people.
  const setParty = (kind: PartyKind, people = fixedSize ? 4 : party.people) => setInput({ party: normalizeParty({ kind, people }) });

  const toggleMood = (m: Mood) =>
    setInput({ moods: input.moods.includes(m) ? input.moods.filter((x) => x !== m) : [...input.moods, m] });


  return (
    <main className="app no-tabs">
      <Stamp kind="hills" size="s2" style={{ top: -26, left: 2 }} />
      <Stamp kind="sun" size="s2" style={{ top: 82, right: 16, zIndex: 2 }} />

      <header className="header" style={{ marginTop: 30, zIndex: 4 }}>
        <span>
          <span className="eyebrow">Day plan</span>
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

        {/* Who's going: a kind and a head count only. No names, emails or contacts. */}
        <fieldset className="glass field party">
          <legend className="eyebrow">Who's going?</legend>
          <div className="chips compact party-kinds">
            {PARTY_KINDS.map((k) => (
              <button key={k.id} type="button" className="chip" aria-pressed={party.kind === k.id} onClick={() => setParty(k.id)}>
                {k.label}
              </button>
            ))}
          </div>
          <div className="row people-row">
            <span>
              <span className="eyebrow" id="people-l">People</span>
              <span className="big-num small-num" aria-live="polite" aria-labelledby="people-l" data-testid="people">{party.people}</span>
            </span>
            <span className="steppers">
              <button type="button" className="round-btn sm" aria-label="Fewer people" disabled={fixedSize || party.people <= MIN_PEOPLE} onClick={() => setParty(party.kind, party.people - 1)}>−</button>
              <button type="button" className="round-btn sm" aria-label="More people" disabled={fixedSize || party.people >= MAX_PEOPLE} onClick={() => setParty(party.kind, party.people + 1)}>+</button>
            </span>
          </div>
          {partyHint(party) && <p className="hint">{partyHint(party)}</p>}
        </fieldset>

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
