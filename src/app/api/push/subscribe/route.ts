import { randomBytes } from "node:crypto";
import { CanvasError, fetchCanvasCourse } from "@/lib/canvas";
import { pushConfig, sendPush, subscriptionGone } from "@/lib/push/config";
import { snapshotOf } from "@/lib/push/notify";
import { watchStore, type StoredSubscription, type Watch } from "@/lib/push/store";
import { needSameSite, needUser } from "@/lib/server/guard";
import { fail, limited, readJson, reply, tooMany } from "@/lib/server/http";
import { getCanvas } from "@/lib/server/userData";

export const maxDuration = 60;

const MAX_DEVICES_PER_ACCOUNT = 5;
const MAX_COURSES = 15;

function readSubscription(v: unknown): StoredSubscription | null {
  if (typeof v !== "object" || v === null) return null;
  const s = v as { endpoint?: unknown; keys?: { p256dh?: unknown; auth?: unknown } };
  if (typeof s.endpoint !== "string" || !/^https:\/\//.test(s.endpoint) || s.endpoint.length > 1000) return null;
  if (typeof s.keys?.p256dh !== "string" || typeof s.keys?.auth !== "string") return null;
  if (s.keys.p256dh.length > 200 || s.keys.auth.length > 100) return null;
  return { endpoint: s.endpoint, keys: { p256dh: s.keys.p256dh, auth: s.keys.auth } };
}

/**
 * Turns grade alerts on for this device, or updates which courses it watches.
 * Reads every course once so only grades posted from now on are announced.
 */
export async function POST(request: Request) {
  const blocked = needSameSite(request);
  if (blocked) return blocked;
  const g = await needUser(request);
  if (!g.ok) return g.response;
  if (!pushConfig().ready) return fail(503, "Phone notifications aren't set up on this server yet.");
  const wait = await limited(g.kv, "subscribe", g.user.id, 20, 3600);
  if (wait) return tooMany(wait);

  const body = await readJson<{ watchId?: unknown; subscription?: unknown; courseIds?: unknown; names?: unknown; timeZone?: unknown }>(request);
  const subscription = readSubscription(body?.subscription);
  if (!subscription) return fail(400, "This browser didn't provide a valid notification subscription.");
  const courseIds = Array.isArray(body?.courseIds)
    ? [...new Set(body.courseIds.map(String).filter((id) => /^\d{1,20}$/.test(id)))]
    : [];
  if (courseIds.length > MAX_COURSES) return fail(400, `Alerts cover up to ${MAX_COURSES} courses.`);
  const names = (typeof body?.names === "object" && body.names !== null ? body.names : {}) as Record<string, unknown>;
  const timeZone =
    typeof body?.timeZone === "string" && /^[A-Za-z_]+(\/[A-Za-z0-9_+-]+)*$/.test(body.timeZone) ? body.timeZone : undefined;

  // Canvas is only needed for grade alerts; due-date reminders work without it.
  const canvas = courseIds.length > 0 ? await getCanvas(g.kv, g.user.id) : null;
  if (courseIds.length > 0 && !canvas) return fail(400, "Connect Canvas first.");

  const store = watchStore(g.kv);
  const existingId = typeof body?.watchId === "string" && /^[A-Za-z0-9_-]{16,64}$/.test(body.watchId) ? body.watchId : null;
  const found = existingId ? await store.get(existingId) : null;
  const existing = found && found.userId === g.user.id ? found : null;
  if (!existing && (await store.forUser(g.user.id)).length >= MAX_DEVICES_PER_ACCOUNT) {
    return fail(429, `Alerts can be on for up to ${MAX_DEVICES_PER_ACCOUNT} devices per account. Turn them off on one first.`);
  }

  const courses: Watch["courses"] = {};
  try {
    for (const id of courseIds) {
      const label = typeof names[id] === "string" ? (names[id] as string).slice(0, 120) : "";
      const prev = existing?.courses[id];
      if (prev) {
        courses[id] = { ...prev, name: label || prev.name };
        continue;
      }
      const data = await fetchCanvasCourse(canvas!.baseUrl, canvas!.token, id);
      courses[id] = { ...snapshotOf(data), name: label || data.name };
    }
  } catch (err) {
    if (err instanceof CanvasError) return fail(err.status === 401 ? 401 : 502, err.message);
    return fail(502, "Couldn't reach Canvas. Try again in a minute.");
  }

  const watch: Watch = {
    id: existing?.id ?? randomBytes(18).toString("base64url"),
    userId: g.user.id,
    subscription,
    timeZone,
    courses,
    createdAt: existing?.createdAt ?? new Date().toISOString(),
    lastCheckedAt: existing?.lastCheckedAt ?? null,
    ...(existing?.reminded ? { reminded: existing.reminded } : {}),
  };

  if (!existing) {
    try {
      const n = courseIds.length;
      await sendPush(subscription, {
        title: n > 0 ? "Grade alerts are on" : "Reminders are on",
        body:
          n > 0
            ? `GradePace will tell you when grades or assignments are posted in ${n} Canvas course${n === 1 ? "" : "s"}, and remind you the evening before things are due.`
            : "GradePace will remind you the evening before things are due.",
        tag: "welcome",
        url: "/",
      });
    } catch (err) {
      console.error("[push] welcome notification failed:", err instanceof Error ? err.message : err);
      return fail(subscriptionGone(err) ? 410 : 502, "Couldn't send a test notification to this device. Try turning alerts off and on again.");
    }
  }

  await store.put(watch);
  return reply({ watchId: watch.id, courses: Object.keys(courses).length });
}
