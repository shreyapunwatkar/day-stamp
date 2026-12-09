// @vitest-environment jsdom
// Photos: a photo shipped with the app first, then Google's (with attribution), the illustration only without a photo.
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { PostcardImage, PostcardStamp, StopStamp } from "../src/components/Photo";
import { PLACE_PHOTOS } from "../src/data/photos";
import { photoUrl } from "../src/lib/api";
import { buildPlan } from "../src/lib/planner";
import { findSampleCity } from "../src/data/sample";

afterEach(() => {
  cleanup();
  for (const k of Object.keys(PLACE_PHOTOS)) delete PLACE_PHOTOS[k];
});
const google = { name: "places/abc/photos/xyz", credit: "A. Person", creditUri: "https://maps.google.com/contrib/1" };

describe("postcard", () => {
  it("with no photo, shows the illustration", () => {
    render(<PostcardImage scene="coast" place="Gokarna" />);
    expect(screen.getByText("Illustration")).toBeTruthy();
    expect(document.querySelector("img")).toBeNull();
  });

  it("with a Google photo, shows it from our server with Google's attribution and the author link", () => {
    render(<PostcardImage scene="coast" place="Gokarna" photo={google} />);
    const img = document.querySelector("img")!;
    expect(img.getAttribute("src")).toBe(photoUrl(google.name, 900));
    expect(img.getAttribute("src")!.startsWith("/api/photo?")).toBe(true); // never a Google URL in the page
    expect(screen.getByText(/Photo: Google/)).toBeTruthy();
    expect(screen.getByRole("link", { name: "A. Person" }).getAttribute("href")).toBe(google.creditUri);
    expect(screen.queryByText("Illustration")).toBeNull();
  });

  it("a photo shipped for the place comes first, and its stamp photo goes in the corner", () => {
    PLACE_PHOTOS.gokarna = {
      postcard: { src: "photos/gokarna-postcard.jpg", alt: "Gokarna beach", credit: "Photo: Test" },
      stamp: { src: "photos/gokarna-stamp.jpg", alt: "" },
    };
    render(<><PostcardImage scene="coast" place="Gokarna" photo={google} /><PostcardStamp place="Gokarna" /></>);
    expect(screen.getByRole("img", { name: "Gokarna beach" }).getAttribute("src")).toBe("photos/gokarna-postcard.jpg");
    expect(document.querySelector(".postcard-stamp img")!.getAttribute("src")).toBe("photos/gokarna-stamp.jpg");
    expect(screen.queryByText(/Photo: Google/)).toBeNull();
  });

  it("no stamp photo, no corner stamp", () => {
    render(<PostcardStamp place="Gokarna" />);
    expect(document.querySelector(".stamp")).toBeNull();
  });
});

describe("server photo data", () => {
  it("keeps Google's author attribution, and only https author links", async () => {
    // @ts-expect-error plain JS module
    const { photoInfo } = await import("../server/candidates.mjs");
    expect(photoInfo({ name: "places/a/photos/b", authorAttributions: [{ displayName: "A. Person", uri: "https://maps.google.com/x" }] }))
      .toEqual({ name: "places/a/photos/b", credit: "A. Person", creditUri: "https://maps.google.com/x" });
    expect(photoInfo({ name: "places/a/photos/b", authorAttributions: [{ displayName: "X", uri: "javascript:alert(1)" }] }).creditUri).toBeUndefined();
    expect(photoInfo(undefined)).toBeUndefined();
  });
});

describe("stop stamps", () => {
  it("a stop with a Google photo shows it in the stamp; without one, its letter", () => {
    render(<><StopStamp photo={google} letter="S" /><StopStamp letter="F" /></>);
    expect(document.querySelector(".photo-stamp img")!.getAttribute("src")).toBe(photoUrl(google.name, 160));
    expect(screen.getByText("F")).toBeTruthy();
  });

  it("sample plans use only photos that ship with the app, so the browser asks no server for them", () => {
    for (const place of ["Goa", "Jaipur"]) {
      const c = findSampleCity(place)!;
      const p = buildPlan({ place, days: 2, hours: 8, moods: ["sights"] }, { pool: c.pool, center: { lat: c.center[0], lng: c.center[1] }, placeLabel: place, origin: "sample" });
      expect(p.photo).toBeUndefined();
      const photos = p.days.flatMap((d) => d.stops).map((s) => s.photo).filter(Boolean);
      expect(photos.length).toBeGreaterThan(0);
      for (const ph of photos) {
        expect(ph!.name).toMatch(/^local:photos\/sample\/[a-z-]+\.jpg$/);
        expect(photoUrl(ph!.name)).not.toContain("/api/");
        expect(ph!.credit && ph!.license && ph!.creditUri).toBeTruthy();
      }
    }
  });

  it("a live stop keeps its photo and attribution from Google's data", () => {
    const c = findSampleCity("Goa")!;
    const pool = c.pool.map((x) => ({ ...x, photo: { ...google, name: `places/${x.id}/photos/p1` } }));
    const p = buildPlan({ place: "Goa", days: 1, hours: 8, moods: [] }, { pool, center: { lat: c.center[0], lng: c.center[1] }, placeLabel: "Goa", origin: "google" });
    const stops = p.days[0].stops;
    expect(stops.length).toBeGreaterThan(2);
    for (const s of stops) expect(s.photo).toEqual({ ...google, name: `places/${s.candidateId}/photos/p1` });
  });
});
