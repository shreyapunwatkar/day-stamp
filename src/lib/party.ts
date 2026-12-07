// "Who's going?": how the group changes stop choices. Pure rules, no UI.
// Only a kind and a head count are kept: no names, emails or contacts.
import type { Candidate, TripInput } from "./types";

export type PartyKind = "solo" | "couple" | "family" | "friends";

export interface Party {
  kind: PartyKind;
  people: number;
}

export const PARTY_KINDS: { id: PartyKind; label: string }[] = [
  { id: "solo", label: "Solo" },
  { id: "couple", label: "Couple" },
  { id: "family", label: "Family" },
  { id: "friends", label: "Friends" },
];

export const MIN_PEOPLE = 2;
export const MAX_PEOPLE = 12;
const DEFAULT_GROUP = 4;

/** Solo is 1 and a couple is 2; families and friends are 2 to 12. */
export function normalizeParty(p?: Partial<Party> | null): Party {
  const kind: PartyKind = PARTY_KINDS.some((k) => k.id === p?.kind) ? (p!.kind as PartyKind) : "solo";
  if (kind === "solo") return { kind, people: 1 };
  if (kind === "couple") return { kind, people: 2 };
  const n = Math.round(Number(p?.people));
  return { kind, people: Number.isFinite(n) && n >= MIN_PEOPLE ? Math.min(MAX_PEOPLE, n) : DEFAULT_GROUP };
}

export const partyOf = (input: TripInput): Party => normalizeParty(input.party);

export function partyLabel(p: Party): string {
  switch (p.kind) {
    case "solo": return "Solo";
    case "couple": return "Couple";
    case "family": return `Family of ${p.people}`;
    case "friends": return `${p.people} friends`;
  }
}

/** Friends, and any party of 5 or more, need a bigger table. */
export const needsBigTable = (p: Party) => p.kind === "friends" || p.people >= 5;
export const isFamily = (p: Party) => p.kind === "family";

/** Families take things slower: walking legs only up to ~0.8 km, then a short ride. */
export const walkLimitKm = (input: TripInput) => (isFamily(partyOf(input)) ? 0.8 : 1.2);

const round5 = (n: number) => Math.max(5, Math.round(n / 5) * 5);

/** Visit length for this party. Families get a slower pace; big groups need longer at the table. */
export function visitMinutes(c: Candidate, input: TripInput, short = false): number {
  const base = short ? c.shortMinutes : c.minutes;
  const p = partyOf(input);
  if (c.type === "food") return needsBigTable(p) && !short ? base + 15 : base;
  return isFamily(p) ? round5(base * 1.25) : base;
}

/** The hottest part of the day, when families get shaded or covered stops first. */
export const isHeatHours = (t: number) => t >= 11 * 60 + 30 && t < 16 * 60;

/** Score adjustment for a candidate at time t. Uses Google's goodForChildren / goodForGroups when present. */
export function partyScore(c: Candidate, t: number, input: TripInput): number {
  const p = partyOf(input);
  let s = 0;
  if (isFamily(p)) {
    // "indoor" is an unchecked hint. Covered places are kept for the hottest hours.
    if (c.type !== "food") s += isHeatHours(t) ? (c.indoor ? 8 : -8) : c.indoor ? -4 : 0;
    if (c.goodForChildren === true) s += 4;
    if (c.goodForChildren === false) s -= 6;
  }
  if (needsBigTable(p) && c.type === "food") {
    if (c.goodForGroups === true) s += 8;
    if (c.goodForGroups === false) s -= 12;
    if (c.meal === "snack" && p.people >= 5) s -= 4; // small cafés rarely seat five or more
  }
  return s;
}

export interface PartyNote {
  label: "Family" | "Group";
  text: string;
  verify: boolean; // true when it rests on an unchecked hint or needs booking
}

/** A one-line note on the stop card. Google statements name their source; everything else is Verify. */
export function partyNote(c: Candidate, start: number, input: TripInput): PartyNote | undefined {
  const p = partyOf(input);
  if (needsBigTable(p) && c.type === "food") {
    return c.goodForGroups === true
      ? { label: "Group", text: `Google Places lists it as good for groups. Book a table for ${p.people}.`, verify: false }
      : { label: "Group", text: `ask for a table for ${p.people} before you go.`, verify: true };
  }
  if (isFamily(p)) {
    if (c.goodForChildren === true) return { label: "Family", text: "Google Places lists it as good for children.", verify: false };
    if (c.type !== "food" && c.indoor && isHeatHours(start)) {
      return { label: "Family", text: "picked for the hottest hours as a possibly shaded or covered stop.", verify: true };
    }
  }
  return undefined;
}

/** Plain reasons added to "Why here?". */
export function partyWhy(c: Candidate, input: TripInput): string[] {
  const p = partyOf(input);
  const out: string[] = [];
  if (isFamily(p) && c.type !== "food") out.push("The visit time is longer for a family pace.");
  if (needsBigTable(p) && c.type === "food") out.push(`Extra time is planned for a group of ${p.people} to order and eat.`);
  return out;
}
