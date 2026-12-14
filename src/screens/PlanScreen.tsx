import { useEffect, useRef, useState } from "react";
import { sharePlan } from "../lib/share";
import { isLiveSite } from "../lib/install";
import { useApp } from "../store";
import { moodLabel, type Stop } from "../lib/types";
import { dayTotals, dayWindow, dayStartMinutes, fmtDuration, fmtTime } from "../lib/planner";
import { DayTimes, clock } from "../components/DayTimes";
import { GoogleCredit, PostcardImage, PostcardStamp, StopPhoto } from "../components/Photo";
import { sceneFor } from "../lib/scene";
import { FactList, legText } from "../components/Trust";
import { NavBar } from "../components/NavBar";
import { generalBanner } from "../lib/general";
import { placePhoto } from "../lib/api";
import { coveredNearbyUrl, directionsUrl } from "../lib/directions";

/** A sheet to give one day its own hours. Only that day is planned again. */
function DayHoursSheet({ dayIdx, start, hours, own, usual, onSave, onClose }: {
  dayIdx: number; start: number; hours: number; own: boolean; usual: { start: number; hours: number };
  onSave: (start: number, hours: number) => void; onClose: () => void;
}) {
  const [s, setS] = useState(start);
  const [h, setH] = useState(hours);
  const closeRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => { document.removeEventListener("keydown", onKey); document.body.style.overflow = ""; };
  }, [onClose]);
  const changed = s !== start || h !== hours;
  return (
    <>
      <div className="scrim" onClick={onClose} />
      <section className="sheet hours-sheet" role="dialog" aria-modal="true" aria-labelledby="hours-title">
        <div className="handle" />
        <div className="head">
          <h2 className="serif" id="hours-title">Day {dayIdx + 1} hours</h2>
          <button ref={closeRef} type="button" className="pill" onClick={onClose}>Close</button>
        </div>
        <p className="small muted" style={{ margin: "6px 2px 14px" }}>Only Day {dayIdx + 1} changes. The other days keep their hours.</p>
        <DayTimes label={`Day ${dayIdx + 1}`} start={s} hours={h} onChange={(a, b) => { setS(a); setH(b); }} />
        <button type="button" className="btn dark" style={{ width: "100%", marginTop: 14 }} disabled={!changed} onClick={() => onSave(s, h)}>
          Save and update Day {dayIdx + 1}
        </button>
        {own && (
          <button type="button" className="btn" style={{ width: "100%", marginTop: 10 }} onClick={() => onSave(usual.start, usual.hours)}>
            Use my usual hours ({clock(usual.start)} – {clock(usual.start + usual.hours * 60)})
          </button>
        )}
      </section>
    </>
  );
}

/** Stops already looked up this session, found or not, so a miss isn't asked again. */
const tried = new Set<string>();

function Ticket({ stop, n, sample, onStamp, findPhoto, here }: { stop: Stop; n: number; sample: boolean; onStamp: () => void; findPhoto: boolean; here?: boolean }) {
  const general = stop.candidateId.startsWith("gen-");
  const { attachPhoto } = useApp();
  // A stop from free map data with no photo: look for a free photo taken at the spot, once.
  const { id, lat, lng, name, type, area } = stop;
  const has = !!stop.photo?.name;
  useEffect(() => {
    const key = `${id}:${lat},${lng}`;
    if (!findPhoto || general || has || tried.has(key)) return;
    tried.add(key);
    placePhoto({ lat, lng, name, type, place: area })
      .then((p) => { if (p?.name) attachPhoto(id, p); })
      // "None found" is final; a busy service is asked again next time the plan opens.
      .catch((e: { code?: string }) => { if (e?.code !== "not_found") tried.delete(key); });
  }, [findPhoto, general, has, id, lat, lng, name, type, area, attachPhoto]);
  return (
    <article className={`ticket${stop.stamped ? " stamped" : ""}${here ? " here" : ""}`} aria-label={`Stop ${n}: ${stop.name}${here ? ", you're here" : ""}`}>
      <div className="ticket-photo">
        <StopPhoto photo={stop.photo} name={stop.name} type={stop.type} />
        {here && <span className="here-badge">You're here</span>}
      </div>
      <div className="top">
        <div>
          <div className="eyebrow kind">{stop.type} · Stop {n}</div>
          <h3 className="serif">{stop.name}</h3>
        </div>
      </div>
      <div className="when">
        <span>{fmtTime(stop.start)}</span>
        <span className="dot" />
        <span>{fmtDuration(stop.minutes)}</span>
        {stop.area && <><span className="dot" />
        <span className="muted" style={{ fontWeight: 500 }}>{stop.area}</span></>}
      </div>
      <p className="reason">{stop.reason}</p>
      <div className="perf" />
      {/* Every stop has a rain plan: a covered place from the trip when one is near, else the map. */}
      {stop.fallback.rainCandidateId ? (
        <p className="fallback">
          <b>Rain:</b> {stop.fallback.rain.replace(/^If it rains: /, "")}
          {stop.fallback.rainVerify && <> <span className="tag verify">Verify</span></>}
        </p>
      ) : stop.indoor ? (
        <p className="fallback"><b>Rain:</b> this stop may already be covered. <span className="tag verify">Verify</span></p>
      ) : (
        <p className="fallback">
          <b>Rain:</b> <a href={coveredNearbyUrl(stop)} target="_blank" rel="noopener noreferrer">find a café or museum nearby</a> on the map.
        </p>
      )}
      <p className="fallback"><b>Short on time:</b> {stop.fallback.short.replace(/^Short on time: /, "")}</p>
      <FactList facts={stop.facts} extra={stop.photo?.name && <GoogleCredit photo={stop.photo} className="" />} />
      <div className="foot">
        <div className="tags">
          {sample && <span className="tag est">Sample data</span>}
          {general && <span className="tag est">General stop</span>}
        </div>
        <button className="stamp-btn" aria-pressed={!!stop.stamped} onClick={onStamp}>
          {stop.stamped ? "Stamped ✓" : "Stamp it"}
        </button>
      </div>
    </article>
  );
}

export function PlanScreen() {
  const { plan, day, setDay, stopIdx, setStopIdx, toggleStamp, toggleNearby, go, setSheet, newTrip, setToast, changeDayHours } = useApp();
  const [hoursOpen, setHoursOpen] = useState(false);
  const share = async () => {
    if (!plan) return;
    // The one-file preview isn't a public site, so a link from it would open nothing for a friend.
    if (!isLiveSite()) return setToast("Sharing works on the live site, once day.stamp has its own link.");
    const r = await sharePlan(plan.input);
    if (r === "copied") setToast("Link copied. Send it to anyone: they get this plan on their own phone.");
    else if (r === "failed") setToast("Couldn't share from here. Try again from the live site.");
  };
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

  // Open on the stop you checked in at, if it's on this day; else on the first stop.
  const hereId = plan?.checkedInStopId;
  useEffect(() => {
    const el = scroller.current;
    const cards = el ? [...el.querySelectorAll<HTMLElement>(".ticket")] : [];
    const i = Math.max(0, cards.findIndex((c) => c.classList.contains("here")));
    el?.scrollTo?.({ left: i ? cards[i].offsetLeft - 22 : 0 });
    setStopIdx(i);
  }, [day, hereId, setStopIdx]);

  if (!plan) return null;
  const d = plan.days[Math.min(day, plan.days.length - 1)];
  const totals = dayTotals(d);
  const stamped = d.stops.filter((s) => s.stamped).length;
  const moods = plan.input.moods.map(moodLabel).join(", ") || "Any mood";
  const first = d.stops[0];
  const win = dayWindow(plan.input, d.index);
  const own = !!plan.input.dayTimes?.[d.index];
  const usual = { start: dayStartMinutes(plan.input), hours: plan.input.hours };

  return (
    <main className="app has-tabs">
      <section className="postcard" style={{ marginTop: 0 }}>
        <div className="photo">
          <PostcardImage photo={plan.photo} scene={sceneFor(plan)} place={plan.placeLabel} />
          <div className="photo-top">
            <button className="pill small" onClick={newTrip}>← New trip</button>
            <button className="pill small share-btn" onClick={() => void share()} aria-label={`Share this plan for ${plan.placeLabel}`}>Share</button>
            <PostcardStamp place={plan.placeLabel} />
          </div>
        </div>
        <h1 className="serif">Postcard from {plan.placeLabel}</h1>
        <p className="sub small muted">{moods}</p>
      </section>

      {plan.days.length > 1 && (
        <div className="days-row" role="group" aria-label="Days">
          {plan.days.map((x) => (
            <button key={x.index} className="day-chip" aria-pressed={x.index === d.index} onClick={() => setDay(x.index)}>
              Day {x.index + 1}
            </button>
          ))}
        </div>
      )}

      {plan.general && (
        <section className="notice general-banner" role="status" aria-label="General plan">
          <p style={{ margin: 0 }}>{generalBanner(plan.general.kind)}</p>
        </section>
      )}
      {/* Notes in one quiet card: the first line shows, the rest open on a tap. */}
      {plan.notices.length > 0 && (
        <details className="notice notes" role="status">
          <summary>
            <span>{plan.notices[0]}</span>
            {plan.notices.length > 1 && <span className="more">+{plan.notices.length - 1} more</span>}
          </summary>
          {plan.notices.slice(1).map((n, i) => <p key={i}>{n}</p>)}
        </details>
      )}

      <div className="stat-row">
        <span className="eyebrow">
          {d.stops.length} stop{d.stops.length === 1 ? "" : "s"} ·{" "}
          <button type="button" className="hours-link" onClick={() => setHoursOpen(true)} aria-label={`Day ${d.index + 1} hours, ${fmtTime(totals.start)} to ${fmtTime(totals.end)}. Change Day ${d.index + 1} hours`}>
            {fmtTime(totals.start)}–{fmtTime(totals.end)}
            <svg aria-hidden width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M12 20h9" /><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" /></svg>
          </button>
        </span>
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
                  {s.leg.source === "allowance" ? (
                    <>
                      <span className="eyebrow">Travel</span>
                      <span className="est">~{s.leg.minutes} min<br />allowance</span>
                    </>
                  ) : (
                    <>
                      <span className="eyebrow">{s.leg.mode === "walk" ? "Walk" : "Ride"}</span>
                      <span className="est">~{s.leg.minutes} min<br />~{s.leg.km} km<br />estimate</span>
                    </>
                  )}
                </div>
              )}
              <Ticket stop={s} n={i + 1} here={s.id === plan.checkedInStopId} sample={plan.origin === "sample"} findPhoto={plan.origin === "open"} onStamp={() => toggleStamp(s.id)} />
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
      {plan.savedNearby.length > 0 && (
        <section className="saved-places" aria-label="Saved places">
          <div className="eyebrow" style={{ margin: "22px 2px 8px" }}>Saved places ({plan.savedNearby.length})</div>
          {plan.savedNearby.map((n) => {
            const near = plan.days.flatMap((x) => x.stops).find((x) => x.id === n.nearStopId);
            return (
              <div key={n.id} className="glass list-row saved-row">
                <span className="name">
                  {n.name}
                  <span className="small muted">{near ? `Near ${near.name} · ` : ""}{n.km} km</span>
                </span>
                {n.lat != null && n.lng != null && (
                  <a className="pill small" href={directionsUrl({ lat: n.lat, lng: n.lng })} target="_blank" rel="noopener noreferrer" aria-label={`Directions to ${n.name}`}>Go</a>
                )}
                <button className="pill small" aria-label={`Remove ${n.name}`} onClick={() => toggleNearby(n)}>Remove</button>
              </div>
            );
          })}
        </section>
      )}
      {plan.origin === "open" && (
        <details className="credits">
          <summary>Credits</summary>
          <p className="small muted attribution">
            Map data ©{" "}
            <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap contributors</a>
            {" "}· Sights: Wikipedia · Photos: Wikimedia Commons
            {plan.photo?.source === "commons" && <><br />Cover <GoogleCredit photo={plan.photo} className="" /></>}
          </p>
        </details>
      )}
      {hoursOpen && (
        <DayHoursSheet
          key={d.index}
          dayIdx={d.index}
          start={win.start}
          hours={win.hours}
          own={own}
          usual={usual}
          onClose={() => setHoursOpen(false)}
          onSave={(s, h) => { setHoursOpen(false); changeDayHours(d.index, s, h); }}
        />
      )}
      <span className="sr-only">Showing stop {stopIdx + 1}</span>
      <NavBar />
    </main>
  );
}
