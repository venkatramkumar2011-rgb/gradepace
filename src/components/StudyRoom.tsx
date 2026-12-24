"use client";

import { Plus } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { haptic } from "@/lib/haptics";
import { myName } from "@/lib/name";
import { CHECK_IN_MS, MAX_MEMBERS, fitRow, type RoomMember } from "@/lib/rooms";
import { inviteIn, normalizeCode } from "@/lib/share";
import { play } from "@/lib/sounds";
import { useStore } from "@/lib/store";
import { settingsOf } from "@/lib/types";
import { Modal, cx } from "./ui";

const ROOM_KEY = "gradepace-room";
const ID_KEY = "gradepace-room-id";

export type Friend = Omit<RoomMember, "seen">;
/** My own timer, as friends see it. */
export type MyFocus = Pick<RoomMember, "endsAt" | "phase" | "startedAt" | "until">;

const read = (key: string) => (typeof window === "undefined" ? "" : localStorage.getItem(key) ?? "");

function myId(): string {
  let id = read(ID_KEY);
  if (!id) {
    id = crypto.randomUUID();
    localStorage.setItem(ID_KEY, id);
  }
  return id;
}

/** The code in an invite link (`…/#/focus?room=ABC234`), unless you're already in that room. */
function readInvite(): string | null {
  if (typeof window === "undefined") return null;
  const code = inviteIn(window.location.hash);
  return code && code !== read(ROOM_KEY) ? code : null;
}

const FULL = "That room is full.";

const inviteLink = (code: string) => `${window.location.origin}/#/focus?room=${code}`;

/**
 * Study with friends: a room you're in while Focus is open, with everyone's
 * timer in it, under the name on their account. No chat. Checks in every 15 seconds.
 */
export function useStudyRoom(mine: MyFocus) {
  const [code, setCode] = useState<string | null>(() => read(ROOM_KEY) || null);
  const { state, setSettings } = useStore();
  const name = myName(settingsOf(state));
  const [invite, setInvite] = useState(readInvite);
  const [members, setMembers] = useState<Friend[]>([]);
  const [error, setError] = useState("");
  const latest = useRef({ mine, name });
  useEffect(() => {
    latest.current = { mine, name };
  });

  useEffect(() => {
    // Once it's read, the code comes out of the address, so a refresh doesn't ask again.
    const tidy = () => {
      if (/[?&]room=/.test(window.location.hash)) history.replaceState(null, "", "#/focus");
    };
    const onHash = () => {
      const next = readInvite();
      tidy();
      if (next) setInvite(next);
    };
    tidy();
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  // Check in now and every 15 seconds; again right away when my timer or my name changes.
  const seen = useRef(new Set<string>());
  useEffect(() => {
    if (!code) return;
    let stopped = false;
    const checkIn = async () => {
      try {
        const res = await fetch(`/api/rooms/${code}`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ id: myId(), name: latest.current.name || "Someone", ...latest.current.mine }),
        });
        const data = await res.json().catch(() => ({}));
        if (stopped) return;
        if (res.ok) {
          const next = (data.members ?? []) as Friend[];
          // Someone new walked in.
          if (seen.current.size > 0 && next.some((m) => !seen.current.has(m.id))) {
            haptic("medium");
            play("phase");
          }
          seen.current = new Set(next.map((m) => m.id));
          setMembers(next);
          setError("");
        } else if (res.status === 404 || res.status === 409) {
          localStorage.removeItem(ROOM_KEY);
          setCode(null);
          setMembers([]);
          setError(res.status === 409 ? FULL : "That room closed. Start a new one any time.");
        } else setError(data.error ?? "Couldn't reach the room.");
      } catch {
        if (!stopped) setError("You're offline. The room catches up when you're back.");
      }
    };
    void checkIn();
    const id = window.setInterval(checkIn, CHECK_IN_MS);
    const wake = () => {
      if (!document.hidden) void checkIn();
    };
    document.addEventListener("visibilitychange", wake);
    return () => {
      stopped = true;
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", wake);
    };
  }, [code, mine.endsAt, mine.phase, name]);

  // Leave when the page closes.
  useEffect(() => {
    if (!code) return;
    const bye = () => navigator.sendBeacon?.(`/api/rooms/${code}?id=${encodeURIComponent(myId())}&leave=1`);
    window.addEventListener("pagehide", bye);
    return () => window.removeEventListener("pagehide", bye);
  }, [code]);

  const enter = (c: string) => {
    localStorage.setItem(ROOM_KEY, c);
    seen.current = new Set();
    setCode(c);
    setInvite(null);
    setError("");
    haptic("medium");
  };
  const me = read(ID_KEY);
  return {
    code, name, invite, error,
    me: members.find((m) => m.id === me) ?? null,
    friends: code ? members.filter((m) => m.id !== me) : [],
    dismissInvite: () => setInvite(null),
    join: enter,
    /** Only asked when the account has no name yet. */
    saveName: (v: string) => setSettings({ name: v.replace(/\s+/g, " ").trim() }),
    create: async () => {
      try {
        const res = await fetch("/api/rooms", { method: "POST" });
        const data = await res.json();
        if (res.ok) enter(data.code);
        else setError(data.error ?? "Couldn't open a room.");
      } catch {
        setError("You're offline. Rooms need a connection.");
      }
    },
    leave: () => {
      if (code) void fetch(`/api/rooms/${code}?id=${encodeURIComponent(myId())}`, { method: "DELETE" }).catch(() => {});
      localStorage.removeItem(ROOM_KEY);
      setCode(null);
      setMembers([]);
    },
  };
}
export type StudyRoomState = ReturnType<typeof useStudyRoom>;

/** Everyone's clock, ticking once a second while someone is focusing. */
export function useTick(on: boolean) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!on) return;
    // Once right away: the last tick may be minutes old by the time someone starts.
    const first = window.setTimeout(() => setNow(Date.now()), 0);
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(id);
    };
  }, [on]);
  return now;
}

export const minutesLeft = (m: Pick<Friend, "until" | "endsAt">, now: number) => Math.max(0, Math.ceil(((m.until ?? m.endsAt ?? 0) - now) / 60_000));

const RAYS = 12;
/** One person as a sun: rays light up as their session goes by. On a break they turn pink; not focusing, there are none. */
export function FriendSun({ name, focus, now, small, you }: {
  name: string;
  focus: Pick<Friend, "endsAt" | "phase" | "startedAt" | "until"> | null;
  now: number;
  small?: boolean;
  you?: boolean;
}) {
  const on = Boolean(focus?.endsAt && focus.endsAt > now);
  const rest = on && focus!.phase === "Break";
  const from = focus?.startedAt ?? now;
  const lit = on ? Math.min(RAYS, Math.max(1, Math.ceil(((now - from) / Math.max(1, focus!.endsAt! - from)) * RAYS))) : 0;
  const left = on ? Math.max(1, Math.ceil((focus!.endsAt! - now) / 60_000)) : 0;
  return (
    <div className={cx("friend-sun pop-in flex flex-col items-center text-center", small ? "min-w-0 max-w-[88px] flex-1" : "w-[88px]", rest && "is-rest", on && "is-on")}>
      <svg viewBox="0 0 80 80" className={small ? "size-[58px]" : "size-[76px]"} aria-hidden>
        {Array.from({ length: RAYS }, (_, i) => (
          <rect key={i} className={cx("ray", i < lit && "is-lit")} x="37" y="2" width="6" height="12.5" rx="3" transform={`rotate(${i * 30} 40 40)`} style={{ transitionDelay: `${i * 30}ms` }} />
        ))}
        <circle className="disc" cx="40" cy="40" r="21" />
        <text x="40" y="49.5" textAnchor="middle" className="poster" fontSize="27">{(name.trim()[0] ?? "?").toUpperCase()}</text>
      </svg>
      <span className={cx("whole mt-1 line-clamp-2 w-full font-semibold leading-tight", !you && /\S{11}/.test(name) ? "text-[12.5px]" : "text-[14px]")}>{you ? "You" : name}</span>
      <span className="w-full text-balance text-[13px] leading-tight text-ink-soft">{rest ? `Break, ${left} min` : on ? `${left} min left` : "Here"}</span>
    </div>
  );
}

/** Everyone in the room side by side, with a spot to invite one more. */
export function FriendsRow({ room, mine, now, small, onInvite }: {
  room: StudyRoomState;
  mine: MyFocus;
  now: number;
  small?: boolean;
  onInvite?: () => void;
}) {
  // During a session it's one row, so the timer stays the big thing on the screen.
  const { shown, more } = fitRow(room.friends, small ? 4 : MAX_MEMBERS);
  return (
    <div className={cx("flex items-start justify-center", small ? "w-full gap-x-0.5" : "flex-wrap gap-x-0.5 gap-y-3")}>
      <span className="sr-only" aria-live="polite">{room.friends.length > 0 && `In the room: ${room.friends.map((m) => m.name).join(", ")}`}</span>
      {!small && <FriendSun name={room.name || "You"} focus={mine} now={now} you />}
      {shown.map((m) => <FriendSun key={m.id} name={m.name} focus={m} now={now} small={small} />)}
      {more > 0 && (
        <div className="friend-sun pop-in flex min-w-0 max-w-[88px] flex-1 flex-col items-center text-center" aria-hidden>
          <svg viewBox="0 0 80 80" className="size-[58px]">
            <circle className="disc" cx="40" cy="40" r="21" />
            <text x="40" y="49" textAnchor="middle" className="poster" fontSize="26">+{more}</text>
          </svg>
          <span className="mt-1 text-[14px] font-semibold leading-tight">more</span>
        </div>
      )}
      {onInvite && (
        <button type="button" onClick={onInvite} className="press flex w-[88px] flex-col items-center text-center">
          <span className="grid size-[76px] place-items-center">
            <span className="grid size-[52px] place-items-center rounded-full border-2 border-dashed border-ink-faint/60 text-ink-soft"><Plus className="size-5" /></span>
          </span>
          <span className="mt-1 text-[14px] font-semibold leading-tight">Invite</span>
        </button>
      )}
    </div>
  );
}

const bigInput = "w-full border-0 border-b-2 border-line bg-transparent pb-1.5 text-center text-ink outline-none placeholder:text-ink-faint/60 focus:border-ink";
const wide = "press h-14 w-full rounded-full text-[17px] font-semibold disabled:opacity-45";

function NameField({ name, setName }: { name: string; setName: (v: string) => void }) {
  return (
    <label className="block text-center">
      <input className={cx(bigInput, "text-[28px] font-semibold tracking-[-0.02em]")} value={name} maxLength={24} autoComplete="given-name"
        onChange={(e) => setName(e.target.value)} aria-label="Your name" placeholder="Your name" />
    </label>
  );
}

/** Start a room, join one with a code, or invite people to the one you're in. */
export function FriendsSheet({ room, mine, onClose }: { room: StudyRoomState; mine: MyFocus; onClose: () => void }) {
  const [name, setName] = useState(room.name);
  const [asks] = useState(!room.name);
  const [byCode, setByCode] = useState(false);
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState("");
  const now = useTick(room.friends.some((m) => m.endsAt) || Boolean(mine.endsAt));
  const ready = name.trim().length > 0;

  if (room.code) {
    const code = room.code;
    const share = async () => {
      const text = `Study with me on GradePace. If it asks, the code is ${code}.`;
      if (navigator.share) {
        await navigator.share({ title: "Study with me", text, url: inviteLink(code) }).catch(() => {});
        return;
      }
      await navigator.clipboard?.writeText(`${text} ${inviteLink(code)}`);
      setSent("Copied");
    };
    return (
      <Modal poster title="Study with friends" onClose={onClose}>
        <div className="space-y-7 pt-1 text-center">
          <FriendsRow room={room} mine={mine} now={now} />
          <div>
            <button type="button" onClick={share} className={cx(wide, "sun-button")}>Send an invite</button>
            <p className={cx("text-[14px] text-ink-soft", sent && "mt-2")} role="status">{sent}</p>
          </div>
          <div>
            <p className="text-[14px] text-ink-soft">Room code</p>
            <p className="poster mt-1 text-[54px] leading-none tracking-[0.08em]" aria-label={`Room code ${code.split("").join(" ")}`}>{code}</p>
          </div>
          {room.error && <p role="alert" className="text-[14px] text-bad">{room.error}</p>}
          <button type="button" onClick={() => { room.leave(); onClose(); }} className="press h-11 px-5 text-[15px] font-semibold text-ink-soft hover:text-ink">Leave the room</button>
        </div>
      </Modal>
    );
  }

  const code = normalizeCode(typed);
  return (
    <Modal poster title="Study with friends" onClose={onClose}>
      <form
        className={cx("seat-form flex flex-col gap-7 pt-3", byCode && "has-code")}
        onSubmit={async (e) => {
          e.preventDefault();
          if (!ready || (byCode && !code)) return;
          if (!room.name) room.saveName(name);
          if (byCode) return room.join(code!);
          setBusy(true);
          await room.create();
          setBusy(false);
        }}
      >
        <div className="seat-who flex justify-center"><FriendSun name={name || "?"} focus={mine} now={now} you /></div>
        {asks && <NameField name={name} setName={setName} />}
        {byCode && (
          <input className={cx(bigInput, "swap-in poster text-[44px] uppercase leading-none tracking-[0.12em]")} aria-label="Room code" placeholder="Code" maxLength={7} autoFocus
            value={typed} onChange={(e) => setTyped(e.target.value)} autoCapitalize="characters" autoComplete="off" autoCorrect="off" spellCheck={false} />
        )}
        {room.error && <p role="alert" className="text-center text-[14px] text-bad">{room.error}</p>}
        <div className="text-center">
          <button type="submit" disabled={busy || !ready || (byCode && !code)} className={cx(wide, "sun-button")}>
            {byCode ? "Join" : busy ? "One second" : "Start a room"}
          </button>
          <button type="button" onClick={() => setByCode((v) => !v)} className="press mt-2 h-11 px-5 text-[15px] font-semibold text-accent-ink">
            {byCode ? "Start my own instead" : "I have a code"}
          </button>
        </div>
      </form>
    </Modal>
  );
}

/** Opened from a friend's link: who's in there, and one button to sit down with them. */
export function InviteSheet({ code, room, onJoined }: { code: string; room: StudyRoomState; onJoined: () => void }) {
  const [name, setName] = useState(room.name);
  const [there, setThere] = useState<Friend[] | null>(null);
  const [gone, setGone] = useState("");
  const now = useTick(Boolean(there?.some((m) => m.endsAt)));
  useEffect(() => {
    let stopped = false;
    fetch(`/api/rooms/${code}`)
      .then(async (r) => ({ ok: r.ok, data: await r.json() }))
      .then(({ ok, data }) => {
        if (stopped) return;
        const inside = (data.members ?? []) as Friend[];
        if (ok && inside.length >= MAX_MEMBERS) setGone(FULL);
        else if (ok) setThere(inside);
        else setGone(data.error ?? "That room is closed.");
      })
      .catch(() => !stopped && setGone("You're offline. Open the link again when you're back."));
    return () => {
      stopped = true;
    };
  }, [code]);
  const who = there?.[0]?.name;
  return (
    <Modal
      poster
      title={who ? `${who} saved you a seat` : "Study with friends"}
      onClose={room.dismissInvite}
    >
      {gone ? (
        <div className="space-y-6 pt-3 text-center">
          <p role="alert" className="text-[16px]">{gone}</p>
          <button type="button" onClick={room.dismissInvite} className={cx(wide, "sun-button")}>Okay</button>
        </div>
      ) : (
        <form className="seat-form flex flex-col gap-7 pt-3" onSubmit={(e) => { e.preventDefault(); if (!name.trim()) return; if (!room.name) room.saveName(name); room.join(code); onJoined(); }}>
          <div className="seat-who flex min-h-[112px] flex-wrap items-start justify-center gap-x-0.5 gap-y-3">
            {there?.map((m) => <FriendSun key={m.id} name={m.name} focus={m} now={now} />)}
          </div>
          {!room.name && <NameField name={name} setName={setName} />}
          <button type="submit" disabled={!name.trim()} className={cx(wide, "sun-button")}>{who ? `Join ${who}` : "Join"}</button>
        </form>
      )}
    </Modal>
  );
}
