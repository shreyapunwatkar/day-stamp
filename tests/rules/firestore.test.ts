// firestore.rules, run against the real Firestore emulator (npm run test:rules).
// Each signed-in user can read, write and delete only users/{their uid}/plans/*.
import { afterAll, beforeAll, beforeEach, describe, it } from "vitest";
import { readFileSync } from "node:fs";
import {
  assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment,
} from "@firebase/rules-unit-testing";
import { collection, deleteDoc, doc, getDoc, getDocs, setDoc } from "firebase/firestore";

let env: RulesTestEnvironment;
const plan = (over: Record<string, unknown> = {}) => ({
  place: "Goa", days: 2, createdAt: "2026-12-07T10:00:00.000Z", savedAt: "2026-12-07T10:00:00.000Z", data: "{}", ...over,
});

beforeAll(async () => {
  const [host, port] = (process.env.FIRESTORE_EMULATOR_HOST ?? "127.0.0.1:8085").split(":");
  env = await initializeTestEnvironment({
    projectId: "demo-day-plan",
    firestore: { rules: readFileSync("firestore.rules", "utf8"), host, port: Number(port) },
  });
});
beforeEach(async () => {
  await env.clearFirestore();
  // Shreya has one saved trip, written past the rules (as the app would have, signed in as her).
  await env.withSecurityRulesDisabled((ctx) => setDoc(doc(ctx.firestore(), "users/shreya/plans/p1"), plan()));
});
afterAll(async () => { await env?.cleanup(); });

const as = (uid: string) => env.authenticatedContext(uid).firestore();
const nobody = () => env.unauthenticatedContext().firestore();

describe("a user's own trips", () => {
  it("can be read, listed, written and deleted by that user", async () => {
    const db = as("shreya");
    await assertSucceeds(getDoc(doc(db, "users/shreya/plans/p1")));
    await assertSucceeds(getDocs(collection(db, "users/shreya/plans")));
    await assertSucceeds(setDoc(doc(db, "users/shreya/plans/p2"), plan({ place: "Jaipur" })));
    await assertSucceeds(deleteDoc(doc(db, "users/shreya/plans/p2")));
  });
});

describe("another user's trips", () => {
  it("cannot be read, even by a signed-in user", async () => {
    await assertFails(getDoc(doc(as("asha"), "users/shreya/plans/p1")));
  });
  it("cannot be listed", async () => {
    await assertFails(getDocs(collection(as("asha"), "users/shreya/plans")));
  });
  it("cannot be written, overwritten or deleted", async () => {
    await assertFails(setDoc(doc(as("asha"), "users/shreya/plans/p9"), plan()));
    await assertFails(setDoc(doc(as("asha"), "users/shreya/plans/p1"), plan({ place: "Hacked" })));
    await assertFails(deleteDoc(doc(as("asha"), "users/shreya/plans/p1")));
  });
});

describe("without sign-in", () => {
  it("nothing can be read or written", async () => {
    await assertFails(getDoc(doc(nobody(), "users/shreya/plans/p1")));
    await assertFails(setDoc(doc(nobody(), "users/shreya/plans/p3"), plan()));
  });
});

describe("what a trip may contain", () => {
  it("only the five fields the app saves, with size limits", async () => {
    const db = as("shreya");
    await assertFails(setDoc(doc(db, "users/shreya/plans/x1"), { ...plan(), admin: true }));
    await assertFails(setDoc(doc(db, "users/shreya/plans/x2"), plan({ data: "x".repeat(900_001) })));
    await assertFails(setDoc(doc(db, "users/shreya/plans/x3"), plan({ days: 99 })));
    await assertFails(setDoc(doc(db, "users/shreya/plans/x4"), plan({ place: 42 })));
    await assertFails(setDoc(doc(db, "users/shreya/plans/x5"), { place: "Goa", data: "{}" })); // missing fields
  });
  it("nothing outside users/{uid}/plans is readable", async () => {
    await assertFails(getDoc(doc(as("shreya"), "users/shreya")));
    await assertFails(getDoc(doc(as("shreya"), "config/app")));
  });
});
