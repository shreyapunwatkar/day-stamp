import { useEffect, useState } from "react";

/** The browser's install offer (Chrome, Edge, Samsung Internet on Android and desktop). */
type InstallPrompt = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: "accepted" | "dismissed" }> };

let offer: InstallPrompt | null = null;
/** True when this browser says day.stamp is already on the phone (Chrome on Android). */
let onPhone = false;
const listeners = new Set<() => void>();
const tell = () => listeners.forEach((l) => l());

/** True when the app was opened from its home-screen icon. */
export const isInstalled = () =>
  typeof window !== "undefined" &&
  (window.matchMedia?.("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true);

/** Chrome itself (not Samsung Internet, Edge, Opera or UC, which also say "Chrome" in their name). */
export const isChrome = () =>
  typeof navigator !== "undefined" && /Chrome\//.test(navigator.userAgent) && !/EdgA?|SamsungBrowser|OPR|UCBrowser|YaBrowser/.test(navigator.userAgent);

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
  window.addEventListener("appinstalled", () => { offer = null; onPhone = true; tell(); });
  // Ask the browser whether the app is already installed, so we don't show install steps that can't work.
  const nav = navigator as Navigator & { getInstalledRelatedApps?: () => Promise<unknown[]> };
  nav.getInstalledRelatedApps?.().then((apps) => { if (apps.length) { onPhone = true; tell(); } }).catch(() => {});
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

function waitForOffer(ms: number) {
  return new Promise<void>((done) => {
    const l = () => { if (offer) finish(); };
    const t = setTimeout(() => finish(), ms);
    function finish() { clearTimeout(t); listeners.delete(l); done(); }
    listeners.add(l);
  });
}

export function useInstall() {
  const [, bump] = useState(0);
  useEffect(() => { const l = () => bump((n) => n + 1); listeners.add(l); return () => { listeners.delete(l); }; }, []);
  return {
    installed: isInstalled(),
    ready: !!offer,
    /** Already installed, but opened in the browser rather than from the icon. */
    onPhone,
    /** Shows the browser's own install box. Returns false when there is no offer (then show the steps). */
    install: async () => {
      // The browser's offer can arrive a moment after the page opens: wait a little for it on the real site.
      if (!offer && canHost() && !onPhone) await waitForOffer(2500);
      if (!offer) return false;
      const o = offer; offer = null; tell();
      await o.prompt();
      await o.userChoice.catch(() => null);
      return true;
    },
  };
}
