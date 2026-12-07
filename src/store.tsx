import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { PLAN_VERSION, type Mood, type Plan, type SavedNearby, type TripInput } from "./lib/types";
import { applyTheme, loadTheme, nextTheme, type Theme } from "./lib/themes";
import { generatePlan } from "./lib/generate";
import { applyIntent, type Intent } from "./lib/edits";
import { authConfigured, listPlans, savePlan as fbSave, signOut as fbSignOut, watchUser, type AppUser } from "./lib/firebase";

export type Screen = "setup" | "generating" | "plan" | "checkin" | "nearby" | "signin";
const SCREENS: Screen[] = ["setup", "generating", "plan", "checkin", "nearby", "signin"];

const DEFAULT_INPUT: TripInput = { place: "", from: "", days: 2, hours: 6, hotel: "", moods: ["slow-food"] };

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
  const h = location.hash.replace(/^#\/?/, "") as Screen;
  return SCREENS.includes(h) ? h : "setup";
};

interface GenState { step: number; error?: string; target: string }

function useAppState() {
  const [theme, setThemeState] = useState<Theme>(loadTheme);
  const [input, setInputState] = useState<TripInput>(() => ({ ...DEFAULT_INPUT, ...load("dp.input", {}) }));
  // Plans stored by older builds use old wording, so they are dropped and rebuilt from Setup.
  const [plan, setPlanState] = useState<Plan | undefined>(() => {
    const p = load<Plan | undefined>("dp.plan", undefined);
    return p?.version === PLAN_VERSION ? p : undefined;
  });
  const [screen, setScreenState] = useState<Screen>(screenFromHash);
  const [day, setDay] = useState(0);
  const [stopIdx, setStopIdx] = useState(0);
  const [sheet, setSheet] = useState(false);
  const [gen, setGen] = useState<GenState>({ step: 0, target: "" });
  const [user, setUser] = useState<AppUser | null>(null);
  const [savedPlans, setSavedPlans] = useState<Plan[]>([]);
  const [savedIds, setSavedIds] = useState<string[]>(() => load("dp.savedIds", []));
  const [toast, setToast] = useState<string>();
  const afterSignIn = useRef<(() => void) | undefined>(undefined);

  useEffect(() => { applyTheme(theme); }, [theme]);
  useEffect(() => { persist("dp.input", input); }, [input]);
  useEffect(() => { persist("dp.plan", plan); }, [plan]);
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
    const onPop = () => setScreenState(screenFromHash());
    window.addEventListener("popstate", onPop);
    window.addEventListener("hashchange", onPop);
    return () => {
      window.removeEventListener("popstate", onPop);
      window.removeEventListener("hashchange", onPop);
    };
  }, []);
  useEffect(() => {
    if (!plan && (screen === "plan" || screen === "checkin" || screen === "nearby")) go("setup");
    if (screen === "generating" && !gen.target) go(plan ? "plan" : "setup");
  }, [plan, screen, gen.target, go]);

  useEffect(() => watchUser((u) => {
    setUser(u);
    if (u) listPlans(u.uid).then(setSavedPlans).catch(() => setSavedPlans([]));
    else setSavedPlans([]);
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
      setSavedPlans((list) => [p, ...list.filter((x) => x.id !== p.id)]);
      setToast("Plan saved to your account.");
    } catch (e) {
      setToast(`Couldn't save: ${(e as Error).message}`);
    }
  }, []);

  /** Sign-in is required before a plan is saved. */
  const savePlan = useCallback(() => {
    if (!plan) return;
    if (user) return void doSave(user, plan);
    afterSignIn.current = () => go("plan");
    go("signin");
  }, [plan, user, doSave, go]);

  const onSignedIn = useCallback((u: AppUser) => {
    setUser(u);
    const cont = afterSignIn.current;
    afterSignIn.current = undefined;
    if (plan && cont) {
      void doSave(u, plan);
      cont();
    } else go("setup");
  }, [plan, doSave, go]);

  const openSaved = useCallback((p: Plan) => {
    setPlanState(p);
    setInputState(p.input);
    setDay(0);
    setStopIdx(0);
    go("plan");
  }, [go]);

  const signOut = useCallback(async () => {
    if (authConfigured) await fbSignOut();
    setUser(null);
    setToast("Signed out.");
  }, []);

  return {
    theme, cycleTheme, input, setInput, plan, updatePlan, screen, go, day, setDay, stopIdx, setStopIdx,
    sheet, setSheet, gen, startPlan, changeMoods, edit, toggleStamp, checkIn, toggleNearby,
    user, savedPlans, savedIds, savePlan, onSignedIn, openSaved, signOut, toast, setToast,
    retry: () => run(input),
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
