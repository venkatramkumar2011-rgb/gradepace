import type { Settings } from "./types";

/** The nickname from Study with friends, which is also a fine thing to be called. */
export const NICKNAME_KEY = "gradepace-room-name";

/** What to call you: the name you set, or the one your study friends see. Empty when there's neither. */
export function myName(s: Partial<Settings>): string {
  if (s.name !== undefined) return s.name;
  return typeof window === "undefined" ? "" : (localStorage.getItem(NICKNAME_KEY) ?? "").trim();
}

/** Never been asked, and nothing to go on. */
export const nameUnknown = (s: Partial<Settings>): boolean => s.name === undefined && myName(s) === "";
