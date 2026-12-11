// Accounts (Google sign-in) and saved trips, loaded on demand: Firebase is large, so the app opens without it
// and fetches it only when accounts are switched on (VITE_FIREBASE_* set at build time).
import type { Plan } from "./types";

export interface AppUser { uid: string; name: string; email: string }

export const authConfigured = Boolean(
  import.meta.env.VITE_FIREBASE_API_KEY && import.meta.env.VITE_FIREBASE_AUTH_DOMAIN && import.meta.env.VITE_FIREBASE_PROJECT_ID,
);

const impl = () => import("./firebase-impl");

export function watchUser(cb: (u: AppUser | null) => void): () => void {
  if (!authConfigured) { cb(null); return () => {}; }
  let stop: (() => void) | undefined;
  let cancelled = false;
  impl().then((m) => { if (!cancelled) stop = m.watchUser(cb); }).catch(() => cb(null));
  return () => { cancelled = true; stop?.(); };
}

export const signInGoogle = async (): Promise<AppUser | null> => (await impl()).signInGoogle();
export const redirectError = async (): Promise<string | undefined> => (authConfigured ? (await impl()).redirectError() : undefined);
export const signOut = async () => (await impl()).signOut();
export const savePlan = async (uid: string, plan: Plan) => (await impl()).savePlan(uid, plan);
export const listPlans = async (uid: string): Promise<Plan[]> => (await impl()).listPlans(uid);
export const deletePlan = async (uid: string, id: string) => (await impl()).deletePlan(uid, id);
