"use client";

/**
 * Phone notifications, browser side: ask permission, subscribe with the
 * browser's push service, and register the subscription with the server.
 */
const KEY = "gradepace:push";

export interface PushLocal {
  watchId: string;
  /** Canvas course ids (and names) the server was last told to watch. */
  courseIds: string[];
}

export function loadPushLocal(): PushLocal | null {
  try {
    return JSON.parse(window.localStorage.getItem(KEY) ?? "null") as PushLocal | null;
  } catch {
    return null;
  }
}

function savePushLocal(v: PushLocal | null) {
  try {
    if (v) window.localStorage.setItem(KEY, JSON.stringify(v));
    else window.localStorage.removeItem(KEY);
  } catch {}
  window.dispatchEvent(new Event("gradepace:push"));
}

export type PushSupport =
  | { ok: true }
  | { ok: false; reason: "insecure" | "install-ios" | "unsupported" | "denied" };

export function pushSupport(): PushSupport {
  if (!window.isSecureContext) return { ok: false, reason: "insecure" };
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const standalone =
    window.matchMedia("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true;
  if (ios && !standalone) return { ok: false, reason: "install-ios" };
  if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
    return { ok: false, reason: "unsupported" };
  }
  if (Notification.permission === "denied") return { ok: false, reason: "denied" };
  return { ok: true };
}

export async function serverPushConfig(): Promise<{ enabled: boolean; publicKey: string | null }> {
  try {
    const res = await fetch("/api/push/config", { cache: "no-store" });
    if (!res.ok) return { enabled: false, publicKey: null };
    return (await res.json()) as { enabled: boolean; publicKey: string | null };
  } catch {
    return { enabled: false, publicKey: null };
  }
}

function keyBytes(base64url: string): Uint8Array<ArrayBuffer> {
  const pad = "=".repeat((4 - (base64url.length % 4)) % 4);
  const raw = atob((base64url + pad).replace(/-/g, "+").replace(/_/g, "/"));
  const out = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

async function registration(): Promise<ServiceWorkerRegistration> {
  const existing = await navigator.serviceWorker.getRegistration("/");
  if (existing) return existing;
  return navigator.serviceWorker.register("/sw.js", { scope: "/" });
}

interface Courses {
  ids: string[];
  names: Record<string, string>;
}

const key = (c: Courses) => [...c.ids].sort().map((id) => `${id}:${c.names[id] ?? ""}`);

async function register(sub: PushSubscription, courses: Courses, watchId?: string) {
  const res = await fetch("/api/push/subscribe", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      watchId,
      subscription: sub.toJSON(),
      courseIds: courses.ids,
      names: courses.names,
      timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    }),
  });
  const data = (await res.json().catch(() => ({}))) as { watchId?: string; error?: string };
  if (!res.ok || !data.watchId) throw new Error(data.error ?? "Couldn't turn on notifications.");
  savePushLocal({ watchId: data.watchId, courseIds: key(courses) });
}

/** Ask for permission and start grade alerts for these Canvas courses. */
export async function enablePush(courses: Courses): Promise<void> {
  const cfg = await serverPushConfig();
  if (!cfg.enabled || !cfg.publicKey) throw new Error("Phone notifications aren't set up on this server yet.");
  const permission = await Notification.requestPermission();
  if (permission !== "granted") throw new Error("Notifications were not allowed. You can allow them in your phone's settings for GradePace.");
  const reg = await registration();
  await navigator.serviceWorker.ready;
  let sub: PushSubscription;
  try {
    sub =
      (await reg.pushManager.getSubscription()) ??
      (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(cfg.publicKey) }));
  } catch {
    throw new Error(
      "This browser couldn't sign up for notifications. On iPhone, open GradePace from the Home Screen icon; on Android, use Chrome. Then try again.",
    );
  }
  await register(sub, courses, loadPushLocal()?.watchId);
}

/** Keep the server's list of courses current. Quietly does nothing when alerts are off. */
export async function refreshPush(courses: Courses): Promise<void> {
  const local = loadPushLocal();
  if (!local || Notification.permission !== "granted") return;
  if (local.courseIds.join("|") === key(courses).join("|")) return;
  const reg = await navigator.serviceWorker.getRegistration("/");
  const sub = await reg?.pushManager.getSubscription();
  if (!sub) return;
  await register(sub, courses, local.watchId);
}

export async function disablePush(): Promise<void> {
  const local = loadPushLocal();
  savePushLocal(null);
  try {
    const reg = await navigator.serviceWorker.getRegistration("/");
    await (await reg?.pushManager.getSubscription())?.unsubscribe();
  } catch {}
  if (local) {
    await fetch("/api/push/unsubscribe", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ watchId: local.watchId }),
    }).catch(() => {});
  }
}
