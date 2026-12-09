import { useApp, type Screen } from "../store";

/** A plain "← Back" pill at the top of a screen. It goes to a fixed screen, so it always lands somewhere sensible. */
export function BackButton({ to, label = "Back" }: { to: Screen; label?: string }) {
  const { go } = useApp();
  return (
    <div className="back-row">
      <button type="button" className="pill small" onClick={() => go(to)} aria-label={`Back to ${label === "Back" ? to : label}`}>
        ← {label}
      </button>
    </div>
  );
}
