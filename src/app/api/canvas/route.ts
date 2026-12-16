import { connection } from "next/server";
import {
  CanvasError, canvasGetAll, fetchCanvasCourse, mapCanvasCourses, normalizeCanvasBaseUrl,
  type RawCanvasCourse,
} from "@/lib/canvas";
import { dropUserCanvasWatches, resumeUserWatches } from "@/lib/push/store";
import { currentUser } from "@/lib/server/auth";
import { needSameSite } from "@/lib/server/guard";
import { fail, limited, readJson, reply, tooMany } from "@/lib/server/http";
import { getKV } from "@/lib/server/kv";
import { canEncrypt, clearCanvas, getCanvas, setCanvas } from "@/lib/server/userData";

export const maxDuration = 60;

/**
 * Server-side proxy to a student's Canvas site (browsers can't call the
 * Canvas API directly).
 *
 * With accounts (a database is configured), the access token is saved to the
 * signed-in account, encrypted, and never sent back to the browser. Without a
 * database (running locally on a laptop), the browser sends the token with
 * each request and nothing is stored.
 */
const listCourses = (baseUrl: string, token: string) =>
  canvasGetAll<RawCanvasCourse>(
    baseUrl,
    "/api/v1/courses?enrollment_type=student&enrollment_state=active&include[]=term&per_page=100",
    token,
  ).then(mapCanvasCourses);

function readToken(v: unknown): string {
  const token = typeof v === "string" ? v.trim() : "";
  if (!token || /\s/.test(token) || token.length > 512) throw new CanvasError("Paste your Canvas access token.", 400);
  return token;
}

/** Is Canvas connected for the signed-in account? */
export async function GET(request: Request) {
  await connection();
  const kv = getKV();
  if (!kv) return reply({ mode: "local" });
  const found = await currentUser(kv, request);
  if (!found) return fail(401, "Please sign in.", { signIn: true });
  const c = await getCanvas(kv, found.user.id);
  return reply({ mode: "account", connected: Boolean(c), baseUrl: c?.baseUrl ?? null, connectedAt: c?.connectedAt ?? null });
}

export async function POST(request: Request) {
  const blocked = needSameSite(request);
  if (blocked) return blocked;
  const body = await readJson<{ baseUrl?: unknown; token?: unknown; action?: unknown; courseId?: unknown }>(request, 8 * 1024);
  if (!body) return fail(400, "Could not read the request.");

  const kv = getKV();
  try {
    // ----- local mode: no accounts on this server -----
    if (!kv) {
      const baseUrl = normalizeCanvasBaseUrl(typeof body.baseUrl === "string" ? body.baseUrl : "");
      const token = readToken(body.token);
      if (body.action === "courses" || body.action === "connect") {
        return reply({ baseUrl, courses: await listCourses(baseUrl, token) });
      }
      if (body.action === "course") {
        return reply({ baseUrl, course: await fetchCanvasCourse(baseUrl, token, String(body.courseId ?? "")) });
      }
      throw new CanvasError("Unknown action.", 400);
    }

    // ----- account mode -----
    const found = await currentUser(kv, request);
    if (!found) return fail(401, "Please sign in.", { signIn: true });
    const userId = found.user.id;
    const wait = await limited(kv, "canvas", userId, 150, 600);
    if (wait) return tooMany(wait);

    if (body.action === "connect") {
      if (!canEncrypt()) return fail(503, "This server is missing TOKEN_ENCRYPTION_KEY, so it can't save Canvas connections.");
      const baseUrl = normalizeCanvasBaseUrl(typeof body.baseUrl === "string" ? body.baseUrl : "");
      const token = readToken(body.token);
      const courses = await listCourses(baseUrl, token); // proves the token works before saving it
      await setCanvas(kv, userId, baseUrl, token);
      await resumeUserWatches(kv, userId);
      return reply({ baseUrl, courses });
    }
    if (body.action === "disconnect") {
      await clearCanvas(kv, userId);
      await dropUserCanvasWatches(kv, userId);
      return reply({ ok: true });
    }

    const canvas = await getCanvas(kv, userId);
    if (!canvas) return fail(409, "Connect Canvas first.", { needsConnect: true });
    if (body.action === "courses") {
      return reply({ baseUrl: canvas.baseUrl, courses: await listCourses(canvas.baseUrl, canvas.token) });
    }
    if (body.action === "course") {
      return reply({ baseUrl: canvas.baseUrl, course: await fetchCanvasCourse(canvas.baseUrl, canvas.token, String(body.courseId ?? "")) });
    }
    throw new CanvasError("Unknown action.", 400);
  } catch (err) {
    if (err instanceof CanvasError) return fail(err.status, err.message);
    console.error("[canvas] request failed:", err instanceof Error ? err.message : "unknown error");
    return fail(500, "Something went wrong talking to Canvas.");
  }
}
