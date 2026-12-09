import type { LatLng } from "./types";

/**
 * Walking directions in the phone's map app (a plain link: no key, nothing sent until it is tapped).
 * Coordinates, not names, so it opens the right spot.
 */
export const directionsUrl = (to: LatLng, from?: LatLng) =>
  `https://www.google.com/maps/dir/?api=1${from ? `&origin=${from.lat.toFixed(5)},${from.lng.toFixed(5)}` : ""}` +
  `&destination=${to.lat.toFixed(5)},${to.lng.toFixed(5)}&travelmode=walking`;
