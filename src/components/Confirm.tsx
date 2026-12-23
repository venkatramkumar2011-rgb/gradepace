"use client";

import { useEffect, useState } from "react";
import { haptic } from "@/lib/haptics";
import { Button, Modal } from "./ui";

interface Question {
  title: string;
  /** What happens if they say yes. */
  text: string;
  yes: string;
  no?: string;
  danger?: boolean;
}

let show: ((q: Question & { answer: (yes: boolean) => void }) => void) | null = null;

/** Asks before something that can't be undone. Resolves to true for yes, and to false for anything else. */
export const confirmFirst = (q: Question) =>
  new Promise<boolean>((answer) => (show ? show({ ...q, answer }) : answer(window.confirm(`${q.title} ${q.text}`))));

/** Where those questions appear. Lives once, in the Dashboard. */
export function ConfirmHost() {
  const [q, setQ] = useState<(Question & { answer: (yes: boolean) => void }) | null>(null);
  useEffect(() => {
    show = setQ;
    return () => {
      show = null;
    };
  }, []);
  if (!q) return null;
  const reply = (yes: boolean) => {
    if (yes) haptic("medium");
    q.answer(yes);
    setQ(null);
  };
  return (
    <Modal poster title={q.title} subtitle={q.text} onClose={() => reply(false)}>
      <div className="grid grid-cols-2 gap-2.5 pt-1">
        <Button className="!h-[52px] !rounded-full !text-[17px] !font-semibold" onClick={() => reply(false)}>{q.no ?? "Keep it"}</Button>
        <Button className={q.danger ? "!h-[52px] !rounded-full !border-transparent !bg-bad !text-[17px] !font-semibold !text-paper" : "!h-[52px] !rounded-full !text-[17px] !font-semibold"}
          variant={q.danger ? "danger" : "primary"} onClick={() => reply(true)}>{q.yes}</Button>
      </div>
    </Modal>
  );
}
