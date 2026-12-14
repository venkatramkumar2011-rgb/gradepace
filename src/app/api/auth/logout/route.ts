import { currentUser, revokeSession, sessionCookie } from "@/lib/server/auth";
import { needSameSite } from "@/lib/server/guard";
import { reply } from "@/lib/server/http";
import { getKV } from "@/lib/server/kv";

export async function POST(request: Request) {
  const blocked = needSameSite(request);
  if (blocked) return blocked;
  const kv = getKV();
  const found = kv ? await currentUser(kv, request) : null;
  if (kv && found) await revokeSession(kv, found.user.id, found.sessionHash);
  return reply({ ok: true }, 200, { "set-cookie": sessionCookie(request, null) });
}
