/* day.stamp offline helper. Pages: always network first, saved copy only when offline.
   App files and photos: saved copy first, refreshed in the background.
   /api answers are never stored here: the server has its own cache. */
const CACHE = "daystamp-v3";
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
    // Always the newest page from the network (skipping the browser's own cache), so an installed app
    // never gets stuck on an old version. The saved page is used only when offline, or after 6 s.
    const fresh = fetch(req, { cache: "no-store" }).then((res) => {
      if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put("./", copy)); }
      return res;
    });
    const saved = () => caches.match("./").then((r) => r || caches.match("index.html"));
    e.respondWith(
      new Promise((done) => {
        const timer = setTimeout(() => saved().then((hit) => hit && done(hit)), 6000);
        fresh.then((res) => { clearTimeout(timer); done(res); },
          () => { clearTimeout(timer); saved().then((hit) => done(hit || Response.error())); });
      }),
    );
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
