// The Maps server set to Google but with no key: it says so, and never calls Google.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { AddressInfo } from "node:net";
import type { Server } from "node:http";

const realFetch = globalThis.fetch;
const upstream: string[] = [];
let server: Server;
let base = "";

beforeAll(async () => {
  delete process.env.GOOGLE_MAPS_API_KEY;
  process.env.MAPS_PROVIDER = "google";
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    if (url.startsWith(base)) return realFetch(input, init);
    upstream.push(url);
    return Response.json({});
  }) as typeof fetch;
  const { app } = await import("../../server/index.mjs");
  await new Promise<void>((ok) => { server = app.listen(0, ok); });
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(() => { server?.close(); globalThis.fetch = realFetch; });

describe("Maps server set to Google, without a key", () => {
  it("reports Maps off, answers 503 or 404, and never contacts Google", async () => {
    expect(await (await realFetch(`${base}/api/health`)).json()).toEqual({ maps: false });
    expect((await realFetch(`${base}/api/geocode?q=Gokarna`)).status).toBe(503);
    expect((await realFetch(`${base}/api/photo?name=places/a/photos/b`)).status).toBe(404);
    expect((await realFetch(`${base}/api/staticmap?pts=1,2`)).status).toBe(503);
    expect(upstream).toEqual([]);
  });
});
