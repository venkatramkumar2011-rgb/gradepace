/**
 * Reads a whole calendar feed (Google Calendar's "secret address", or any
 * .ics subscription) into the individual occurrences between two dates, in
 * this device's time zone.
 *
 * Unlike the one-time import (parseIcsEvents in calendar.ts), this follows a
 * live calendar exactly: time zones (TZID and UTC times), every repeat rule a
 * calendar app writes (daily, weekly on several days, monthly, yearly, every
 * N weeks, COUNT and UNTIL), skipped occurrences (EXDATE), single occurrences
 * that were moved or changed (RECURRENCE-ID), cancelled events and multi-day
 * events. It runs in the browser, so times land in the viewer's own zone.
 *
 * Pure (no network or DOM); unit tested.
 */

export interface ExternalEvent {
  /** Stable per occurrence: the event's UID plus the day and start time. */
  id: string;
  title: string;
  /** Local day, YYYY-MM-DD. */
  date: string;
  /** Minutes after local midnight; null for all-day. */
  start: number | null;
  end: number | null;
  location?: string;
  /** Marked "free" in the source calendar (doesn't block study time). */
  free?: boolean;
}

/** Most events kept. Past this, the ones furthest in the future go first, so nothing soon is ever missing. */
const MAX_KEPT = 6000;
const MAX_FOUND = 60000; // safety net for huge files
const MAX_STEPS = 20000; // safety net for odd repeat rules
const DAY_MS = 86_400_000;

// ---------- dates and time zones ----------

interface Wall {
  y: number;
  m: number; // 1-12
  d: number;
  h: number;
  mi: number;
}

const pad = (n: number) => String(n).padStart(2, "0");
const keyOf = (y: number, m: number, d: number) => `${y}-${pad(m)}-${pad(d)}`;
const localKey = (t: Date) => keyOf(t.getFullYear(), t.getMonth() + 1, t.getDate());

/** Days in a month, and safe date arithmetic via UTC (no DST surprises). */
function addDaysWall(w: Wall, days: number): Wall {
  const t = new Date(Date.UTC(w.y, w.m - 1, w.d + days));
  return { ...w, y: t.getUTCFullYear(), m: t.getUTCMonth() + 1, d: t.getUTCDate() };
}
const dayNumber = (w: Pick<Wall, "y" | "m" | "d">) => Math.floor(Date.UTC(w.y, w.m - 1, w.d) / DAY_MS);
const weekday = (w: Pick<Wall, "y" | "m" | "d">) => new Date(Date.UTC(w.y, w.m - 1, w.d)).getUTCDay();
const daysInMonth = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate();

/** Outlook writes Windows zone names; these are the ones its users here are likely to have. */
const WINDOWS_ZONES: Record<string, string> = {
  "Eastern Standard Time": "America/New_York",
  "US Eastern Standard Time": "America/Indiana/Indianapolis",
  "Central Standard Time": "America/Chicago",
  "Mountain Standard Time": "America/Denver",
  "US Mountain Standard Time": "America/Phoenix",
  "Pacific Standard Time": "America/Los_Angeles",
  "Alaskan Standard Time": "America/Anchorage",
  "Hawaiian Standard Time": "Pacific/Honolulu",
  "Atlantic Standard Time": "America/Halifax",
  "GMT Standard Time": "Europe/London",
  "Romance Standard Time": "Europe/Paris",
  "W. Europe Standard Time": "Europe/Berlin",
  "India Standard Time": "Asia/Kolkata",
};

// Making a formatter is slow (a whole calendar took over a second on a phone's
// engine when each event made its own), so there's one per zone, and it's only
// asked once per day.
const formats = new Map<string, Intl.DateTimeFormat | null>();
function formatOf(tz: string): Intl.DateTimeFormat | null {
  let f = formats.get(tz);
  if (f === undefined) {
    try {
      f = new Intl.DateTimeFormat("en-US", {
        timeZone: tz, hourCycle: "h23",
        year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit",
      });
    } catch {
      f = null; // not a zone this browser knows
    }
    formats.set(tz, f);
  }
  return f;
}

function exactOffset(tz: string, t: number): number {
  const parts = formatOf(tz)!.formatToParts(new Date(t));
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  const asUtc = Date.UTC(get("year"), get("month") - 1, get("day"), get("hour") % 24, get("minute"), get("second"));
  return asUtc - Math.floor(t / 1000) * 1000;
}

const midnights = new Map<string, Map<number, number>>();
/** The offset at the start of a UTC day (days since 1970), remembered. */
function offsetAtMidnight(tz: string, day: number): number {
  let known = midnights.get(tz);
  if (!known) midnights.set(tz, (known = new Map()));
  let o = known.get(day);
  if (o === undefined) known.set(day, (o = exactOffset(tz, day * DAY_MS)));
  return o;
}

/** The offset (ms) of `tz` from UTC at instant `t`. Only days when the clocks change need the exact time. */
function zoneOffset(tz: string, t: number): number {
  const day = Math.floor(t / DAY_MS);
  const o = offsetAtMidnight(tz, day);
  return o === offsetAtMidnight(tz, day + 1) ? o : exactOffset(tz, t);
}

/** A wall-clock time in `tz` as an instant. */
function zonedToInstant(w: Wall, tz: string): number {
  const guess = Date.UTC(w.y, w.m - 1, w.d, w.h, w.mi);
  let t = guess - zoneOffset(tz, guess);
  t = guess - zoneOffset(tz, t); // second pass settles DST edges
  return t;
}

/** How a DTSTART/DTEND value is anchored. */
type Anchor = { kind: "date" } | { kind: "floating" } | { kind: "utc" } | { kind: "zone"; tz: string };

interface When {
  wall: Wall;
  anchor: Anchor;
}

function parseWhen(value: string, params: string): When | null {
  const m = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?(Z)?)?$/.exec(value.trim());
  if (!m) return null;
  const wall: Wall = { y: +m[1], m: +m[2], d: +m[3], h: m[4] ? +m[4] : 0, mi: m[5] ? +m[5] : 0 };
  if (wall.m < 1 || wall.m > 12 || wall.d < 1 || wall.d > 31) return null;
  if (!m[4] || /VALUE=DATE(?!-)/i.test(params)) return { wall, anchor: { kind: "date" } };
  if (m[7]) return { wall, anchor: { kind: "utc" } };
  const named = /TZID=("?)([^";:]+)\1/i.exec(params)?.[2];
  const tz = named && (WINDOWS_ZONES[named] ?? named);
  if (tz && formatOf(tz)) return { wall, anchor: { kind: "zone", tz } };
  return { wall, anchor: { kind: "floating" } };
}

/** The local Date for a wall time with the given anchor (all-day: local midnight). */
function toLocal(w: Wall, anchor: Anchor): Date {
  if (anchor.kind === "utc") return new Date(Date.UTC(w.y, w.m - 1, w.d, w.h, w.mi));
  if (anchor.kind === "zone") return new Date(zonedToInstant(w, anchor.tz));
  return new Date(w.y, w.m - 1, w.d, w.h, w.mi);
}

/** An identity for one occurrence, comparable across EXDATE / RECURRENCE-ID / generated starts. */
function occurrenceStamp(w: Wall, anchor: Anchor): string {
  if (anchor.kind === "date") return keyOf(w.y, w.m, w.d);
  return String(toLocal(w, anchor).getTime());
}

// ---------- parsing the file ----------

type Props = Map<string, { params: string; value: string }[]>;

function unescapeText(s: string): string {
  return s.replace(/\\n/gi, " ").replace(/\\([,;\\])/g, "$1").replace(/\s+/g, " ").trim();
}

/** The only lines worth keeping: not descriptions, guests or meeting links. */
const USED = new Set(["UID", "SUMMARY", "LOCATION", "STATUS", "TRANSP", "DTSTART", "DTEND", "DURATION", "RRULE", "EXDATE", "RECURRENCE-ID"]);

/** Where the value starts: the first colon that isn't inside quotes (`TZID="(UTC-05:00) Eastern"`). */
function colonOf(line: string): number {
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    if (line[i] === '"') quoted = !quoted;
    else if (line[i] === ":" && !quoted) return i;
  }
  return -1;
}

function readEvents(text: string): Props[] {
  const lines = text.replace(/\r\n?/g, "\n").replace(/\n[ \t]/g, "").split("\n");
  const events: Props[] = [];
  let cur: Props | null = null;
  let depth = 0; // skip nested blocks such as VALARM
  for (const line of lines) {
    if (line === "BEGIN:VEVENT") {
      cur = new Map();
      depth = 0;
      continue;
    }
    if (!cur) continue;
    if (line.startsWith("BEGIN:")) {
      depth++;
      continue;
    }
    if (line.startsWith("END:")) {
      if (depth > 0) depth--;
      else if (line === "END:VEVENT") {
        events.push(cur);
        cur = null;
      }
      continue;
    }
    if (depth > 0) continue;
    const i = colonOf(line);
    if (i < 0) continue;
    const [rawName, ...params] = line.slice(0, i).split(";");
    const name = rawName.toUpperCase();
    if (!USED.has(name)) continue;
    const list = cur.get(name) ?? [];
    list.push({ params: params.join(";"), value: line.slice(i + 1) });
    cur.set(name, list);
  }
  return events;
}

const first = (p: Props, name: string) => p.get(name)?.[0];

/** ISO 8601 duration such as PT1H30M or P1D, in minutes. */
function durationMinutes(v: string): number | null {
  const m = /^([+-])?P(?:(\d+)W)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/.exec(v.trim());
  if (!m) return null;
  const mins = (+(m[2] ?? 0)) * 7 * 1440 + (+(m[3] ?? 0)) * 1440 + (+(m[4] ?? 0)) * 60 + (+(m[5] ?? 0));
  return m[1] === "-" ? null : mins;
}

const DAY_CODES: Record<string, number> = { SU: 0, MO: 1, TU: 2, WE: 3, TH: 4, FR: 5, SA: 6 };

interface Rule {
  freq: "DAILY" | "WEEKLY" | "MONTHLY" | "YEARLY";
  interval: number;
  count: number | null;
  until: When | null;
  byDay: { n: number; day: number }[];
  byMonthDay: number[];
  byMonth: number[];
  /** Which of a period's days count: 1 is the first, -1 the last ("the last weekday of the month"). */
  bySetPos: number[];
  /** The day weeks start on (0 is Sunday), which matters for "every 2 weeks". */
  weekStart: number;
}

function parseRule(value: string): Rule | null {
  const parts = Object.fromEntries(
    value.split(";").filter(Boolean).map((kv) => {
      const [k, v = ""] = kv.split("=");
      return [k.toUpperCase(), v];
    }),
  );
  const freq = parts.FREQ as Rule["freq"];
  if (!["DAILY", "WEEKLY", "MONTHLY", "YEARLY"].includes(freq)) return null;
  const byDay = (parts.BYDAY ?? "")
    .split(",")
    .filter(Boolean)
    .map((t: string) => {
      const m = /^([+-]?\d{1,2})?(SU|MO|TU|WE|TH|FR|SA)$/i.exec(t.trim());
      return m ? { n: m[1] ? Number(m[1]) : 0, day: DAY_CODES[m[2].toUpperCase()] } : null;
    })
    .filter((x: { n: number; day: number } | null): x is { n: number; day: number } => x !== null);
  const nums = (s?: string) => (s ?? "").split(",").map(Number).filter((n) => Number.isInteger(n) && n !== 0);
  return {
    freq,
    interval: Math.max(1, Math.min(1000, Number(parts.INTERVAL) || 1)),
    count: parts.COUNT ? Math.max(1, Math.min(5000, Number(parts.COUNT) || 1)) : null,
    until: parts.UNTIL ? parseWhen(parts.UNTIL, /T/.test(parts.UNTIL) ? "" : "VALUE=DATE") : null,
    byDay,
    byMonthDay: nums(parts.BYMONTHDAY),
    byMonth: nums(parts.BYMONTH).filter((n) => n >= 1 && n <= 12),
    bySetPos: nums(parts.BYSETPOS),
    weekStart: DAY_CODES[(parts.WKST ?? "").toUpperCase()] ?? 1,
  };
}

/** The days a rule produces within one period (a day, week, month or year), in order. */
function periodDays(rule: Rule, start: Wall, periodStart: Wall): Wall[] {
  let days = matchingDays(rule, start, periodStart);
  if (rule.byMonth.length) days = days.filter((d) => rule.byMonth.includes(d.m));
  if (!rule.bySetPos.length) return days;
  const picks = new Set(rule.bySetPos.map((p) => (p > 0 ? p - 1 : days.length + p)));
  return days.filter((_, i) => picks.has(i));
}

function matchingDays(rule: Rule, start: Wall, periodStart: Wall): Wall[] {
  if (rule.freq === "DAILY") {
    return rule.byDay.length && !rule.byDay.some((b) => b.day === weekday(periodStart)) ? [] : [periodStart];
  }
  if (rule.freq === "WEEKLY") {
    const days = rule.byDay.length ? [...new Set(rule.byDay.map((b) => b.day))] : [weekday(start)];
    const from = addDaysWall(periodStart, -((weekday(periodStart) - rule.weekStart + 7) % 7));
    return days
      .map((d) => addDaysWall(from, (d - rule.weekStart + 7) % 7))
      .sort((a, b) => dayNumber(a) - dayNumber(b));
  }
  const monthDays = (y: number, m: number): Wall[] => {
    const dim = daysInMonth(y, m);
    const out: number[] = [];
    if (rule.byMonthDay.length) {
      for (const n of rule.byMonthDay) {
        const d = n > 0 ? n : dim + n + 1;
        // With weekdays too, both must match ("Friday the 13th").
        if (d >= 1 && d <= dim && (!rule.byDay.length || rule.byDay.some((b) => b.day === weekday({ y, m, d })))) out.push(d);
      }
    } else if (rule.byDay.length) {
      for (const { n, day } of rule.byDay) {
        const matches: number[] = [];
        for (let d = 1; d <= dim; d++) if (weekday({ y, m, d }) === day) matches.push(d);
        if (n === 0) out.push(...matches);
        else {
          const pick = n > 0 ? matches[n - 1] : matches[matches.length + n];
          if (pick) out.push(pick);
        }
      }
    } else if (start.d <= dim) out.push(start.d);
    return [...new Set(out)].sort((a, b) => a - b).map((d) => ({ ...start, y, m, d }));
  };
  if (rule.freq === "MONTHLY") return monthDays(periodStart.y, periodStart.m);
  // YEARLY
  const months = rule.byMonth.length ? rule.byMonth : [start.m];
  return months
    .sort((a, b) => a - b)
    .flatMap((m) =>
      rule.byDay.length || rule.byMonthDay.length
        ? monthDays(periodStart.y, m)
        : start.d <= daysInMonth(periodStart.y, m)
          ? [{ ...start, y: periodStart.y, m, d: start.d }]
          : [],
    );
}

function nextPeriod(rule: Rule, p: Wall): Wall {
  if (rule.freq === "DAILY") return addDaysWall(p, rule.interval);
  if (rule.freq === "WEEKLY") return addDaysWall(p, 7 * rule.interval);
  if (rule.freq === "MONTHLY") {
    const total = p.y * 12 + (p.m - 1) + rule.interval;
    return { ...p, y: Math.floor(total / 12), m: (total % 12) + 1, d: 1 };
  }
  return { ...p, y: p.y + rule.interval, m: 1, d: 1 };
}

/**
 * Wall-clock starts of every occurrence of `rule` from `firstDay` (a day
 * number; earlier ones are only counted) to `lastDay` (local key).
 */
function* occurrences(rule: Rule, start: When, firstDay: number, lastDay: string): Generator<Wall> {
  let period: Wall = rule.freq === "MONTHLY" ? { ...start.wall, d: 1 } : rule.freq === "YEARLY" ? { ...start.wall, m: 1, d: 1 } : start.wall;
  const startDay = dayNumber(start.wall);
  const untilStamp = rule.until
    ? rule.until.anchor.kind === "date"
      ? toLocal({ ...rule.until.wall, h: 23, mi: 59 }, { kind: "floating" }).getTime()
      : toLocal(rule.until.wall, rule.until.anchor.kind === "utc" ? rule.until.anchor : start.anchor).getTime()
    : Infinity;
  let produced = 0;
  for (let steps = 0; steps < MAX_STEPS; steps++) {
    for (const day of periodDays(rule, start.wall, period)) {
      const n = dayNumber(day);
      if (n < startDay) continue;
      if (n < firstDay) {
        if (++produced === rule.count) return;
        continue;
      }
      const w: Wall = { ...day, h: start.wall.h, mi: start.wall.mi };
      const at = toLocal(w, start.anchor);
      if (at.getTime() > untilStamp) return;
      if (localKey(at) > lastDay) return;
      yield w;
      if (++produced === rule.count) return;
    }
    period = nextPeriod(rule, period);
  }
}

// ---------- putting it together ----------

/**
 * Every occurrence from `from` to `to` (YYYY-MM-DD, inclusive), in this
 * device's time zone, sorted by day and time.
 */
export function expandIcs(text: string, from: string, to: string): ExternalEvent[] {
  const raw = readEvents(text);
  const out: ExternalEvent[] = [];

  // Changed single occurrences (RECURRENCE-ID), grouped by the series' UID.
  const overrides = new Map<string, Set<string>>();
  for (const ev of raw) {
    const rid = first(ev, "RECURRENCE-ID");
    const uid = first(ev, "UID")?.value;
    if (!rid || !uid) continue;
    const dt = first(ev, "DTSTART");
    const startAnchor = dt ? parseWhen(dt.value, dt.params)?.anchor : undefined;
    const w = parseWhen(rid.value, rid.params);
    if (!w) continue;
    // A RECURRENCE-ID without its own zone uses the event's.
    const anchor = w.anchor.kind === "floating" && startAnchor && startAnchor.kind !== "date" ? startAnchor : w.anchor;
    const set = overrides.get(uid) ?? new Set<string>();
    set.add(occurrenceStamp(w.wall, anchor));
    overrides.set(uid, set);
  }

  const fromDay = dayNumber(parseWhen(from.replaceAll("-", ""), "")!.wall);
  const toDay = dayNumber(parseWhen(to.replaceAll("-", ""), "")!.wall);
  const push = (e: ExternalEvent) => {
    if (out.length < MAX_FOUND && e.date >= from && e.date <= to) out.push(e);
  };

  for (const ev of raw) {
    if ((first(ev, "STATUS")?.value ?? "").toUpperCase() === "CANCELLED") continue;
    const dt = first(ev, "DTSTART");
    const start = dt && parseWhen(dt.value, dt.params);
    if (!start) continue;

    // Long over, or too far ahead: don't work out its times. Two days of slack covers any time zone.
    const dtEnd = first(ev, "DTEND");
    const endWhen = dtEnd ? parseWhen(dtEnd.value, dtEnd.params) : null;
    const dur = first(ev, "DURATION");
    const durMinutes = dur && !endWhen ? durationMinutes(dur.value) : null;
    const startDay = dayNumber(start.wall);
    const span = Math.max(0, endWhen ? dayNumber(endWhen.wall) - startDay : Math.ceil((durMinutes ?? 0) / 1440)) + 2;
    const rrule = first(ev, "RRULE");
    const rule = rrule && !first(ev, "RECURRENCE-ID") ? parseRule(rrule.value) : null;
    const lastStart = !rule ? startDay : rule.until ? dayNumber(rule.until.wall) : Infinity;
    if (startDay > toDay + 2 || lastStart + span < fromDay) continue;

    const uid = first(ev, "UID")?.value ?? `${dt.value}-${first(ev, "SUMMARY")?.value ?? ""}`;
    const title = unescapeText(first(ev, "SUMMARY")?.value ?? "").slice(0, 120) || "Busy";
    const location = unescapeText(first(ev, "LOCATION")?.value ?? "").slice(0, 200);
    const free = (first(ev, "TRANSP")?.value ?? "").toUpperCase() === "TRANSPARENT";

    // Length of each occurrence.
    const allDay = start.anchor.kind === "date";
    let minutes: number;
    if (endWhen) {
      const a = toLocal(start.wall, start.anchor).getTime();
      const b = toLocal(endWhen.wall, endWhen.anchor.kind === "floating" && start.anchor.kind === "zone" ? start.anchor : endWhen.anchor).getTime();
      minutes = Math.max(0, Math.round((b - a) / 60000));
    } else if (dur) minutes = durMinutes ?? (allDay ? 1440 : 60);
    else minutes = allDay ? 1440 : 0;

    const emit = (w: Wall) => {
      const at = toLocal(w, start.anchor);
      const base = { title, ...(location ? { location } : {}), ...(free ? { free: true } : {}) };
      if (allDay) {
        const days = Math.max(1, Math.round(minutes / 1440));
        for (let i = 0; i < days && i < 60; i++) {
          const d = addDaysWall(w, i);
          const key = keyOf(d.y, d.m, d.d);
          push({ id: `${uid}@${key}`, date: key, start: null, end: null, ...base });
        }
        return;
      }
      const key = localKey(at);
      const startMin = at.getHours() * 60 + at.getMinutes();
      const endAt = new Date(at.getTime() + Math.max(minutes, 0) * 60000);
      if (localKey(endAt) === key || minutes === 0) {
        push({ id: `${uid}@${key}T${startMin}`, date: key, start: startMin, end: minutes === 0 ? startMin : endAt.getHours() * 60 + endAt.getMinutes(), ...base });
        return;
      }
      // Runs past midnight: to the end of the first day, then the following day(s).
      push({ id: `${uid}@${key}T${startMin}`, date: key, start: startMin, end: 24 * 60 - 1, ...base });
      let day = new Date(at.getFullYear(), at.getMonth(), at.getDate() + 1);
      for (let i = 0; i < 14 && day.getTime() < endAt.getTime(); i++) {
        const k = localKey(day);
        const lastDay = localKey(endAt) === k;
        push({ id: `${uid}@${k}T0`, date: k, start: 0, end: lastDay ? endAt.getHours() * 60 + endAt.getMinutes() : 24 * 60 - 1, ...base });
        day = new Date(day.getFullYear(), day.getMonth(), day.getDate() + 1);
      }
    };

    if (!rule) {
      emit(start.wall);
      continue;
    }

    // Skipped and separately changed occurrences of this series.
    const skip = new Set(overrides.get(uid) ?? []);
    for (const ex of ev.get("EXDATE") ?? []) {
      for (const v of ex.value.split(",")) {
        const w = parseWhen(v, ex.params);
        if (!w) continue;
        const anchor = w.anchor.kind === "floating" && start.anchor.kind !== "date" ? start.anchor : w.anchor;
        skip.add(occurrenceStamp(w.wall, anchor));
      }
    }

    // Look back far enough that a long event started before `from` still shows.
    for (const w of occurrences(rule, start, fromDay - span, to)) {
      if (skip.has(occurrenceStamp(w, start.anchor))) continue;
      emit(w);
      if (out.length >= MAX_FOUND) break;
    }
  }

  const order = (a: ExternalEvent, b: ExternalEvent) => (a.date < b.date ? -1 : a.date > b.date ? 1 : (a.start ?? -1) - (b.start ?? -1) || a.title.localeCompare(b.title));
  return out.sort(order).slice(0, MAX_KEPT);
}
