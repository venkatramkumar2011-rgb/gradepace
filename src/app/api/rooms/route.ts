import { connection } from "next/server";
import { needKV, needSameSite } from "@/lib/server/guard";
import { clientIp, fail, limited, reply, tooMany } from "@/lib/server/http";
import { ROOM_TTL_SEC, type Room } from "@/lib/rooms";
import { newShareCode } from "@/lib/share";

/** Opens a new study room and returns its code. */
export async function POST(request: Request) {
  await connection();
  const blocked = needSameSite(request);
  if (blocked) return blocked;
  const g = needKV();
  if (!g.ok) return g.response;
  const wait = await limited(g.kv, "room-new", clientIp(request), 10, 3600);
  if (wait) return tooMany(wait);
  for (let i = 0; i < 5; i++) {
    const code = newShareCode((n) => crypto.getRandomValues(new Uint32Array(1))[0] % n);
    const room: Room = { code, members: {} };
    if (await g.kv.setNew(`room:${code}`, room, ROOM_TTL_SEC)) return reply({ code });
  }
  return fail(503, "Couldn't open a room just now. Try again.");
}
