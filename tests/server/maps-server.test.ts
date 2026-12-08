// The Maps server with a key: every Google request is made here with the key in a header,
// answers are cached, and /api is limited per visitor. Google itself is stubbed.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import type { AddressInfo } from "node:net";
import type { Server } from "node:http";

const KEY = "test-key-not-real-123456";
const cacheDir = mkdtempSync(path.join(tmpdir(), "dp-cache-"));
const upstream: { url: string; headers: Record<string, string> }[] = [];
const realFetch = globalThis.fetch;
let server: Server;
let base = "";

const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4]);

beforeAll(async () => {
  process.env.GOOGLE_MAPS_API_KEY = KEY;
  process.env.MAPS_PROVIDER = "google";
  process.env.RATE_LIMIT_PER_MIN = "5";
  process.env.CACHE_DIR = cacheDir;
  // Stand-in for Google: record each request and answer like the real API would.
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    if (url.startsWith(base)) return realFetch(input, init);
    upstream.push({ url, headers: Object.fromEntries(new Headers(init?.headers).entries()) });
    if (url.includes("/media")) return new Response(JPEG, { headers: { "content-type": "image/jpeg" } });
    if (url.includes("places:searchText")) {
      return Response.json({ places: [{ displayName: { text: "Gokarna" }, formattedAddress: "Gokarna, Karnataka, India", location: { latitude: 14.55, longitude: 74.32 }, addressComponents: [{ longText: "Gokarna", types: ["locality"] }] }] });
    }
    return Response.json({});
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

const get = (p: string, ip: string) => realFetch(base + p, { headers: { "X-Forwarded-For": ip } });

describe("Maps server with a key", () => {
  it("says Maps is connected, without revealing the key", async () => {
    const r = await get("/api/health", "10.0.0.1");
    const body = await r.text();
    expect(JSON.parse(body)).toEqual({ maps: true, source: "google" });
    expect(body).not.toContain(KEY);
  });

  it("sends the key to Google only in the X-Goog-Api-Key header, never in a URL or an answer", async () => {
    const r = await get("/api/geocode?q=Gokarna", "10.0.0.2");
    const body = await r.text();
    expect(r.status).toBe(200);
    expect(JSON.parse(body)).toMatchObject({ label: "Gokarna", lat: 14.55, lng: 74.32 });
    expect(body).not.toContain(KEY);
    const call = upstream.at(-1)!;
    expect(call.url).toBe("https://places.googleapis.com/v1/places:searchText");
    expect(call.headers["x-goog-api-key"]).toBe(KEY);
    expect(upstream.every((u) => !u.url.includes(KEY))).toBe(true);
  });

  it("caches Google's answers: the same question twice reaches Google once", async () => {
    const before = upstream.length;
    for (let i = 0; i < 3; i++) expect((await get("/api/geocode?q=Jaipur", "10.0.0.3")).status).toBe(200);
    expect(upstream.length - before).toBe(1);
  });

  it("serves place photos from this server, cached, with the key in a header", async () => {
    const before = upstream.length;
    const name = "places/abc123/photos/ph456";
    for (let i = 0; i < 2; i++) {
      const r = await get(`/api/photo?name=${encodeURIComponent(name)}&w=480`, "10.0.0.4");
      expect(r.status).toBe(200);
      expect(r.headers.get("content-type")).toBe("image/jpeg");
      expect(r.headers.get("cache-control")).toMatch(/max-age=\d+/);
      expect(Buffer.from(await r.arrayBuffer()).equals(JPEG)).toBe(true);
    }
    expect(upstream.length - before).toBe(1);
    const call = upstream.at(-1)!;
    expect(call.url).toBe(`https://places.googleapis.com/v1/${name}/media?maxWidthPx=480`);
    expect(call.headers["x-goog-api-key"]).toBe(KEY);
  });

  it("refuses photo names that aren't Google photo names", async () => {
    expect((await get(`/api/photo?name=${encodeURIComponent("https://evil.example/x.jpg")}`, "10.0.0.5")).status).toBe(400);
  });

  it("limits each visitor to RATE_LIMIT_PER_MIN requests a minute, and not others", async () => {
    const codes: number[] = [];
    for (let i = 0; i < 6; i++) codes.push((await get("/api/geocode?q=Goa", "10.0.0.9")).status);
    expect(codes.slice(0, 5).every((c) => c === 200)).toBe(true);
    expect(codes[5]).toBe(429);
    const limited = await get("/api/geocode?q=Goa", "10.0.0.9");
    expect(limited.headers.get("retry-after")).toBe("60");
    expect((await get("/api/geocode?q=Goa", "10.0.0.10")).status).toBe(200); // another visitor is fine
    expect((await get("/api/health", "10.0.0.9")).status).toBe(200); // health is never limited
  });
});
