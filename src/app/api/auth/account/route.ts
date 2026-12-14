import { connection } from "next/server";
import { removeUserWatches } from "@/lib/push/store";
import { deleteUser, sessionCookie, verifyPassword } from "@/lib/server/auth";
import { needSameSite, needUser } from "@/lib/server/guard";
import { fail, limited, readJson, reply, tooMany } from "@/lib/server/http";
import { getCanvas, getState } from "@/lib/server/userData";

/** Download everything stored for this account (no password or token). */
export async function GET(request: Request) {
  await connection();
  const g = await needUser(request);
  if (!g.ok) return g.response;
  const saved = await getState(g.kv, g.user.id);
  const canvas = await getCanvas(g.kv, g.user.id);
  return reply(
    {
      app: "gradepace",
      exportedAt: new Date().toISOString(),
      account: { email: g.user.email, createdAt: g.user.createdAt },
      canvas: canvas ? { baseUrl: canvas.baseUrl, connectedAt: canvas.connectedAt } : null,
      ...(saved?.state ?? { version: 1, weeklyStudyBudget: 15, courses: [] }),
    },
    200,
    { "content-disposition": 'attachment; filename="gradepace-account-export.json"' },
  );
}

/** Permanently delete the account and everything stored with it. Needs the password. */
export async function DELETE(request: Request) {
  const blocked = needSameSite(request);
  if (blocked) return blocked;
  const g = await needUser(request);
  if (!g.ok) return g.response;
  const wait = await limited(g.kv, "delete", g.user.id, 5, 900);
  if (wait) return tooMany(wait);
  const body = await readJson<{ password?: unknown }>(request);
  if (typeof body?.password !== "string" || !(await verifyPassword(body.password, g.user.passwordHash))) {
    return fail(401, "That password isn't right.");
  }
  await removeUserWatches(g.kv, g.user.id);
  await deleteUser(g.kv, g.user);
  return reply({ ok: true }, 200, { "set-cookie": sessionCookie(request, null) });
}
