import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { PLAN_VERSION, normalizeMoods, type Mood, type Plan, type PlacePhotoRef, type SavedNearby, type TripInput } from "./lib/types";
import { applyTheme, loadTheme, nextTheme, type Theme } from "./lib/themes";
import { generatePlan } from "./lib/generate";
import { clearShareParam, decodeTrip } from "./lib/share";
import { applyIntent, setDayHours, type Intent } from "./lib/edits";
import { authConfigured, deletePlan as fbDelete, listPlans, savePlan as fbSave, signOut as fbSignOut, watchUser, type AppUser } from "./lib/firebase";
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

export type Screen =
  | "welcome" | "home" | "profile" | "setup" | "generating" | "plan" | "checkin" | "nearby"
  | "privacy" | "terms" | "offline";
const SCREENS: Screen[] = ["welcome", "home", "profile", "setup", "generating", "plan", "checkin", "nearby", "privacy", "terms", "offline"];
/** Screens anyone may open, signed in or not. Every other screen needs an account or a guest name. */
const OPEN_SCREENS: Screen[] = ["welcome", "privacy", "terms", "offline"];

const DEFAULT_INPUT: TripInput = { place: "", days: 2, hours: 8, start: 9 * 60, hotel: "", moods: ["slow-food"] };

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
  // The plain site address is the front door: Home, or Welcome for someone new (see below).
  if (!h) return "home";
  return SCREENS.includes(h as Screen) ? (h as Screen) : "setup";
};

/** Welcome and Home live at the plain address (no #welcome), so the link people see and share stays clean. */
const hashFor = (s: Screen) => (s === "welcome" || s === "home" ? "" : `#${s}`);
function setUrl(s: Screen, replace = false) {
  const h = hashFor(s);
  if (!replace && location.hash === h) return;
  const url = h || location.pathname + location.search;
  try {
    if (replace) history.replaceState(null, "", url);
    else history.pushState(null, "", url);
  } catch { if (h) try { location.hash = s; } catch {} }
}

interface GenState { step: number; error?: string; target: string }

function useAppState() {
  const [theme, setThemeState] = useState<Theme>(loadTheme);
  const [input, setInputState] = useState<TripInput>(() => {
    // Older versions stored a start city and "Who's going?"; neither is used now, so drop them.
    const { from: _from, party: _party, ...saved } = load("dp.input", {}) as Partial<TripInput> & { from?: unknown; party?: unknown };
    // "culture" became "heritage"; a saved place type (removed) is dropped.
    const { placeKind: _kind, ...rest } = saved as Partial<TripInput> & { placeKind?: unknown };
    return { ...DEFAULT_INPUT, ...rest, moods: normalizeMoods(rest.moods ?? DEFAULT_INPUT.moods) };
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
  const [toast, setToast] = useState<string>();
  // A trip someone shared (?trip=… in the link): opened once the person is in (after Welcome on a first visit).
  const [shared, setShared] = useState<TripInput | undefined>(() => (typeof location === "undefined" ? undefined : decodeTrip(location.search)));

  useEffect(() => { applyTheme(theme); }, [theme]);
  useEffect(() => { persist("dp.input", input); }, [input]);
  useEffect(() => { persist(LAST_TRIPS_KEY, lastTrips); }, [lastTrips]);
  useEffect(() => { try { localStorage.removeItem("dp.savedIds"); } catch {} }, []); // no longer used

  // Screens that need a plan fall back to setup.
  const go = useCallback((s: Screen) => {
    setScreenState(s);
    // Plain #name routes work on static hosts and inside sandboxed viewers.
    setUrl(s);
    window.scrollTo({ top: 0 });
  }, []);
  useEffect(() => {
    // Open at the top, not where the last visit was scrolled to.
    try { history.scrollRestoration = "manual"; } catch {}
    window.scrollTo({ top: 0 });
  }, []);
  useEffect(() => {
    // The plain address means Home, or Welcome for someone new: staying on Welcome keeps what they typed.
    const onPop = () => setScreenState((cur) => {
      const next = screenFromHash();
      return next === "home" && !location.hash && cur === "welcome" ? cur : next;
    });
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
      // The legal pages can be linked to directly (for example from the Google sign-in consent screen).
      const asked = screenFromHash();
      const first: Screen = asked === "privacy" || asked === "terms" ? asked : hasAccount ? "home" : "welcome";
      setScreenState(first);
      setUrl(first, true);
      return;
    }
    // Welcome is only for a first visit or after sign-out: anyone already in goes Home.
    const want: Screen | undefined = !hasAccount && !OPEN_SCREENS.includes(screen) ? "welcome" : hasAccount && screen === "welcome" ? "home" : undefined;
    if (want) {
      setScreenState(want);
      setUrl(want, true);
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
  const setTheme = useCallback((t: Theme) => setThemeState(t), []);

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

  // Open a shared trip as soon as the person is in: their own copy, made on their phone.
  useEffect(() => {
    if (!authReady || !hasAccount || !shared) return;
    const trip = shared;
    setShared(undefined);
    clearShareParam();
    setInputState(trip);
    void run(trip);
  }, [authReady, hasAccount, shared, run]);

  /** Change moods from the plan screen: the plan is rebuilt in place. */
  const changeMoods = useCallback(async (moods: Mood[]) => {
    // Days with their own hours keep them when the moods change.
    setInputState({ ...input, moods });
    const next = { ...input, moods, ...(plan?.input.dayTimes && plan.input.days === input.days ? { dayTimes: plan.input.dayTimes } : {}) };
    const p = await run(next, true);
    if (p) setToast("Plan updated for your new moods.");
  }, [input, plan, run]);

  const edit = useCallback((intent: Intent, target = { day, stop: stopIdx }) => {
    if (!plan) return "Make a plan first.";
    const r = applyIntent(plan, intent, target);
    if (r.plan) setPlanState(r.plan);
    return r.message;
  }, [plan, day, stopIdx]);

  const updatePlan = useCallback((fn: (p: Plan) => Plan) => setPlanState((p) => (p ? fn(p) : p)), []);

  /** One day's own hours, from the plan screen: only that day is planned again. */
  const changeDayHours = useCallback((dayIdx: number, start: number, hours: number) => {
    if (!plan) return;
    const r = setDayHours(plan, dayIdx, start, hours);
    if (r.plan) setPlanState(r.plan);
    setToast(r.message);
  }, [plan]);

  const toggleStamp = useCallback((stopId: string) => updatePlan((p) => ({
    ...p,
    days: p.days.map((d) => ({ ...d, stops: d.stops.map((s) => (s.id === stopId ? { ...s, stamped: !s.stamped } : s)) })),
  })), [updatePlan]);

  // A photo found later for a stop (free map data) is kept in the trip, so it is looked up once.
  const attachPhoto = useCallback((stopId: string, photo: PlacePhotoRef) => updatePlan((p) => ({
    ...p,
    days: p.days.map((d) => ({ ...d, stops: d.stops.map((s) => (s.id === stopId && !s.photo?.name ? { ...s, photo } : s)) })),
  })), [updatePlan]);

  const checkIn = useCallback((stopId: string) => updatePlan((p) => ({ ...p, checkedInStopId: stopId })), [updatePlan]);

  const toggleNearby = useCallback((n: SavedNearby) => updatePlan((p) => {
    const has = p.savedNearby.some((s) => s.id === n.id);
    return { ...p, savedNearby: has ? p.savedNearby.filter((s) => s.id !== n.id) : [...p.savedNearby, n] };
  }), [updatePlan]);

  /**
   * Every planned trip is kept automatically, so Past trips lists all of them.
   * Guests: on this device, under their name. Google: in the account (saved shortly after each change).
   */
  const cloudTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => {
    if (!plan || !owner) return;
    if (user) {
      setCloudPlans((list) => [plan, ...list.filter((x) => x.id !== plan.id)]);
      clearTimeout(cloudTimer.current);
      const uid = user.uid;
      cloudTimer.current = setTimeout(() => {
        fbSave(uid, plan).catch((e) => setToast(`Couldn't save to your account: ${(e as Error).message}`));
      }, 800);
    } else {
      saveGuestPlan(deviceStore, owner, plan);
      setDeviceTripsAll(listAllGuestTrips(deviceStore));
    }
  }, [plan, owner, user]);

  // Connection: most of the app works offline (stored trips, Goa, Jaipur and general plans).
  // Google sign-in, syncing and live map data need a connection; those open the "No connection" screen.
  const [online, setOnline] = useState(() => (typeof navigator === "undefined" ? true : navigator.onLine !== false));
  useEffect(() => {
    const up = () => { setOnline(true); setToast("You're back online."); };
    const down = () => { setOnline(false); setToast("You're offline. Your trips still open; sign-in and live map data need a connection."); };
    window.addEventListener("online", up);
    window.addEventListener("offline", down);
    return () => { window.removeEventListener("online", up); window.removeEventListener("offline", down); };
  }, []);
  const retryRef = useRef<{ run: () => void; back: Screen } | undefined>(undefined);
  /** Open the "No connection" screen. Try again runs the action again; Back returns to where it started. */
  const needConnection = useCallback((run: () => void) => {
    retryRef.current = { run, back: screen === "offline" ? "home" : screen };
    go("offline");
  }, [go, screen]);
  const retryConnection = useCallback((): boolean => {
    if (typeof navigator !== "undefined" && navigator.onLine === false) return false;
    setOnline(true);
    const r = retryRef.current;
    retryRef.current = undefined;
    go(r?.back ?? (user || guest ? "home" : "welcome"));
    r?.run();
    return true;
  }, [go, user, guest]);
  const leaveOffline = useCallback(() => {
    const r = retryRef.current;
    retryRef.current = undefined;
    go(r?.back ?? (user || guest ? "home" : "welcome"));
  }, [go, user, guest]);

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
    if (!guest || guest.name !== g.name) setToast(`${greeting(g.name)}. Your name stays on this device.`);
    // Trips already on this device: go Home. A true first visit goes straight to Setup.
    // This name's own trips only: another name's trips never send them Home.
    go(lastTrips[who] || deviceTripsAll.some((t) => t.owner === who) ? "home" : "setup");
    return undefined;
  }, [guest, lastTrips, deviceTripsAll, go]);

  const onSignedIn = useCallback((u: AppUser) => {
    setUser(u);
    go(lastTrips[googleOwner(u.uid)] ? "home" : "setup");
  }, [lastTrips, go]);

  /** Home's "Continue last trip". */
  const continueLastTrip = useCallback(() => {
    if (!plan) return;
    setDay(0);
    setStopIdx(0);
    go("plan");
  }, [plan, go]);

  /** "← New trip": clear the current plan and start again on Setup. It stays in Past trips. */
  const newTrip = useCallback(() => {
    setSheet(false);
    setPlanState(undefined);
    setDay(0);
    setStopIdx(0);
    go("setup");
  }, [go]);

  const openSaved = useCallback((p: Plan) => {
    setPlanState(p);
    setInputState({ ...p.input, moods: normalizeMoods(p.input.moods) });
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
      deleteTripsFor(deviceStore, who);
      setDeviceTripsAll(listAllGuestTrips(deviceStore));
      setLastTrips(loadLastTrips(deviceStore));
    }
    setUser(null);
    clearGuest(deviceStore);
    setGuest(null);
    // The half-filled New trip form belongs to the person signing out: the next person starts blank.
    setInputState(DEFAULT_INPUT);
    try { sessionStorage.clear(); } catch {}
    setToast(deleteTrips ? "Signed out. Trips on this device were deleted." : "Signed out. Trips on this device were kept.");
  }, [user]);

  /** This person's trips on this device, which sign-out asks about. */
  const deviceTrips = guestPlans.length + (plan && !guestPlans.some((p) => p.id === plan.id) ? 1 : 0);

  return {
    theme, setTheme, input, setInput, plan, updatePlan, attachPhoto, screen, go, day, setDay, stopIdx, setStopIdx,
    sheet, setSheet, gen, startPlan, changeMoods, changeDayHours, edit, toggleStamp, checkIn, toggleNearby,
    user, account, savedPlans, continueLastTrip, newTrip, deleteTrip, deviceTrips, onSignedIn, continueAsGuest, openSaved, signOut, toast, setToast, shared,
    authReady, retry: () => run(input), online, needConnection, retryConnection, leaveOffline,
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
