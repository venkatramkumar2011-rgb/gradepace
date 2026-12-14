import webpush from "web-push";
import { getKV } from "../server/kv.ts";

/** Which pieces of the notification setup are present on this server. */
export function pushConfig() {
  const publicKey = process.env.VAPID_PUBLIC_KEY ?? "";
  const privateKey = process.env.VAPID_PRIVATE_KEY ?? "";
  const productionHost = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  const subject = process.env.VAPID_SUBJECT || (productionHost ? `https://${productionHost}` : "");
  const missing = [
    !publicKey && "VAPID_PUBLIC_KEY",
    !privateKey && "VAPID_PRIVATE_KEY",
    !subject && "VAPID_SUBJECT",
    !process.env.TOKEN_ENCRYPTION_KEY && "TOKEN_ENCRYPTION_KEY",
    !process.env.CRON_SECRET && "CRON_SECRET",
    !getKV() && "UPSTASH_REDIS_REST_URL / UPSTASH_REDIS_REST_TOKEN",
  ].filter((x): x is string => Boolean(x));
  return { ready: missing.length === 0, missing, publicKey, privateKey, subject };
}

let configured = false;
/** Sends one Web Push message. Throws web-push's WebPushError on failure. */
export async function sendPush(subscription: webpush.PushSubscription, payload: object) {
  const cfg = pushConfig();
  if (!configured) {
    webpush.setVapidDetails(cfg.subject, cfg.publicKey, cfg.privateKey);
    configured = true;
  }
  await webpush.sendNotification(subscription, JSON.stringify(payload), { TTL: 24 * 3600, urgency: "normal" });
}

/** The push service says this subscription is gone (app removed, permission revoked). */
export const subscriptionGone = (err: unknown) =>
  typeof err === "object" && err !== null && "statusCode" in err &&
  [404, 410].includes((err as { statusCode: number }).statusCode);
