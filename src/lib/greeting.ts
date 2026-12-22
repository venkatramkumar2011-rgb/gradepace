/**
 * What Home says first: hello, by name, in a few different ways. The same
 * greeting stays for that part of the day, so it never changes while you look.
 * With a name, the name always comes last, so Home can make it the biggest word.
 */
export type DayPart = "morning" | "afternoon" | "evening" | "night";

export function dayPart(now: Date): DayPart {
  const h = now.getHours();
  return h >= 5 && h < 12 ? "morning" : h >= 12 && h < 17 ? "afternoon" : h >= 17 && h < 22 ? "evening" : "night";
}

// With a name, then without one.
type Hello = [named: string, plain: string];

const HELLOS: Record<DayPart, Hello[]> = {
  morning: [
    ["Good morning, @", "Good morning"],
    ["Rise and shine, @", "Rise and shine"],
    ["Morning, @", "Morning, sunshine"],
    ["New day, @", "Hello, new day"],
  ],
  afternoon: [
    ["Good afternoon, @", "Good afternoon"],
    ["Hey there, @", "Hey there"],
    ["Welcome back, @", "Welcome back"],
    ["Good to see you, @", "Good to see you"],
  ],
  evening: [
    ["Good evening, @", "Good evening"],
    ["Welcome back, @", "Welcome back"],
    ["Hey there, @", "Hey there"],
    ["Good to see you, @", "Good to see you"],
  ],
  night: [
    ["Still up, @?", "Still up?"],
    ["Rest up, @", "Rest up"],
    ["Sweet dreams, @", "Sweet dreams"],
    ["Hey night owl, @", "Hey, night owl"],
  ],
};

/** Some days get their own hello. */
function special(now: Date, part: DayPart, finals: boolean): Hello | null {
  if (part === "night") return null;
  if (finals) return ["You've got this, @", "You've got this"];
  const day = now.getDay();
  if (day === 1 && part === "morning") return ["New week, @", "New week"];
  if (day === 5) return ["Happy Friday, @", "Happy Friday"];
  if (day === 6) return ["Happy Saturday, @", "Happy Saturday"];
  if (day === 0) return ["Easy Sunday, @", "Easy Sunday"];
  return null;
}

/** A steady "random" number for a day, so the greeting changes from day to day but not on refresh. */
function luck(now: Date, part: DayPart): number {
  const key = `${now.getFullYear()}-${now.getMonth()}-${now.getDate()}-${part}`;
  let h = 2166136261;
  for (let i = 0; i < key.length; i++) h = Math.imul(h ^ key.charCodeAt(i), 16777619);
  h ^= h >>> 13;
  return (Math.imul(h, 1540483477) ^ (h >>> 15)) >>> 0;
}

export function greeting(now: Date, name = "", { finals = false } = {}): string {
  const part = dayPart(now);
  const own = special(now, part, finals);
  const n = luck(now, part);
  // On its own day a special hello comes up about two times in three; in finals week, always.
  const [named, plain] = own && (finals || n % 3 > 0) ? own : HELLOS[part][(n >>> 4) % HELLOS[part].length];
  const who = name.trim();
  return who ? named.replace("@", who) : plain;
}
