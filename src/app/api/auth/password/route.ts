import {
  createSession, passwordProblem, revokeAllSessions, sessionCookie, setPassword, verifyPassword,
} from "@/lib/server/auth";
import { needSameSite, needUser } from "@/lib/server/guard";
import { fail, limited, readJson, reply, tooMany } from "@/lib/server/http";

/** Change password while signed in. Signs out every other device. */
export async function POST(request: Request) {
  const blocked = needSameSite(request);
  if (blocked) return blocked;
  const g = await needUser(request);
  if (!g.ok) return g.response;
  const wait = await limited(g.kv, "password", g.user.id, 5, 900);
  if (wait) return tooMany(wait);

  const body = await readJson<{ current?: unknown; next?: unknown }>(request);
  if (typeof body?.current !== "string" || !(await verifyPassword(body.current, g.user.passwordHash))) {
    return fail(401, "Your current password isn't right.");
  }
  const problem = passwordProblem(body.next, g.user.email);
  if (problem) return fail(400, problem);

  await setPassword(g.kv, g.user, body.next as string);
  await revokeAllSessions(g.kv, g.user.id);
  const token = await createSession(g.kv, g.user.id);
  return reply({ ok: true }, 200, { "set-cookie": sessionCookie(request, token) });
}
