// Guest mode: a name only, kept on this device. No email, no password, nothing sent anywhere.
// Pure functions over a small storage interface, so they can be tested without a browser.
import { PLAN_VERSION, type Plan } from "./types";

export interface KeyValueStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface Guest {
  name: string;
}

export const GUEST_KEY = "dp.guest";
export const MAX_NAME = 40;
/** Trips kept per name on a device (about 20–30 KB each). */
const MAX_GUEST_PLANS = 60;

/** Clean a typed name: remove control and format characters, collapse spaces, trim. */
export function cleanName(raw: string): string {
  return raw
    .replace(/[\u0000-\u001f\u007f-\u009f​-‏‪-‮⁠-⁯﻿]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/** Returns an error message, or undefined when the name can be used. */
export function nameError(raw: string): string | undefined {
  const name = cleanName(raw);
  if (!name) return "Type your name to continue as a guest.";
  if (Array.from(name).length > MAX_NAME) return `Use ${MAX_NAME} characters or fewer.`;
  if (/[@<>]/.test(name)) return "Use just your name: no email addresses or symbols like < > @.";
  return undefined;
}

/** "Hi Shreya" from "Shreya Punwatkar". */
export function greeting(name: string): string {
  const first = cleanName(name).split(" ")[0];
  return first ? `Hi ${first}` : "Hi";
}

const safe = <T>(fn: () => T, fallback: T): T => {
  try {
    return fn();
  } catch {
    return fallback;
  }
};

export function loadGuest(store: KeyValueStore): Guest | null {
  return safe(() => {
    const raw = store.getItem(GUEST_KEY);
    if (!raw) return null;
    const g = JSON.parse(raw) as Partial<Guest>;
    if (typeof g?.name !== "string" || nameError(g.name)) return null;
    return { name: cleanName(g.name) };
  }, null);
}

/** Saves only the name. Throws with a readable message if the name is not usable. */
export function saveGuest(store: KeyValueStore, raw: string): Guest {
  const err = nameError(raw);
  if (err) throw new Error(err);
  const guest = { name: cleanName(raw) };
  store.setItem(GUEST_KEY, JSON.stringify(guest));
  return guest;
}

/** Forget the guest name. Trips are handled separately, per owner. */
export function clearGuest(store: KeyValueStore) {
  safe(() => store.removeItem(GUEST_KEY), undefined);
}

// ---------- Trips on this device, tied to who saved them ----------
// Each trip carries an owner: "guest:<name>" (case-insensitive) or "google:<uid>".
// Another name on the same device never sees them.

export const GUEST_TRIPS_KEY = "dp.guestTrips";
export const LAST_TRIPS_KEY = "dp.lastTrips";
/** Formats from before trips had owners. */
export const LEGACY_GUEST_PLANS_KEY = "dp.guestPlans";
export const LEGACY_LAST_PLAN_KEY = "dp.plan";
/** Key for older trips when no name was saved at upgrade time: kept, but shown to nobody. */
export const UNCLAIMED = "unclaimed";

export interface GuestTrip {
  owner: string;
  plan: Plan;
}

export const guestOwner = (name: string) => `guest:${cleanName(name).toLocaleLowerCase()}`;
export const googleOwner = (uid: string) => `google:${uid}`;

const current = (p: Plan | undefined): p is Plan => p?.version === PLAN_VERSION;

/**
 * Move trips saved before owners existed. They go to the guest name saved on this device
 * at that moment; with no name saved they are kept as unclaimed and shown to nobody.
 */
export function migrateLegacyTrips(store: KeyValueStore, owner: string | undefined) {
  safe(() => {
    const to = owner ?? UNCLAIMED;
    const oldList = store.getItem(LEGACY_GUEST_PLANS_KEY);
    if (oldList) {
      const plans = (JSON.parse(oldList) as Plan[]).filter(current);
      const trips = [...plans.map((plan) => ({ owner: to, plan })), ...listAllGuestTrips(store)];
      store.setItem(GUEST_TRIPS_KEY, JSON.stringify(trips));
      store.removeItem(LEGACY_GUEST_PLANS_KEY);
    }
    const oldLast = store.getItem(LEGACY_LAST_PLAN_KEY);
    if (oldLast) {
      const plan = JSON.parse(oldLast) as Plan;
      const last = loadLastTrips(store);
      if (current(plan) && !last[to]) store.setItem(LAST_TRIPS_KEY, JSON.stringify({ ...last, [to]: plan }));
      store.removeItem(LEGACY_LAST_PLAN_KEY);
    }
  }, undefined);
}

export function listAllGuestTrips(store: KeyValueStore): GuestTrip[] {
  return safe(() => {
    const list = JSON.parse(store.getItem(GUEST_TRIPS_KEY) || "[]") as GuestTrip[];
    return Array.isArray(list) ? list.filter((t) => typeof t?.owner === "string" && current(t.plan)) : [];
  }, []);
}

/** Only this owner's saved trips, newest first. */
export function listGuestPlans(store: KeyValueStore, owner: string): Plan[] {
  return listAllGuestTrips(store).filter((t) => t.owner === owner).map((t) => t.plan);
}

function writeTrips(store: KeyValueStore, trips: GuestTrip[]) {
  if (trips.length) store.setItem(GUEST_TRIPS_KEY, JSON.stringify(trips));
  else store.removeItem(GUEST_TRIPS_KEY);
}

/** Save (or update) a plan for this owner, newest first, at most 60 each. */
export function saveGuestPlan(store: KeyValueStore, owner: string, plan: Plan): Plan[] {
  const all = listAllGuestTrips(store);
  const mine = [plan, ...all.filter((t) => t.owner === owner && t.plan.id !== plan.id).map((t) => t.plan)].slice(0, MAX_GUEST_PLANS);
  writeTrips(store, [...mine.map((p) => ({ owner, plan: p })), ...all.filter((t) => t.owner !== owner)]);
  return mine;
}

/** Remove one of this owner's trips. Other names' trips are never touched. */
export function deleteGuestPlan(store: KeyValueStore, owner: string, id: string): Plan[] {
  safe(() => writeTrips(store, listAllGuestTrips(store).filter((t) => !(t.owner === owner && t.plan.id === id))), undefined);
  return listGuestPlans(store, owner);
}

/** Remove every trip this owner saved on this device, and their last trip. */
export function deleteTripsFor(store: KeyValueStore, owner: string) {
  safe(() => {
    writeTrips(store, listAllGuestTrips(store).filter((t) => t.owner !== owner));
    const { [owner]: _gone, ...rest } = loadLastTrips(store);
    store.setItem(LAST_TRIPS_KEY, JSON.stringify(rest));
  }, undefined);
}

/** The last open trip of each owner on this device. */
export function loadLastTrips(store: KeyValueStore): Record<string, Plan> {
  return safe(() => {
    const m = JSON.parse(store.getItem(LAST_TRIPS_KEY) || "{}") as Record<string, Plan>;
    return Object.fromEntries(Object.entries(m && typeof m === "object" ? m : {}).filter(([, p]) => current(p)));
  }, {});
}
