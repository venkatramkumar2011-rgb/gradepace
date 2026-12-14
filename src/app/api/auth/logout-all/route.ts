import { revokeAllSessions } from "@/lib/server/auth";
import { needSameSite, needUser } from "@/lib/server/guard";
import { reply } from "@/lib/server/http";

/** Signs out every other device; this one stays signed in. */
export async function POST(request: Request) {
  const blocked = needSameSite(request);
  if (blocked) return blocked;
  const g = await needUser(request);
  if (!g.ok) return g.response;
  await revokeAllSessions(g.kv, g.user.id, g.sessionHash);
  return reply({ ok: true });
}
