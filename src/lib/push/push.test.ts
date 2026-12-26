import assert from "node:assert/strict";
import { test } from "node:test";
import type { CanvasCourseData } from "../types.ts";
import { checkWatch, type CheckDeps } from "./check.ts";
import { decryptSecret, encryptSecret } from "./crypto.ts";
import { buildNotification, diffCourse, snapshotOf } from "./notify.ts";
import type { Watch } from "./store.ts";

const course = (over: Partial<CanvasCourseData["assignments"][number]>[] = []): CanvasCourseData => ({
  id: "501", name: "AP Biology", weighted: true, skipped: 0,
  categories: [{ externalId: "1", name: "Tests", weight: 100, dropLowest: 0 }],
  assignments: [
    { externalId: "11", categoryExternalId: "1", title: "Unit 1 Test", dueAt: null, pointsPossible: 100, pointsEarned: 88 },
    { externalId: "12", categoryExternalId: "1", title: "Unit 2 Test", dueAt: null, pointsPossible: 100, pointsEarned: null },
    ...over.map((o, i) => ({ externalId: `9${i}`, categoryExternalId: "1", title: `Extra ${i}`, dueAt: null, pointsPossible: 20, pointsEarned: null, ...o })),
  ],
});

test("first look at a course announces nothing", () => {
  assert.deepEqual(diffCourse(undefined, course()), { graded: [], added: [] });
});

test("detects posted grades, changed grades and new assignments", () => {
  const before = snapshotOf(course());
  const after = course([{ title: "Lab 2", dueAt: "2026-12-04T16:00:00Z" }]);
  after.assignments[1].pointsEarned = 93; // Unit 2 graded
  after.assignments[0].pointsEarned = 90; // Unit 1 regraded
  const d = diffCourse(before, after);
  assert.deepEqual(d.graded.map((g) => g.title), ["Unit 1 Test", "Unit 2 Test"]);
  assert.deepEqual(d.added, [{ title: "Lab 2", dueAt: "2026-12-04T16:00:00Z" }]);
  // an assignment that appears already graded counts as a grade, not a new assignment
  const fresh = course([{ title: "Quiz", pointsEarned: 18 }]);
  assert.deepEqual(diffCourse(before, fresh).graded.map((g) => g.title), ["Quiz"]);
});

test("notification wording", () => {
  const one = buildNotification("501", "AP Biology", { graded: [{ title: "Unit 2 Test", earned: 93, possible: 100 }], added: [] });
  assert.deepEqual(one, { title: "AP Biology: grade posted", body: "Unit 2 Test: 93/100 (93%)", tag: "course-501", url: "/" });
  const many = buildNotification("501", "AP Biology", {
    graded: [1, 2, 3, 4].map((i) => ({ title: `Quiz ${i}`, earned: 9, possible: 10 })),
    added: [{ title: "Lab", dueAt: null }],
  });
  assert.equal(many!.title, "AP Biology: 4 grades posted");
  assert.equal(many!.body, "Quiz 1 9/10 (90%), Quiz 2 9/10 (90%), Quiz 3 9/10 (90%) and 1 more + 1 new assignment");
  const added = buildNotification("501", "AP Biology", { graded: [], added: [{ title: "Lab 2", dueAt: "2026-12-04T16:00:00Z" }] }, "America/Detroit");
  assert.deepEqual([added!.title, added!.body], ["AP Biology: new assignment", "Lab 2 · due Dec 4"]);
  assert.equal(buildNotification("501", "X", { graded: [], added: [] }), null);
});

test("tokens round-trip through encryption and fail with the wrong key", () => {
  const k1 = Buffer.alloc(32, 7).toString("base64");
  const k2 = Buffer.alloc(32, 8).toString("base64");
  const sealed = encryptSecret("canvas-token-abc", k1);
  assert.ok(!sealed.includes("canvas-token"));
  assert.equal(decryptSecret(sealed, k1), "canvas-token-abc");
  assert.throws(() => decryptSecret(sealed, k2));
  assert.throws(() => encryptSecret("x", "short"), /32 bytes/);
});

const baseWatch = (): Watch => ({
  id: "w1", userId: "u1",
  subscription: { endpoint: "https://push.example/abc", keys: { p256dh: "p", auth: "a" } },
  courses: { "501": snapshotOf(course()) }, createdAt: "2026-11-01T00:00:00Z", lastCheckedAt: null,
});

function deps(over: Partial<CheckDeps> & { data?: CanvasCourseData; fail?: unknown; sendFail?: unknown; noCanvas?: boolean } = {}) {
  const sent: { title: string; body: string }[] = [];
  const d: CheckDeps = {
    fetchCourse: async () => {
      if (over.fail) throw over.fail;
      return over.data ?? course();
    },
    send: async (_w, p) => {
      if (over.sendFail) throw over.sendFail;
      sent.push(p);
    },
    getCanvas: async () => (over.noCanvas ? null : { baseUrl: "https://school.instructure.com", token: "token" }),
    isGone: (e) => (e as { statusCode?: number })?.statusCode === 410,
    now: () => new Date("2026-11-28T12:00:00Z"),
    ...over,
  };
  return { d, sent };
}

test("checkWatch notifies once per change and remembers what it saw", async () => {
  const data = course();
  data.assignments[1].pointsEarned = 93;
  const { d, sent } = deps({ data });
  const r = await checkWatch(baseWatch(), d);
  assert.equal(r.kind, "updated");
  assert.equal(sent.length, 1);
  assert.equal(sent[0].body, "Unit 2 Test: 93/100 (93%)");
  if (r.kind !== "updated") return;
  assert.equal(r.watch.courses["501"].grades["12"], 93);
  assert.equal(r.watch.lastCheckedAt, "2026-11-28T12:00:00.000Z");
  // the next check with the same data sends nothing
  const again = deps({ data });
  await checkWatch(r.watch, again.d);
  assert.equal(again.sent.length, 0);
});

test("checkWatch handles a revoked token, a removed course, and a gone subscription", async () => {
  const revoked = deps({ fail: Object.assign(new Error("no"), { status: 401 }) });
  const r1 = await checkWatch(baseWatch(), revoked.d);
  assert.equal(r1.kind === "updated" && r1.watch.needsReconnect, true);
  assert.match(revoked.sent[0].title, /can't reach Canvas/);
  // paused watches aren't checked again
  const paused = deps();
  await checkWatch((r1 as { watch: Watch }).watch, paused.d);
  assert.equal(paused.sent.length, 0);

  const ended = await checkWatch(baseWatch(), deps({ fail: Object.assign(new Error("gone"), { status: 404 }) }).d);
  assert.deepEqual(ended.kind === "updated" && Object.keys(ended.watch.courses), []);

  const data = course();
  data.assignments[1].pointsEarned = 50;
  const gone = await checkWatch(baseWatch(), deps({ data, sendFail: { statusCode: 410 } }).d);
  assert.deepEqual(gone, { kind: "remove", reason: "subscription gone" });

  const noCanvas = await checkWatch(baseWatch(), deps({ noCanvas: true }).d);
  assert.equal(noCanvas.kind, "updated"); // kept for due-date reminders
  assert.deepEqual(noCanvas.kind === "updated" && noCanvas.watch.courses, {});

  const hiccup = await checkWatch(baseWatch(), deps({ fail: Object.assign(new Error("502"), { status: 502 }) }).d);
  assert.equal(hiccup.kind === "updated" && hiccup.watch.failures, 1);
});

test("a missing-work grade on paper or in-class work asks instead of announcing a grade", () => {
  const before = snapshotOf(course());
  const after = course();
  after.assignments[1] = { ...after.assignments[1], pointsEarned: 0, autoGrade: true, canvasMissing: true, submit: "none" };
  const d = diffCourse(before, after);
  assert.deepEqual(d.graded, []);
  assert.equal(d.ask?.length, 1);
  const n = buildNotification("501", "AP Biology", d)!;
  assert.equal(n.title, "AP Biology: really missing?");
  assert.match(n.body, /Canvas marked Unit 2 Test missing/);
  // The same grade on online work is a normal grade alert.
  const online = course();
  online.assignments[1] = { ...online.assignments[1], pointsEarned: 0, autoGrade: true, canvasMissing: true, submit: "online" };
  assert.equal(diffCourse(before, online).graded.length, 1);
});
