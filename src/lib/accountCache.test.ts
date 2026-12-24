import assert from "node:assert/strict";
import { test } from "node:test";
import { clearAccountCache, readStateCache, writeStateCache } from "./accountCache.ts";
import type { AppState } from "./types.ts";

function storage(): Storage {
  const m = new Map<string, string>();
  return {
    get length() { return m.size; },
    key: (i) => [...m.keys()][i] ?? null,
    getItem: (k) => m.get(k) ?? null,
    setItem: (k, v) => void m.set(k, v),
    removeItem: (k) => void m.delete(k),
    clear: () => m.clear(),
  };
}
const state = (name: string): AppState => ({ version: 1, weeklyStudyBudget: 15, courses: [{ id: "c", name } as AppState["courses"][number]] });
function signedIn(dirty: boolean, owner?: string) {
  const s = storage();
  s.setItem("gradepace:v1", "guest classes");
  s.setItem("gradepace:push", "{}");
  s.setItem("gradepace:cache:user", JSON.stringify({ email: "sam@example.test" }));
  s.setItem("gradepace:cache:external-calendar", "{}");
  s.setItem("gradepace:cache:state", JSON.stringify({ state: state("Biology"), updatedAt: "t1", dirty, owner }));
  return s;
}
const keys = (s: Storage) => Array.from({ length: s.length }, (_, i) => s.key(i)).sort();

test("signing out removes everything kept for the account, unsent edits too", () => {
  const s = signedIn(true, "sam@example.test");
  clearAccountCache({}, s);
  assert.deepEqual(keys(s), ["gradepace:v1"]);
});

test("when a sign-in runs out, unsent edits wait for the same person", () => {
  // With and without the owner: copies saved before owners were noted take it from the saved user.
  for (const owner of ["sam@example.test", undefined]) {
    const s = signedIn(true, owner);
    clearAccountCache({ keepUnsent: true }, s);
    assert.deepEqual(keys(s), ["gradepace:cache:state", "gradepace:v1"], "nothing else stays");
    clearAccountCache({ keepUnsent: true }, s); // the page is opened again, still signed out
    const back = readStateCache("sam@example.test", s);
    assert.equal(back?.state.courses[0].name, "Biology");
    assert.equal(back?.dirty, true);
    assert.equal(readStateCache("alex@example.test", s), null, "someone else signing in here doesn't get them");
  }
});

test("when a sign-in runs out with everything saved, nothing stays", () => {
  const s = signedIn(false, "sam@example.test");
  clearAccountCache({ keepUnsent: true }, s);
  assert.deepEqual(keys(s), ["gradepace:v1"]);
});

test("a saved copy is only read by its own account", () => {
  const s = storage();
  writeStateCache({ state: state("Art"), updatedAt: null, dirty: true, owner: "sam@example.test" }, s);
  assert.equal(readStateCache("sam@example.test", s)?.state.courses[0].name, "Art");
  assert.equal(readStateCache("alex@example.test", s), null);
});
