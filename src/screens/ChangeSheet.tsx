import { useEffect, useRef, useState } from "react";
import { useApp } from "../store";
import { chatOptions, parseIntent, type Intent } from "../lib/edits";
import { MOODS, type Mood } from "../lib/types";
import { moodsForPlan } from "../lib/moods";

interface Msg { from: "me" | "bot"; text: string }

export function ChangeSheet() {
  const { plan, day, stopIdx, setSheet, edit, changeMoods } = useApp();
  const [log, setLog] = useState<Msg[]>([]);
  const [text, setText] = useState("");
  const [moods, setMoods] = useState<Mood[]>(plan?.input.moods ?? []);
  const closeRef = useRef<HTMLButtonElement>(null);
  const logEnd = useRef<HTMLDivElement>(null);

  useEffect(() => {
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setSheet(false);
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [setSheet]);
  useEffect(() => { logEnd.current?.scrollIntoView({ block: "nearest" }); }, [log]);

  if (!plan) return null;
  const d = plan.days[Math.min(day, plan.days.length - 1)];
  const stop = d.stops[Math.min(stopIdx, d.stops.length - 1)];
  const target = { day: d.index, stop: Math.min(stopIdx, d.stops.length - 1) };
  const options = chatOptions(plan, target);

  const run = (intent: Intent, said: string, stopOverride?: number) => {
    const t = stopOverride != null && stopOverride >= 0 && stopOverride < d.stops.length ? { ...target, stop: stopOverride } : target;
    const reply = edit(intent, t);
    setLog((l) => [...l, { from: "me", text: said }, { from: "bot", text: reply }]);
  };

  const send = () => {
    const said = text.trim();
    if (!said) return;
    setText("");
    const p = parseIntent(said);
    if (p) return run(p.intent, said, p.stop);
    setLog((l) => [
      ...l,
      { from: "me", text: said },
      { from: "bot", text: "I can shorten lunch, move a stop indoors, cut walking, start later, swap or skip a stop, add a food stop, or explain why a stop is here. Try one of the buttons, or say e.g. \"skip stop 2\"." },
    ]);
  };

  const moodsChanged = moods.slice().sort().join() !== plan.input.moods.slice().sort().join();

  return (
    <>
      <div className="scrim" onClick={() => setSheet(false)} />
      <section className="sheet" role="dialog" aria-modal="true" aria-labelledby="sheet-title">
        <div className="handle" aria-hidden />
        <div className="head">
          <h2 id="sheet-title" className="serif">Change the plan</h2>
          <button ref={closeRef} className="pill" onClick={() => setSheet(false)}>Close</button>
        </div>
        {stop && <p className="eyebrow" style={{ margin: "10px 0 16px" }}>Day {d.index + 1} · Stop {target.stop + 1}: {stop.name}</p>}

        {options.map((o) =>
          o.href ? (
            <a key={o.intent} className="option" href={o.href} target="_blank" rel="noopener noreferrer">
              <b>{o.title}</b>
              <span>{o.detail} ↗</span>
            </a>
          ) : (
            <button key={o.intent} className="option" disabled={o.disabled} onClick={() => run(o.intent, o.title)}>
              <b>{o.title}</b>
              <span>
                {o.detail}
                {o.verify && <> <span className="tag verify">Verify</span></>}
              </span>
            </button>
          ),
        )}

        <div className="chat-log" aria-live="polite">
          {log.map((m, i) => <div key={i} className={`msg ${m.from}`}>{m.text}</div>)}
          <div ref={logEnd} />
        </div>

        <div className="eyebrow" style={{ marginTop: 6 }}>Trip moods</div>
        <div className="chips compact" role="group" aria-label="Trip moods" style={{ marginTop: 10 }}>
          {MOODS.filter((m) => !plan || moodsForPlan(plan).includes(m.id)).map((m) => (
            <button key={m.id} className="chip" aria-pressed={moods.includes(m.id)} onClick={() => setMoods((x) => (x.includes(m.id) ? x.filter((y) => y !== m.id) : [...x, m.id]))}>
              {m.label}
            </button>
          ))}
        </div>
        {moodsChanged && (
          <button className="btn dark block" style={{ marginTop: 12, height: 50 }} onClick={() => { setSheet(false); void changeMoods(moods); }}>
            Rebuild the plan for these moods
          </button>
        )}

        <form className="composer" onSubmit={(e) => { e.preventDefault(); send(); }}>
          <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Or type: less walking, skip stop 2…" aria-label="Ask for a change" />
          <button type="submit" aria-label="Send">↑</button>
        </form>
      </section>
    </>
  );
}
