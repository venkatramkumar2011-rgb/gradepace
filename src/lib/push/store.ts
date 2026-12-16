/**
 * Devices that asked for grade alerts. Each belongs to an account; the Canvas
 * token comes from that account (see src/lib/server/userData.ts), so
 * reconnecting Canvas once fixes alerts on every device.
 */
import { userKeys } from "../server/auth.ts";
import { getKV, type KV } from "../server/kv.ts";
import type { CourseSnapshot } from "./notify.ts";

export interface StoredSubscription {
  endpoint: string;
  keys: { p256dh: string; auth: string };
}

export interface Watch {
  /** Random id that only the device knows. */
  id: string;
  userId: string;
  subscription: StoredSubscription;
  /** The device's time zone, for due dates in notifications. */
  timeZone?: string;
  courses: Record<string, CourseSnapshot>;
  createdAt: string;
  lastCheckedAt: string | null;
  /** Canvas rejected the token; stop checking until the account reconnects. */
  needsReconnect?: boolean;
  failures?: number;
  /** Due-date reminders already sent: "courseId:assignmentId" → due date. */
  reminded?: Record<string, string>;
}

export interface WatchStore {
  get(id: string): Promise<Watch | null>;
  put(watch: Watch): Promise<void>;
  remove(id: string): Promise<void>;
  ids(): Promise<string[]>;
  forUser(userId: string): Promise<string[]>;
}

const INDEX = "gradepace:watches";
const keyOf = (id: string) => `gradepace:watch:${id}`;

export function watchStore(kv: KV): WatchStore {
  return {
    get: (id) => kv.get<Watch>(keyOf(id)),
    async put(w) {
      await kv.set(keyOf(w.id), w);
      await kv.sadd(INDEX, w.id);
      await kv.sadd(userKeys.watches(w.userId), w.id);
    },
    async remove(id) {
      const w = await kv.get<Watch>(keyOf(id));
      await kv.del(keyOf(id));
      await kv.srem(INDEX, id);
      if (w) await kv.srem(userKeys.watches(w.userId), id);
    },
    ids: () => kv.smembers(INDEX),
    forUser: (userId) => kv.smembers(userKeys.watches(userId)),
  };
}

export function getWatchStore(): WatchStore | null {
  const kv = getKV();
  return kv ? watchStore(kv) : null;
}

/** Remove all of an account's devices (account deleted, Canvas disconnected). */
export async function removeUserWatches(kv: KV, userId: string) {
  const store = watchStore(kv);
  for (const id of await store.forUser(userId)) await store.remove(id);
}

/** Canvas disconnected: stop grade alerts but keep each device for due-date reminders. */
export async function dropUserCanvasWatches(kv: KV, userId: string) {
  const store = watchStore(kv);
  for (const id of await store.forUser(userId)) {
    const w = await store.get(id);
    if (w) await store.put({ ...w, courses: {}, needsReconnect: false });
  }
}

/** After reconnecting Canvas: resume checks on all of the account's devices. */
export async function resumeUserWatches(kv: KV, userId: string) {
  const store = watchStore(kv);
  for (const id of await store.forUser(userId)) {
    const w = await store.get(id);
    if (w?.needsReconnect) await store.put({ ...w, needsReconnect: false });
  }
}
