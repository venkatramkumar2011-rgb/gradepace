import { connection } from "next/server";
import { needKV, needSameSite } from "@/lib/server/guard";
import { clientIp, fail, limited, readJson, reply, tooMany } from "@/lib/server/http";
import { newShareCode, sanitizeTemplate } from "@/lib/share";

/** Class codes last 60 days. */
const TTL = 60 * 24 * 3600;

/** Saves a class setup (no grades) and returns a short code for friends in the same class. */
export async function POST(request: Request) {
  await connection();
  const blocked = needSameSite(request);
  if (blocked) return blocked;
  const g = needKV();
  if (!g.ok) return g.response;
  const wait = await limited(g.kv, "share", clientIp(request), 20, 3600);
  if (wait) return tooMany(wait);
  const template = sanitizeTemplate(await readJson(request, 128 * 1024));
  if (!template) return fail(400, "That class couldn't be shared.");
  for (let i = 0; i < 5; i++) {
    const code = newShareCode((n) => crypto.getRandomValues(new Uint32Array(1))[0] % n);
    if (await g.kv.setNew(`share:${code}`, template, TTL)) return reply({ code, days: TTL / 86400 });
  }
  return fail(503, "Couldn't make a code just now. Try again.");
}
