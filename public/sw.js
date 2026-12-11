/* day.stamp offline helper. Pages: network first, saved copy when offline.
   App files and photos: saved copy first, refreshed in the background.
   /api answers are never stored here: the server has its own cache. */
const CACHE = "daystamp-v2";
const CORE = ["./", "index.html", "manifest.webmanifest", "icon.svg", "icon-small.svg", "icon-192.png", "icon-512.png"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(CORE)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== location.origin || url.pathname.includes("/api/")) return;

  if (req.mode === "navigate") {
    // The newest page when the network answers quickly; on a slow network the saved page opens at once
    // (after 1.5 s at most) and the new one is saved in the background for the next open.
    const fresh = fetch(req).then((res) => {
      if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put("./", copy)); }
      return res;
    });
    const saved = () => caches.match("./").then((r) => r || caches.match("index.html"));
    e.respondWith(
      saved().then((hit) => {
        if (!hit) return fresh;
        const wait = new Promise((done) => setTimeout(() => done(hit), 1500));
        return Promise.race([fresh.catch(() => hit), wait]);
      }),
    );
    e.waitUntil(fresh.then(() => undefined, () => undefined));
    return;
  }

  e.respondWith(
    caches.match(req).then((hit) => {
      const fresh = fetch(req).then((res) => {
        if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
        return res;
      }).catch(() => hit);
      return hit || fresh;
    }),
  );
});
