import { useEffect, useRef, useState } from "react";

/** Every half hour from a to b, both included. */
export const halfHours = (a: number, b: number) => Array.from({ length: Math.floor((b - a) / 30) + 1 }, (_, i) => a + i * 30);

/** The longest a day can be: a full 24 hours, so it can start at any time and end at any time up to the next day. */
export const MAX_HOURS = 24;

/** "9:00 am", "1:30 pm", "12:00 noon", "12:00 midnight"; on the next day, "1:30 am", "2:00 pm". */
export function clock(min: number): string {
  if (min === 24 * 60 || min === 48 * 60) return "12:00 midnight";
  if (min > 24 * 60) min -= 24 * 60;
  if (min === 12 * 60) return "12:00 noon";
  const h = Math.floor(min / 60);
  const m = String(min % 60).padStart(2, "0");
  return `${h % 12 || 12}:${m} ${h < 12 ? "am" : "pm"}`;
}

const GROUPS = [
  { label: "Early morning", from: 0, to: 5 * 60 - 1 },
  { label: "Morning", from: 5 * 60, to: 12 * 60 - 1 },
  { label: "Afternoon", from: 12 * 60, to: 17 * 60 - 1 },
  { label: "Evening", from: 17 * 60, to: 21 * 60 - 1 },
  { label: "Night", from: 21 * 60, to: 24 * 60 },
  { label: "Next day", from: 24 * 60 + 1, to: 48 * 60 },
];

/**
 * Start and end of each day: one card with the two times large, a bar showing the day across the clock,
 * and an in-app sheet of time buttons (no phone dropdown). A day starts at any half hour and lasts 2 to 24 hours,
 * so it can run past midnight into the next day (start 11 pm, end 2 pm).
 */
export function DayTimes({ start, hours, onChange, label = "Your day" }: { start: number; hours: number; onChange: (start: number, hours: number) => void; label?: string }) {
  const end = start + hours * 60;
  const [open, setOpen] = useState<"start" | "end">();

  const pickStart = (s: number) => {
    // Keep the end time where it was when it still fits, else keep the length of the day.
    const keepEnd = end - s >= 2 * 60 && end - s <= MAX_HOURS * 60;
    onChange(s, keepEnd ? (end - s) / 60 : Math.min(Math.max(2, hours), MAX_HOURS));
  };
  const pickEnd = (e: number) => onChange(start, (e - start) / 60);

  // The bar shows one day, midnight to midnight, or two when the day runs into the next.
  const span = end > 24 * 60 ? 48 * 60 : 24 * 60;
  const pos = (m: number) => (m / span) * 100;
  const left = pos(start);
  const width = ((end - start) / span) * 100;
  const marks = span > 24 * 60
    ? [[12 * 60, "noon"], [24 * 60, "midnight"], [36 * 60, "noon"]] as const
    : [[6 * 60, "6 am"], [12 * 60, "noon"], [18 * 60, "6 pm"]] as const;
  const len = hours % 1 ? `${Math.floor(hours)} h 30 min` : `${hours} h`;

  return (
    <section className="glass field day-times" aria-label={label}>
      <div className="row">
        <span className="eyebrow">{label}</span>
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
        {marks.map(([m]) => <span key={m} className="tick" style={{ left: `${pos(m)}%` }} />)}
      </div>
      <div className="day-bar-labels small muted" aria-hidden>
        <span style={{ left: 0 }}>{span > 24 * 60 ? "Day 1" : "12 am"}</span>
        {marks.map(([m, label]) => <span key={m} style={{ left: `${pos(m)}%` }}>{label}</span>)}
        <span style={{ right: 0 }}>{span > 24 * 60 ? "Day 2" : "12 am"}</span>
      </div>
      {open && (
        <TimeSheet
          title={open === "start" ? "Start time" : "End time"}
          value={open === "start" ? start : end}
          options={open === "start" ? halfHours(0, 23 * 60 + 30) : halfHours(start + 2 * 60, start + MAX_HOURS * 60)}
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
