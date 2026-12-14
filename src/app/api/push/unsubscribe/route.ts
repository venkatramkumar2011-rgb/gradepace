import { watchStore } from "@/lib/push/store";
import { needSameSite, needUser } from "@/lib/server/guard";
import { readJson, reply } from "@/lib/server/http";

/** Turns grade alerts off for one device. */
export async function POST(request: Request) {
  const blocked = needSameSite(request);
  if (blocked) return blocked;
  const g = await needUser(request);
  if (!g.ok) return g.response;
  const body = await readJson<{ watchId?: unknown }>(request);
  const id = typeof body?.watchId === "string" && /^[A-Za-z0-9_-]{16,64}$/.test(body.watchId) ? body.watchId : "";
  const store = watchStore(g.kv);
  const w = id ? await store.get(id) : null;
  if (w && w.userId === g.user.id) await store.remove(id);
  return reply({ ok: true });
}
