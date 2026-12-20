/**
 * Study rooms: friends join with a code and see each other's focus timers.
 * No chat, no accounts needed, nothing kept: a room disappears 12 hours after
 * it was last used, and a person drops off when their page stops checking in.
 */

export interface RoomMember {
  /** A random id the browser picks; never an account id. */
  id: string;
  /** A nickname, shown to the room. */
  name: string;
  /** When their focus session ends (ms since epoch), or null when they're not focusing. */
  endsAt: number | null;
  /** What they're on: "Focus" or "Break" (Pomodoro), or empty. */
  phase: string;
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

const str = (v: unknown, max: number) => (typeof v === "string" ? v.slice(0, max).trim() : "");

/** A check-in body, cleaned. Null when it isn't one. */
export function sanitizeCheckIn(v: unknown, now: number): Omit<RoomMember, "seen"> | null {
  if (typeof v !== "object" || v === null) return null;
  const o = v as Record<string, unknown>;
  const id = str(o.id, 40);
  if (!/^[A-Za-z0-9_-]{8,40}$/.test(id)) return null;
  const name = str(o.name, 24).replace(/[\u0000-\u001f]/g, "") || "Someone";
  const endsAt = typeof o.endsAt === "number" && o.endsAt > now && o.endsAt < now + 8 * 3600_000 ? Math.round(o.endsAt) : null;
  const phase = o.phase === "Break" ? "Break" : endsAt ? "Focus" : "";
  return { id, name, endsAt, phase };
}

/** Drops members who stopped checking in. */
export function pruneRoom(room: Room, now: number): Room {
  const members = Object.fromEntries(Object.entries(room.members).filter(([, m]) => now - m.seen < MEMBER_TIMEOUT_MS));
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
    .map(({ id, name, endsAt, phase }) => ({ id, name, endsAt: endsAt && endsAt > now ? endsAt : null, phase: endsAt && endsAt > now ? phase : "" }))
    .sort((a, b) => (a.endsAt === null ? 1 : 0) - (b.endsAt === null ? 1 : 0) || (a.endsAt ?? 0) - (b.endsAt ?? 0) || a.name.localeCompare(b.name));
}
