/**
 * Real app blocking during a focus session, in the Android app
 * (android/.../FocusBlockPlugin.java). The iPhone version waits on Apple's Family
 * Controls approval; everywhere else Focus only runs the timer.
 */
import type { DISTRACTIONS, FocusSession } from "./focus";
import { nativePlugin } from "./native.ts";

export interface PhoneApp {
  /** The Android package name. */
  id: string;
  label: string;
}

export interface BlockPlan {
  endsAt: number;
  strictness: FocusSession["strictness"];
  packages: string[];
  /** Also block every app the phone lists as a game. */
  games: boolean;
  /** Pomodoro breaks as [from, to]: apps are open during one. */
  breaks: [number, number][];
}

export interface AppBlocker {
  status(): Promise<{ usage: boolean; overlay: boolean }>;
  openSettings(o: { kind: "usage" | "overlay" }): Promise<void>;
  apps(): Promise<{ apps: PhoneApp[] }>;
  start(plan: BlockPlan): Promise<void>;
  stop(): Promise<void>;
}

export const appBlocker = () => nativePlugin<AppBlocker>("FocusBlock");

const PACKAGES: Partial<Record<(typeof DISTRACTIONS)[number]["id"], string[]>> = {
  tiktok: ["com.zhiliaoapp.musically", "com.ss.android.ugc.trill"],
  instagram: ["com.instagram.android", "com.instagram.lite"],
  youtube: ["com.google.android.youtube"],
  snapchat: ["com.snapchat.android"],
  x: ["com.twitter.android"],
  reddit: ["com.reddit.frontpage"],
  discord: ["com.discord"],
  netflix: ["com.netflix.mediaclient"],
  twitch: ["tv.twitch.android.app"],
};
const KNOWN = new Set(Object.values(PACKAGES).flat());

/** How an app picked from the phone's own list is kept in `blocked`, next to ids like "tiktok". */
export const phoneAppId = (pkg: string) => `app:${pkg}`;

/** The phone's apps that don't already have a button of their own, A to Z. */
export function otherApps(apps: PhoneApp[]): PhoneApp[] {
  return apps.filter((a) => !KNOWN.has(a.id)).sort((a, b) => a.label.localeCompare(b.label));
}

/** What the phone has to block for a running session. */
export function blockPlan(s: FocusSession): BlockPlan {
  const packages = s.blocked.flatMap((id) =>
    id.startsWith("app:") ? [id.slice(4)] : (PACKAGES[id as keyof typeof PACKAGES] ?? []),
  );
  const breaks: [number, number][] = [];
  if (s.pomodoro) {
    const { rounds, work, rest } = s.pomodoro;
    for (let i = 0; i < rounds - 1; i++) {
      const from = s.startedAt + (i * (work + rest) + work) * 60_000;
      breaks.push([from, from + rest * 60_000]);
    }
  }
  return {
    endsAt: s.startedAt + s.plannedMin * 60_000,
    strictness: s.strictness,
    packages: [...new Set(packages)],
    games: s.blocked.includes("games"),
    breaks,
  };
}
