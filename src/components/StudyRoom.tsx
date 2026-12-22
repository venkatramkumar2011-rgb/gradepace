"use client";

import { Copy, DoorOpen, LogOut, Users } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { RoomMember } from "@/lib/rooms";
import { normalizeCode } from "@/lib/share";
import { Button, Field, cx, inputClass } from "./ui";

const ROOM_KEY = "gradepace-room";
const NAME_KEY = "gradepace-room-name";
const ID_KEY = "gradepace-room-id";
const CHECK_IN_MS = 15_000;

function myId(): string {
  let id = localStorage.getItem(ID_KEY);
  if (!id) {
    id = crypto.randomUUID();
    localStorage.setItem(ID_KEY, id);
  }
  return id;
}

const clock = (ms: number) => {
  const s = Math.max(0, Math.round(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};

/**
 * Study with friends: open a room, share its code, and see who's focusing and
 * for how long. Nicknames only, no chat, no account. Checks in every 15 seconds
 * while this page is open; leaving or closing drops you from the room.
 */
export function StudyRoom({ endsAt, phase }: { endsAt: number | null; phase: "Focus" | "Break" | "" }) {
  const [code, setCode] = useState<string | null>(() => (typeof window === "undefined" ? null : localStorage.getItem(ROOM_KEY)));
  const [name, setName] = useState(() => (typeof window === "undefined" ? "" : localStorage.getItem(NAME_KEY) ?? ""));
  const [joinCode, setJoinCode] = useState("");
  const [members, setMembers] = useState<RoomMember[]>([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const status = useRef({ endsAt, phase, name });
  useEffect(() => {
    status.current = { endsAt, phase, name };
  });

  // Check in now and every 15 seconds; again right away when my timer changes.
  useEffect(() => {
    if (!code) return;
    let stopped = false;
    const checkIn = async () => {
      try {
        const res = await fetch(`/api/rooms/${code}`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ id: myId(), name: status.current.name || "Someone", endsAt: status.current.endsAt, phase: status.current.phase }),
        });
        const data = await res.json().catch(() => ({}));
        if (stopped) return;
        if (res.ok) {
          setMembers(data.members ?? []);
          setError("");
        } else if (res.status === 404) {
          localStorage.removeItem(ROOM_KEY);
          setCode(null);
          setError("That room closed. Rooms close 12 hours after anyone last used them.");
        } else setError(data.error ?? "Couldn't reach the room.");
      } catch {
        if (!stopped) setError("You're offline. The room will catch up when you're back.");
      }
    };
    void checkIn();
    const id = window.setInterval(checkIn, CHECK_IN_MS);
    return () => {
      stopped = true;
      window.clearInterval(id);
    };
  }, [code, endsAt, phase]);

  // Leave when the page closes.
  useEffect(() => {
    if (!code) return;
    const bye = () => navigator.sendBeacon?.(`/api/rooms/${code}?id=${encodeURIComponent(myId())}&leave=1`);
    window.addEventListener("pagehide", bye);
    return () => window.removeEventListener("pagehide", bye);
  }, [code]);

  // Tick the countdowns while anyone is focusing.
  const anyone = members.some((m) => m.endsAt);
  useEffect(() => {
    if (!anyone) return;
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [anyone]);

  const enter = (c: string) => {
    localStorage.setItem(ROOM_KEY, c);
    localStorage.setItem(NAME_KEY, name.trim());
    setCode(c);
    setError("");
  };
  const create = async () => {
    setBusy(true);
    try {
      const res = await fetch("/api/rooms", { method: "POST" });
      const data = await res.json();
      if (res.ok) enter(data.code);
      else setError(data.error ?? "Couldn't open a room.");
    } catch {
      setError("You're offline. Rooms need a connection.");
    }
    setBusy(false);
  };
  const join = () => {
    const c = normalizeCode(joinCode);
    if (!c) return setError("Room codes are 6 letters and numbers.");
    enter(c);
  };
  const leaveRoom = () => {
    if (code) void fetch(`/api/rooms/${code}?id=${encodeURIComponent(myId())}`, { method: "DELETE" }).catch(() => {});
    localStorage.removeItem(ROOM_KEY);
    setCode(null);
    setMembers([]);
  };

  const me = typeof window === "undefined" ? "" : localStorage.getItem(ID_KEY);
  return (
    <section className="rise glass-panel p-5 sm:p-6 lg:col-span-2" aria-labelledby="study-room">
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="study-room" className="flex items-center gap-2 text-sm font-medium text-ink-soft"><Users className="size-4" aria-hidden />Study with friends</h2>
        {code && <span className="text-sm text-ink-faint">{members.length} here</span>}
      </div>

      {!code ? (
        <div className="mt-3 space-y-3">
          <p className="text-[15px] text-ink-soft">Open a room, send friends the code, and see each other&apos;s timers. Just nicknames, no chat.</p>
          <Field label="Your nickname">
            <input className={cx(inputClass, "max-w-xs")} value={name} maxLength={24} onChange={(e) => setName(e.target.value)} placeholder="Maya" />
          </Field>
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="primary" disabled={busy || !name.trim()} onClick={create}><DoorOpen className="size-4" /> Open a room</Button>
            <span className="px-1 text-sm text-ink-faint">or</span>
            <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); join(); }}>
              <input className={cx(inputClass, "w-32 font-mono uppercase tracking-[0.15em]")} aria-label="Room code" placeholder="CODE" maxLength={9}
                value={joinCode} onChange={(e) => setJoinCode(e.target.value)} autoCapitalize="characters" autoComplete="off" />
              <Button type="submit" disabled={!name.trim() || !joinCode.trim()}>Join</Button>
            </form>
          </div>
        </div>
      ) : (
        <div className="mt-3 space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-2xl font-semibold tracking-[0.2em]" aria-label={`Room code ${code.split("").join(" ")}`}>{code}</span>
            <Button size="sm" onClick={async () => { await navigator.clipboard?.writeText(code); setCopied(true); }}>
              <Copy className="size-3.5" /> {copied ? "Copied" : "Copy code"}
            </Button>
            <Button size="sm" variant="ghost" className="ml-auto" onClick={leaveRoom}><LogOut className="size-3.5" /> Leave</Button>
          </div>
          <ul className="grid gap-2 sm:grid-cols-2" aria-live="polite">
            {members.map((m) => {
              const left = m.endsAt ? m.endsAt - now : 0;
              return (
                <li key={m.id} className="flex items-center justify-between gap-3 rounded-xl bg-card px-3.5 py-2.5 ring-1 ring-line">
                  <span className="min-w-0">
                    <span className="block truncate font-medium">{m.name}{m.id === me ? " (you)" : ""}</span>
                    <span className="block text-[13px] text-ink-soft">
                      {m.endsAt && left > 0 ? (m.phase === "Break" ? "On a break" : "Focusing") : "Not focusing right now"}
                    </span>
                  </span>
                  {m.endsAt && left > 0 && (
                    <span className={cx("tabular shrink-0 rounded-full px-2.5 py-1 text-sm font-semibold", m.phase === "Break" ? "bg-line-soft text-ink-soft" : "bg-accent-soft text-accent-ink")}>
                      {clock(left)}
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
          <p className="text-xs text-ink-faint">Start a focus session and your friends see your timer. Leaving this page takes you out of the room.</p>
        </div>
      )}
      {error && <p role="alert" className="mt-3 text-sm text-bad">{error}</p>}
    </section>
  );
}
