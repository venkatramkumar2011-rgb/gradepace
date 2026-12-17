import { connection } from "next/server";
import { needSameSite, needUser } from "@/lib/server/guard";
import { limited, reply, tooMany } from "@/lib/server/http";
import { feedToken, newFeed, turnOffFeed } from "@/lib/server/calendarFeed";

/** The signed-in account's private calendar link token, or null when it has none. */
export async function GET(request: Request) {
  await connection();
  const g = await needUser(request);
  if (!g.ok) return g.response;
  return reply({ token: await feedToken(g.kv, g.user.id) });
}

/** Makes a calendar link, replacing any old one. */
export async function POST(request: Request) {
  const blocked = needSameSite(request);
  if (blocked) return blocked;
  const g = await needUser(request);
  if (!g.ok) return g.response;
  const wait = await limited(g.kv, "calendar-link", g.user.id, 10, 3600);
  if (wait) return tooMany(wait);
  return reply({ token: await newFeed(g.kv, g.user.id) });
}

/** Turns the calendar link off. */
export async function DELETE(request: Request) {
  const blocked = needSameSite(request);
  if (blocked) return blocked;
  const g = await needUser(request);
  if (!g.ok) return g.response;
  await turnOffFeed(g.kv, g.user.id);
  return reply({ token: null });
}
