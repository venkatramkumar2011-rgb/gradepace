import { checkLogin, createSession, normalizeEmail, sessionCookie } from "@/lib/server/auth";
import { needKV, needSameSite } from "@/lib/server/guard";
import { clientIp, fail, limited, readJson, reply, tooMany } from "@/lib/server/http";

export async function POST(request: Request) {
  const blocked = needSameSite(request);
  if (blocked) return blocked;
  const s = needKV();
  if (!s.ok) return s.response;
  const wait = await limited(s.kv, "login", clientIp(request), 20, 600);
  if (wait) return tooMany(wait);

  const body = await readJson<{ email?: unknown; password?: unknown }>(request);
  const email = normalizeEmail(body?.email);
  const password = typeof body?.password === "string" ? body.password : "";
  if (!email || !password || password.length > 200) return fail(400, "Enter your email and password.");

  const result = await checkLogin(s.kv, email, password);
  if (!result.ok) {
    return result.locked
      ? fail(429, "Too many wrong passwords. This account is locked for 15 minutes, or reset your password with your recovery code.")
      : fail(401, "That email and password don't match.");
  }
  const token = await createSession(s.kv, result.user.id);
  return reply(
    { user: { email: result.user.email, createdAt: result.user.createdAt } },
    200,
    { "set-cookie": sessionCookie(request, token) },
  );
}
