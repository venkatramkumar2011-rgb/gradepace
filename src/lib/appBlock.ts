/**
 * Real app blocking during a focus session, in the phone apps:
 * Android covers blocked apps itself (android/.../FocusBlockPlugin.java), and iPhone
 * uses Apple's Screen Time (ios/App/App/ScreenTimePlugin.swift). On the web, Focus
 * only runs the timer.
 */
import type { DISTRACTIONS, FocusSchedule, FocusSession } from "./focus";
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
  status(): Promise<AndroidStatus>;
  openSettings(o: { kind: AndroidSetting }): Promise<void>;
  apps(): Promise<{ apps: PhoneApp[] }>;
  start(plan: BlockPlan): Promise<void>;
  stop(): Promise<void>;
  /** Focus times that start on their own, even with the app closed. Missing in older copies of the app. */
  schedule?(o: Pick<BlockPlan, "strictness" | "packages" | "games"> & { items: ScheduleTime[] }): Promise<void>;
}

/** What blocking needs switched on in Android's settings. */
export type AndroidSetting = "usage" | "overlay" | "alarms";
/** `alarms` is for focus times that start on their own. Missing in older copies of the app. */
export type AndroidStatus = { usage: boolean; overlay: boolean; alarms?: boolean };

export const appBlocker = () => nativePlugin<AppBlocker>("FocusBlock");

/**
 * iPhone. Apple shows its own list of apps and never says which ones were picked,
 * only how many, so the TikTok and Instagram buttons can't be used there.
 */
export interface ScreenTimeStatus {
  allowed: boolean;
  apps: number;
  categories: number;
  sites: number;
}

export interface ScreenTime {
  status(): Promise<ScreenTimeStatus>;
  /** Apple's permission question. Says no by coming back with `allowed` still false. */
  allow(): Promise<ScreenTimeStatus>;
  /** Opens Apple's list of apps. */
  pick(): Promise<ScreenTimeStatus>;
  start(plan: Pick<BlockPlan, "endsAt" | "strictness" | "breaks">): Promise<void>;
  stop(): Promise<void>;
  /** Focus times that start on their own: these block even with the app closed. */
  schedule(o: { items: ScheduleTime[]; strictness: FocusSession["strictness"] }): Promise<void>;
}

export const screenTime = () => nativePlugin<ScreenTime>("ScreenTime");

/** Minutes after midnight, for the phone's own timers. */
export type ScheduleTime = { id: string; days: number[]; start: number; end: number };

const minutes = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));

/** The repeating focus times that start without being asked. */
export function selfStarting(schedules: FocusSchedule[]): ScheduleTime[] {
  return schedules
    .filter((s) => s.on && s.auto && s.days.length > 0)
    .map((s) => ({ id: s.id, days: s.days, start: minutes(s.start), end: minutes(s.end) }))
    .filter((s) => s.end > s.start);
}

/** "12 apps, 2 categories and 1 website". */
export function pickedText({ apps, categories, sites }: ScreenTimeStatus): string {
  const parts = [
    apps && `${apps} ${apps === 1 ? "app" : "apps"}`,
    categories && `${categories} ${categories === 1 ? "category" : "categories"}`,
    sites && `${sites} ${sites === 1 ? "website" : "websites"}`,
  ].filter(Boolean) as string[];
  return parts.length > 1 ? `${parts.slice(0, -1).join(", ")} and ${parts.at(-1)}` : (parts[0] ?? "Nothing picked yet");
}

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

/** The apps behind the Blocking switches, as Android knows them. */
export function toBlock(blocked: string[]): Pick<BlockPlan, "packages" | "games"> {
  const packages = blocked.flatMap((id) =>
    id.startsWith("app:") ? [id.slice(4)] : (PACKAGES[id as keyof typeof PACKAGES] ?? []),
  );
  return { packages: [...new Set(packages)], games: blocked.includes("games") };
}

/** What the phone has to block for a running session. */
export function blockPlan(s: FocusSession): BlockPlan {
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
    ...toBlock(s.blocked),
    breaks,
  };
}
