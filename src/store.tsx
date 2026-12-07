import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { PLAN_VERSION, type Mood, type Plan, type SavedNearby, type TripInput } from "./lib/types";
import { applyTheme, loadTheme, nextTheme, type Theme } from "./lib/themes";
import { generatePlan } from "./lib/generate";
import { applyIntent, type Intent } from "./lib/edits";
import { authConfigured, deletePlan as fbDelete, listPlans, savePlan as fbSave, signOut as fbSignOut, watchUser, type AppUser } from "./lib/firebase";
import { normalizeParty } from "./lib/party";
import {
  LAST_TRIPS_KEY, clearGuest, deleteGuestPlan, deleteTripsFor, googleOwner, greeting, guestOwner, listAllGuestTrips,
  loadGuest, loadLastTrips, migrateLegacyTrips, saveGuest, saveGuestPlan, type Guest, type KeyValueStore,
} from "./lib/guest";

/** localStorage, or a no-op store where the browser blocks it (e.g. some private modes). */
const deviceStore: KeyValueStore = {
  getItem: (k) => { try { return localStorage.getItem(k); } catch { return null; } },
  setItem: (k, v) => { try { localStorage.setItem(k, v); } catch {} },
  removeItem: (k) => { try { localStorage.removeItem(k); } catch {} },
};

/** Who is using the app: a Google account, a guest (name on this device only), or nobody yet. */
export type Account = { kind: "google"; name: string } | { kind: "guest"; name: string } | null;

export type Screen = "welcome" | "home" | "profile" | "setup" | "generating" | "plan" | "checkin" | "nearby";
const SCREENS: Screen[] = ["welcome", "home", "profile", "setup", "generating", "plan", "checkin", "nearby"];

const DEFAULT_INPUT: TripInput = { place: "", days: 2, hours: 6, hotel: "", moods: ["slow-food"], party: { kind: "solo", people: 1 } };

function load<T>(k: string, fallback: T): T {
  try {
    const v = localStorage.getItem(k);
    return v ? (JSON.parse(v) as T) : fallback;
  } catch {
    return fallback;
  }
}
function persist(k: string, v: unknown) {
  try {
    if (v === undefined) localStorage.removeItem(k);
    else localStorage.setItem(k, JSON.stringify(v));
  } catch {}
}

const screenFromHash = (): Screen => {
  const h = location.hash.replace(/^#\/?/, "");
  if (h === "signin") return "welcome"; // older links
  return SCREENS.includes(h as Screen) ? (h as Screen) : "setup";
};

interface GenState { step: number; error?: string; target: string }

function useAppState() {
  const [theme, setThemeState] = useState<Theme>(loadTheme);
  const [input, setInputState] = useState<TripInput>(() => {
    // Older versions stored a start city; it is no longer used, so drop it.
    const { from: _drop, ...saved } = load("dp.input", {}) as Partial<TripInput> & { from?: unknown };
    return { ...DEFAULT_INPUT, ...saved, party: normalizeParty(saved.party) };
  });
  // First visit opens on Welcome; a returning user (Google or a saved guest name) opens on Home.
  const [screen, setScreenState] = useState<Screen>("welcome");
  const [day, setDay] = useState(0);
  const [stopIdx, setStopIdx] = useState(0);
  const [sheet, setSheet] = useState(false);
  const [gen, setGen] = useState<GenState>({ step: 0, target: "" });
  const [user, setUser] = useState<AppUser | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [guest, setGuest] = useState<Guest | null>(() => {
    const g = loadGuest(deviceStore);
    // Trips saved before they had owners go to the name saved on this device now (if any).
    migrateLegacyTrips(deviceStore, g ? guestOwner(g.name) : undefined);
    return g;
  });
  const [cloudPlans, setCloudPlans] = useState<Plan[]>([]);
  // Every trip on this device, each tagged with the name (or Google account) that saved it.
  const [deviceTripsAll, setDeviceTripsAll] = useState(() => listAllGuestTrips(deviceStore));
  // The last open trip of each person on this device. Plans from older builds are dropped on load.
  const [lastTrips, setLastTrips] = useState<Record<string, Plan>>(() => loadLastTrips(deviceStore));
  // A Google account wins over a guest name on the same device.
  const account: Account = user ? { kind: "google", name: user.name } : guest ? { kind: "guest", name: guest.name } : null;
  const owner = user ? googleOwner(user.uid) : guest ? guestOwner(guest.name) : undefined;
  const ownerRef = useRef(owner);
  ownerRef.current = owner;
  // Only the current person's trips: a different guest name sees none of these.
  const guestPlans = useMemo(
    () => (owner && !user ? deviceTripsAll.filter((t) => t.owner === owner).map((t) => t.plan) : []),
    [deviceTripsAll, owner, user],
  );
  const savedPlans = user ? cloudPlans : guestPlans;
  const plan = owner ? lastTrips[owner] : undefined;
  /** Set (or clear) the current person's open plan. */
  const setPlanState = useCallback((v: Plan | undefined | ((p: Plan | undefined) => Plan | undefined)) => {
    setLastTrips((m) => {
      const who = ownerRef.current;
      if (!who) return m;
      const next = typeof v === "function" ? v(m[who]) : v;
      if (next === m[who]) return m;
      const { [who]: _old, ...rest } = m;
      return next ? { ...rest, [who]: next } : rest;
    });
  }, []);
  const [savedIds, setSavedIds] = useState<string[]>(() => load("dp.savedIds", []));
  const [toast, setToast] = useState<string>();
  const afterSignIn = useRef<(() => void) | undefined>(undefined);

  useEffect(() => { applyTheme(theme); }, [theme]);
  useEffect(() => { persist("dp.input", input); }, [input]);
  useEffect(() => { persist(LAST_TRIPS_KEY, lastTrips); }, [lastTrips]);
  useEffect(() => { persist("dp.savedIds", savedIds); }, [savedIds]);

  // Screens that need a plan fall back to setup.
  const go = useCallback((s: Screen) => {
    setScreenState(s);
    // Plain #name routes work on static hosts and inside sandboxed viewers.
    if (location.hash !== `#${s}`) {
      try { history.pushState(null, "", `#${s}`); } catch { try { location.hash = s; } catch {} }
    }
    window.scrollTo({ top: 0 });
  }, []);
  useEffect(() => {
    // Open at the top, not where the last visit was scrolled to.
    try { history.scrollRestoration = "manual"; } catch {}
    window.scrollTo({ top: 0 });
  }, []);
  useEffect(() => {
    const onPop = () => setScreenState(screenFromHash());
    window.addEventListener("popstate", onPop);
    window.addEventListener("hashchange", onPop);
    return () => {
      window.removeEventListener("popstate", onPop);
      window.removeEventListener("hashchange", onPop);
    };
  }, []);
  // Welcome comes first: every other screen needs Google sign-in or a guest name.
  const hasAccount = !!(user || guest);
  const opened = useRef(false);
  useEffect(() => {
    if (!authReady) return;
    if (!opened.current) {
      // Decide the opening screen once, as soon as we know who is here.
      opened.current = true;
      const first: Screen = hasAccount ? "home" : "welcome";
      setScreenState(first);
      try { history.replaceState(null, "", `#${first}`); } catch {}
      return;
    }
    if (!hasAccount && screen !== "welcome") {
      setScreenState("welcome");
      try { history.replaceState(null, "", "#welcome"); } catch {}
    }
  }, [authReady, hasAccount, screen]);
  useEffect(() => {
    if (!plan && (screen === "plan" || screen === "checkin" || screen === "nearby")) go("setup");
    if (screen === "generating" && !gen.target) go(plan ? "plan" : "setup");
  }, [plan, screen, gen.target, go]);

  useEffect(() => watchUser((u) => {
    setUser(u);
    setAuthReady(true);
    if (u) listPlans(u.uid).then(setCloudPlans).catch(() => setCloudPlans([]));
    else setCloudPlans([]);
  }), []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(undefined), 3200);
    return () => clearTimeout(t);
  }, [toast]);

  const setInput = useCallback((patch: Partial<TripInput>) => setInputState((i) => ({ ...i, ...patch })), []);
  const cycleTheme = useCallback(() => setThemeState((t) => nextTheme(t)), []);

  const run = useCallback(async (inp: TripInput, keepScreen = false) => {
    setGen({ step: 0, target: inp.place.trim() });
    if (!keepScreen) go("generating");
    const started = Date.now();
    try {
      const p = await generatePlan(inp, (step) => setGen((g) => ({ ...g, step })));
      // Let the route animation read before switching (shorter with reduced motion).
      const min = matchMedia("(prefers-reduced-motion: reduce)").matches ? 300 : 1800;
      if (!keepScreen) await new Promise((r) => setTimeout(r, Math.max(0, min - (Date.now() - started))));
      setPlanState(p);
      setDay(0);
      setStopIdx(0);
      if (!keepScreen) go("plan");
      return p;
    } catch (e) {
      setGen((g) => ({ ...g, error: (e as Error).message }));
      if (keepScreen) setToast((e as Error).message);
      return undefined;
    }
  }, [go]);

  const startPlan = useCallback(() => run(input), [run, input]);

  /** Change moods from the plan screen: the plan is rebuilt in place. */
  const changeMoods = useCallback(async (moods: Mood[]) => {
    const next = { ...input, moods };
    setInputState(next);
    const p = await run(next, true);
    if (p) setToast("Plan updated for your new moods.");
  }, [input, run]);

  const edit = useCallback((intent: Intent, target = { day, stop: stopIdx }) => {
    if (!plan) return "Make a plan first.";
    const r = applyIntent(plan, intent, target);
    if (r.plan) setPlanState(r.plan);
    return r.message;
  }, [plan, day, stopIdx]);

  const updatePlan = useCallback((fn: (p: Plan) => Plan) => setPlanState((p) => (p ? fn(p) : p)), []);

  const toggleStamp = useCallback((stopId: string) => updatePlan((p) => ({
    ...p,
    days: p.days.map((d) => ({ ...d, stops: d.stops.map((s) => (s.id === stopId ? { ...s, stamped: !s.stamped } : s)) })),
  })), [updatePlan]);

  const checkIn = useCallback((stopId: string) => updatePlan((p) => ({ ...p, checkedInStopId: stopId })), [updatePlan]);

  const toggleNearby = useCallback((n: SavedNearby) => updatePlan((p) => {
    const has = p.savedNearby.some((s) => s.id === n.id);
    return { ...p, savedNearby: has ? p.savedNearby.filter((s) => s.id !== n.id) : [...p.savedNearby, n] };
  }), [updatePlan]);

  const doSave = useCallback(async (u: AppUser, p: Plan) => {
    try {
      await fbSave(u.uid, p);
      setSavedIds((ids) => (ids.includes(p.id) ? ids : [...ids, p.id]));
      setCloudPlans((list) => [p, ...list.filter((x) => x.id !== p.id)]);
      setToast("Plan saved to your account.");
    } catch (e) {
      setToast(`Couldn't save: ${(e as Error).message}`);
    }
  }, []);

  /** Guests save on this device only. */
  const doGuestSave = useCallback((p: Plan) => {
    if (!ownerRef.current) return;
    saveGuestPlan(deviceStore, ownerRef.current, p);
    setDeviceTripsAll(listAllGuestTrips(deviceStore));
    setSavedIds((ids) => (ids.includes(p.id) ? ids : [...ids, p.id]));
    setToast("Plan saved on this device.");
  }, []);

  /** Saving needs Google sign-in or a guest name first. */
  const savePlan = useCallback(() => {
    if (!plan) return;
    if (user) return void doSave(user, plan);
    if (guest) return doGuestSave(plan);
    // Not reachable in normal use (every screen past Welcome needs an account), kept as a safe fallback.
    afterSignIn.current = () => go("plan");
    go("welcome");
  }, [plan, user, guest, doSave, doGuestSave, go]);

  /** Name only, kept on this device. Returns an error message when the name can't be used. */
  const continueAsGuest = useCallback((name: string): string | undefined => {
    let g: Guest;
    try {
      g = saveGuest(deviceStore, name);
    } catch (e) {
      return (e as Error).message;
    }
    setGuest(g);
    const who = guestOwner(g.name);
    const cont = afterSignIn.current;
    afterSignIn.current = undefined;
    if (!guest || guest.name !== g.name) setToast(`${greeting(g.name)}. Your name stays on this device.`);
    if (cont) cont();
    // Trips already on this device: go Home. A true first visit goes straight to Setup.
    // This name's own trips only: another name's trips never send them Home.
    else go(lastTrips[who] || deviceTripsAll.some((t) => t.owner === who) ? "home" : "setup");
    return undefined;
  }, [guest, lastTrips, deviceTripsAll, go]);

  const onSignedIn = useCallback((u: AppUser) => {
    setUser(u);
    const cont = afterSignIn.current;
    afterSignIn.current = undefined;
    if (cont) cont();
    else go(lastTrips[googleOwner(u.uid)] ? "home" : "setup");
  }, [lastTrips, go]);

  /** Welcome's "Continue last trip". Without an account, it opens once Google or a guest name is chosen. */
  const continueLastTrip = useCallback((): boolean => {
    if (!plan) return false;
    const open = () => {
      setDay(0);
      setStopIdx(0);
      go("plan");
    };
    if (user || guest) {
      open();
      return true;
    }
    afterSignIn.current = open;
    return false;
  }, [plan, user, guest, go]);

  /** "← New trip": clear the current plan and start again on Setup. Saved plans are kept. */
  const newTrip = useCallback(() => {
    const wasSaved = !!plan && savedIds.includes(plan.id);
    setSheet(false);
    setPlanState(undefined);
    setDay(0);
    setStopIdx(0);
    go("setup");
    setToast(wasSaved ? "Plan cleared. It's still in Your trips." : "Plan cleared.");
  }, [plan, savedIds, go]);

  const openSaved = useCallback((p: Plan) => {
    setPlanState(p);
    setInputState(p.input);
    setDay(0);
    setStopIdx(0);
    go("plan");
  }, [go]);

  /**
   * Delete one saved trip.
   * Google: deletes it from the account in Firestore (users/{uid}/plans/{id}), so it is gone on every
   * device, and removes it from this device's last trip if it was open here.
   * Guest: deletes it from this device. Other names' trips are never touched.
   */
  const deleteTrip = useCallback(async (p: Plan) => {
    try {
      if (user) {
        await fbDelete(user.uid, p.id);
        setCloudPlans((list) => list.filter((x) => x.id !== p.id));
      } else if (ownerRef.current) {
        deleteGuestPlan(deviceStore, ownerRef.current, p.id);
        setDeviceTripsAll(listAllGuestTrips(deviceStore));
      }
      setSavedIds((ids) => ids.filter((id) => id !== p.id));
      setPlanState((cur) => (cur?.id === p.id ? undefined : cur));
      setToast(user ? `Deleted your ${p.placeLabel} trip from your account.` : `Deleted your ${p.placeLabel} trip from this device.`);
    } catch (e) {
      setToast(`Couldn't delete: ${(e as Error).message}`);
    }
  }, [user]);

  /**
   * Sign out. The guest name is always cleared. Trips on this device (saved guest plans and the
   * last trip) are deleted only when deleteTrips is true, which the profile screen asks about first.
   * Plans in a Google account stay in the account.
   */
  const signOut = useCallback(async ({ deleteTrips = false }: { deleteTrips?: boolean } = {}) => {
    if (user && authConfigured) {
      try {
        await fbSignOut();
      } catch (e) {
        setToast(`Couldn't sign out: ${(e as Error).message}`);
        return;
      }
    }
    const who = ownerRef.current;
    if (deleteTrips && who) {
      // Only this person's trips on this device. Other names' trips, and a Google account's plans, stay.
      const ids = new Set([...guestPlans.map((p) => p.id), ...(plan ? [plan.id] : [])]);
      deleteTripsFor(deviceStore, who);
      setDeviceTripsAll(listAllGuestTrips(deviceStore));
      setLastTrips(loadLastTrips(deviceStore));
      setSavedIds((list) => list.filter((id) => !ids.has(id)));
    }
    setUser(null);
    clearGuest(deviceStore);
    setGuest(null);
    setToast(deleteTrips ? "Signed out. Trips on this device were deleted." : "Signed out. Trips on this device were kept.");
  }, [user, guestPlans, plan]);

  /** This person's trips on this device, which sign-out asks about. */
  const deviceTrips = guestPlans.length + (plan && !guestPlans.some((p) => p.id === plan.id) ? 1 : 0);

  return {
    theme, cycleTheme, input, setInput, plan, updatePlan, screen, go, day, setDay, stopIdx, setStopIdx,
    sheet, setSheet, gen, startPlan, changeMoods, edit, toggleStamp, checkIn, toggleNearby,
    user, account, savedPlans, continueLastTrip, newTrip, deleteTrip, deviceTrips, savedIds, savePlan, onSignedIn, continueAsGuest, openSaved, signOut, toast, setToast,
    authReady, retry: () => run(input),
  };
}

type AppState = ReturnType<typeof useAppState>;
const Ctx = createContext<AppState | null>(null);

export function AppProvider({ children }: { children: ReactNode }) {
  const state = useAppState();
  const value = useMemo(() => state, [state]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useApp(): AppState {
  const v = useContext(Ctx);
  if (!v) throw new Error("useApp outside AppProvider");
  return v;
}
