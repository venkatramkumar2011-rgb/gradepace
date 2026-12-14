/** Shared checks at the top of API routes. Each returns a Response to send back when the check fails. */
import { currentUser, type User } from "./auth.ts";
import { fail, sameOrigin } from "./http.ts";
import { getKV, type KV } from "./kv.ts";

export type Guarded<T> = { ok: true } & T | { ok: false; response: Response };

export function needKV(): Guarded<{ kv: KV }> {
  const kv = getKV();
  if (!kv) return { ok: false, response: fail(503, "Accounts aren't set up on this server yet.", { setup: true }) };
  return { ok: true, kv };
}

/** For requests that change something: must come from this site's own pages. */
export function needSameSite(request: Request): Response | null {
  return sameOrigin(request) ? null : fail(403, "This request didn't come from GradePace.");
}

export async function needUser(request: Request): Promise<Guarded<{ kv: KV; user: User; sessionHash: string }>> {
  const s = needKV();
  if (!s.ok) return s;
  const found = await currentUser(s.kv, request);
  if (!found) return { ok: false, response: fail(401, "Please sign in.", { signIn: true }) };
  return { ok: true, kv: s.kv, ...found };
}
