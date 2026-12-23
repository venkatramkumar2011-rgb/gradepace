"use client";

import { Plus } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { haptic } from "@/lib/haptics";
import { NICKNAME_KEY as NAME_KEY } from "@/lib/name";
import { prefs } from "@/lib/prefs";
import type { RoomMember } from "@/lib/rooms";
import { inviteIn, normalizeCode } from "@/lib/share";
import { play } from "@/lib/sounds";
import { Modal, cx } from "./ui";

const ROOM_KEY = "gradepace-room";
const ID_KEY = "gradepace-room-id";
const CHECK_IN_MS = 15_000;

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

const inviteLink = (code: string) => `${window.location.origin}/#/focus?room=${code}`;

/**
 * Study with friends: a room you're in while Focus is open, with everyone's
 * timer in it. Nicknames only, no chat, no account. Checks in every 15 seconds.
 */
export function useStudyRoom(mine: MyFocus) {
  const [code, setCode] = useState<string | null>(() => read(ROOM_KEY) || null);
  const [name, setName] = useState(() => read(NAME_KEY) || prefs().name || "");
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

  // Check in now and every 15 seconds; again right away when my timer changes.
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
        } else if (res.status === 404) {
          localStorage.removeItem(ROOM_KEY);
          setCode(null);
          setError("That room closed. Start a new one any time.");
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
  }, [code, mine.endsAt, mine.phase]);

  // Leave when the page closes.
  useEffect(() => {
    if (!code) return;
    const bye = () => navigator.sendBeacon?.(`/api/rooms/${code}?id=${encodeURIComponent(myId())}&leave=1`);
    window.addEventListener("pagehide", bye);
    return () => window.removeEventListener("pagehide", bye);
  }, [code]);

  const enter = (c: string, as: string) => {
    localStorage.setItem(ROOM_KEY, c);
    localStorage.setItem(NAME_KEY, as.trim());
    latest.current.name = as.trim();
    seen.current = new Set();
    setName(as.trim());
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
    create: async (as: string) => {
      try {
        const res = await fetch("/api/rooms", { method: "POST" });
        const data = await res.json();
        if (res.ok) enter(data.code, as);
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
    <div className={cx("friend-sun pop-in flex flex-col items-center text-center", small ? "w-[72px]" : "w-[84px]", rest && "is-rest", on && "is-on")}>
      <svg viewBox="0 0 80 80" className={small ? "size-[58px]" : "size-[76px]"} aria-hidden>
        {Array.from({ length: RAYS }, (_, i) => (
          <rect key={i} className={cx("ray", i < lit && "is-lit")} x="37" y="2" width="6" height="12.5" rx="3" transform={`rotate(${i * 30} 40 40)`} style={{ transitionDelay: `${i * 30}ms` }} />
        ))}
        <circle className="disc" cx="40" cy="40" r="21" />
        <text x="40" y="49.5" textAnchor="middle" className="poster" fontSize="27">{(name.trim()[0] ?? "?").toUpperCase()}</text>
      </svg>
      <span className="whole mt-1 line-clamp-2 w-full text-[14px] font-semibold leading-tight">{you ? "You" : name}</span>
      <span className="w-full truncate text-[13px] leading-tight text-ink-soft">{rest ? `Break, ${left} min` : on ? `${left} min left` : "Here"}</span>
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
  return (
    <div className="flex flex-wrap items-start justify-center gap-x-1.5 gap-y-3" aria-live="polite">
      {!small && <FriendSun name={room.name || "You"} focus={mine} now={now} you />}
      {room.friends.map((m) => <FriendSun key={m.id} name={m.name} focus={m} now={now} small={small} />)}
      {onInvite && (
        <button type="button" onClick={onInvite} className="press flex w-[84px] flex-col items-center text-center">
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
      <input className={cx(bigInput, "text-[28px] font-semibold tracking-[-0.02em]")} value={name} maxLength={24} autoComplete="nickname"
        onChange={(e) => setName(e.target.value)} placeholder="Your nickname" />
      <span className="mt-2 block text-[14px] text-ink-soft">It&apos;s all your friends see, along with your timer.</span>
    </label>
  );
}

/** Start a room, join one with a code, or invite people to the one you're in. */
export function FriendsSheet({ room, mine, onClose }: { room: StudyRoomState; mine: MyFocus; onClose: () => void }) {
  const [name, setName] = useState(room.name);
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
      setSent("Copied. Paste it in your group chat.");
    };
    return (
      <Modal poster title="Study with friends" onClose={onClose}>
        <div className="space-y-7 pt-1 text-center">
          <FriendsRow room={room} mine={mine} now={now} />
          <div>
            <button type="button" onClick={share} className={cx(wide, "sun-button")}>Send an invite</button>
            <p className="mt-2 min-h-5 text-[14px] text-ink-soft" role="status">{sent || "One link, any group chat. They tap it and they're in."}</p>
          </div>
          <div>
            <p className="text-[14px] text-ink-soft">Sitting together? Read them this code.</p>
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
    <Modal poster title="Study with friends" subtitle="Separate desks, same timer. No chat, nothing to scroll." onClose={onClose}>
      <form
        className="space-y-7 pt-3"
        onSubmit={async (e) => {
          e.preventDefault();
          if (!ready || (byCode && !code)) return;
          if (byCode) return room.join(code!, name);
          setBusy(true);
          await room.create(name);
          setBusy(false);
        }}
      >
        <div className="flex justify-center"><FriendSun name={name || "?"} focus={mine} now={now} you /></div>
        <NameField name={name} setName={setName} />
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
export function InviteSheet({ code, room }: { code: string; room: StudyRoomState }) {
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
        if (ok) setThere(data.members ?? []);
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
      subtitle={gone ? undefined : there && there.length > 1 ? `${there.length} people are in there now.` : "Separate desks, same timer."}
      onClose={room.dismissInvite}
    >
      {gone ? (
        <div className="space-y-6 pt-3 text-center">
          <p role="alert" className="text-[16px]">{gone}</p>
          <button type="button" onClick={room.dismissInvite} className={cx(wide, "sun-button")}>Okay</button>
        </div>
      ) : (
        <form className="space-y-7 pt-3" onSubmit={(e) => { e.preventDefault(); if (name.trim()) room.join(code, name); }}>
          <div className="flex min-h-[112px] flex-wrap items-start justify-center gap-x-1.5 gap-y-3">
            {there?.map((m) => <FriendSun key={m.id} name={m.name} focus={m} now={now} />)}
          </div>
          <NameField name={name} setName={setName} />
          <button type="submit" disabled={!name.trim()} className={cx(wide, "sun-button")}>{who ? `Join ${who}` : "Join"}</button>
        </form>
      )}
    </Modal>
  );
}
