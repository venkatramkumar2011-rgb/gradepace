import { connection } from "next/server";
import { needSameSite, needUser } from "@/lib/server/guard";
import {
  CalendarUrlError, calendarName, checkCalendarUrl, clearExternalCalendar, fetchIcs, getExternalCalendar,
  setExternalCalendar,
} from "@/lib/server/externalCalendar";
import { fail, limited, readJson, reply, tooMany } from "@/lib/server/http";
import { canEncrypt } from "@/lib/server/userData";

export const maxDuration = 30;

/** Is another calendar (Google, Apple, Outlook) shown in GradePace? Never returns its address. */
export async function GET(request: Request) {
  await connection();
  const g = await needUser(request);
  if (!g.ok) return g.response;
  const c = await getExternalCalendar(g.kv, g.user.id);
  return reply(c ? { connected: true, provider: c.provider, name: c.name, addedAt: c.addedAt } : { connected: false });
}

/** Connect a calendar by its private iCal address. Checks that it loads before saving it. */
export async function POST(request: Request) {
  const blocked = needSameSite(request);
  if (blocked) return blocked;
  const g = await needUser(request);
  if (!g.ok) return g.response;
  if (!canEncrypt()) return fail(503, "This server is missing TOKEN_ENCRYPTION_KEY, so it can't save calendar addresses.");
  const wait = await limited(g.kv, "external-calendar-connect", g.user.id, 10, 3600);
  if (wait) return tooMany(wait);

  const body = await readJson<{ url?: unknown }>(request, 8 * 1024);
  try {
    const { url, provider } = checkCalendarUrl(body?.url);
    const ics = await fetchIcs(url);
    const name = calendarName(ics);
    await setExternalCalendar(g.kv, g.user.id, url, provider, name);
    return reply({ connected: true, provider, name });
  } catch (err) {
    if (err instanceof CalendarUrlError) return fail(400, err.message);
    console.error("[calendar] connect failed:", err instanceof Error ? err.message : "unknown");
    return fail(500, "Couldn't connect that calendar. Try again.");
  }
}

/** Stop showing it, and delete the saved address. */
export async function DELETE(request: Request) {
  const blocked = needSameSite(request);
  if (blocked) return blocked;
  const g = await needUser(request);
  if (!g.ok) return g.response;
  await clearExternalCalendar(g.kv, g.user.id);
  return reply({ connected: false });
}
