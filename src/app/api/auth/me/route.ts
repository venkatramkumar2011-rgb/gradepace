import { connection } from "next/server";
import { currentUser } from "@/lib/server/auth";
import { reply } from "@/lib/server/http";
import { getKV } from "@/lib/server/kv";

/** Who is signed in, and whether this server supports accounts at all. */
export async function GET(request: Request) {
  await connection(); // per request, never baked in at build time
  const kv = getKV();
  const found = kv ? await currentUser(kv, request) : null;
  return reply({
    accounts: Boolean(kv),
    user: found ? { email: found.user.email, createdAt: found.user.createdAt } : null,
  });
}
