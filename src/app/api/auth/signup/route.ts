import { createSession, createUser, normalizeEmail, passwordProblem, sessionCookie } from "@/lib/server/auth";
import { needKV, needSameSite } from "@/lib/server/guard";
import { clientIp, fail, limited, readJson, reply, tooMany } from "@/lib/server/http";

export async function POST(request: Request) {
  const blocked = needSameSite(request);
  if (blocked) return blocked;
  const s = needKV();
  if (!s.ok) return s.response;
  const wait = await limited(s.kv, "signup", clientIp(request), 5, 3600);
  if (wait) return tooMany(wait);

  const body = await readJson<{ email?: unknown; password?: unknown; ageOk?: unknown }>(request);
  const email = normalizeEmail(body?.email);
  if (!email) return fail(400, "Enter a valid email address.");
  if (body?.ageOk !== true) return fail(400, "You need to be 13 or older to make an account.");
  const problem = passwordProblem(body?.password, email);
  if (problem) return fail(400, problem);

  const made = await createUser(s.kv, email, body!.password as string);
  if (!made) return fail(409, "There's already an account with that email. Sign in instead.");
  const token = await createSession(s.kv, made.user.id);
  return reply(
    { user: { email: made.user.email, createdAt: made.user.createdAt }, recoveryCode: made.recoveryCode },
    201,
    { "set-cookie": sessionCookie(request, token) },
  );
}
