import { connection } from "next/server";
import { pushConfig } from "@/lib/push/config";

/** Tells the app whether phone notifications are set up on this server. */
export async function GET() {
  await connection(); // read the environment per request, not once at build time
  const cfg = pushConfig();
  return Response.json(
    { enabled: cfg.ready, publicKey: cfg.ready ? cfg.publicKey : null, missing: cfg.missing },
    { headers: { "cache-control": "no-store" } },
  );
}
