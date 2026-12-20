"use client";

/**
 * Saves a signed-in account's courses on the server (/api/state), with a copy
 * in this browser so the app still opens offline. Saves are batched (one
 * request after edits pause), and each save says which version it was based
 * on: if another device saved in between, the newer copy wins and is shown
 * here instead of being overwritten.
 */
import type { StorageAdapter } from "./storage";
import type { AppState } from "./types";

const CACHE = "gradepace:cache:state";

interface Cached {
  state: AppState;
  updatedAt: string | null;
  /** Edits made here that the server doesn't have yet (offline, or the tab closed mid-save). */
  dirty?: boolean;
}

function readCache(): Cached | null {
  try {
    return JSON.parse(window.localStorage.getItem(CACHE) ?? "null") as Cached | null;
  } catch {
    return null;
  }
}
function writeCache(c: Cached) {
  try {
    window.localStorage.setItem(CACHE, JSON.stringify(c));
  } catch {}
}

export function createServerAdapter(onSignedOut: () => void): StorageAdapter {
  let base: string | null = null;
  let pending: AppState | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let inFlight = false;
  const listeners = new Set<(s: AppState) => void>();

  async function flush() {
    if (!pending || inFlight) return;
    const state = pending;
    pending = null;
    inFlight = true;
    try {
      const res = await fetch("/api/state", {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ state, baseUpdatedAt: base }),
      });
      const data = (await res.json().catch(() => ({}))) as { updatedAt?: string; state?: AppState; conflict?: boolean };
      if (res.ok && data.updatedAt) {
        base = data.updatedAt;
        writeCache(pending ? { state: pending, updatedAt: base, dirty: true } : { state, updatedAt: base });
      } else if (res.status === 409 && data.state) {
        // Another device saved first: take its copy.
        base = data.updatedAt ?? null;
        writeCache({ state: data.state, updatedAt: base });
        if (!pending) listeners.forEach((l) => l(data.state!));
      } else if (res.status === 401) {
        onSignedOut();
      } else {
        pending ??= state; // try again with the next change or when back online
      }
    } catch {
      pending ??= state;
      writeCache({ state: pending, updatedAt: base, dirty: true }); // keep offline edits in this browser
    } finally {
      inFlight = false;
      if (pending) schedule(2000);
    }
  }

  function schedule(ms = 700) {
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => void flush(), ms);
  }

  if (typeof window !== "undefined") {
    window.addEventListener("online", () => pending && schedule(100));
    // Save right away if the tab is closed or hidden mid-edit.
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "hidden" && pending) void flush();
    });
  }

  return {
    async load() {
      try {
        const res = await fetch("/api/state", { cache: "no-store" });
        if (res.status === 401) {
          onSignedOut();
          return null;
        }
        if (!res.ok) throw new Error(String(res.status));
        const data = (await res.json()) as { state: AppState | null; updatedAt: string | null };
        base = data.updatedAt;
        // Edits made offline here, on top of the copy the server still has: keep them and send them.
        const cached = readCache();
        if (cached?.dirty && cached.updatedAt === data.updatedAt) {
          pending = cached.state;
          schedule(300);
          return cached.state;
        }
        if (data.state) writeCache({ state: data.state, updatedAt: base });
        return data.state;
      } catch {
        const cached = readCache(); // offline: show the last copy from this browser
        base = cached?.updatedAt ?? null;
        return cached?.state ?? null;
      }
    },
    async save(state) {
      pending = state;
      writeCache({ state, updatedAt: base, dirty: true });
      schedule();
    },
    async clear() {
      try {
        window.localStorage.removeItem(CACHE);
      } catch {}
    },
    onRemoteChange(l) {
      listeners.add(l);
      return () => listeners.delete(l);
    },
  };
}
