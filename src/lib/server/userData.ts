/** Per-account data: saved courses and the (encrypted) Canvas connection. */
import { sanitizeState } from "../backup.ts";
import { decryptSecret, encryptSecret } from "../push/crypto.ts";
import type { AppState } from "../types.ts";
import { userKeys } from "./auth.ts";
import type { KV } from "./kv.ts";

export interface SavedState {
  state: AppState;
  updatedAt: string;
}

export const getState = (kv: KV, userId: string) => kv.get<SavedState>(userKeys.state(userId));

export async function putState(kv: KV, userId: string, raw: unknown): Promise<SavedState> {
  const saved: SavedState = { state: sanitizeState(raw), updatedAt: new Date().toISOString() };
  await kv.set(userKeys.state(userId), saved);
  return saved;
}

interface StoredCanvas {
  baseUrl: string;
  tokenEnc: string;
  connectedAt: string;
}

export async function getCanvas(kv: KV, userId: string): Promise<{ baseUrl: string; token: string; connectedAt: string } | null> {
  const c = await kv.get<StoredCanvas>(userKeys.canvas(userId));
  if (!c) return null;
  try {
    return { baseUrl: c.baseUrl, token: decryptSecret(c.tokenEnc), connectedAt: c.connectedAt };
  } catch {
    return null; // encryption key changed: the user reconnects
  }
}

export const canEncrypt = () => Buffer.from(process.env.TOKEN_ENCRYPTION_KEY ?? "", "base64").length === 32;

export async function setCanvas(kv: KV, userId: string, baseUrl: string, token: string) {
  const value: StoredCanvas = { baseUrl, tokenEnc: encryptSecret(token), connectedAt: new Date().toISOString() };
  await kv.set(userKeys.canvas(userId), value);
}

export const clearCanvas = (kv: KV, userId: string) => kv.del(userKeys.canvas(userId));
