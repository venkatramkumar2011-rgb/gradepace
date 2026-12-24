/**
 * Study rooms: friends join with a code and see each other's focus timers.
 * No chat, nothing kept: a room disappears 12 hours after
 * it was last used, and a person drops off when their page stops checking in.
 */

export interface RoomMember {
  /** A random id the browser picks; never an account id. */
  id: string;
  /** The name on their account, shown to the room. */
  name: string;
  /** When their focus session ends (ms since epoch), or null when they're not focusing. */
  endsAt: number | null;
  /** What they're on: "Focus" or "Break" (Pomodoro), or empty. */
  phase: string;
  /** When this stretch of focus (or break) began, for drawing how far along it is. */
  startedAt: number | null;
  /** When the whole session ends, breaks and all. */
  until: number | null;
  /** Last check-in, ms since epoch. */
  seen: number;
}

export interface Room {
  code: string;
  members: Record<string, RoomMember>;
}

export const ROOM_TTL_SEC = 12 * 3600;
/** A member who hasn't checked in for this long is gone. */
export const MEMBER_TIMEOUT_MS = 45_000;
export const MAX_MEMBERS = 12;
/** How often a page in a room checks in. */
export const CHECK_IN_MS = 15_000;
/**
 * Check-ins allowed from one internet address in 10 minutes. A whole school shares one
 * address, so this has to fit a few full rooms at once, not one person.
 */
export const ADDRESS_CHECK_INS = 2400;

/** A row with only so many spots: everyone, or the first few and how many more there are. */
export function fitRow<T>(all: T[], spots: number): { shown: T[]; more: number } {
  return all.length <= spots ? { shown: all, more: 0 } : { shown: all.slice(0, spots - 1), more: all.length - spots + 1 };
}

const str = (v: unknown, max: number) => (typeof v === "string" ? v.slice(0, max).trim() : "");

/** A check-in body, cleaned. Null when it isn't one. */
export function sanitizeCheckIn(v: unknown, now: number): Omit<RoomMember, "seen"> | null {
  if (typeof v !== "object" || v === null) return null;
  const o = v as Record<string, unknown>;
  const id = str(o.id, 40);
  if (!/^[A-Za-z0-9_-]{8,40}$/.test(id)) return null;
  const name = str(o.name, 24).replace(/[\u0000-\u001f]/g, "") || "Someone";
  const endsAt = typeof o.endsAt === "number" && o.endsAt > now && o.endsAt < now + 8 * 3600_000 ? Math.round(o.endsAt) : null;
  const phase = !endsAt ? "" : o.phase === "Break" ? "Break" : "Focus";
  const startedAt = endsAt && typeof o.startedAt === "number" && o.startedAt <= now + 60_000 && o.startedAt > now - 12 * 3600_000 ? Math.round(o.startedAt) : null;
  const until = endsAt && typeof o.until === "number" && o.until >= endsAt && o.until < now + 12 * 3600_000 ? Math.round(o.until) : endsAt;
  return { id, name, endsAt, phase, startedAt, until };
}

/**
 * Drops members who stopped checking in. A locked phone stops checking in too, and
 * that's the best kind of focusing, so someone mid-session stays until it ends.
 */
export function pruneRoom(room: Room, now: number): Room {
  const members = Object.fromEntries(Object.entries(room.members).filter(([, m]) => now - m.seen < MEMBER_TIMEOUT_MS || (m.until ?? 0) > now));
  return { ...room, members };
}

/** Adds or updates a member. Returns null when the room is full. */
export function checkIn(room: Room, member: Omit<RoomMember, "seen">, now: number): Room | null {
  const pruned = pruneRoom(room, now);
  if (!pruned.members[member.id] && Object.keys(pruned.members).length >= MAX_MEMBERS) return null;
  return { ...pruned, members: { ...pruned.members, [member.id]: { ...member, seen: now } } };
}

export function leave(room: Room, id: string): Room {
  const members = { ...room.members };
  delete members[id];
  return { ...room, members };
}

/** What the room shows: focusing people first, by who finishes soonest. */
export function roomView(room: Room, now: number): Omit<RoomMember, "seen">[] {
  return Object.values(pruneRoom(room, now).members)
    .map(({ id, name, endsAt, phase, startedAt = null, until = endsAt }) => {
      const on = endsAt !== null && endsAt > now;
      // This stretch is over but the session isn't (their phone is asleep): count to the end of it all.
      const later = !on && until !== null && until > now;
      return {
        id, name,
        endsAt: on ? endsAt : later ? until : null,
        phase: on ? phase : later ? "Focus" : "",
        startedAt: on || later ? startedAt : null,
        until: on || later ? until : null,
      };
    })
    .sort((a, b) => (a.endsAt === null ? 1 : 0) - (b.endsAt === null ? 1 : 0) || (a.endsAt ?? 0) - (b.endsAt ?? 0) || a.name.localeCompare(b.name));
}
