import { useState } from "react";
import { useApp } from "../store";
import type { Plan } from "../lib/types";
import { normalizeParty, partyLabel } from "../lib/party";
import { authConfigured } from "../lib/firebase";

const tripLine = (p: Plan) =>
  `${p.days.length} day${p.days.length === 1 ? "" : "s"} · ${partyLabel(normalizeParty(p.input.party))}`;

export function LastTripCard({ onOpen }: { onOpen: () => void }) {
  const { plan } = useApp();
  if (!plan) return null;
  return (
    <button type="button" className="glass last-trip" onClick={onOpen}>
      <span className="eyebrow">Your last trip</span>
      <span className="serif lt-place">{plan.placeLabel}</span>
      <span className="small muted">{tripLine(plan)}</span>
      <span className="lt-cta">Continue last trip <span aria-hidden>→</span></span>
    </button>
  );
}

/** Saved trips. With onDelete, each row gets a Delete button that asks once before deleting. */
export function TripList({ trips, onDelete, empty, scope = "device" }: {
  trips: Plan[];
  onDelete?: (p: Plan) => void;
  empty: string;
  /** Where Delete removes the trip from: this device (guest) or the Google account. */
  scope?: "device" | "account";
}) {
  const { openSaved } = useApp();
  const [confirm, setConfirm] = useState<string>();
  if (!trips.length) return <p className="small muted trips-empty">{empty}</p>;
  return (
    <ul className="trip-list">
      {trips.map((p) => (
        <li key={p.id} className="glass trip-row">
          {confirm === p.id ? (
            <div className="trip-confirm" role="group" aria-label={`Delete your ${p.placeLabel} trip?`}>
              <span className="small">
                {scope === "account"
                  ? `Delete your ${p.placeLabel} trip from your Google account? It will be gone on all your devices. This can't be undone.`
                  : `Delete your ${p.placeLabel} trip from this device? This can't be undone.`}
              </span>
              <span className="trip-actions">
                <button type="button" className="pill small" onClick={() => setConfirm(undefined)}>Keep</button>
                <button type="button" className="pill small danger" onClick={() => { setConfirm(undefined); onDelete?.(p); }}>Delete</button>
              </span>
            </div>
          ) : (
            <>
              <button type="button" className="trip-open" onClick={() => openSaved(p)} aria-label={`Open ${p.placeLabel}, ${tripLine(p)}`}>
                <span className="name">
                  {p.placeLabel}
                  <small>{tripLine(p)} · {new Date(p.createdAt).toLocaleDateString(undefined, { day: "numeric", month: "short" })}</small>
                </span>
                {!onDelete && <span aria-hidden>→</span>}
              </button>
              {onDelete && (
                <span className="trip-actions">
                  <button type="button" className="pill small" onClick={() => openSaved(p)} aria-label={`Open ${p.placeLabel}`}>Open</button>
                  <button type="button" className="pill small" onClick={() => setConfirm(p.id)} aria-label={`Delete ${p.placeLabel}`}>Delete</button>
                </span>
              )}
            </>
          )}
        </li>
      ))}
    </ul>
  );
}

/** Guests: plans live in this browser only. */
export function GuestNote() {
  const { account } = useApp();
  if (account?.kind !== "guest") return null;
  return (
    <p className="small muted guest-note" data-testid="guest-note">
      Guest trips are saved on this device only. They won't sync to your other devices
      {authConfigured ? " unless you continue with Google." : " until Google sign-in is connected."}
    </p>
  );
}

export function ProfileButton() {
  const { account, go } = useApp();
  if (!account) return null;
  const initial = Array.from(account.name.trim())[0]?.toUpperCase() ?? "?";
  return (
    <button type="button" className="avatar" onClick={() => go("profile")} aria-label={`Profile: ${account.name}`}>
      {initial}
    </button>
  );
}
