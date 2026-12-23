/**
 * Another calendar shown inside GradePace: the private ("secret") iCal
 * address of a Google, Apple (iCloud) or Outlook calendar.
 *
 * That address is a password in all but name (anyone with it can read the
 * whole calendar), so it is stored encrypted with the account and never sent
 * back to the browser. The server fetches the calendar for the signed-in
 * owner only, from a short list of calendar hosts, and keeps no copy of it.
 */
import { decryptSecret, encryptSecret } from "../push/crypto.ts";
import { userKeys } from "./auth.ts";
import type { KV } from "./kv.ts";

export const MAX_ICS_BYTES = 8 * 1024 * 1024;
const TIMEOUT_MS = 12_000;

export type Provider = "google" | "apple" | "outlook";

/** Which hosts may be fetched, and what to call them. Nothing else is ever requested. */
function providerOf(host: string): Provider | null {
  if (host === "calendar.google.com") return "google";
  if (/^p\d{1,3}-caldav\.icloud\.com$/.test(host) || /^p\d{1,3}-calendars?\.icloud\.com$/.test(host)) return "apple";
  if (host === "outlook.office365.com" || host === "outlook.live.com" || host === "outlook.office.com") return "outlook";
  return null;
}

export class CalendarUrlError extends Error {}

/**
 * Checks a pasted calendar address. Accepts webcal:// (turned into https),
 * only from the known calendar hosts, without usernames, ports or fragments.
 */
export function checkCalendarUrl(raw: unknown): { url: string; provider: Provider } {
  if (typeof raw !== "string" || !raw.trim()) throw new CalendarUrlError("Paste your calendar's private address.");
  const text = raw.trim().replace(/^webcals?:\/\//i, "https://");
  if (text.length > 2048) throw new CalendarUrlError("That address is too long.");
  let u: URL;
  try {
    u = new URL(text);
  } catch {
    throw new CalendarUrlError("That isn't a web address. Copy the whole private address, starting with https://");
  }
  if (u.protocol !== "https:" || u.username || u.password || u.port) {
    throw new CalendarUrlError("Use the calendar's https:// private address.");
  }
  const provider = providerOf(u.hostname.toLowerCase());
  if (!provider) {
    throw new CalendarUrlError("Use a private address from Google Calendar, Apple iCloud or Outlook.");
  }
  if (provider === "google") {
    if (/\/calendar\/embed/i.test(u.pathname)) {
      throw new CalendarUrlError("That's the embed link. In Google Calendar's settings, copy \"Secret address in iCal format\" instead.");
    }
    if (!/^\/calendar\/ical\/[^/]+\/(private-[0-9a-f]+|public)\/basic\.ics$/i.test(u.pathname)) {
      throw new CalendarUrlError("Copy \"Secret address in iCal format\" from your Google calendar's settings (it ends in basic.ics).");
    }
  }
  u.hash = "";
  return { url: u.toString(), provider };
}

/**
 * Downloads the calendar. Follows at most three redirects, and only to the
 * same kind of calendar host. Refuses anything that isn't an iCalendar file
 * or is larger than 8 MB.
 */
export async function fetchIcs(url: string, fetchImpl: typeof fetch = fetch): Promise<string> {
  let current = url;
  for (let hop = 0; hop < 4; hop++) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
    let res: Response;
    try {
      res = await fetchImpl(current, {
        redirect: "manual",
        signal: ctrl.signal,
        headers: { accept: "text/calendar, text/plain;q=0.5" },
        cache: "no-store",
      });
    } catch {
      clearTimeout(timer);
      throw new CalendarUrlError("Couldn't reach that calendar. Try again in a minute.");
    }
    if (res.status >= 300 && res.status < 400) {
      clearTimeout(timer);
      const next = res.headers.get("location");
      if (!next) throw new CalendarUrlError("That calendar couldn't be loaded.");
      const target = new URL(next, current);
      if (target.protocol !== "https:" || !providerOf(target.hostname.toLowerCase())) {
        throw new CalendarUrlError("That calendar tried to send GradePace somewhere else, so it was stopped.");
      }
      current = target.toString();
      continue;
    }
    try {
      if (res.status === 404 || res.status === 403 || res.status === 401) {
        throw new CalendarUrlError("That calendar address doesn't work any more. It may have been reset: copy the new secret address.");
      }
      if (!res.ok) throw new CalendarUrlError(`The calendar couldn't be loaded right now (${res.status}).`);
      const declared = Number(res.headers.get("content-length") || 0);
      if (declared > MAX_ICS_BYTES) throw new CalendarUrlError("That calendar is too big to show (over 8 MB).");
      const reader = res.body?.getReader();
      if (!reader) throw new CalendarUrlError("That calendar came back empty.");
      const chunks: Uint8Array[] = [];
      let size = 0;
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        size += value.byteLength;
        if (size > MAX_ICS_BYTES) {
          await reader.cancel();
          throw new CalendarUrlError("That calendar is too big to show (over 8 MB).");
        }
        chunks.push(value);
      }
      const text = new TextDecoder().decode(Buffer.concat(chunks));
      if (!/BEGIN:VCALENDAR/.test(text.slice(0, 2000))) {
        throw new CalendarUrlError("That address didn't return a calendar. Copy the secret address in iCal format.");
      }
      return text;
    } finally {
      clearTimeout(timer);
    }
  }
  throw new CalendarUrlError("That calendar redirected too many times.");
}

interface Stored {
  urlEnc: string;
  provider: Provider;
  name: string;
  addedAt: string;
}

export interface ExternalCalendarInfo {
  provider: Provider;
  name: string;
  addedAt: string;
}

/** The calendar's own name (X-WR-CALNAME), for showing which calendar is connected. */
export function calendarName(ics: string): string {
  const m = /^X-WR-CALNAME:(.+)$/m.exec(ics.replace(/\r\n?/g, "\n").replace(/\n[ \t]/g, ""));
  return (m?.[1] ?? "").replace(/\\([,;\\])/g, "$1").trim().slice(0, 80);
}

export async function getExternalCalendar(kv: KV, userId: string): Promise<(ExternalCalendarInfo & { url: string }) | null> {
  const s = await kv.get<Stored>(userKeys.externalCalendar(userId));
  if (!s) return null;
  try {
    return { url: decryptSecret(s.urlEnc), provider: s.provider, name: s.name, addedAt: s.addedAt };
  } catch {
    return null; // the encryption key changed: reconnect
  }
}

export async function setExternalCalendar(kv: KV, userId: string, url: string, provider: Provider, name: string) {
  const value: Stored = { urlEnc: encryptSecret(url), provider, name, addedAt: new Date().toISOString() };
  await kv.set(userKeys.externalCalendar(userId), value);
}

export const clearExternalCalendar = (kv: KV, userId: string) => kv.del(userKeys.externalCalendar(userId));
