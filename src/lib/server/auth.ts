/**
 * Accounts and sessions.
 *
 * - Passwords are hashed with scrypt (a slow, memory-hard hash) and a random salt.
 * - A session is a random 256-bit token in an HttpOnly cookie; the server
 *   keeps only its SHA-256 hash, so a database leak doesn't reveal live sessions.
 * - Password reset uses a one-time recovery code shown at sign-up (no email
 *   service needed); only its hash is stored.
 */
import { createHash, randomBytes, randomUUID, scrypt as scryptCb, timingSafeEqual } from "node:crypto";
import type { KV } from "./kv.ts";

export interface User {
  id: string;
  email: string;
  passwordHash: string;
  recoveryHash: string;
  createdAt: string;
  passwordChangedAt: string;
}

export interface Session {
  userId: string;
  createdAt: string;
}

export const SESSION_DAYS = 30;
const SESSION_TTL = SESSION_DAYS * 24 * 3600;
export const COOKIE = "gp_session";

const k = {
  user: (id: string) => `gradepace:user:${id}`,
  email: (email: string) => `gradepace:email:${email}`,
  session: (hash: string) => `gradepace:session:${hash}`,
  userSessions: (id: string) => `gradepace:user:${id}:sessions`,
  state: (id: string) => `gradepace:user:${id}:state`,
  canvas: (id: string) => `gradepace:user:${id}:canvas`,
  watches: (id: string) => `gradepace:user:${id}:watches`,
  failures: (id: string) => `gradepace:user:${id}:login-failures`,
  /** The account's private calendar link token. */
  calendar: (id: string) => `gradepace:user:${id}:calendar`,
  /** Which account a calendar link belongs to, by the link token's hash. */
  calendarFeed: (hash: string) => `gradepace:calendar-feed:${hash}`,
  /** Another calendar shown inside GradePace (Google's secret address), encrypted. */
  externalCalendar: (id: string) => `gradepace:user:${id}:external-calendar`,
};
export const userKeys = k;

// ---------- validation ----------

export function normalizeEmail(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const email = raw.trim().toLowerCase();
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return null;
  return email;
}

const COMMON = new Set([
  "password", "password1", "password12", "password123", "1234567890", "12345678910", "qwertyuiop",
  "iloveyou12", "letmein123", "welcome123", "abc1234567", "1q2w3e4r5t", "qwerty1234", "passw0rd12",
  "gradepace1", "gradepace123", "student123", "football12", "basketball",
]);

/** Returns a reason the password isn't acceptable, or null when it's fine. */
export function passwordProblem(password: unknown, email?: string): string | null {
  if (typeof password !== "string" || password.length < 10) return "Use at least 10 characters.";
  if (password.length > 200) return "That password is too long (200 characters max).";
  if (COMMON.has(password.toLowerCase())) return "That password is too common. Pick something less guessable.";
  if (/^(.)\1+$/.test(password)) return "Don't use one character repeated.";
  if (email && password.toLowerCase().includes(email.split("@")[0]) && email.split("@")[0].length >= 4) {
    return "Don't include your email name in the password.";
  }
  return null;
}

// ---------- hashing ----------

const N = 16384, R = 8, P = 1, LEN = 32;
const scrypt = (pw: string, salt: Buffer, n = N, r = R, p = P) =>
  new Promise<Buffer>((resolve, reject) =>
    scryptCb(pw.normalize("NFKC"), salt, LEN, { N: n, r, p, maxmem: 64 * 1024 * 1024 }, (err, key) =>
      err ? reject(err) : resolve(key),
    ),
  );

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const hash = await scrypt(password, salt);
  return ["scrypt", N, R, P, salt.toString("base64url"), hash.toString("base64url")].join("$");
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [alg, n, r, p, salt, hash] = stored.split("$");
  if (alg !== "scrypt" || !salt || !hash) return false;
  const expected = Buffer.from(hash, "base64url");
  const actual = await scrypt(password, Buffer.from(salt, "base64url"), Number(n), Number(r), Number(p));
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

export const sha256 = (s: string) => createHash("sha256").update(s).digest("base64url");

/** e.g. "K7Q2M-9XA4P-TB3LD-W8RZN": 100 random bits, easy to write down. */
export function newRecoveryCode(): string {
  const alphabet = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ"; // no 0/O/1/I
  const bytes = randomBytes(20);
  const chars = [...bytes].map((b) => alphabet[b % 32]).join("");
  return chars.match(/.{5}/g)!.join("-");
}
const recoveryHash = (code: string) => sha256(code.toUpperCase().replace(/[^0-9A-Z]/g, ""));

// A real hash to compare against when the email doesn't exist, so a wrong
// email takes as long as a wrong password (no hint about who has an account).
let dummyHash: Promise<string> | null = null;
const dummy = () => (dummyHash ??= hashPassword(randomBytes(12).toString("hex")));

// ---------- users ----------

export async function findUserByEmail(kv: KV, email: string): Promise<User | null> {
  const id = await kv.get<string>(k.email(email));
  return id ? kv.get<User>(k.user(id)) : null;
}

export const getUser = (kv: KV, id: string) => kv.get<User>(k.user(id));

export async function createUser(
  kv: KV,
  email: string,
  password: string,
): Promise<{ user: User; recoveryCode: string } | null> {
  const id = randomUUID();
  // Claim the email first, so two sign-ups with the same email can't both succeed.
  if (!(await kv.setNew(k.email(email), id))) return null;
  const recoveryCode = newRecoveryCode();
  const now = new Date().toISOString();
  const user: User = {
    id, email,
    passwordHash: await hashPassword(password),
    recoveryHash: recoveryHash(recoveryCode),
    createdAt: now,
    passwordChangedAt: now,
  };
  await kv.set(k.user(id), user);
  return { user, recoveryCode };
}

export type LoginResult = { ok: true; user: User } | { ok: false; locked: boolean };

const MAX_FAILURES = 10;
const LOCK_SECONDS = 15 * 60;

export async function checkLogin(kv: KV, email: string, password: string): Promise<LoginResult> {
  const user = await findUserByEmail(kv, email);
  if (!user) {
    await verifyPassword(password, await dummy());
    return { ok: false, locked: false };
  }
  const failures = (await kv.get<number>(k.failures(user.id))) ?? 0;
  if (failures >= MAX_FAILURES) return { ok: false, locked: true };
  if (await verifyPassword(password, user.passwordHash)) {
    if (failures) await kv.del(k.failures(user.id));
    return { ok: true, user };
  }
  const n = await kv.incr(k.failures(user.id), LOCK_SECONDS);
  return { ok: false, locked: n >= MAX_FAILURES };
}

export async function setPassword(kv: KV, user: User, password: string): Promise<User> {
  const next: User = {
    ...user,
    passwordHash: await hashPassword(password),
    passwordChangedAt: new Date().toISOString(),
  };
  await kv.set(k.user(user.id), next);
  await kv.del(k.failures(user.id));
  return next;
}

/** Checks a recovery code; on success the code is replaced, so each code works once. */
export async function redeemRecoveryCode(
  kv: KV,
  email: string,
  code: string,
): Promise<{ user: User; newCode: string } | null> {
  const user = await findUserByEmail(kv, email);
  const given = Buffer.from(recoveryHash(code));
  if (!user) return null;
  const stored = Buffer.from(user.recoveryHash);
  if (given.length !== stored.length || !timingSafeEqual(given, stored)) return null;
  const newCode = newRecoveryCode();
  const next = { ...user, recoveryHash: recoveryHash(newCode) };
  await kv.set(k.user(user.id), next);
  return { user: next, newCode };
}

export async function deleteUser(kv: KV, user: User): Promise<void> {
  await revokeAllSessions(kv, user.id);
  const feed = await kv.get<{ token: string }>(k.calendar(user.id));
  if (feed) await kv.del(k.calendarFeed(sha256(feed.token)), k.calendar(user.id));
  await kv.del(k.user(user.id), k.email(user.email), k.state(user.id), k.canvas(user.id), k.failures(user.id), k.userSessions(user.id), k.externalCalendar(user.id));
}

// ---------- sessions ----------

export async function createSession(kv: KV, userId: string): Promise<string> {
  const token = randomBytes(32).toString("base64url");
  const hash = sha256(token);
  await kv.set(k.session(hash), { userId, createdAt: new Date().toISOString() } satisfies Session, SESSION_TTL);
  await kv.sadd(k.userSessions(userId), hash);
  return token;
}

export function sessionToken(request: Request): string | null {
  const cookie = request.headers.get("cookie") ?? "";
  for (const part of cookie.split(";")) {
    const [name, ...rest] = part.trim().split("=");
    if (name === COOKIE) {
      const v = rest.join("=");
      return /^[A-Za-z0-9_-]{40,64}$/.test(v) ? v : null;
    }
  }
  return null;
}

/** The signed-in user for this request, or null. */
export async function currentUser(kv: KV, request: Request): Promise<{ user: User; sessionHash: string } | null> {
  const token = sessionToken(request);
  if (!token) return null;
  const hash = sha256(token);
  const session = await kv.get<Session>(k.session(hash));
  if (!session) return null;
  const user = await kv.get<User>(k.user(session.userId));
  // Sessions from before a password change stop working.
  if (!user || session.createdAt < user.passwordChangedAt) return null;
  return { user, sessionHash: hash };
}

export async function revokeSession(kv: KV, userId: string, hash: string) {
  await kv.del(k.session(hash));
  await kv.srem(k.userSessions(userId), hash);
}

export async function revokeAllSessions(kv: KV, userId: string, except?: string) {
  for (const hash of await kv.smembers(k.userSessions(userId))) {
    if (hash !== except) await revokeSession(kv, userId, hash);
  }
}

export function sessionCookie(request: Request, token: string | null): string {
  const https =
    request.headers.get("x-forwarded-proto") === "https" || new URL(request.url).protocol === "https:";
  const parts = [
    `${COOKIE}=${token ?? ""}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    `Max-Age=${token ? SESSION_TTL : 0}`,
  ];
  if (https) parts.push("Secure");
  return parts.join("; ");
}
