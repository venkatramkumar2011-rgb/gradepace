"use client";

/**
 * Your Google (or Apple / Outlook) calendar inside GradePace, read-only.
 *
 * The server keeps the calendar's private address (encrypted) and fetches it
 * for you; this file turns it into events in your own time zone, shares them
 * with every screen, keeps a copy in this browser for offline use (removed on
 * sign-out with the rest of the account cache), and refreshes when the app
 * comes back to the foreground.
 */
import { useEffect, useSyncExternalStore } from "react";
import { addDays, dateKey } from "./calendar";
import { expandIcs, type ExternalEvent } from "./icsExpand";

export type { ExternalEvent } from "./icsExpand";
export type Provider = "google" | "apple" | "outlook";

export interface ExternalCalendarState {
  status: "off" | "loading" | "on" | "error";
  provider?: Provider;
  /** The calendar's own name, e.g. "sam@gmail.com". */
  name?: string;
  events: ExternalEvent[];
  /** When it last loaded, ms since epoch. */
  fetchedAt?: number;
  error?: string;
}

const CACHE = "gradepace:cache:external-calendar";
const STALE_MS = 10 * 60_000;
// Shown range: a few months back (for recent days) to well over a year ahead.
const BACK_DAYS = 120;
const AHEAD_DAYS = 540;

const OFF: ExternalCalendarState = { status: "off", events: [] };
let state: ExternalCalendarState = OFF;
let started = false;
/** Whose calendar this is (the signed-in email), so a shared device never shows someone else's. */
let owner: string | null = null;
let inFlight: Promise<void> | null = null;
/** Goes up on sign-out, a new account, connecting and disconnecting: a load started before that is ignored when it lands. */
let run = 0;
const listeners = new Set<() => void>();

function set(next: ExternalCalendarState) {
  state = next;
  listeners.forEach((l) => l());
  try {
    if (next.status === "on" && owner) window.localStorage.setItem(CACHE, JSON.stringify({ ...next, owner }));
    else if (next.status === "off") window.localStorage.removeItem(CACHE);
  } catch {}
}

function readCache(): ExternalCalendarState | null {
  try {
    const c = JSON.parse(window.localStorage.getItem(CACHE) ?? "null") as (ExternalCalendarState & { owner?: string }) | null;
    if (!c || c.owner !== owner || c.status !== "on" || !Array.isArray(c.events)) return null;
    const { owner: _owner, ...rest } = c;
    void _owner;
    return rest;
  } catch {
    return null;
  }
}

/** Forget any load under way. */
function abandonLoad() {
  run++;
  inFlight = null;
}

async function json<T>(res: Response): Promise<T & { error?: string }> {
  return (await res.json().catch(() => ({}))) as T & { error?: string };
}

/** Loads (or reloads) the calendar. `force` skips the freshness check. */
export function refreshExternalCalendar(force = false): Promise<void> {
  if (inFlight) return inFlight;
  if (!force && state.status === "on" && state.fetchedAt && Date.now() - state.fetchedAt < STALE_MS) return Promise.resolve();
  const mine = run;
  const land = (next: ExternalCalendarState) => {
    if (mine === run) set(next);
  };
  inFlight = (async () => {
    try {
      const info = await fetch("/api/calendar/external", { cache: "no-store" });
      if (info.status === 401) return land(OFF); // signed out
      if (!info.ok) return; // a hiccup: keep what's showing, and try again later
      const meta = await json<{ connected?: boolean; provider?: Provider; name?: string }>(info);
      if (!meta.connected) return land(OFF);
      if (state.status !== "on") land({ ...state, status: "loading", provider: meta.provider, name: meta.name });
      const res = await fetch("/api/calendar/external/events", { cache: "no-store" });
      if (!res.ok) {
        const e = await json<object>(res);
        // Keep showing the last copy, with the reason it couldn't refresh.
        return land({ ...state, status: state.events.length ? "on" : "error", provider: meta.provider, name: meta.name, error: e.error ?? "Couldn't load your calendar." });
      }
      const today = dateKey(new Date());
      const text = await res.text();
      if (mine !== run) return;
      const events = expandIcs(text, addDays(today, -BACK_DAYS), addDays(today, AHEAD_DAYS));
      land({ status: "on", provider: meta.provider, name: meta.name, events, fetchedAt: Date.now() });
    } catch {
      // Offline: the cached copy (if any) stays.
      if (state.status === "loading") land({ ...state, status: state.events.length ? "on" : "error", error: "You're offline." });
    } finally {
      if (mine === run) inFlight = null;
    }
  })();
  return inFlight;
}

export async function connectExternalCalendar(url: string): Promise<void> {
  const res = await fetch("/api/calendar/external", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ url }),
  });
  const d = await json<object>(res);
  if (!res.ok) throw new Error(d.error ?? "Couldn't connect that calendar.");
  abandonLoad(); // one that started before this wouldn't know about it
  await refreshExternalCalendar(true);
}

export async function disconnectExternalCalendar(): Promise<void> {
  const res = await fetch("/api/calendar/external", { method: "DELETE" });
  if (!res.ok) throw new Error((await json<object>(res)).error ?? "Couldn't disconnect it.");
  abandonLoad();
  set(OFF);
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

/**
 * The connected calendar's events (read-only). `enabled` is false for guests
 * and for servers without accounts: then it's always off.
 */
export function useExternalCalendar(enabled: boolean, who: string | null | undefined): ExternalCalendarState {
  const snap = useSyncExternalStore(subscribe, () => state, () => OFF);
  useEffect(() => {
    if (!enabled || !who) return;
    if (owner !== who) {
      // A different account than last time in this tab: start clean.
      abandonLoad();
      owner = who;
      started = false;
      state = OFF;
    }
    if (!started) {
      started = true;
      const cached = readCache();
      if (cached) set(cached);
    }
    void refreshExternalCalendar();
    const again = () => {
      if (document.visibilityState === "visible") void refreshExternalCalendar();
    };
    document.addEventListener("visibilitychange", again);
    window.addEventListener("online", again);
    const tick = window.setInterval(again, STALE_MS);
    return () => {
      document.removeEventListener("visibilitychange", again);
      window.removeEventListener("online", again);
      window.clearInterval(tick);
    };
  }, [enabled, who]);
  return enabled && who && who === owner ? snap : OFF;
}

/** For sign-out: forget the calendar in memory too. */
export function resetExternalCalendar() {
  abandonLoad();
  started = false;
  owner = null;
  set(OFF);
}
