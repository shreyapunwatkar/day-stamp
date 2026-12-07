import { describe, expect, it } from "vitest";
import { genericScene, landmarkScene, sceneFor } from "../src/lib/scene";
import { GOA, JAIPUR } from "../src/data/sample";
import type { Candidate } from "../src/lib/types";

const c = (name: string, tags: string[] = [], extra: Partial<Candidate> = {}): Candidate => ({
  id: name, name, type: "sight", moods: [], area: "", lat: 0, lng: 0, minutes: 60, shortMinutes: 30,
  shortTip: "x", indoor: false, slot: "any", why: "x", facts: [], origin: "google", tags, ...extra,
});
const cityPool = [c("Museum", ["museum"]), c("Fort", ["tourist_attraction"]), c("Market", ["market"]), c("Cafe", ["cafe"]), c("Temple", ["hindu_temple"]), c("Gallery", ["art_gallery"])];

describe("postcard scenes", () => {
  it("draws landmarks only for Goa and Jaipur", () => {
    expect(sceneFor({ placeLabel: "Goa", pool: GOA })).toBe("goa");
    expect(sceneFor({ placeLabel: "Jaipur", pool: JAIPUR })).toBe("jaipur");
    expect(sceneFor({ placeLabel: " jaipur ", pool: [] })).toBe("jaipur");
    for (const label of ["Jaipur Road", "Goa Velha", "Panaji", "Kochi", "Mumbai", "Manali", ""]) {
      expect(["coast", "city", "hills"]).toContain(sceneFor({ placeLabel: label, pool: GOA }));
      expect(landmarkScene(label)).toBeUndefined();
    }
  });
  it("picks coast from beach types", () => {
    expect(genericScene([...cityPool, c("Cherai Beach", ["beach"]), c("Fort Kochi Beach", ["beach"])])).toBe("coast");
  });
  it("picks hills from park and peak types or names", () => {
    expect(genericScene([...cityPool, c("Solang Valley", ["tourist_attraction"]), c("Rohtang Pass", []), c("Hadimba trek", ["hiking_area"])])).toBe("hills");
  });
  it("stays city when a big city has one stray beach or viewpoint", () => {
    const big = [...cityPool, ...cityPool.map((x) => ({ ...x, id: x.id + "2" })), c("Juhu Beach", ["beach"]), c("Sunset Point", [])];
    expect(genericScene(big)).toBe("city");
  });
  it("defaults to city with no signal", () => {
    expect(genericScene(cityPool)).toBe("city");
    expect(genericScene([])).toBe("city");
  });
});
