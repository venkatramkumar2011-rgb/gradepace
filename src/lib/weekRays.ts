/**
 * The calendar's sun: seven days as seven rays. How long each ray is, which days
 * get a flower, and the sentence at the top.
 */
import { parseKey, type CalItem } from "./calendar.ts";
import { formatMinutes } from "./insights.ts";

export interface DayRay {
  date: string;
  /** Minutes of studying planned. */
  study: number;
  /** Things still to hand in, by title. */
  due: string[];
  /** A test, quiz or final is on this day. */
  test: boolean;
  /** How busy the day is, in study minutes: what's planned, plus time for what's due. */
  load: number;
}

const TEST = /\b(test|exam|quiz|midterm|final|finals)\b/i;
/** "Unit 5 test" is one; "Contest entry" isn't. */
export const isTestTitle = (title: string) => TEST.test(title);

export function dayRays(days: string[], byDay: Map<string, CalItem[]>): DayRay[] {
  return days.map((date) => {
    const items = byDay.get(date) ?? [];
    let study = 0;
    let load = 0;
    let test = false;
    const due: string[] = [];
    for (const i of items) {
      if (i.kind === "study") study += i.end - i.start;
      else if (i.kind === "due") {
        test ||= isTestTitle(i.title);
        if (i.done) continue;
        due.push(i.title);
        // Worth more of the grade, bigger part of the day.
        load += 30 + Math.min(i.weight ?? 5, 30) * 3;
      } else if (i.kind === "step" && !i.done) load += 15;
      else if (i.kind === "event") load += 20;
    }
    return { date, study, due, test, load: load + study };
  });
}

const weekday = (d: string) => parseKey(d).toLocaleDateString(undefined, { weekday: "long" });
const long = (min: number) =>
  min % 60 === 0 ? `${min / 60} ${min === 60 ? "hour" : "hours"}` : formatMinutes(min);

/** The big words over the sun and the rest of their sentence. */
export function weekHeadline(rays: DayRay[], today: string): { big: string; rest: string } {
  const at = rays.findIndex((r) => r.date === today);
  const dueIn = (list: DayRay[]) => list.reduce((n, r) => n + r.due.length, 0);
  if (at < 0) {
    if (rays[rays.length - 1].date < today) {
      const left = dueIn(rays);
      return left > 0
        ? { big: `${left} late`, rest: `still open from that week, like ${rays.find((r) => r.due.length)!.due[0]}.` }
        : { big: "All done", rest: "That week is behind you." };
    }
    const first = rays.find((r) => r.due.length > 0);
    return first
      ? { big: `${dueIn(rays)} due`, rest: `that week, starting with ${first.due[0]} on ${weekday(first.date)}.` }
      : { big: "Wide open", rest: "Nothing's due that week so far." };
  }
  const now = rays[at];
  const later = rays.slice(at + 1);
  const peak = later.reduce<DayRay | null>((p, r) => (r.load > (p?.load ?? 0) ? r : p), null);
  const then = !later.length ? "." : !peak || peak.load < now.load ? ", then it gets easier." : `. ${weekday(peak.date)} is the big one.`;
  if (now.study > 0) return { big: long(now.study), rest: `of studying today${then}` };
  if (now.due.length > 0) return { big: `${now.due.length} due`, rest: `today${then}` };
  const next = later.find((r) => r.due.length > 0);
  if (next) return { big: `${dueIn(later)} due`, rest: `before the week's out. First up is ${next.due[0]} on ${weekday(next.date)}.` };
  return { big: "All clear", rest: later.length ? "Nothing due for the rest of the week." : "Nothing due today." };
}
