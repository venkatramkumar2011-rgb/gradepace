/**
 * One scheduled check for one device: fetch each watched Canvas course, notify
 * about new grades and assignments, remember what was seen. Dependencies are
 * passed in, so this is unit tested without Canvas or a push service.
 */
import type { AppState, CanvasCourseData } from "../types.ts";
import { buildNotification, diffCourse, snapshotOf, type PushPayload } from "./notify.ts";
import { dueReminder } from "./reminders.ts";
import type { Watch } from "./store.ts";

export interface CheckDeps {
  fetchCourse(baseUrl: string, token: string, courseId: string): Promise<CanvasCourseData>;
  send(watch: Watch, payload: PushPayload): Promise<void>;
  /** The account's Canvas connection, or null when it has none any more. */
  getCanvas(watch: Watch): Promise<{ baseUrl: string; token: string } | null>;
  /** The account's saved classes, for due-date reminders. */
  getState?(watch: Watch): Promise<AppState | null>;
  isGone(err: unknown): boolean;
  now(): Date;
}

export type CheckResult =
  | { kind: "updated"; watch: Watch; sent: number }
  | { kind: "remove"; reason: string };

const canvasStatus = (err: unknown) =>
  typeof err === "object" && err !== null && "status" in err ? Number((err as { status: unknown }).status) : 0;

export async function checkWatch(input: Watch, deps: CheckDeps): Promise<CheckResult> {
  const watch: Watch = structuredClone(input);
  let sent = 0;
  const send = async (payload: PushPayload): Promise<boolean> => {
    try {
      await deps.send(watch, payload);
      sent++;
      return true;
    } catch (err) {
      if (deps.isGone(err)) return false;
      throw err;
    }
  };

  // Canvas grade alerts, for devices that watch Canvas courses.
  if (!watch.needsReconnect && Object.keys(watch.courses).length > 0) {
    const canvas = await deps.getCanvas(watch);
    if (!canvas) {
      watch.courses = {}; // Canvas gone: keep the device for due-date reminders
    } else {
      const { baseUrl, token } = canvas;
      for (const courseId of Object.keys(watch.courses)) {
        let data: CanvasCourseData;
        try {
          data = await deps.fetchCourse(baseUrl, token, courseId);
        } catch (err) {
          const status = canvasStatus(err);
          if (status === 401 || status === 403) {
            watch.needsReconnect = true;
            const ok = await send({
              title: "GradePace can't reach Canvas",
              body: "Your Canvas access token stopped working. Open GradePace and reconnect Canvas to keep getting grade alerts.",
              tag: "reconnect",
              url: "/",
            });
            if (!ok) return { kind: "remove", reason: "subscription gone" };
            break;
          }
          if (status === 404) {
            delete watch.courses[courseId]; // course ended or was removed from Canvas
            continue;
          }
          watch.failures = (watch.failures ?? 0) + 1;
          continue; // Canvas hiccup: try this course again next time
        }
        const prev = watch.courses[courseId];
        const payload = buildNotification(courseId, prev?.name || data.name, diffCourse(prev, data), watch.timeZone);
        if (payload && !(await send(payload))) return { kind: "remove", reason: "subscription gone" };
        watch.courses[courseId] = { ...snapshotOf(data), name: prev?.name || data.name };
      }
    }
  }

  // Evening-before reminders from the account's saved classes (any source).
  if (deps.getState) {
    const r = dueReminder(await deps.getState(watch), deps.now(), watch.timeZone, watch.reminded);
    watch.reminded = r.reminded;
    if (r.payload && !(await send(r.payload))) return { kind: "remove", reason: "subscription gone" };
  }

  watch.lastCheckedAt = deps.now().toISOString();
  return { kind: "updated", watch, sent };
}
