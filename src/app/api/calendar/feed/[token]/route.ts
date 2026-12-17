import { connection } from "next/server";
import { toIcs } from "@/lib/calendar";
import { feedOwner } from "@/lib/server/calendarFeed";
import { needKV } from "@/lib/server/guard";
import { clientIp, limited, tooMany } from "@/lib/server/http";
import { getState } from "@/lib/server/userData";

/**
 * The account's calendar as an .ics file, for Google or Apple Calendar to
 * subscribe to. The secret token in the URL is the only key, so a wrong one
 * gets the same 404 as a link that was turned off.
 */
export async function GET(request: Request, ctx: { params: Promise<{ token: string }> }) {
  await connection();
  const s = needKV();
  if (!s.ok) return s.response;
  const wait = await limited(s.kv, "calendar-feed", clientIp(request), 120, 3600);
  if (wait) return tooMany(wait);
  const token = (await ctx.params).token.replace(/\.ics$/, "");
  const userId = await feedOwner(s.kv, token);
  if (!userId) return new Response("Not found", { status: 404, headers: { "cache-control": "no-store" } });
  const saved = await getState(s.kv, userId);
  const ics = toIcs(saved?.state ?? { courses: [] }, new Date());
  return new Response(ics, {
    headers: {
      "content-type": "text/calendar; charset=utf-8",
      "content-disposition": 'inline; filename="gradepace.ics"',
      "cache-control": "private, max-age=900",
      "x-robots-tag": "noindex",
    },
  });
}
