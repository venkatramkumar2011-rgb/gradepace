"use client";

import { Bell, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import type { CanvasSyncChanges } from "@/lib/canvas";
import {
  CanvasCallError, callCanvas, canvasStatus, loadCanvasSettings, type CanvasSettings,
} from "@/lib/canvasSettings";
import { checkOnline } from "@/lib/online";
import { loadPushLocal, refreshPush } from "@/lib/pushClient";
import { useAccount } from "@/lib/account";
import { useStore } from "@/lib/store";
import type { CanvasCourseData } from "@/lib/types";

/** Switching back to the app re-checks Canvas if the last update is older than this. */
const REFOCUS_AFTER_MS = 60_000;
/** While the app stays open, check this often. */
const OPEN_EVERY_MS = 15 * 60_000;
/** After a failed attempt (offline, Canvas down), wait this long before retrying. */
const RETRY_AFTER_MS = 5 * 60_000;

type CourseChanges = CanvasSyncChanges & { course: string };

function ago(iso: string | null, now: number): string {
  if (!iso) return "never";
  const min = Math.floor((now - new Date(iso).getTime()) / 60_000);
  if (min < 1) return "just now";
  if (min < 60) return `${min} min ago`;
  const h = Math.floor(min / 60);
  if (h < 24) return `${h} hr ago`;
  const d = Math.floor(h / 24);
  return `${d} day${d === 1 ? "" : "s"} ago`;
}

const list = (titles: string[]) =>
  titles.length <= 2 ? titles.join(" and ") : `${titles.slice(0, 2).join(", ")} and ${titles.length - 2} more`;

/** How Canvas is doing, for the account menu. */
export interface CanvasSync {
  /** Off: linked classes, but updating is turned off. Reconnect: the saved token stopped working. */
  state: "none" | "ok" | "syncing" | "offline" | "off" | "reconnect";
  /** "Updated 5 min ago", in words. */
  line: string;
  syncNow: () => void;
  /** Grade alerts, for people with an account. Null when they can't have them. */
  alerts: boolean | null;
  changes: CourseChanges[] | null;
  dismiss: () => void;
}

/**
 * Keeps Canvas-linked courses up to date while GradePace is open: every time
 * it opens, when it comes back to the foreground (if the last update is over a
 * minute old), and every 15 minutes.
 */
export function useCanvasSync(): CanvasSync {
  const { hydrated, state, syncCanvasCourse } = useStore();
  const { mode, sessionEnded } = useAccount();
  const account = mode === "account";
  const [settings, setSettings] = useState<CanvasSettings>({});
  // Accounts keep the Canvas token on the server; ask it whether one is saved.
  const [server, setServer] = useState<{ connected: boolean; baseUrl: string | null } | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [problem, setProblem] = useState<{ auth: boolean; message: string } | null>(null);
  const [changes, setChanges] = useState<CourseChanges[] | null>(null);
  const [clock, setClock] = useState(() => Date.now());
  const running = useRef(false);
  const lastAttempt = useRef(0);

  useEffect(() => {
    const read = () => {
      setSettings(loadCanvasSettings());
      setProblem((p) => (p?.auth ? null : p)); // a new token clears a sign-in problem
      if (account) void canvasStatus().then(setServer);
    };
    read();
    window.addEventListener("gradepace:canvas-settings", read);
    window.addEventListener("storage", read);
    return () => {
      window.removeEventListener("gradepace:canvas-settings", read);
      window.removeEventListener("storage", read);
    };
  }, [account]);

  // The connection to use: the account's saved one, or (no accounts) a token saved in this browser.
  const conn = account
    ? server?.connected && server.baseUrl
      ? { baseUrl: server.baseUrl, token: undefined as string | undefined }
      : null
    : settings.token && settings.baseUrl
      ? { baseUrl: settings.baseUrl, token: settings.token as string | undefined }
      : null;
  const linkedTo = conn?.baseUrl ?? settings.baseUrl;
  const linked = state.courses.filter(
    (c) => c.source?.kind === "canvas" && c.source.baseUrl === linkedTo,
  );
  const oldestSync = linked.reduce<string | null>(
    (min, c) => (!min || c.source!.syncedAt < min ? c.source!.syncedAt : min),
    null,
  );
  const [alertsOn, setAlertsOn] = useState(false);
  useEffect(() => {
    const read = () => setAlertsOn(Boolean(loadPushLocal()));
    read();
    window.addEventListener("gradepace:push", read);
    return () => window.removeEventListener("gradepace:push", read);
  }, []);

  // Tell the notification server about newly linked or renamed courses.
  const linkedKey = linked.map((c) => `${c.source!.courseId}:${c.name}`).join("|");
  useEffect(() => {
    if (!hydrated || !account || !alertsOn || !server?.connected || !linkedKey) return;
    const ids = linkedKey.split("|").map((p) => p.split(":")[0]);
    const names = Object.fromEntries(linkedKey.split("|").map((p) => [p.split(":")[0], p.slice(p.indexOf(":") + 1)]));
    refreshPush({ ids, names }).catch(() => {});
  }, [hydrated, account, alertsOn, server, linkedKey]);

  const enabled = hydrated && Boolean(conn) && settings.autoSync !== false && linked.length > 0;

  // Latest values for the timers and listeners below.
  const latest = useRef({ linked, conn, oldestSync, enabled, problem });
  useEffect(() => {
    latest.current = { linked, conn, oldestSync, enabled, problem };
  });

  const run = useCallback(async (manual: boolean) => {
    const { linked, conn } = latest.current;
    if (running.current || !conn || linked.length === 0) return;
    running.current = true;
    lastAttempt.current = Date.now();
    setSyncing(true);
    const found: CourseChanges[] = [];
    try {
      for (const course of linked) {
        let data: { baseUrl: string; course: CanvasCourseData };
        try {
          data = await callCanvas(
            conn.token
              ? { action: "course", baseUrl: conn.baseUrl, token: conn.token, courseId: course.source!.courseId }
              : { action: "course", courseId: course.source!.courseId },
          );
        } catch (e) {
          // A course that has ended or been removed from Canvas: skip it, keep the rest going.
          if (e instanceof CanvasCallError && e.status === 404) continue;
          throw e;
        }
        if (data.course.categories.length === 0) continue;
        const ch = syncCanvasCourse(data.baseUrl, data.course);
        if (ch.newAssignments.length || ch.newGrades.length) found.push({ course: course.name, ...ch });
      }
      setProblem(null);
      if (found.length) setChanges(found);
      else if (manual) setChanges([]);
    } catch (e) {
      if (e instanceof CanvasCallError && e.signIn) {
        sessionEnded(); // signed out elsewhere: back to the sign-in page
        return;
      }
      const status = e instanceof CanvasCallError ? e.status : 0;
      setProblem(
        status === 401 || status === 403 || (e instanceof CanvasCallError && e.needsConnect)
          ? { auth: true, message: "Canvas needs you to reconnect. The saved token stopped working." }
          : { auth: false, message: status === 0 ? "Couldn't reach Canvas. Will try again soon." : (e as Error).message },
      );
    } finally {
      running.current = false;
      setSyncing(false);
      setClock(Date.now());
    }
  }, [syncCanvasCourse, sessionEnded]);

  // Check whether an automatic update is due.
  const maybeRun = useCallback(
    (minAge: number) => {
      const { enabled, oldestSync, problem } = latest.current;
      if (!enabled || problem?.auth || document.visibilityState !== "visible") return;
      const now = Date.now();
      if (now - lastAttempt.current < RETRY_AFTER_MS) return;
      const age = oldestSync ? now - new Date(oldestSync).getTime() : Infinity;
      if (age >= minAge) void checkOnline().then((up) => { if (up) void run(false); });
    },
    [run],
  );

  // Every time the app opens, and whenever it becomes possible (token saved, course linked).
  useEffect(() => {
    if (enabled) maybeRun(0);
  }, [enabled, maybeRun]);

  useEffect(() => {
    const onFocus = () => maybeRun(REFOCUS_AFTER_MS);
    const tick = window.setInterval(() => {
      setClock(Date.now());
      maybeRun(OPEN_EVERY_MS);
    }, 60_000);
    document.addEventListener("visibilitychange", onFocus);
    window.addEventListener("focus", onFocus);
    window.addEventListener("online", onFocus);
    return () => {
      window.clearInterval(tick);
      document.removeEventListener("visibilitychange", onFocus);
      window.removeEventListener("focus", onFocus);
      window.removeEventListener("online", onFocus);
    };
  }, [maybeRun]);

  // The "what's new" note fades after a while.
  useEffect(() => {
    if (!changes) return;
    const t = window.setTimeout(() => setChanges(null), changes.length ? 15_000 : 4_000);
    return () => window.clearTimeout(t);
  }, [changes]);

  const none = !hydrated || linked.length === 0 || mode === "guest";
  const status = none ? "none" : problem?.auth ? "reconnect" : !enabled ? "off" : syncing ? "syncing" : problem ? "offline" : "ok";
  return {
    state: status,
    line: {
      none: "", reconnect: "Needs you to reconnect", off: "Auto-update is off", syncing: "Updating now",
      offline: problem?.message ?? "", ok: `Updated ${ago(oldestSync, clock)}`,
    }[status],
    syncNow: () => void run(true),
    alerts: account ? alertsOn : null,
    changes: none ? null : changes,
    dismiss: () => setChanges(null),
  };
}

/** A short note when new assignments or grades arrive from Canvas. */
export function CanvasNews({ sync: { changes, dismiss } }: { sync: CanvasSync }) {
  if (!changes) return null;
  return (
        <div
          role="status"
          className="fixed inset-x-4 bottom-[calc(5.75rem+env(safe-area-inset-bottom))] z-40 pop-in rail:bottom-6 mx-auto max-w-md rounded-2xl border border-line bg-card p-4 shadow-[var(--shadow-pop)] sm:inset-x-auto sm:right-6"
        >
          <div className="flex items-start gap-3">
            <Bell className="mt-0.5 size-4 shrink-0 text-accent-ink" />
            <div className="min-w-0 flex-1 text-sm">
              {changes.length === 0 ? (
                <p className="font-medium">Up to date. Nothing new on Canvas.</p>
              ) : (
                <>
                  <p className="font-medium">New from Canvas</p>
                  <ul className="mt-1 space-y-1 text-ink-soft">
                    {changes.map((c) => (
                      <li key={c.course}>
                        <b className="font-medium text-ink">{c.course}:</b>{" "}
                        {[
                          c.newAssignments.length &&
                            `${c.newAssignments.length} new assignment${c.newAssignments.length === 1 ? "" : "s"} (${list(c.newAssignments)})`,
                          c.newGrades.length &&
                            `${c.newGrades.length} new grade${c.newGrades.length === 1 ? "" : "s"} (${list(c.newGrades)})`,
                        ]
                          .filter(Boolean)
                          .join("; ")}
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </div>
            <button
              type="button"
              aria-label="Dismiss"
              onClick={dismiss}
              className="-mt-1 -mr-1 flex size-7 shrink-0 items-center justify-center rounded-md text-ink-faint hover:bg-line-soft"
            >
              <X className="size-4" />
            </button>
          </div>
        </div>
  );
}
