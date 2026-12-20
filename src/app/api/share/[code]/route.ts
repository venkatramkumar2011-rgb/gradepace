import { connection } from "next/server";
import { needKV } from "@/lib/server/guard";
import { clientIp, fail, limited, reply, tooMany } from "@/lib/server/http";
import { normalizeCode, sanitizeTemplate } from "@/lib/share";

/** The class setup behind a code. */
export async function GET(request: Request, ctx: { params: Promise<{ code: string }> }) {
  await connection();
  const g = needKV();
  if (!g.ok) return g.response;
  const wait = await limited(g.kv, "share-read", clientIp(request), 60, 600);
  if (wait) return tooMany(wait);
  const code = normalizeCode((await ctx.params).code);
  if (!code) return fail(400, "Class codes are 6 letters and numbers.");
  const template = sanitizeTemplate(await g.kv.get(`share:${code}`));
  if (!template) return fail(404, "No class has that code. Codes last 60 days.");
  return reply({ template });
}
