"use client";

import { AlertTriangle, Bell, BellRing, Loader2, RefreshCw, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import type { CanvasSyncChanges } from "@/lib/canvas";
import {
  CanvasCallError, callCanvas, canvasStatus, loadCanvasSettings, type CanvasSettings,
} from "@/lib/canvasSettings";
import { loadPushLocal, refreshPush } from "@/lib/pushClient";
import { useAccount } from "@/lib/account";
import { useStore } from "@/lib/store";
import type { CanvasCourseData } from "@/lib/types";
import { cx } from "./ui";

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

/**
 * Keeps Canvas-linked courses up to date while GradePace is open: every time
 * it opens, when it comes back to the foreground (if the last update is over a
 * minute old), and every 15 minutes. Shows the
 * last update time and a short note when new assignments or grades arrive.
 */
export function CanvasAutoSync({
  onReconnect, onAlerts,
}: {
  onReconnect: () => void;
  onAlerts: () => void;
}) {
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
      if (!enabled || problem?.auth || document.visibilityState !== "visible" || !navigator.onLine) return;
      const now = Date.now();
      if (now - lastAttempt.current < RETRY_AFTER_MS) return;
      const age = oldestSync ? now - new Date(oldestSync).getTime() : Infinity;
      if (age >= minAge) void run(false);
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

  if (!hydrated || linked.length === 0 || mode === "guest") return null;

  return (
    <>
      <div className="flex min-w-0 items-center gap-1.5 text-xs text-ink-soft">
        {problem?.auth ? (
          <button
            type="button"
            onClick={onReconnect}
            className="flex items-center gap-1.5 rounded-md bg-bad-soft px-2 py-1 font-medium text-bad"
          >
            <AlertTriangle className="size-3.5" />
            Reconnect Canvas
          </button>
        ) : !enabled ? (
          <button type="button" onClick={onReconnect} className="rounded-md px-2 py-1 hover:bg-line-soft">
            Canvas auto-update is off · <span className="font-medium text-accent-ink">Turn on</span>
          </button>
        ) : (
          <>
            <span className={cx("truncate", problem && "text-warn")} title={problem?.message}>
              {syncing ? (
                "Updating from Canvas…"
              ) : problem ? (
                "Canvas: offline"
              ) : (
                <>
                  Canvas · <span className="hidden min-[400px]:inline">updated </span>
                  {ago(oldestSync, clock)}
                </>
              )}
            </span>
            <button
              type="button"
              aria-label="Update from Canvas now"
              title="Update from Canvas now"
              disabled={syncing}
              onClick={() => void run(true)}
              className="flex size-7 shrink-0 items-center justify-center rounded-md hover:bg-line-soft disabled:opacity-60"
            >
              {syncing ? <Loader2 className="size-3.5 animate-spin" /> : <RefreshCw className="size-3.5" />}
            </button>
          </>
        )}
        {account && <button
          type="button"
          aria-label={alertsOn ? "Grade alerts are on" : "Turn on grade alerts"}
          title={alertsOn ? "Grade alerts are on" : "Turn on grade alerts"}
          onClick={onAlerts}
          className={cx(
            "flex size-7 shrink-0 items-center justify-center rounded-md hover:bg-line-soft",
            alertsOn && "text-accent-ink",
          )}
        >
          {alertsOn ? <BellRing className="size-3.5" /> : <Bell className="size-3.5" />}
        </button>}
      </div>

      {changes && (
        <div
          role="status"
          className="fixed inset-x-4 bottom-[calc(1rem+env(safe-area-inset-bottom))] z-40 pop-in mx-auto max-w-md rounded-2xl border border-line bg-card p-4 shadow-[var(--shadow-pop)] sm:inset-x-auto sm:right-6"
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
              onClick={() => setChanges(null)}
              className="-mt-1 -mr-1 flex size-7 shrink-0 items-center justify-center rounded-md text-ink-faint hover:bg-line-soft"
            >
              <X className="size-4" />
            </button>
          </div>
        </div>
      )}
    </>
  );
}
