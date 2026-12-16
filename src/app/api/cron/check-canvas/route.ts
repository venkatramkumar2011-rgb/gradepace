import { timingSafeEqual } from "node:crypto";
import { fetchCanvasCourse } from "@/lib/canvas";
import { checkWatch } from "@/lib/push/check";
import { pushConfig, sendPush, subscriptionGone } from "@/lib/push/config";
import { getWatchStore } from "@/lib/push/store";
import { getKV } from "@/lib/server/kv";
import { getCanvas, getState } from "@/lib/server/userData";

export const maxDuration = 60;
const BUDGET_MS = 50_000;
const PARALLEL = 4;

function authorized(request: Request): boolean {
  const secret = process.env.CRON_SECRET ?? "";
  const header = request.headers.get("authorization") ?? "";
  const given = header.startsWith("Bearer ") ? header.slice(7) : "";
  const a = Buffer.from(given);
  const b = Buffer.from(secret);
  return secret.length >= 16 && a.length === b.length && timingSafeEqual(a, b);
}

/**
 * Called every 15 minutes by a scheduler (cron-job.org). Checks each device's
 * Canvas courses and sends a notification for anything newly posted, plus an
 * evening reminder for work due tomorrow.
 */
async function handle(request: Request) {
  if (!authorized(request)) return Response.json({ error: "Unauthorized" }, { status: 401 });
  const cfg = pushConfig();
  const store = getWatchStore();
  if (!cfg.ready || !store) {
    return Response.json({ error: "Notifications aren't set up.", missing: cfg.missing }, { status: 503 });
  }

  const started = Date.now();
  // Least recently checked first, so a slow run never starves the same devices.
  const watches = (await Promise.all((await store.ids()).map((id) => store.get(id))))
    .filter((w) => w !== null)
    .sort((a, b) => (a.lastCheckedAt ?? "").localeCompare(b.lastCheckedAt ?? ""));

  const summary = { devices: watches.length, checked: 0, notifications: 0, removed: 0, errors: 0, skipped: 0 };
  let next = 0;
  async function worker() {
    while (next < watches.length) {
      const watch = watches[next++];
      if (Date.now() - started > BUDGET_MS) {
        summary.skipped++;
        continue;
      }
      try {
        const result = await checkWatch(watch, {
          fetchCourse: (baseUrl, token, id) => fetchCanvasCourse(baseUrl, token, id),
          send: (w, payload) => sendPush(w.subscription, payload),
          getCanvas: (w) => getCanvas(getKV()!, w.userId),
          getState: async (w) => (await getState(getKV()!, w.userId))?.state ?? null,
          isGone: subscriptionGone,
          now: () => new Date(),
        });
        if (result.kind === "remove") {
          await store!.remove(watch.id);
          summary.removed++;
        } else {
          await store!.put(result.watch);
          summary.checked++;
          summary.notifications += result.sent;
        }
      } catch (err) {
        summary.errors++;
        console.error("[cron] check failed:", err instanceof Error ? err.message : err);
      }
    }
  }
  await Promise.all(Array.from({ length: PARALLEL }, worker));
  return Response.json(summary, { headers: { "cache-control": "no-store" } });
}

export const GET = handle;
export const POST = handle;
