import type { Settings } from "./types";

/** Your one name, saved with your account: the hello on Home, your menu, and study rooms. Empty when you haven't given one. */
export const myName = (s: Partial<Settings>): string => s.name ?? "";

/** Never been asked. */
export const nameUnknown = (s: Partial<Settings>): boolean => s.name === undefined;
