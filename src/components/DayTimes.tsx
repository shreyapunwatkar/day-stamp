import { useEffect, useRef, useState } from "react";

/** Every half hour from a to b, both included. */
export const halfHours = (a: number, b: number) => Array.from({ length: Math.floor((b - a) / 30) + 1 }, (_, i) => a + i * 30);

/** The latest a day can end: 6 am the next morning. */
export const LATEST_END = 30 * 60;

/** "9:00 am", "1:30 pm", "12:00 noon", "12:00 midnight"; after midnight, "1:30 am". */
export function clock(min: number): string {
  if (min === 24 * 60) return "12:00 midnight";
  if (min > 24 * 60) min -= 24 * 60;
  if (min === 12 * 60) return "12:00 noon";
  const h = Math.floor(min / 60);
  const m = String(min % 60).padStart(2, "0");
  return `${h % 12 || 12}:${m} ${h < 12 ? "am" : "pm"}`;
}

const DAY_FROM = 5 * 60; // the bar runs from 5 am...
const DAY_TO = LATEST_END; // ...to 6 am the next morning

const GROUPS = [
  { label: "Morning", from: 0, to: 12 * 60 - 1 },
  { label: "Afternoon", from: 12 * 60, to: 17 * 60 - 1 },
  { label: "Evening", from: 17 * 60, to: 21 * 60 - 1 },
  { label: "Night", from: 21 * 60, to: 24 * 60 },
  { label: "After midnight", from: 24 * 60 + 1, to: LATEST_END },
];

/**
 * Start and end of each day: one card with the two times large, a bar showing the day across the clock,
 * and an in-app sheet of time buttons (no phone dropdown). A day is 2 to 16 hours; it can start as late as 11:30 pm
 * and run past midnight, up to 6 am.
 */
export function DayTimes({ start, hours, onChange }: { start: number; hours: number; onChange: (start: number, hours: number) => void }) {
  const end = start + hours * 60;
  const [open, setOpen] = useState<"start" | "end">();

  const pickStart = (s: number) => {
    // Keep the end time where it was when it still fits, else keep the length of the day.
    const keepEnd = end - s >= 2 * 60 && end - s <= 16 * 60 && end <= LATEST_END;
    const len = keepEnd ? (end - s) / 60 : Math.min(hours, (LATEST_END - s) / 60);
    onChange(s, Math.max(2, len));
  };
  const pickEnd = (e: number) => onChange(start, (e - start) / 60);

  const pos = (m: number) => ((m - DAY_FROM) / (DAY_TO - DAY_FROM)) * 100;
  const left = pos(start);
  const width = ((end - start) / (DAY_TO - DAY_FROM)) * 100;
  const len = hours % 1 ? `${Math.floor(hours)} h 30 min` : `${hours} h`;

  return (
    <section className="glass field day-times" aria-label="Your day">
      <div className="row">
        <span className="eyebrow">Your day</span>
        <span className="small muted">{len}</span>
      </div>
      <div className="times">
        <button type="button" className="time-pick" aria-label={`Start time, ${clock(start)}`} onClick={() => setOpen("start")}>
          <span className="small muted">Start</span>
          <span className="big-num">{clock(start)}</span>
        </button>
        <span className="arrow" aria-hidden>→</span>
        <button type="button" className="time-pick" aria-label={`End time, ${clock(end)}${end > 24 * 60 ? " next day" : ""}`} onClick={() => setOpen("end")}>
          <span className="small muted">End{end > 24 * 60 ? " · next day" : ""}</span>
          <span className="big-num">{clock(end)}</span>
        </button>
      </div>
      <div className="day-bar" aria-hidden>
        <span className="fill" style={{ left: `${left}%`, width: `${width}%` }} />
        <span className="tick" style={{ left: `${pos(12 * 60)}%` }} />
        <span className="tick" style={{ left: `${pos(24 * 60)}%` }} />
      </div>
      <div className="day-bar-labels small muted" aria-hidden>
        <span style={{ left: 0 }}>5 am</span>
        <span style={{ left: `${pos(12 * 60)}%` }}>noon</span>
        <span style={{ left: `${pos(24 * 60)}%` }}>midnight</span>
        <span style={{ right: 0 }}>6 am</span>
      </div>
      {open && (
        <TimeSheet
          title={open === "start" ? "Start time" : "End time"}
          value={open === "start" ? start : end}
          options={open === "start" ? halfHours(5 * 60, 23 * 60 + 30) : halfHours(start + 2 * 60, Math.min(start + 16 * 60, LATEST_END))}
          onPick={(m) => { (open === "start" ? pickStart : pickEnd)(m); setOpen(undefined); }}
          onClose={() => setOpen(undefined)}
        />
      )}
    </section>
  );
}

function TimeSheet({ title, value, options, onPick, onClose }: {
  title: string; value: number; options: number[]; onPick: (m: number) => void; onClose: () => void;
}) {
  const chosen = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    chosen.current?.focus();
    chosen.current?.scrollIntoView?.({ block: "center" });
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <>
      <div className="scrim" onClick={onClose} />
      <section className="sheet time-sheet" role="dialog" aria-modal="true" aria-label={title}>
        <div className="handle" />
        <div className="head">
          <h2 className="serif">{title}</h2>
          <button type="button" className="pill" onClick={onClose}>Close</button>
        </div>
        {GROUPS.map((g) => {
          const list = options.filter((m) => m >= g.from && m <= g.to);
          if (!list.length) return null;
          return (
            <div key={g.label} className="time-group">
              <p className="eyebrow">{g.label}</p>
              <div className="time-grid" role="group" aria-label={g.label}>
                {list.map((m) => (
                  <button key={m} type="button" className="chip" aria-pressed={m === value} ref={m === value ? chosen : undefined} onClick={() => onPick(m)}>
                    {clock(m).replace(" midnight", " am").replace(" noon", " pm")}
                  </button>
                ))}
              </div>
            </div>
          );
        })}
      </section>
    </>
  );
}
