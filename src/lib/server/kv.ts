/**
 * The one place the server stores data: Upstash Redis in production, or an
 * in-memory map for local testing (GRADEPACE_STORE=memory). Everything else
 * (accounts, sessions, rate limits, saved courses, grade alerts) goes through here.
 */
import { Redis } from "@upstash/redis";

export interface KV {
  get<T>(key: string): Promise<T | null>;
  /** `ttl` is in seconds. */
  set(key: string, value: unknown, ttl?: number): Promise<void>;
  /** Sets only if the key doesn't exist yet. Returns true when it was set. */
  setNew(key: string, value: unknown, ttl?: number): Promise<boolean>;
  del(...keys: string[]): Promise<void>;
  /** Adds 1 and returns the new count; the key expires `ttl` seconds after it was first created. */
  incr(key: string, ttl: number): Promise<number>;
  sadd(key: string, member: string): Promise<void>;
  srem(key: string, member: string): Promise<void>;
  smembers(key: string): Promise<string[]>;
}

export function redisSettings() {
  const url = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN;
  return url && token ? { url, token } : null;
}

export const usingMemoryStore = () =>
  process.env.GRADEPACE_STORE === "memory" || process.env.GRADEPACE_PUSH_STORE === "memory";

function redisKV(url: string, token: string): KV {
  const r = new Redis({ url, token });
  return {
    get: (k) => r.get(k),
    async set(k, v, ttl) {
      if (ttl) await r.set(k, v, { ex: ttl });
      else await r.set(k, v);
    },
    async setNew(k, v, ttl) {
      const res = ttl ? await r.set(k, v, { nx: true, ex: ttl }) : await r.set(k, v, { nx: true });
      return res === "OK";
    },
    async del(...keys) {
      if (keys.length) await r.del(...keys);
    },
    async incr(k, ttl) {
      const n = await r.incr(k);
      if (n === 1) await r.expire(k, ttl);
      return n;
    },
    async sadd(k, m) {
      await r.sadd(k, m);
    },
    async srem(k, m) {
      await r.srem(k, m);
    },
    smembers: (k) => r.smembers(k),
  };
}

type Entry = { v: unknown; exp: number | null };
const mem = ((globalThis as { __gradepaceKV?: Map<string, Entry> }).__gradepaceKV ??= new Map());
const live = (k: string) => {
  const e = mem.get(k);
  if (e && e.exp !== null && e.exp <= Date.now()) {
    mem.delete(k);
    return undefined;
  }
  return e;
};
export const memoryKV: KV = {
  get: async <T>(k: string) => (live(k) ? (structuredClone(live(k)!.v) as T) : null),
  set: async (k, v, ttl) => void mem.set(k, { v: structuredClone(v), exp: ttl ? Date.now() + ttl * 1000 : null }),
  async setNew(k, v, ttl) {
    if (live(k)) return false;
    mem.set(k, { v: structuredClone(v), exp: ttl ? Date.now() + ttl * 1000 : null });
    return true;
  },
  del: async (...keys) => keys.forEach((k) => mem.delete(k)),
  async incr(k, ttl) {
    const e = live(k);
    const n = (typeof e?.v === "number" ? e.v : 0) + 1;
    mem.set(k, { v: n, exp: e?.exp ?? Date.now() + ttl * 1000 });
    return n;
  },
  async sadd(k, m) {
    const s = new Set((live(k)?.v as string[]) ?? []);
    s.add(m);
    mem.set(k, { v: [...s], exp: null });
  },
  async srem(k, m) {
    const s = new Set((live(k)?.v as string[]) ?? []);
    s.delete(m);
    mem.set(k, { v: [...s], exp: null });
  },
  smembers: async (k) => [...((live(k)?.v as string[]) ?? [])],
};

let cached: KV | null | undefined;
/** The server's store, or null when no database is configured. */
export function getKV(): KV | null {
  if (cached !== undefined) return cached;
  if (usingMemoryStore()) return (cached = memoryKV);
  const r = redisSettings();
  return (cached = r ? redisKV(r.url, r.token) : null);
}
