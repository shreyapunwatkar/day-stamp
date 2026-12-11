// Small places: every named sight nearby (OpenStreetMap's full data), a wider search when there are few,
// photos from Wikidata and by name, nothing across a border, and no junk names.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import type { AddressInfo } from "node:net";
import type { Server } from "node:http";

// The server reads its request gaps when first loaded, so set them before anything imports it.
process.env.NOMINATIM_GAP_MS = "1";
process.env.WIKI_GAP_MS = "1";
process.env.OVERPASS_GAP_MS = "1";
process.env.FREE_TIMEOUT_MS = "300";
process.env.OVERPASS_COOLDOWN_MS = "0";
const { inOtherCountry, kindFromTags, tidyName } = await import("../../server/free.mjs");

const cacheDir = mkdtempSync(path.join(tmpdir(), "dp-small-"));
const realFetch = globalThis.fetch;
let server: Server;
let base = "";
let overpassDown = false;
let wikiHangs = false;

const info = (who: string) => [{ mime: "image/jpeg", extmetadata: { Artist: { value: who }, LicenseShortName: { value: "CC BY-SA 4.0" } } }];
// A hill village 30 km of whose sights are only on OpenStreetMap.
const ELEMENTS = [
  { type: "node", id: 1, lat: 30.52, lon: 79.13, tags: { name: "Deoria Tal", natural: "water", wikidata: "Q100" } },
  { type: "node", id: 2, lat: 30.49, lon: 79.22, tags: { name: "Tungnath", amenity: "place_of_worship", wikidata: "Q200", image: "File:Tungnath temple.jpg" } },
  { type: "node", id: 3, lat: 30.49, lon: 79.21, tags: { name: "Chandrashila", natural: "peak", ele: "3679" } },
  { type: "way", id: 4, center: { lat: 30.5, lon: 79.2 }, tags: { name: "glass house park", leisure: "park", wikidata: "Q9" } },
  { type: "node", id: 5, lat: 30.5, lon: 79.2, tags: { name: "Stream", tourism: "attraction" } },
  { type: "node", id: 6, lat: 30.51, lon: 79.19, tags: { name: "Kanchula Waterfall", waterway: "waterfall" } },
];

function answer(url: URL, init?: RequestInit): Response {
  const p = url.searchParams;
  if (url.pathname.endsWith("/api/interpreter")) {
    if (overpassDown) return new Response("busy", { status: 504 });
    const q = new URLSearchParams(String(init?.body ?? "")).get("data") ?? "";
    if (q.includes("amenity~")) return Response.json({ elements: [{ type: "node", id: 70, lat: 30.49, lon: 79.21, tags: { name: "Chandrashila Cafe", amenity: "cafe" } }] });
    return Response.json({ elements: ELEMENTS });
  }
  if (url.hostname === "nominatim.openstreetmap.org") {
    const q = (p.get("q") ?? "").toLowerCase();
    if (q === "chopta") {
      return Response.json([{ osm_type: "node", osm_id: 9, name: "Chopta", category: "place", type: "hamlet", lat: "30.49", lon: "79.21",
        address: { hamlet: "Chopta", city: "Rudraprayag", country_code: "in" }, display_name: "Chopta, Rudraprayag, India" }]);
    }
    if (q === "temple") {
      return Response.json([{ osm_type: "node", osm_id: 82, name: "Kalimath Temple", category: "amenity", type: "place_of_worship", lat: "30.55", lon: "79.08", address: { country_code: "in" } }]);
    }
    if (q === "waterfall") {
      return Response.json([
        { osm_type: "node", osm_id: 80, name: "Border Falls", category: "natural", type: "waterfall", lat: "30.6", lon: "79.3", address: { country_code: "np" } },
        { osm_type: "node", osm_id: 81, name: "Ukhimath Falls", category: "waterfall", type: "yes", lat: "30.5", lon: "79.1", address: { country_code: "in" }, extratags: { waterway: "waterfall" } },
      ]);
    }
    return Response.json([]);
  }
  if (url.hostname === "www.wikidata.org") {
    return Response.json({ entities: { Q100: { claims: { P18: [{ mainsnak: { datavalue: { value: "Deoria Tal lake.jpg" } } }] } }, Q200: { claims: {} } } });
  }
  if (url.hostname === "en.wikipedia.org") {
    if (wikiHangs) throw new Error("hang"); // answered by the caller below, which waits until the request gives up
    if (p.get("generator") === "geosearch") {
      return Response.json({ query: { pages: [
        { pageid: 1, title: "Kedarnath Wildlife Sanctuary", description: "Wildlife sanctuary in Uttarakhand, India", coordinates: [{ lat: 30.5, lon: 79.25, country: "IN" }], pageimage: "Kedarnath_WLS.jpg" },
        { pageid: 2, title: "Far Side Monastery", description: "Monastery", coordinates: [{ lat: 30.6, lon: 79.3, country: "NP" }] },
      ] } });
    }
    return Response.json({ query: { pages: [] } });
  }
  if (url.hostname === "commons.wikimedia.org") {
    if (p.get("generator") === "geosearch") return Response.json({ query: { pages: [] } });
    if (p.get("generator") === "search") {
      return Response.json({ query: { pages: [
        { title: "File:Some other lake.jpg", index: 1, imageinfo: info("X"), coordinates: [{ lat: 30.52, lon: 79.13 }] },
        { title: "File:Chandrashila summit at dawn.jpg", index: 2, imageinfo: info("Y"), coordinates: [{ lat: 30.49, lon: 79.21 }] },
      ] } });
    }
    const titles = (p.get("titles") ?? "").split("|").map((t) => t.replace(/^File:/, ""));
    return Response.json({ query: { pages: titles.map((f) => ({ title: `File:${f}`, imageinfo: info("Z") })) } });
  }
  return new Response("not stubbed", { status: 500 });
}

beforeAll(async () => {
  delete process.env.GOOGLE_MAPS_API_KEY;
  delete process.env.MAPS_PROVIDER;
  process.env.CACHE_DIR = cacheDir;
  process.env.RATE_LIMIT_PER_MIN = "1000";
  process.env.NOMINATIM_GAP_MS = "1";
  process.env.WIKI_GAP_MS = "1";
  process.env.OVERPASS_GAP_MS = "1";
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    if (url.startsWith(base) && base) return realFetch(input, init);
    try {
      return answer(new URL(url), init);
    } catch {
      // A service that never answers: only the request's own time limit ends the wait.
      return new Promise<Response>((_, no) => init?.signal?.addEventListener("abort", () => no(init.signal!.reason)));
    }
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

const get = async (u: string) => {
  const r = await realFetch(`${base}${u}`);
  return { status: r.status, body: await r.json() };
};

describe("names and borders", () => {
  it("keeps real names, tidies shouting and other scripts, drops junk", () => {
    expect(tidyName("DEENDAYAL PARK")).toBe("Deendayal Park");
    expect(tidyName("Ratkot Tibba रतकोट तिब्बा")).toBe("Ratkot Tibba");
    expect(tidyName("St. Mary's Church")).toBe("St. Mary's Church");
    for (const junk of ["glass house park", "I Love Lakhimpur", "Beautiful viewpoint over the valley!", "Stream", "岗堆日", "Peak 2"]) {
      expect(tidyName(junk)).toBeUndefined();
    }
  });

  it("spots an article about a place in another country", () => {
    expect(inOtherCountry("Bichnakandi: Tourist spot in Sylhet, Bangladesh", "in")).toBe(true);
    expect(inOtherCountry("Munnar: Hill station in Kerala, India", "in")).toBe(false);
  });

  it("knows a place to visit from its map tags", () => {
    expect(kindFromTags({ waterway: "waterfall" })).toMatchObject({ type: "view", moods: ["hills", "sights"] });
    expect(kindFromTags({ natural: "peak" })).toMatchObject({ type: "view" });
    expect(kindFromTags({ historic: "fort" })).toMatchObject({ type: "sight", moods: ["heritage", "sights"] });
    expect(kindFromTags({ natural: "beach" })).toMatchObject({ moods: ["beach"] });
    expect(kindFromTags({ shop: "supermarket" })).toBeUndefined();
  });
});

describe("a small hill village", () => {
  it("gets its lakes, temples, peaks and waterfalls, with photos, and nothing across the border", { timeout: 20000 }, async () => {
    const { status, body } = await get("/api/candidates?place=Chopta&moods=");
    expect(status).toBe(200);
    expect(body.label).toBe("Chopta");
    const names = body.candidates.map((c: { name: string }) => c.name);
    expect(names).toEqual(expect.arrayContaining(["Deoria Tal", "Tungnath", "Chandrashila", "Kanchula Waterfall", "Kedarnath Wildlife Sanctuary", "Ukhimath Falls", "Chandrashila Cafe"]));
    for (const junk of ["glass house park", "Stream", "Far Side Monastery", "Border Falls"]) expect(names).not.toContain(junk);
    const by = (n: string) => body.candidates.find((c: { name: string }) => c.name === n);
    // Photos: Wikidata's main photo, the one the map names, the Wikipedia article's.
    expect(by("Deoria Tal").photo.name).toBe("commons:Deoria_Tal_lake.jpg");
    expect(by("Tungnath").photo.name).toBe("commons:Tungnath_temple.jpg");
    expect(by("Kedarnath Wildlife Sanctuary").photo.name).toBe("commons:Kedarnath_WLS.jpg");
    expect(by("Chandrashila").facts).toEqual(expect.arrayContaining([expect.objectContaining({ label: "Height", value: "3679 m" })]));
  });

  it("a stop with no photo nearby gets one found by its name, taken near it", async () => {
    const r = await get("/api/placephoto?lat=30.49&lng=79.21&name=Chandrashila&type=view&place=Chopta");
    expect(r.status).toBe(200);
    expect(r.body.name).toBe("commons:Chandrashila_summit_at_dawn.jpg");
  });

  it("still plans when OpenStreetMap's full data is down, from the search by type", { timeout: 20000 }, async () => {
    overpassDown = true;
    const { status, body } = await get("/api/candidates?place=chopta&moods=hills");
    overpassDown = false;
    expect(status).toBe(200);
    const names = body.candidates.map((c: { name: string }) => c.name);
    expect(names).toEqual(expect.arrayContaining(["Ukhimath Falls", "Kalimath Temple"]));
    expect(names).not.toContain("Border Falls");
  });

  // Last: a hanging service is then skipped for half a minute.
  it("never gets stuck when a map service doesn't answer", { timeout: 20000 }, async () => {
    wikiHangs = true;
    const t0 = Date.now();
    const { status, body } = await get("/api/candidates?place=chopta&moods=heritage");
    wikiHangs = false;
    expect(status).toBe(200);
    expect(body.partial).toBe(true);
    expect(body.candidates.length).toBeGreaterThan(3);
    expect(Date.now() - t0).toBeLessThan(10000);
  });
});
