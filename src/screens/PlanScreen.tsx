import { useEffect, useRef } from "react";
import { useApp } from "../store";
import { moodLabel, type Stop } from "../lib/types";
import { dayTotals, fmtDuration, fmtTime } from "../lib/planner";
import { PostcardImage } from "../components/Photo";
import { sceneFor } from "../lib/scene";
import { FactList, SummaryTag, legText } from "../components/Trust";
import { Stamp } from "../components/Stamps";
import { Tabs } from "../components/Tabs";
import { normalizeParty, partyLabel } from "../lib/party";

const LETTER = { sight: "S", food: "F", view: "V", walk: "W" } as const;

function Ticket({ stop, n, sample, onStamp }: { stop: Stop; n: number; sample: boolean; onStamp: () => void }) {
  return (
    <article className={`ticket${stop.stamped ? " stamped" : ""}`} aria-label={`Stop ${n}: ${stop.name}`}>
      <div className="top">
        <div>
          <div className="eyebrow kind">{stop.type} · Stop {n}</div>
          <h3 className="serif">{stop.name}</h3>
        </div>
        <div className="badge" aria-hidden>{LETTER[stop.type]}</div>
      </div>
      <div className="when">
        <span>{fmtTime(stop.start)}</span>
        <span className="dot" />
        <span>{fmtDuration(stop.minutes)}</span>
        <span className="dot" />
        <span className="muted" style={{ fontWeight: 500 }}>{stop.area}</span>
      </div>
      <p className="reason">{stop.reason}</p>
      <div className="perf" />
      <p className="fallback">
        <b>Rain:</b> {stop.fallback.rain.replace(/^If it rains: /, "")}
        {stop.fallback.rainVerify && <> <span className="tag verify">Verify</span></>}
      </p>
      {stop.partyNote && (
        <p className="fallback">
          <b>{stop.partyNote.label}:</b> {stop.partyNote.text}
          {stop.partyNote.verify && <> <span className="tag verify">Verify</span></>}
        </p>
      )}
      <p className="fallback"><b>Short on time:</b> {stop.fallback.short.replace(/^Short on time: /, "")}</p>
      <FactList facts={stop.facts} />
      <div className="foot">
        <div className="tags">
          <SummaryTag facts={stop.facts} />
          {sample && <span className="tag est">Sample data</span>}
        </div>
        <button className="stamp-btn" aria-pressed={!!stop.stamped} onClick={onStamp}>
          {stop.stamped ? "Stamped ✓" : "Stamp it"}
        </button>
      </div>
    </article>
  );
}

export function PlanScreen() {
  const { plan, day, setDay, stopIdx, setStopIdx, toggleStamp, go, setSheet, savePlan, savedIds, account } = useApp();
  const scroller = useRef<HTMLDivElement>(null);

  // Keep the visible card in sync with the stop the sheet edits.
  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const onScroll = () => {
      const cards = [...el.querySelectorAll<HTMLElement>(".ticket")];
      const left = el.scrollLeft + 22;
      let best = 0;
      cards.forEach((c, i) => { if (Math.abs(c.offsetLeft - left) < Math.abs(cards[best].offsetLeft - left)) best = i; });
      setStopIdx(best);
    };
    el.addEventListener("scroll", onScroll, { passive: true });
    return () => el.removeEventListener("scroll", onScroll);
  }, [setStopIdx, day]);

  useEffect(() => { scroller.current?.scrollTo({ left: 0 }); setStopIdx(0); }, [day, setStopIdx]);

  if (!plan) return null;
  const d = plan.days[Math.min(day, plan.days.length - 1)];
  const totals = dayTotals(d);
  const stamped = d.stops.filter((s) => s.stamped).length;
  const moods = plan.input.moods.map(moodLabel).join(", ") || "Any mood";
  const who = partyLabel(normalizeParty(plan.input.party));
  const saved = !!account && savedIds.includes(plan.id);
  const first = d.stops[0];

  return (
    <main className="app has-tabs">
      <section className="postcard" style={{ marginTop: 0 }}>
        <div className="photo">
          <PostcardImage photo={plan.photo} scene={sceneFor(plan)} place={plan.placeLabel} />
          <div className="photo-top">
            <button className="pill small" onClick={() => go("setup")}>← New trip</button>
            <span className="pill small">{fmtDuration(totals.minutes)} planned</span>
          </div>
        </div>
        <div className="postmark" aria-hidden>
          {plan.placeLabel.toUpperCase().slice(0, 10)}
          <br />
          {new Date(plan.createdAt).getFullYear()}
        </div>
        <h1 className="serif">Postcard from {plan.placeLabel}</h1>
        <div className="sub">
          <span className="small muted">Day {d.index + 1} of {plan.days.length} · {who} · {moods}</span>
          <button className="pill small" onClick={savePlan} aria-pressed={saved} disabled={saved}>
            {saved ? "Saved ✓" : "Save plan"}
          </button>
        </div>
      </section>
      <Stamp kind="ring" size="s4" style={{ top: 330, right: 24, zIndex: 3 }} />

      {plan.days.length > 1 && (
        <div className="days-row" role="group" aria-label="Days">
          {plan.days.map((x) => (
            <button key={x.index} className="day-chip" aria-pressed={x.index === d.index} onClick={() => setDay(x.index)}>
              Day {x.index + 1}
            </button>
          ))}
        </div>
      )}

      {plan.notices.map((n, i) => <p key={i} className="notice" role="status">{n}</p>)}

      <div className="stat-row">
        <span className="eyebrow">{d.stops.length} stop{d.stops.length === 1 ? "" : "s"} · {fmtTime(totals.start)}–{fmtTime(totals.end)}</span>
        <span className="eyebrow">{stamped} stamped</span>
      </div>
      {first?.leg && plan.hotel && (
        <p className="small muted" style={{ margin: "-4px 2px 8px" }}>From {plan.hotel.label}: {legText(first.leg)}</p>
      )}

      {d.stops.length ? (
        <div className="carousel" ref={scroller} aria-label={`Day ${d.index + 1} stops`}>
          {d.stops.map((s, i) => (
            <div key={s.id} style={{ display: "contents" }}>
              {i > 0 && s.leg && (
                <div className="leg-link" title={legText(s.leg)}>
                  <span className="line" />
                  <span className="eyebrow">{s.leg.mode === "walk" ? "Walk" : "Ride"}</span>
                  <span className="est">~{s.leg.minutes} min<br />~{s.leg.km} km<br />estimate</span>
                </div>
              )}
              <Ticket stop={s} n={i + 1} sample={plan.origin === "sample"} onStamp={() => toggleStamp(s.id)} />
            </div>
          ))}
          <div style={{ flex: "none", width: 1 }} />
        </div>
      ) : (
        <p className="notice">No stops fit this day. Try fewer days, more hours or another mood.</p>
      )}

      <div className="actions">
        <button className="btn" onClick={() => go("checkin")}>I'm at a stop</button>
        <button className="btn dark" onClick={() => setSheet(true)} disabled={!d.stops.length}>Change it</button>
      </div>
      <span className="sr-only">Showing stop {stopIdx + 1}</span>
      <Tabs />
    </main>
  );
}
