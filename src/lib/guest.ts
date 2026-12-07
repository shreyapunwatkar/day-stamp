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
export const GUEST_PLANS_KEY = "dp.guestPlans";
export const MAX_NAME = 40;
const MAX_GUEST_PLANS = 20;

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

/** Forget the guest name. Plans saved on this device stay unless clearPlans is set. */
export function clearGuest(store: KeyValueStore, clearPlans = false) {
  safe(() => store.removeItem(GUEST_KEY), undefined);
  if (clearPlans) safe(() => store.removeItem(GUEST_PLANS_KEY), undefined);
}

export function listGuestPlans(store: KeyValueStore): Plan[] {
  return safe(() => {
    const list = JSON.parse(store.getItem(GUEST_PLANS_KEY) || "[]") as Plan[];
    return Array.isArray(list) ? list.filter((p) => p?.version === PLAN_VERSION) : [];
  }, []);
}

/** Save (or update) a plan on this device, newest first, at most 20. */
export function saveGuestPlan(store: KeyValueStore, plan: Plan): Plan[] {
  const list = [plan, ...listGuestPlans(store).filter((p) => p.id !== plan.id)].slice(0, MAX_GUEST_PLANS);
  store.setItem(GUEST_PLANS_KEY, JSON.stringify(list));
  return list;
}

/** Remove one plan saved on this device. */
export function deleteGuestPlan(store: KeyValueStore, id: string): Plan[] {
  const list = listGuestPlans(store).filter((p) => p.id !== id);
  safe(() => store.setItem(GUEST_PLANS_KEY, JSON.stringify(list)), undefined);
  return list;
}
