import { connection } from "next/server";
import { needUser } from "@/lib/server/guard";
import { CalendarUrlError, fetchIcs, getExternalCalendar } from "@/lib/server/externalCalendar";
import { fail, limited, tooMany } from "@/lib/server/http";

export const maxDuration = 30;

/**
 * The connected calendar's .ics, fetched now for its signed-in owner. The
 * browser turns it into events in the viewer's own time zone. Nothing is kept
 * on the server.
 */
export async function GET(request: Request) {
  await connection();
  const g = await needUser(request);
  if (!g.ok) return g.response;
  const wait = await limited(g.kv, "external-calendar-load", g.user.id, 60, 3600);
  if (wait) return tooMany(wait);
  const c = await getExternalCalendar(g.kv, g.user.id);
  if (!c) return fail(404, "No calendar connected.", { connected: false });
  try {
    const ics = await fetchIcs(c.url);
    return new Response(ics, {
      headers: {
        "content-type": "text/calendar; charset=utf-8",
        "cache-control": "private, no-store",
        "x-robots-tag": "noindex",
      },
    });
  } catch (err) {
    if (err instanceof CalendarUrlError) return fail(502, err.message);
    return fail(502, "Couldn't load your calendar right now.");
  }
}
