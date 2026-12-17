/**
 * The private calendar link (a subscribe URL for Google or Apple Calendar).
 * The token is kept with the account so the link can be shown again; a
 * second key maps the token's hash back to the account for the feed itself.
 * Making a new link deletes the old mapping, so the old link stops working.
 */
import { randomBytes } from "node:crypto";
import { sha256, userKeys } from "./auth.ts";
import type { KV } from "./kv.ts";

export const FEED_TOKEN = /^[A-Za-z0-9_-]{40,64}$/;

export async function feedToken(kv: KV, userId: string): Promise<string | null> {
  return (await kv.get<{ token: string }>(userKeys.calendar(userId)))?.token ?? null;
}

export async function turnOffFeed(kv: KV, userId: string): Promise<void> {
  const old = await feedToken(kv, userId);
  if (old) await kv.del(userKeys.calendarFeed(sha256(old)), userKeys.calendar(userId));
}

export async function newFeed(kv: KV, userId: string): Promise<string> {
  await turnOffFeed(kv, userId);
  const token = randomBytes(32).toString("base64url");
  await kv.set(userKeys.calendarFeed(sha256(token)), userId);
  await kv.set(userKeys.calendar(userId), { token, createdAt: new Date().toISOString() });
  return token;
}

/** The account a calendar link belongs to, or null. */
export async function feedOwner(kv: KV, token: string): Promise<string | null> {
  if (!FEED_TOKEN.test(token)) return null;
  return kv.get<string>(userKeys.calendarFeed(sha256(token)));
}
