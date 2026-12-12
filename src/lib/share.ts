// "Share this plan": a link that holds only the trip's choices (place, days, times, moods), never the hotel,
// a name or stamps. Whoever opens it gets the same plan made on their own phone. No account or database needed.
import { MAX_DAYS, normalizeMoods, type TripInput } from "./types";

const PARAM = "trip";

/** The trip as a short, URL-safe string. */
export function encodeTrip(i: TripInput): string {
  const data = { p: i.place.trim().slice(0, 80), d: i.days, h: i.hours, s: i.start, m: i.moods };
  const b = btoa(unescape(encodeURIComponent(JSON.stringify(data))));
  return b.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/** The trip in a share link, checked and limited to sane values; undefined when there is none or it is broken. */
export function decodeTrip(search: string): TripInput | undefined {
  const raw = new URLSearchParams(search).get(PARAM);
  if (!raw || raw.length > 600) return undefined;
  try {
    // "+" may arrive as a space when a link was copied from a plain base64 string.
    const json = decodeURIComponent(escape(atob(raw.replace(/ /g, "+").replace(/-/g, "+").replace(/_/g, "/"))));
    const d = JSON.parse(json) as { p?: unknown; d?: unknown; h?: unknown; s?: unknown; m?: unknown };
    const place = typeof d.p === "string" ? d.p.replace(/[<>]/g, "").trim().slice(0, 80) : "";
    if (!place) return undefined;
    const num = (v: unknown, lo: number, hi: number, dflt: number) =>
      typeof v === "number" && Number.isFinite(v) ? Math.min(hi, Math.max(lo, Math.round(v))) : dflt;
    return {
      place,
      days: num(d.d, 1, MAX_DAYS, 1),
      hours: num(d.h, 2, 24, 8),
      start: num(d.s, 0, 23 * 60 + 30, 9 * 60),
      hotel: "",
      moods: normalizeMoods(Array.isArray(d.m) ? d.m.filter((x): x is string => typeof x === "string") : []),
    };
  } catch {
    return undefined;
  }
}

/** The link to send: this site's address with the trip in it. */
export function shareUrl(i: TripInput, base = `${location.origin}${location.pathname}`): string {
  return `${base}?${PARAM}=${encodeTrip(i)}`;
}

/** Removes the trip from the address bar once it is opened, so a reload doesn't make it again. */
export function clearShareParam() {
  try {
    const u = new URL(location.href);
    if (!u.searchParams.has(PARAM)) return;
    u.searchParams.delete(PARAM);
    history.replaceState(null, "", u.pathname + (u.search ? u.search : "") + u.hash);
  } catch {}
}

/**
 * Shares the link with the phone's own share menu (WhatsApp, Instagram…), or copies it.
 * Returns what happened, for a short message.
 */
export async function sharePlan(i: TripInput): Promise<"shared" | "copied" | "failed"> {
  const url = shareUrl(i);
  const title = `A day plan for ${i.place.split(",")[0].trim()}`;
  const nav = navigator as Navigator & { share?: (d: ShareData) => Promise<void> };
  if (nav.share) {
    try {
      await nav.share({ title, text: `${title} on day.stamp`, url });
      return "shared";
    } catch (e) {
      if ((e as Error)?.name === "AbortError") return "shared"; // closed the menu: nothing to say
    }
  }
  try {
    await navigator.clipboard.writeText(url);
    return "copied";
  } catch {
    return "failed";
  }
}
