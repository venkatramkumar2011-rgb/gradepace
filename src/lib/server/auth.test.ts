import assert from "node:assert/strict";
import { test } from "node:test";
import {
  checkLogin, createSession, createUser, currentUser, deleteUser, hashPassword, normalizeEmail,
  passwordProblem, revokeAllSessions, sessionCookie, setPassword, redeemRecoveryCode, verifyPassword,
} from "./auth.ts";
import { limited, sameOrigin } from "./http.ts";
import { memoryKV as kv } from "./kv.ts";

const req = (token?: string, url = "https://app.example/x") =>
  new Request(url, { headers: token ? { cookie: `other=1; gp_session=${token}` } : {} });

test("email and password rules", () => {
  assert.equal(normalizeEmail("  Sam@School.EDU "), "sam@school.edu");
  assert.equal(normalizeEmail("not-an-email"), null);
  assert.match(passwordProblem("short")!, /10 characters/);
  assert.match(passwordProblem("password123")!, /common/);
  assert.match(passwordProblem("samwise-rules-1", "samwise@x.com")!, /email name/);
  assert.equal(passwordProblem("blue-otter-tuesday"), null);
});

test("password hashes verify only the right password", async () => {
  const h = await hashPassword("blue-otter-tuesday");
  assert.ok(h.startsWith("scrypt$") && !h.includes("otter"));
  assert.equal(await verifyPassword("blue-otter-tuesday", h), true);
  assert.equal(await verifyPassword("blue-otter-tuesdaY", h), false);
  assert.notEqual(h, await hashPassword("blue-otter-tuesday")); // salted
});

test("sign up, log in, lockout, recovery, sessions, delete", async () => {
  const made = await createUser(kv, "a@x.com", "blue-otter-tuesday");
  assert.ok(made);
  assert.match(made!.recoveryCode, /^[2-9A-Z]{5}(-[2-9A-Z]{5}){3}$/);
  assert.equal(await createUser(kv, "a@x.com", "another-password-1"), null, "email taken");

  assert.equal((await checkLogin(kv, "a@x.com", "blue-otter-tuesday")).ok, true);
  assert.deepEqual(await checkLogin(kv, "nobody@x.com", "blue-otter-tuesday"), { ok: false, locked: false });

  // sessions
  const t1 = await createSession(kv, made!.user.id);
  const t2 = await createSession(kv, made!.user.id);
  assert.equal((await currentUser(kv, req(t1)))?.user.email, "a@x.com");
  assert.equal(await currentUser(kv, req("forged-token-forged-token-forged-token-forged")), null);
  await revokeAllSessions(kv, made!.user.id, (await currentUser(kv, req(t1)))!.sessionHash);
  assert.ok(await currentUser(kv, req(t1)), "kept the current session");
  assert.equal(await currentUser(kv, req(t2)), null, "signed out elsewhere");

  // changing the password ends older sessions
  await new Promise((r) => setTimeout(r, 5));
  await setPassword(kv, made!.user, "green-heron-friday");
  assert.equal(await currentUser(kv, req(t1)), null);
  assert.equal((await checkLogin(kv, "a@x.com", "blue-otter-tuesday")).ok, false);

  // lockout after 10 wrong passwords, even with the right one
  for (let i = 0; i < 9; i++) await checkLogin(kv, "a@x.com", "wrong-wrong-wrong");
  assert.deepEqual(await checkLogin(kv, "a@x.com", "wrong-wrong-wrong"), { ok: false, locked: true });
  assert.deepEqual(await checkLogin(kv, "a@x.com", "green-heron-friday"), { ok: false, locked: true });

  // recovery code works once (lower case and spaces are fine)
  assert.equal(await redeemRecoveryCode(kv, "a@x.com", "AAAAA-AAAAA-AAAAA-AAAAA"), null);
  const used = await redeemRecoveryCode(kv, "a@x.com", made!.recoveryCode.toLowerCase().replace(/-/g, " "));
  assert.ok(used && used.newCode !== made!.recoveryCode);
  assert.equal(await redeemRecoveryCode(kv, "a@x.com", made!.recoveryCode), null);

  await deleteUser(kv, used!.user);
  assert.equal((await checkLogin(kv, "a@x.com", "green-heron-friday")).ok, false);
  assert.ok(await createUser(kv, "a@x.com", "blue-otter-tuesday"), "email free again");
});

test("cookie flags", () => {
  const c = sessionCookie(req(undefined, "https://app.example/"), "tok");
  assert.match(c, /HttpOnly/);
  assert.match(c, /SameSite=Lax/);
  assert.match(c, /Secure/);
  assert.doesNotMatch(sessionCookie(req(undefined, "http://localhost:3000/"), "tok"), /Secure/);
  assert.match(sessionCookie(req(), null), /Max-Age=0/);
});

test("same-origin check and rate limit", async () => {
  const mk = (h: Record<string, string>) => new Request("https://app.example/api", { method: "POST", headers: h });
  assert.equal(sameOrigin(mk({ host: "app.example", origin: "https://app.example" })), true);
  assert.equal(sameOrigin(mk({ host: "app.example", origin: "https://evil.example" })), false);
  assert.equal(sameOrigin(mk({ host: "app.example" })), false);
  assert.equal(sameOrigin(mk({ host: "app.example", "sec-fetch-site": "same-origin" })), true);
  for (let i = 0; i < 3; i++) assert.equal(await limited(kv, "t", "ip1", 3, 60), null);
  assert.ok((await limited(kv, "t", "ip1", 3, 60))! > 0);
  assert.equal(await limited(kv, "t", "ip2", 3, 60), null);
});
