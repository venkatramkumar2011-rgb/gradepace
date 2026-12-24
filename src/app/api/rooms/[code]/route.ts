import { connection } from "next/server";
import { needKV, needSameSite } from "@/lib/server/guard";
import { clientIp, fail, limited, readJson, reply, tooMany } from "@/lib/server/http";
import { ADDRESS_CHECK_INS, ROOM_TTL_SEC, checkIn, leave, roomView, sanitizeCheckIn, type Room } from "@/lib/rooms";
import { normalizeCode } from "@/lib/share";

type Ctx = { params: Promise<{ code: string }> };

async function open(ctx: Ctx) {
  const g = needKV();
  if (!g.ok) return { error: g.response } as const;
  const code = normalizeCode((await ctx.params).code);
  if (!code) return { error: fail(400, "Room codes are 6 letters and numbers.") } as const;
  const room = await g.kv.get<Room>(`room:${code}`);
  if (!room || typeof room !== "object" || typeof room.members !== "object") {
    return { error: fail(404, "That room is closed or doesn't exist.") } as const;
  }
  return { kv: g.kv, code, room } as const;
}

/** Who's in the room and who's focusing. */
export async function GET(request: Request, ctx: Ctx) {
  await connection();
  const r = await open(ctx);
  if ("error" in r) return r.error;
  const wait = await limited(r.kv, "room-read", clientIp(request), 240, 600);
  if (wait) return tooMany(wait);
  return reply({ code: r.code, members: roomView(r.room, Date.now()) });
}

/** Check in: your name and when your focus ends. Every 15 seconds while the room is open. */
export async function POST(request: Request, ctx: Ctx) {
  await connection();
  const blocked = needSameSite(request);
  if (blocked) return blocked;
  const r = await open(ctx);
  if ("error" in r) return r.error;
  const wait = await limited(r.kv, "room-in", clientIp(request), ADDRESS_CHECK_INS, 600);
  if (wait) return tooMany(wait);
  // A closing page leaves with navigator.sendBeacon, which can only POST.
  const params = new URL(request.url).searchParams;
  if (params.get("leave") === "1") {
    await r.kv.set(`room:${r.code}`, leave(r.room, params.get("id") ?? ""), ROOM_TTL_SEC);
    return reply({ ok: true });
  }
  const now = Date.now();
  const me = sanitizeCheckIn(await readJson(request, 2048), now);
  if (!me) return fail(400, "That check-in didn't make sense.");
  const next = checkIn(r.room, me, now);
  if (!next) return fail(409, "This room is full.");
  await r.kv.set(`room:${r.code}`, next, ROOM_TTL_SEC);
  return reply({ code: r.code, members: roomView(next, now) });
}

/** Leave the room. */
export async function DELETE(request: Request, ctx: Ctx) {
  await connection();
  const blocked = needSameSite(request);
  if (blocked) return blocked;
  const r = await open(ctx);
  if ("error" in r) return r.error;
  const id = new URL(request.url).searchParams.get("id") ?? "";
  await r.kv.set(`room:${r.code}`, leave(r.room, id), ROOM_TTL_SEC);
  return reply({ ok: true });
}
