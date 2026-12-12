import { useEffect, useState } from "react";

/**
 * Number of days: type it like a place, or nudge with − and +.
 * A long trip (say 15 days) no longer takes 15 taps.
 */
export function DaysField({ days, max, onChange }: { days: number; max: number; onChange: (days: number) => void }) {
  // What is typed, kept as text so the field can be empty for a moment while typing.
  const [text, setText] = useState(String(days));
  useEffect(() => setText(String(days)), [days]);
  const clamp = (n: number) => Math.min(max, Math.max(1, Math.round(n)));
  const commit = (raw: string) => {
    const n = Number.parseInt(raw, 10);
    if (Number.isFinite(n)) onChange(clamp(n));
    else setText(String(days));
  };
  return (
    <div className="glass field days-field">
      <div className="row">
        <label htmlFor="days-input" className="days-label">
          <span className="eyebrow" id="days-l">Days</span>
          <input
            id="days-input"
            type="text"
            inputMode="numeric"
            pattern="[0-9]*"
            maxLength={2}
            aria-describedby="days-hint"
            placeholder="How many days?"
            autoComplete="off"
            value={text}
            onChange={(e) => {
              const v = e.target.value.replace(/\D/g, "").slice(0, 2);
              setText(v);
              const n = Number.parseInt(v, 10);
              if (Number.isFinite(n) && n >= 1) onChange(clamp(n));
            }}
            onBlur={(e) => commit(e.target.value)}
            onFocus={(e) => e.target.select()}
            enterKeyHint="done"
          />
        </label>
        <div className="steppers">
          <button type="button" className="round-btn" aria-label="Fewer days" disabled={days <= 1} onClick={() => onChange(clamp(days - 1))}>−</button>
          <button type="button" className="round-btn" aria-label="More days" disabled={days >= max} onClick={() => onChange(clamp(days + 1))}>+</button>
        </div>
      </div>
      <p className="sr-only" id="days-hint">Type a number from 1 to {max}.</p>
    </div>
  );
}
