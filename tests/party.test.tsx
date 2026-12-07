// @vitest-environment jsdom
// "Who's going?": the Setup row and how the party changes stop choices.
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import App from "../src/App";
import { buildPlan } from "../src/lib/planner";
import { cleanInput } from "../src/lib/generate";
import { isHeatHours, normalizeParty, partyLabel, type Party } from "../src/lib/party";
import { findSampleCity } from "../src/data/sample";
import type { Candidate, Plan, TripInput } from "../src/lib/types";

const jaipur = findSampleCity("Jaipur")!;
const goa = findSampleCity("Goa")!;
const plan = (party: Party, over: Partial<TripInput> = {}, pool: Candidate[] = jaipur.pool, city = jaipur): Plan =>
  buildPlan(
    { place: city.label, days: 2, hours: 8, moods: ["sights", "culture", "slow-food"], party, ...over },
    { pool, center: { lat: city.center[0], lng: city.center[1] }, placeLabel: city.label, origin: "sample" },
  );
const stops = (p: Plan) => p.days.flatMap((d) => d.stops);
const SOLO: Party = { kind: "solo", people: 1 };

describe("party rules", () => {
  it("normalises the party: solo is 1, couple is 2, groups are 2 to 12", () => {
    expect(normalizeParty(undefined)).toEqual(SOLO);
    expect(normalizeParty({ kind: "solo", people: 5 })).toEqual(SOLO);
    expect(normalizeParty({ kind: "couple", people: 7 })).toEqual({ kind: "couple", people: 2 });
    expect(normalizeParty({ kind: "family", people: 40 })).toEqual({ kind: "family", people: 12 });
    expect(normalizeParty({ kind: "friends", people: 0 })).toEqual({ kind: "friends", people: 4 });
    expect(normalizeParty({ kind: "boss" as never, people: 3 })).toEqual(SOLO);
    expect(partyLabel({ kind: "family", people: 4 })).toBe("Family of 4");
  });

  it("keeps only a kind and a head count in the plan input", () => {
    const raw = { place: "Goa", days: 1, hours: 6, moods: [], party: { kind: "friends", people: 6, names: ["A"], email: "a@b.c" } } as never;
    expect(cleanInput(raw).party).toEqual({ kind: "friends", people: 6 });
  });

  it("family: slower visits, shorter walks, and covered stops first in the hottest hours", () => {
    const solo = plan(SOLO);
    const fam = plan({ kind: "family", people: 4 });
    const byId = new Map(jaipur.pool.map((c) => [c.id, c]));
    for (const s of stops(fam)) {
      const c = byId.get(s.candidateId)!;
      if (s.type !== "food") expect([Math.round((c.minutes * 1.25) / 5) * 5, Math.round((c.shortMinutes * 1.25) / 5) * 5]).toContain(s.minutes);
      if (s.leg?.mode === "walk") expect(s.leg.km).toBeLessThanOrEqual(0.8);
    }
    const heat = (p: Plan) => stops(p).filter((s) => s.type !== "food" && isHeatHours(s.start));
    const share = (p: Plan) => heat(p).filter((s) => s.indoor).length / Math.max(1, heat(p).length);
    expect(share(fam)).toBeGreaterThan(share(solo));
    expect(share(fam)).toBeGreaterThanOrEqual(0.5);
    // The "indoor" hint is unchecked, so those notes carry Verify.
    const famNotes = stops(fam).filter((s) => s.partyNote?.label === "Family");
    expect(famNotes.length).toBeGreaterThan(0);
    famNotes.forEach((s) => expect(s.partyNote!.verify).toBe(true));
    expect(stops(solo).some((s) => s.partyNote)).toBe(false);
  });

  it("friends: food stops get a table note with Verify on sample data, and more time at the table", () => {
    const p = plan({ kind: "friends", people: 6 });
    const food = stops(p).filter((s) => s.type === "food");
    expect(food.length).toBeGreaterThan(0);
    food.forEach((s) => {
      expect(s.partyNote).toEqual({ label: "Group", text: "ask for a table for 6 before you go.", verify: true });
      expect(s.why.join(" ")).toMatch(/group of 6/);
    });
    expect(stops(p).filter((s) => s.type !== "food").some((s) => s.partyNote)).toBe(false);
  });

  it("friends: prefers food stops Google lists as good for groups, and says where that comes from", () => {
    // Mark every food place as not good for groups except one, as Google data would.
    const good = goa.pool.find((c) => c.meal === "lunch")!;
    const pool = goa.pool.map((c) => (c.type === "food" ? { ...c, goodForGroups: c.id === good.id } : c));
    const p = plan({ kind: "friends", people: 5 }, { days: 1, moods: ["beach", "slow-food"] }, pool, goa);
    const picked = stops(p).find((s) => s.candidateId === good.id);
    expect(picked).toBeTruthy();
    expect(picked!.partyNote).toEqual({ label: "Group", text: "Google Places lists it as good for groups. Book a table for 5.", verify: false });
    const solo = plan(SOLO, { days: 1, moods: ["beach", "slow-food"] }, pool, goa);
    expect(stops(solo).some((s) => s.partyNote)).toBe(false);
  });

  it("sample data never produces an unverified party claim", () => {
    for (const party of [{ kind: "family", people: 6 }, { kind: "friends", people: 3 }, { kind: "couple", people: 2 }] as Party[]) {
      for (const city of [jaipur, goa]) {
        stops(plan(party, {}, city.pool, city)).forEach((s) => {
          if (s.partyNote) expect(s.partyNote.verify).toBe(true);
        });
      }
    }
  });
});

describe("Who's going? on Setup", () => {
  beforeEach(() => {
    localStorage.clear();
    localStorage.setItem("dp.guest", JSON.stringify({ name: "Test" }));
    location.hash = "#setup";
    window.scrollTo = () => {};
    window.matchMedia ??= ((q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {} })) as never;
  });
  afterEach(cleanup);

  it("offers Solo, Couple, Family and Friends plus a number of people, and stores nothing else", async () => {
    render(<App />);
    const group = screen.getByRole("group", { name: /who's going/i });
    const kinds = ["Solo", "Couple", "Family", "Friends"].map((n) => screen.getByRole("button", { name: n }));
    expect(kinds.every((b) => group.contains(b))).toBe(true);
    expect(kinds[0].getAttribute("aria-pressed")).toBe("true");
    const more = screen.getByRole("button", { name: "More people" });
    expect(more).toHaveProperty("disabled", true); // solo is 1

    await userEvent.click(kinds[1]);
    expect(screen.getByTestId("people").textContent).toBe("2");
    expect(more).toHaveProperty("disabled", true); // a couple is 2

    await userEvent.click(kinds[2]);
    expect(screen.getByTestId("people").textContent).toBe("4");
    await userEvent.click(more);
    await userEvent.click(more);
    expect(screen.getByTestId("people").textContent).toBe("6");
    expect(group.textContent).toMatch(/shaded or covered/i);
    expect(group.textContent).toMatch(/bigger table/i);
    expect(JSON.parse(localStorage.getItem("dp.input")!).party).toEqual({ kind: "family", people: 6 });

    // No names, emails or contacts: the row has no text fields at all.
    expect(group.querySelectorAll("input").length).toBe(0);
    expect(document.querySelector('main input[type="email"], main input[type="tel"], main input[autocomplete*="email"]')).toBeNull();
  });
});
