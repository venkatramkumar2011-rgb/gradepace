import { connection } from "next/server";
import { needSameSite, needUser } from "@/lib/server/guard";
import { fail, limited, readJson, reply, tooMany } from "@/lib/server/http";
import { getState, putState } from "@/lib/server/userData";

/** The signed-in account's courses. */
export async function GET(request: Request) {
  await connection();
  const g = await needUser(request);
  if (!g.ok) return g.response;
  const saved = await getState(g.kv, g.user.id);
  return reply(saved ?? { state: null, updatedAt: null });
}

/**
 * Save the account's courses. `baseUpdatedAt` is the version this device last
 * saw; if another device saved since, the newer copy is returned with 409 so
 * this device can pick it up instead of overwriting it.
 */
export async function PUT(request: Request) {
  const blocked = needSameSite(request);
  if (blocked) return blocked;
  const g = await needUser(request);
  if (!g.ok) return g.response;
  const wait = await limited(g.kv, "save", g.user.id, 300, 600);
  if (wait) return tooMany(wait);

  const body = await readJson<{ state?: unknown; baseUpdatedAt?: unknown; force?: unknown }>(request, 512 * 1024);
  if (!body?.state) return fail(400, "Nothing to save (or it's over 512 KB).");
  const current = await getState(g.kv, g.user.id);
  if (current && body.force !== true && body.baseUpdatedAt !== current.updatedAt) {
    return reply({ conflict: true, ...current }, 409);
  }
  try {
    const saved = await putState(g.kv, g.user.id, body.state);
    return reply({ updatedAt: saved.updatedAt });
  } catch {
    return fail(400, "That isn't GradePace data.");
  }
}
