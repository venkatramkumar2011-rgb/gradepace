"use client";

import { useEffect, useState } from "react";

interface Note {
  text: string;
  undo: () => void;
  id: number;
}

let show: ((n: Note) => void) | null = null;
let count = 0;

/** After deleting something: says so for a few seconds, with a way to take it back. */
export const offerUndo = (text: string, undo: () => void) => show?.({ text, undo, id: ++count });

/** Where that note appears. Lives once, in the Dashboard. */
export function UndoHost() {
  const [note, setNote] = useState<Note | null>(null);
  const [leaving, setLeaving] = useState(false);
  useEffect(() => {
    show = (n) => {
      setLeaving(false);
      setNote(n);
    };
    return () => {
      show = null;
    };
  }, []);
  useEffect(() => {
    if (!note) return;
    const t = window.setTimeout(() => (leaving ? setNote(null) : setLeaving(true)), leaving ? 200 : 6000);
    return () => window.clearTimeout(t);
  }, [note, leaving]);

  return (
    <div role="status" className="pointer-events-none fixed inset-x-0 bottom-[calc(76px+env(safe-area-inset-bottom)+12px)] z-[55] flex justify-center px-float rail:bottom-6 rail:left-24">
      {note && (
        <p key={note.id} data-leaving={leaving || undefined} className="note pointer-events-auto flex max-w-md items-center gap-3 rounded-[26px] bg-ink py-1.5 pl-5 pr-1.5 text-[15px] font-medium leading-snug text-paper shadow-[0_12px_32px_-12px_rgb(9_30_26/0.55)]">
          <span className="whole line-clamp-2 min-w-0">{note.text}</span>
          <button type="button" className="press h-10 shrink-0 rounded-full bg-paper/15 px-5 font-semibold hover:bg-paper/25"
            onClick={() => {
              note.undo();
              setLeaving(true);
            }}>
            Undo
          </button>
        </p>
      )}
    </div>
  );
}
