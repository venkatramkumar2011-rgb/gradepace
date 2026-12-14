import {
  createSession, normalizeEmail, passwordProblem, revokeAllSessions, sessionCookie, setPassword,
  redeemRecoveryCode,
} from "@/lib/server/auth";
import { needKV, needSameSite } from "@/lib/server/guard";
import { clientIp, fail, limited, readJson, reply, tooMany } from "@/lib/server/http";

/** Forgot password: email + recovery code + new password. Returns a fresh recovery code. */
export async function POST(request: Request) {
  const blocked = needSameSite(request);
  if (blocked) return blocked;
  const s = needKV();
  if (!s.ok) return s.response;
  const wait = await limited(s.kv, "reset", clientIp(request), 5, 3600);
  if (wait) return tooMany(wait);

  const body = await readJson<{ email?: unknown; code?: unknown; password?: unknown }>(request);
  const email = normalizeEmail(body?.email);
  if (!email || typeof body?.code !== "string" || body.code.length > 64) {
    return fail(400, "Enter your email and recovery code.");
  }
  const problem = passwordProblem(body.password, email);
  if (problem) return fail(400, problem);

  const used = await redeemRecoveryCode(s.kv, email, body.code);
  if (!used) return fail(401, "That email and recovery code don't match.");
  const user = await setPassword(s.kv, used.user, body.password as string);
  await revokeAllSessions(s.kv, user.id);
  const token = await createSession(s.kv, user.id);
  return reply(
    { user: { email: user.email, createdAt: user.createdAt }, recoveryCode: used.newCode },
    200,
    { "set-cookie": sessionCookie(request, token) },
  );
}
