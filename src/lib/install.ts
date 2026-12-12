import { useEffect, useState } from "react";

/** The browser's install offer (Chrome, Edge, Samsung Internet on Android and desktop). */
type InstallPrompt = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: "accepted" | "dismissed" }> };

let offer: InstallPrompt | null = null;
const listeners = new Set<() => void>();
const tell = () => listeners.forEach((l) => l());

/** True when the app was opened from its home-screen icon. */
export const isInstalled = () =>
  typeof window !== "undefined" &&
  (window.matchMedia?.("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true);

export const isIOS = () => typeof navigator !== "undefined" && /iphone|ipad|ipod/i.test(navigator.userAgent);

/** True on the real site (it has a manifest); false in the one-file preview. */
export const isLiveSite = () => typeof document !== "undefined" && !!document.querySelector('link[rel="manifest"]');

/** Only the hosted site can install: the one-file preview has no manifest and no offline helper. */
export const canHost = () =>
  typeof document !== "undefined" && !!document.querySelector('link[rel="manifest"]') && "serviceWorker" in navigator && window.isSecureContext;

/** Call once at start. Registers the offline helper and listens for the install offer. */
export function setupInstall() {
  if (typeof window === "undefined") return;
  window.addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); offer = e as InstallPrompt; tell(); });
  window.addEventListener("appinstalled", () => { offer = null; tell(); });
  if (canHost()) {
    window.addEventListener("load", () => {
      // Always check sw.js itself on the network, and look for a new version each time the app comes back.
      navigator.serviceWorker.register("sw.js", { updateViaCache: "none" }).then((reg) => {
        document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") reg.update().catch(() => {}); });
      }).catch(() => {});
    });
    // A new version took over: reload once so the screen shows it (not on the very first install).
    const hadController = !!navigator.serviceWorker.controller;
    let reloaded = false;
    navigator.serviceWorker.addEventListener("controllerchange", () => {
      if (!hadController || reloaded) return;
      reloaded = true;
      window.location.reload();
    });
  }
}

export function useInstall() {
  const [, bump] = useState(0);
  useEffect(() => { const l = () => bump((n) => n + 1); listeners.add(l); return () => { listeners.delete(l); }; }, []);
  return {
    installed: isInstalled(),
    ready: !!offer,
    /** Shows the browser's own install box. Returns false when there is no offer (then show the steps). */
    install: async () => {
      if (!offer) return false;
      const o = offer; offer = null; tell();
      await o.prompt();
      await o.userChoice.catch(() => null);
      return true;
    },
  };
}
