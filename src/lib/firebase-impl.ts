// Firebase Auth (Google sign-in) and Firestore for a signed-in user's trips. Loaded only when accounts are
// switched on (see firebase.ts), so the app opens without downloading Firebase.
// Config comes from VITE_FIREBASE_* at build time. The Firebase web config is public by design:
// what protects the data is firestore.rules (each user reads and writes only users/{uid}/plans).
import { initializeApp, type FirebaseApp } from "firebase/app";
import {
  getAuth, GoogleAuthProvider, signInWithPopup, signInWithRedirect, getRedirectResult, signOut as fbSignOut,
  onAuthStateChanged, type User,
} from "firebase/auth";
import { getFirestore, doc, setDoc, getDocs, collection, deleteDoc, query, orderBy, limit } from "firebase/firestore";
import type { Plan } from "./types";

const cfg = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
};

export const authConfigured = Boolean(cfg.apiKey && cfg.authDomain && cfg.projectId);
let app: FirebaseApp | undefined;
const fb = () => {
  if (!authConfigured) throw new Error("Accounts aren't connected yet.");
  return (app ??= initializeApp(cfg));
};

export interface AppUser { uid: string; name: string; email: string }
const toUser = (u: User): AppUser => ({ uid: u.uid, name: u.displayName || u.email?.split("@")[0] || "Traveller", email: u.email || "" });

export function watchUser(cb: (u: AppUser | null) => void): () => void {
  if (!authConfigured) { cb(null); return () => {}; }
  return onAuthStateChanged(getAuth(fb()), (u) => cb(u ? toUser(u) : null));
}

const friendly = (e: unknown): Error => {
  const code = (e as { code?: string })?.code ?? "";
  const map: Record<string, string> = {
        "auth/popup-closed-by-user": "Google sign-in was closed before it finished.",
    "auth/network-request-failed": "No connection. Try again when you're online.",
    "auth/too-many-requests": "Too many tries. Wait a minute and try again.",
  };
  return new Error(map[code] || (e as Error)?.message || "Sign-in failed.");
};

// A popup is the smoothest sign-in, but an app opened from the home screen (iPhone) and some
// in-app browsers block popups. There the whole page goes to Google and comes back.
const POPUP_BLOCKED = new Set(["auth/popup-blocked", "auth/operation-not-supported-in-this-environment", "auth/cancelled-popup-request"]);
const standalone = () =>
  typeof window !== "undefined" &&
  ((navigator as Navigator & { standalone?: boolean }).standalone === true || window.matchMedia?.("(display-mode: standalone)").matches === true);

/** Signs in with Google. Returns the user, or null when the page is going to Google (redirect). */
export async function signInGoogle(): Promise<AppUser | null> {
  const auth = getAuth(fb());
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: "select_account" });
  if (standalone()) { await signInWithRedirect(auth, provider); return null; }
  try {
    return toUser((await signInWithPopup(auth, provider)).user);
  } catch (e) {
    if (POPUP_BLOCKED.has((e as { code?: string })?.code ?? "")) { await signInWithRedirect(auth, provider); return null; }
    throw friendly(e);
  }
}

/** After coming back from a redirect sign-in: a friendly error if it failed, otherwise nothing. */
export async function redirectError(): Promise<string | undefined> {
  if (!authConfigured) return undefined;
  try { await getRedirectResult(getAuth(fb())); return undefined; } catch (e) { return friendly(e).message; }
}
export const signOut = () => fbSignOut(getAuth(fb()));

// Firestore rejects undefined values, so store a JSON copy.
export async function savePlan(uid: string, plan: Plan) {
  await setDoc(doc(getFirestore(fb()), "users", uid, "plans", plan.id), {
    place: plan.placeLabel, days: plan.days.length, createdAt: plan.createdAt, savedAt: new Date().toISOString(),
    data: JSON.stringify(plan),
  });
}
export async function listPlans(uid: string): Promise<Plan[]> {
  const snap = await getDocs(query(collection(getFirestore(fb()), "users", uid, "plans"), orderBy("savedAt", "desc"), limit(100)));
  return snap.docs.map((d) => JSON.parse(d.data().data) as Plan);
}
export const deletePlan = (uid: string, id: string) => deleteDoc(doc(getFirestore(fb()), "users", uid, "plans", id));
