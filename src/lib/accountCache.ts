/**
 * What this browser keeps for a signed-in account, so the app opens offline:
 * the last copy of the courses, who they belong to, and a connected
 * calendar's events. All of it goes on sign-out.
 *
 * One exception: edits the server doesn't have yet. When a sign-in just runs
 * out (30 days, or signed out from another device), they wait here for the
 * same person to sign back in. Nobody else signing in here sees or sends them.
 */
import type { AppState } from "./types.ts";

const PREFIX = "gradepace:cache:";
const STATE = `${PREFIX}state`;
const USER = `${PREFIX}user`;
const PUSH = "gradepace:push";

export interface CachedState {
  state: AppState;
  updatedAt: string | null;
  /** Edits made here that the server doesn't have yet (offline, or the tab closed mid-save). */
  dirty?: boolean;
  /** The account's email. Copies saved before December 2026 don't have it. */
  owner?: string;
}

function read<T>(key: string, store: Storage): T | null {
  try {
    return JSON.parse(store.getItem(key) ?? "null") as T | null;
  } catch {
    return null;
  }
}

/** The saved courses, if they're this account's. */
export function readStateCache(owner: string, store: Storage = window.localStorage): CachedState | null {
  const c = read<CachedState>(STATE, store);
  return c && (!c.owner || c.owner === owner) ? c : null;
}

export function writeStateCache(c: CachedState & { owner: string }, store: Storage = window.localStorage) {
  try {
    store.setItem(STATE, JSON.stringify(c));
  } catch {}
}

export function clearStateCache(store: Storage = window.localStorage) {
  try {
    store.removeItem(STATE);
  } catch {}
}

/** Removes everything kept for an account. `keepUnsent` holds on to edits the server never got (see above). */
export function clearAccountCache({ keepUnsent = false } = {}, store: Storage = window.localStorage) {
  try {
    const courses = read<CachedState>(STATE, store);
    const owner = courses?.owner ?? read<{ email?: string }>(USER, store)?.email;
    const keep = keepUnsent && courses?.dirty && owner ? { ...courses, owner } : null;
    const keys = Array.from({ length: store.length }, (_, i) => store.key(i)!);
    for (const k of keys) {
      if ((k.startsWith(PREFIX) && !(keep && k === STATE)) || k === PUSH) store.removeItem(k);
    }
    if (keep) writeStateCache(keep, store);
  } catch {}
}
