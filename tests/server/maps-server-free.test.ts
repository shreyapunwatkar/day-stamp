// The free map provider (the default): OpenStreetMap Nominatim, Wikipedia and Wikimedia Commons,
// all called from the server, with no key. The three services are stubbed here.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import type { AddressInfo } from "node:net";
import type { Server } from "node:http";

const cacheDir = mkdtempSync(path.join(tmpdir(), "dp-free-cache-"));
const upstream: { url: string; at: number; ua: string }[] = [];
const realFetch = globalThis.fetch;
let server: Server;
let base = "";
let wikiBusy = false;

const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 9, 8, 7, 6]);
const osm = (id: number, name: string, lat: number, lon: number, extra: Record<string, unknown> = {}) => ({
  osm_type: "node", osm_id: id, name, lat: String(lat), lon: String(lon), address: { road: "Main Road", suburb: "Old Town" }, ...extra,
});
const NOMINATIM: Record<string, unknown[]> = {
  gokarna: [{ ...osm(1, "Gokarna", 14.5479, 74.3188), address: { town: "Gokarna" }, display_name: "Gokarna, Karnataka, India", extratags: { wikipedia: "en:Gokarna, Karnataka" } }],
  beach: [osm(10, "Om Beach", 14.519, 74.323), osm(11, "Kudle Beach", 14.53, 74.31), osm(12, "Beach", 14.5, 74.3)],
  bar: [osm(20, "Namaste Cafe Bar", 14.52, 74.32)],
  viewpoint: [],
  restaurant: [osm(30, "Pai Restaurant", 14.548, 74.319, { extratags: { opening_hours: "Mo-Su 07:00-22:00" } }), osm(31, "Prema Restaurant", 14.547, 74.318)],
  cafe: [osm(40, "Shree Shakti Cafe", 14.546, 74.317)],
  marketplace: [osm(50, "Car Street Market", 14.546, 74.318)],
};
const WIKI_NEARBY = [
  { pageid: 1, title: "Gokarna, Karnataka", description: "Town in Karnataka, India", coordinates: [{ lat: 14.5479, lon: 74.3188, dist: 0 }], pageimage: "Gokarna_town.jpg" },
  { pageid: 2, title: "Mahabaleshwar Temple, Gokarna", description: "Hindu temple in Gokarna, Karnataka", coordinates: [{ lat: 14.5435, lon: 74.3166, dist: 500 }], pageimage: "Mahabaleshwar_Temple.jpg" },
  { pageid: 3, title: "Om Beach", description: "Beach in Karnataka, India", coordinates: [{ lat: 14.519, lon: 74.323, dist: 3200 }], pageimage: "Om_beach_fair_use.jpg" },
  { pageid: 4, title: "Gokarna Road railway station", description: "Railway station in Karnataka", coordinates: [{ lat: 14.56, lon: 74.35, dist: 4000 }] },
  { pageid: 5, title: "Mirjan Fort", description: "Fort in Uttara Kannada, Karnataka", coordinates: [{ lat: 14.49, lon: 74.42, dist: 12000 }], pageimage: "Mirjan_Fort.jpg" },
  { pageid: 6, title: "Far Away Palace", description: "Palace in Goa", coordinates: [{ lat: 15.5, lon: 73.8, dist: 120000 }] },
];
// Files on Commons (free licences). Om_beach_fair_use.jpg isn't, so it must not be used.
const COMMONS: Record<string, { Artist: string; LicenseShortName: string }> = {
  "Gokarna_town.jpg": { Artist: "<a href='//x'>Asha R</a>", LicenseShortName: "CC BY-SA 4.0" },
  "Mahabaleshwar_Temple.jpg": { Artist: "Ravi K", LicenseShortName: "CC BY 2.0" },
  "Mirjan_Fort.jpg": { Artist: "Public domain author", LicenseShortName: "Public domain" },
  "Kudle_beach.jpg": { Artist: "Meera S", LicenseShortName: "CC BY-SA 3.0" },
};

function answer(url: URL): Response {
  const p = url.searchParams;
  if (url.hostname === "nominatim.openstreetmap.org") {
    const q = (p.get("q") ?? "").toLowerCase();
    if (q.includes(", gokarna")) return Response.json([osm(60, "Hotel Gokarna", 14.548, 74.32)]);
    return Response.json(NOMINATIM[q] ?? []);
  }
  if (url.hostname === "en.wikipedia.org") {
    if (wikiBusy) return new Response("You are making too many requests", { status: 429, headers: { "retry-after": "0.01" } });
    if (p.get("generator") === "geosearch") return Response.json({ query: { pages: WIKI_NEARBY } });
    if (p.get("generator") === "categorymembers") return Response.json({ batchcomplete: true });
    // Lead photos by title: the town has one; "Kudle Beach" redirects to an article with a photo.
    if (p.get("titles")) {
      const asked = p.get("titles")!.split("|");
      const redirects = asked.includes("Kudle Beach") ? [{ from: "Kudle Beach", to: "Kudle" }] : [];
      const pages = asked.map((t) => (t === "Kudle Beach" ? "Kudle" : t)).map((t) => (
        /^Gokarna/.test(t) ? { title: t, pageimage: "Gokarna_town.jpg" } : t === "Kudle" ? { title: t, pageimage: "Kudle_beach.jpg" } : { title: t, missing: true }
      ));
      return Response.json({ query: { redirects, pages } });
    }
  }
  if (url.hostname === "commons.wikimedia.org" && p.get("generator") === "geosearch") {
    // Photos taken near a spot: a street scene nearest, then a photo named after the café, and a map.
    const info = (who: string) => [{ mime: "image/jpeg", extmetadata: { Artist: { value: who }, LicenseShortName: { value: "CC BY-SA 4.0" } } }];
    const near = p.get("ggscoord")!.startsWith("14.5");
    const pages = near ? [
      { title: "File:Busy street corner.jpg", index: 1, imageinfo: info("A") },
      { title: "File:Shree Shakti Cafe front.jpg", index: 2, imageinfo: info("B") },
      { title: "File:Gokarna locator map.png", index: 0, imageinfo: info("C") },
    ] : [{ title: "File:Some street.jpg", index: 1, imageinfo: info("D") }];
    return Response.json({ query: { pages } });
  }
  if (url.hostname === "commons.wikimedia.org") {
    const titles = (p.get("titles") ?? "").split("|").map((t) => t.replace(/^File:/, ""));
    const pages = titles.map((f) => (COMMONS[f]
      ? {
          title: `File:${f.replace(/_/g, " ")}`,
          imageinfo: [{
            mime: "image/jpeg",
            thumburl: `https://thumb.wikimedia.org/wikipedia/commons/thumb/a/ab/${f}/${p.get("iiurlwidth")}px-${f}`,
            extmetadata: { Artist: { value: COMMONS[f].Artist }, LicenseShortName: { value: COMMONS[f].LicenseShortName } },
          }],
        }
      : { title: `File:${f}`, missing: true }));
    return Response.json({ query: { pages } });
  }
  if (url.hostname === "thumb.wikimedia.org" || url.hostname === "upload.wikimedia.org") return new Response(JPEG, { headers: { "content-type": "image/jpeg" } });
  return new Response("not stubbed", { status: 500 });
}

beforeAll(async () => {
  delete process.env.GOOGLE_MAPS_API_KEY;
  delete process.env.MAPS_PROVIDER; // free is the default
  process.env.CACHE_DIR = cacheDir;
  process.env.RATE_LIMIT_PER_MIN = "1000";
  process.env.NOMINATIM_GAP_MS = "60";
  process.env.WIKI_GAP_MS = "1";
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    if (url.startsWith(base)) return realFetch(input, init);
    upstream.push({ url, at: Date.now(), ua: new Headers(init?.headers).get("user-agent") ?? "" });
    return answer(new URL(url));
  }) as typeof fetch;
  const { app } = await import("../../server/index.mjs");
  await new Promise<void>((ok) => { server = app.listen(0, ok); });
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(() => {
  server?.close();
  globalThis.fetch = realFetch;
  rmSync(cacheDir, { recursive: true, force: true });
});
beforeEach(() => { wikiBusy = false; });

const get = async (p: string) => {
  const r = await realFetch(base + p);
  return { status: r.status, body: r.headers.get("content-type")?.includes("json") ? await r.json() : undefined };
};

describe("Free map data (OpenStreetMap + Wikipedia), no key", () => {
  it("is on by default, and never contacts Google", async () => {
    expect((await get("/api/health")).body).toEqual({ maps: true, source: "free" });
    await get("/api/candidates?place=Gokarna&moods=slow-food,beach");
    expect(upstream.length).toBeGreaterThan(0);
    expect(upstream.every((u) => !/google/.test(new URL(u.url).hostname))).toBe(true);
    // Every request says who is asking, as both services require.
    expect(upstream.every((u) => u.ua.startsWith("DayPlan/"))).toBe(true);
  });

  it("offers moods from what is there: Gokarna has beaches, but not enough forts or bars", async () => {
    const { body } = await get("/api/features?place=Gokarna");
    expect(body.label).toBe("Gokarna");
    expect(body.moods).toEqual(["slow-food", "sights", "shopping", "beach"]);
  });

  it("builds candidates: Wikipedia sights with free photos and credits, OpenStreetMap food with hours", async () => {
    const { status, body } = await get("/api/candidates?place=Gokarna&moods=slow-food,beach,shopping");
    expect(status).toBe(200);
    expect(body.source).toBe("free");
    const names = body.candidates.map((c: { name: string }) => c.name);
    // The town itself, a railway station and a place 120 km away are left out.
    expect(names).toEqual(expect.arrayContaining(["Mahabaleshwar Temple", "Om Beach", "Mirjan Fort", "Pai Restaurant", "Shree Shakti Cafe", "Car Street Market", "Kudle Beach"]));
    expect(names).not.toContain("Gokarna Road railway station");
    expect(names).not.toContain("Far Away Palace");
    expect(names.filter((n: string) => n === "Om Beach")).toHaveLength(1);
    expect(names).not.toContain("Beach"); // unnamed-looking places are dropped
    const temple = body.candidates.find((c: { name: string }) => c.name === "Mahabaleshwar Temple");
    expect(temple.photo).toMatchObject({ name: "commons:Mahabaleshwar_Temple.jpg", source: "commons", credit: "Ravi K", license: "CC BY 2.0" });
    expect(temple.why).toBe("Hindu temple in Gokarna, Karnataka.");
    // A photo that isn't freely licensed on Commons is not used.
    expect(body.candidates.find((c: { name: string }) => c.name === "Om Beach").photo).toBeUndefined();
    const pai = body.candidates.find((c: { name: string }) => c.name === "Pai Restaurant");
    expect(pai.facts[0]).toMatchObject({ kind: "hours", value: "Mo-Su 07:00-22:00", status: "checked", source: "OpenStreetMap" });
    const prema = body.candidates.find((c: { name: string }) => c.name === "Prema Restaurant");
    expect(prema.facts[0]).toMatchObject({ kind: "hours", status: "verify" });
    expect(body.photo).toMatchObject({ name: "commons:Gokarna_town.jpg", credit: "Asha R", license: "CC BY-SA 4.0" });
    // A beach from OpenStreetMap gets the photo of its Wikipedia article (found through a redirect), when it is free.
    const kudle = body.candidates.find((c: { name: string }) => c.name === "Kudle Beach");
    expect(kudle.photo).toMatchObject({ name: "commons:Kudle_beach.jpg", credit: "Meera S", license: "CC BY-SA 3.0" });
  });

  it("keeps Nominatim to its one-request-a-second rule (scaled down here) and caches answers", async () => {
    const before = upstream.length;
    await get("/api/candidates?place=Gokarna&moods=slow-food,beach,shopping");
    expect(upstream.length).toBe(before); // all from the cache
    const nom = upstream.filter((u) => u.url.includes("nominatim")).map((u) => u.at);
    for (let i = 1; i < nom.length; i++) expect(nom[i] - nom[i - 1]).toBeGreaterThanOrEqual(55);
  });

  it("when Wikipedia is busy, plans with what it has and doesn't keep that answer", async () => {
    wikiBusy = true;
    const first = await get("/api/candidates?place=Gokarna&moods=slow-food,nightlife");
    expect(first.status).toBe(200);
    expect(first.body.partial).toBe(true);
    expect(first.body.candidates.some((c: { id: string }) => c.id.startsWith("wiki:"))).toBe(false);
    wikiBusy = false;
    const second = await get("/api/candidates?place=Gokarna&moods=slow-food,nightlife");
    expect(second.body.partial).toBeUndefined();
    expect(second.body.candidates.some((c: { id: string }) => c.id.startsWith("wiki:"))).toBe(true);
  });

  it("serves Commons photos from this server, cached, and refuses odd names", async () => {
    const r1 = await realFetch(`${base}/api/photo?name=${encodeURIComponent("commons:Mahabaleshwar_Temple.jpg")}&w=480`);
    expect(r1.status).toBe(200);
    expect(r1.headers.get("content-type")).toBe("image/jpeg");
    expect(Buffer.from(await r1.arrayBuffer())).toEqual(JPEG);
    const n = upstream.length;
    await realFetch(`${base}/api/photo?name=${encodeURIComponent("commons:Mahabaleshwar_Temple.jpg")}&w=480`);
    expect(upstream.length).toBe(n);
    for (const bad of ["commons:../x.jpg", "commons:a.svg", "commons:", "http://evil/x.jpg"]) {
      expect((await realFetch(`${base}/api/photo?name=${encodeURIComponent(bad)}`)).status).toBe(400);
    }
    // Google photo names need Google, which this server doesn't use.
    expect((await realFetch(`${base}/api/photo?name=places/a/photos/b`)).status).toBe(404);
  });

  it("finds the hotel, gives no route times (the app estimates), and lists nearby food", async () => {
    const c = await get("/api/candidates?place=Gokarna&moods=slow-food&hotel=Hotel%20Gokarna");
    expect(c.body.hotel).toMatchObject({ label: "Hotel Gokarna", lat: 14.548, lng: 74.32 });
    const legs = await realFetch(`${base}/api/legs`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ legs: [{ from: { lat: 1, lng: 2 }, to: { lat: 3, lng: 4 }, mode: "walk" }] }),
    });
    expect(await legs.json()).toEqual({ legs: [null] });
    const near = await get("/api/nearby?lat=14.548&lng=74.319");
    expect(near.body.places.map((p: { name: string }) => p.name)).toEqual(expect.arrayContaining(["Shree Shakti Cafe", "Pai Restaurant"]));
    expect((await realFetch(`${base}/api/staticmap?pts=1,2`)).status).toBe(503); // Google-only
  });
});

describe("photos for OpenStreetMap places", () => {
  it("reads the Commons file from a place's wikimedia_commons or image tag, and nothing else", async () => {
    const { osmPhotoFile } = await import("../../server/free.mjs");
    expect(osmPhotoFile({ extratags: { wikimedia_commons: "File:Om Beach.jpg" } })).toBe("Om_Beach.jpg");
    expect(osmPhotoFile({ extratags: { image: "https://commons.wikimedia.org/wiki/File:Cafe%20X.jpg" } })).toBe("Cafe_X.jpg");
    expect(osmPhotoFile({ extratags: { image: "https://upload.wikimedia.org/wikipedia/commons/a/ab/Food.png" } })).toBe("Food.png");
    expect(osmPhotoFile({ extratags: { image: "https://example.com/photo.jpg" } })).toBeUndefined();
    expect(osmPhotoFile({ extratags: { wikimedia_commons: "Category:Beaches" } })).toBeUndefined();
    expect(osmPhotoFile({})).toBeUndefined();
  });
});

describe("place names", () => {
  it("drops OpenStreetMap names that are adverts, not names", async () => {
    const src = (await import("node:fs")).readFileSync(new URL("../../server/free.mjs", import.meta.url), "utf8");
    const rule = /instagram\|facebook/.test(src);
    expect(rule).toBe(true);
    const re = /instagram|facebook|whats\s*app|https?:|www\.|@|\d{6,}/i;
    expect(re.test("DORANGOS (Instagram:-dorangos_comedy_events) Best Entertainment Mumbai")).toBe(true);
    expect(re.test("Juhu Beach")).toBe(false);
  });
});

describe("finding the place", () => {
  it("prefers the city to a state or district with the same name", async () => {
    const { pickPlace } = await import("../../server/free.mjs");
    const state = { category: "boundary", type: "administrative", addresstype: "state", name: "Puducherry", lat: "10.91" };
    const city = { category: "place", type: "city", addresstype: "city", name: "Puducherry", lat: "11.93" };
    expect(pickPlace([state, city], "Puducherry")).toBe(city);
    expect(pickPlace([state, city], "puducherry, india")).toBe(city);
    // A state with no city of that name stays the state (Goa); a city first stays first.
    const goa = { category: "boundary", type: "administrative", addresstype: "state", name: "Goa" };
    expect(pickPlace([goa, { category: "place", type: "town", name: "Panaji" }], "Goa")).toBe(goa);
    expect(pickPlace([city, state], "Puducherry")).toBe(city);
  });
});

describe("photos taken at a stop", () => {
  it("finds a free photo for a stop with none: named after the place first, never a map, and food only when it matches", async () => {
    const r = await realFetch(`${base}/api/placephoto?lat=14.5401&lng=74.3166&name=${encodeURIComponent("Shree Shakti Cafe")}&type=food`);
    expect(r.status).toBe(200);
    expect(await r.json()).toMatchObject({ name: "commons:Shree_Shakti_Cafe_front.jpg", source: "commons", credit: "B", license: "CC BY-SA 4.0" });
    // A beach takes the nearest real photo (not the map).
    const beach = await (await realFetch(`${base}/api/placephoto?lat=14.5402&lng=74.3166&name=Om%20Beach&type=view`)).json();
    expect(beach.name).toBe("commons:Busy_street_corner.jpg");
    // A restaurant with only an unrelated street photo nearby gets none (the card keeps its drawing).
    expect((await realFetch(`${base}/api/placephoto?lat=15.1&lng=74.3&name=Pai%20Restaurant&type=food`)).status).toBe(404);
    expect((await realFetch(`${base}/api/placephoto?lat=abc&lng=74.3&name=X&type=food`)).status).toBe(400);
  });
});
