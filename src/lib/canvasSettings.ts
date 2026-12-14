"use client";

/**
 * Canvas connection saved in this browser. The token is kept only when the
 * user chooses to stay connected, which is what lets courses update on their own.
 */
export interface CanvasSettings {
  baseUrl?: string;
  token?: string;
  /** Keep linked courses updated automatically. Defaults to on when a token is saved. */
  autoSync?: boolean;
}

const KEY = "gradepace:canvas";

export function loadCanvasSettings(): CanvasSettings {
  try {
    return JSON.parse(window.localStorage.getItem(KEY) ?? "{}") as CanvasSettings;
  } catch {
    return {};
  }
}

export function saveCanvasSettings(value: CanvasSettings) {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(value));
  } catch {}
  window.dispatchEvent(new Event("gradepace:canvas-settings"));
}

export async function callCanvas<T>(body: Record<string, unknown>): Promise<T> {
  let res: Response;
  try {
    res = await fetch("/api/canvas", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
  } catch {
    throw new CanvasCallError("Couldn't reach the GradePace server. Is it still running?", 0);
  }
  const data = (await res.json().catch(() => ({}))) as T & { error?: string; signIn?: boolean; needsConnect?: boolean };
  if (!res.ok) {
    throw new CanvasCallError(data.error ?? "Canvas request failed.", res.status, {
      signIn: Boolean(data.signIn),
      needsConnect: Boolean(data.needsConnect),
    });
  }
  return data;
}

export class CanvasCallError extends Error {
  status: number;
  /** GradePace (not Canvas) says the user isn't signed in any more. */
  signIn: boolean;
  /** Signed in, but no Canvas connection is saved for the account. */
  needsConnect: boolean;
  constructor(message: string, status: number, flags: { signIn?: boolean; needsConnect?: boolean } = {}) {
    super(message);
    this.status = status;
    this.signIn = Boolean(flags.signIn);
    this.needsConnect = Boolean(flags.needsConnect);
  }
}

/** For accounts: is Canvas connected, and to which school? */
export async function canvasStatus(): Promise<{ connected: boolean; baseUrl: string | null }> {
  try {
    const res = await fetch("/api/canvas", { cache: "no-store" });
    if (!res.ok) return { connected: false, baseUrl: null };
    const d = (await res.json()) as { connected?: boolean; baseUrl?: string | null };
    return { connected: Boolean(d.connected), baseUrl: d.baseUrl ?? null };
  } catch {
    return { connected: false, baseUrl: null };
  }
}
