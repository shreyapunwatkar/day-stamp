import type { ReactNode } from "react";
import type { Fact, Leg } from "../lib/types";

const fmtDate = (iso?: string) =>
  iso ? new Date(iso + "T00:00:00").toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "";

/** A value may be shown only when it is checked AND has a source and a date. */
export const canShow = (f: Fact) => f.status === "checked" && !!f.source && !!f.checkedOn && !!f.value;

export function TrustTag({ fact }: { fact: Fact }) {
  if (canShow(fact)) {
    return <span className="tag checked" title={`Checked: ${fact.source}, ${fmtDate(fact.checkedOn)}`}>✓ Checked · {fact.source} · {fmtDate(fact.checkedOn)}</span>;
  }
  return <span className="tag verify">Verify</span>;
}

/** Summary tag for a card: Checked only if every fact is checked. */
export function SummaryTag({ facts }: { facts: Fact[] }) {
  const checked = facts.filter(canShow);
  if (facts.length && checked.length === facts.length) return <TrustTag fact={checked[0]} />;
  if (checked.length) return <span className="tag checked">✓ {checked.length} checked · {checked[0].source}</span>;
  return <span className="tag verify">Verify</span>;
}

export function FactList({ facts, extra }: { facts: Fact[]; extra?: ReactNode }) {
  if (!facts.length && !extra) return null;
  return (
    <details className="facts-wrap">
      <summary>Hours, prices and sources</summary>
      <ul className="facts">
        {facts.map((f, i) => (
          <li key={i}>
            <span>
              {f.label}
              {canShow(f) ? <div className="val">{f.value}</div> : <div className="muted">Not checked. Verify before you go.</div>}
            </span>
            <TrustTag fact={f} />
          </li>
        ))}
        {extra && <li className="fact-extra">{extra}</li>}
      </ul>
    </details>
  );
}

export function legText(leg: Leg) {
  if (leg.source === "allowance") return `About ${leg.minutes} min to get there (a rough allowance, not a route)`;
  return `~${leg.km} km · ~${leg.minutes} min ${leg.mode} (estimate${leg.source === "google-routes" ? ", Google Routes" : ""})`;
}
