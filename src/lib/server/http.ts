/**
 * Small request helpers shared by every API route: JSON replies, a
 * same-site check for anything that changes data, request size limits and
 * rate limits.
 */
import type { KV } from "./kv.ts";

export function reply(data: unknown, status = 200, headers: Record<string, string> = {}) {
  return Response.json(data, { status, headers: { "cache-control": "no-store", ...headers } });
}

export const fail = (status: number, error: string, extra: Record<string, unknown> = {}) =>
  reply({ error, ...extra }, status);

export function clientIp(request: Request): string {
  const fwd = request.headers.get("x-forwarded-for");
  return (fwd?.split(",")[0] || request.headers.get("x-real-ip") || "unknown").trim().slice(0, 64);
}

/**
 * Blocks cross-site form posts and scripts on other sites from acting with a
 * signed-in user's cookie: the request must come from this site's own pages.
 */
export function sameOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  const host = request.headers.get("x-forwarded-host") || request.headers.get("host");
  if (origin) {
    try {
      return new URL(origin).host === host;
    } catch {
      return false;
    }
  }
  // Browsers always send Origin on POST from scripts; when it's missing, require Fetch Metadata.
  return request.headers.get("sec-fetch-site") === "same-origin";
}

/** Reads a JSON body, refusing anything larger than `maxBytes`. Returns null when unreadable. */
export async function readJson<T>(request: Request, maxBytes = 64 * 1024): Promise<T | null> {
  const declared = Number(request.headers.get("content-length") || 0);
  if (declared > maxBytes) return null;
  try {
    const text = await request.text();
    if (text.length > maxBytes) return null;
    return JSON.parse(text) as T;
  } catch {
    return null;
  }
}

/** Fixed-window rate limit. Returns null when allowed, or seconds to wait. */
export async function limited(
  kv: KV | null,
  bucket: string,
  id: string,
  max: number,
  windowSec: number,
): Promise<number | null> {
  if (!kv) return null;
  const slot = Math.floor(Date.now() / 1000 / windowSec);
  const n = await kv.incr(`gradepace:rl:${bucket}:${id}:${slot}`, windowSec);
  if (n <= max) return null;
  return windowSec - (Math.floor(Date.now() / 1000) % windowSec);
}

export const tooMany = (retryAfter: number) =>
  reply(
    { error: `Too many attempts. Try again in ${retryAfter < 90 ? `${retryAfter} seconds` : `${Math.ceil(retryAfter / 60)} minutes`}.` },
    429,
    { "retry-after": String(retryAfter) },
  );
