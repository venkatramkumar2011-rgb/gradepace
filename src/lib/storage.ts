import type { AppState } from "./types";

/**
 * Persistence boundary. The store only talks to this interface, so moving to
 * Supabase/Postgres means writing another adapter (async load/save against
 * courses, categories and assignments tables) and swapping it in store.tsx.
 */
export interface StorageAdapter {
  load(): Promise<AppState | null>;
  save(state: AppState): Promise<void>;
  clear(): Promise<void>;
  /** Optional: called when a newer copy arrives from elsewhere (another device). */
  onRemoteChange?(listener: (state: AppState) => void): () => void;
}

const KEY = "gradepace:v1";

/** Read this browser's saved courses without going through the store. */
export function readLocalState(): AppState | null {
  try {
    const raw = window.localStorage.getItem(KEY);
    const parsed = raw ? (JSON.parse(raw) as AppState) : null;
    return parsed?.version === 1 && Array.isArray(parsed.courses) ? parsed : null;
  } catch {
    return null;
  }
}

export const localStorageAdapter: StorageAdapter = {
  async load() {
    try {
      const raw = window.localStorage.getItem(KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as AppState;
      if (parsed?.version !== 1 || !Array.isArray(parsed.courses)) return null;
      return parsed;
    } catch {
      return null;
    }
  },
  async save(state) {
    try {
      window.localStorage.setItem(KEY, JSON.stringify(state));
    } catch {
      // Storage full or blocked (private mode): the app keeps working in memory.
    }
  },
  async clear() {
    try {
      window.localStorage.removeItem(KEY);
    } catch {}
  },
};
