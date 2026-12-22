"use client";

import { useCallback, useEffect, useRef, type PointerEvent as ReactPointerEvent } from "react";
import type { CalItem } from "@/lib/calendar";
import { haptic } from "@/lib/haptics";

/** Where something was dropped: a day, and a time when dropped on the time grid. */
export interface DropTarget {
  date: string;
  minutes: number | null;
}

const HOLD_MS = 320;
const SLOP = 8;
const SNAP = 15;

/**
 * Drag calendar items to another day or time. Mouse: press and move. Touch:
 * press and hold, then move (a quick swipe still scrolls). Drop targets are
 * elements with `data-drop-date`; time columns also carry `data-drop-start`
 * (minutes at their top) and `data-drop-hours` (how many hours tall it is).
 */
export function useCalendarDrag(onDrop: (item: CalItem, target: DropTarget) => void) {
  const state = useRef<{
    item: CalItem;
    pointerId: number;
    x: number;
    y: number;
    active: boolean;
    timer: number | null;
    ghost: HTMLElement | null;
    over: HTMLElement | null;
    /** Minutes between the item's top and where it was grabbed. */
    grab: number;
    label: string;
    hue: number;
  } | null>(null);
  const suppressClick = useRef(false);
  const dropRef = useRef(onDrop);
  useEffect(() => {
    dropRef.current = onDrop;
  }, [onDrop]);

  const targetAt = (x: number, y: number) => {
    const el = document.elementFromPoint(x, y)?.closest<HTMLElement>("[data-drop-date]") ?? null;
    if (!el) return { el: null, target: null };
    const start = el.dataset.dropStart;
    // Measured on screen, so it stays right when Settings makes text larger (page zoom).
    const rect = el.getBoundingClientRect();
    const perHour = rect.height / Number(el.dataset.dropHours);
    let minutes: number | null = null;
    if (start !== undefined && perHour > 0) {
      const raw = Number(start) + ((y - rect.top) / perHour) * 60 - (state.current?.grab ?? 0);
      minutes = Math.max(0, Math.min(24 * 60 - SNAP, Math.round(raw / SNAP) * SNAP));
    }
    return { el, target: { date: el.dataset.dropDate!, minutes } };
  };

  const finish = useCallback((drop: boolean, x?: number, y?: number) => {
    const s = state.current;
    if (!s) return;
    if (s.timer) window.clearTimeout(s.timer);
    s.ghost?.remove();
    s.over?.classList.remove("cal-drop");
    document.documentElement.classList.remove("cal-dragging");
    // Read the target first: it needs to know where on the item it was grabbed.
    const target = drop && s.active && x !== undefined && y !== undefined ? targetAt(x, y).target : null;
    state.current = null;
    if (!s.active) return;
    suppressClick.current = true;
    window.setTimeout(() => (suppressClick.current = false), 0);
    if (target) dropRef.current(s.item, target);
  }, []);

  const activate = useCallback(() => {
    const s = state.current;
    if (!s || s.active) return;
    s.active = true;
    document.documentElement.classList.add("cal-dragging");
    haptic("light");
    const ghost = document.createElement("div");
    ghost.className = "cal-ghost cal-tint rounded-lg px-2.5 py-1.5 text-[13px] font-semibold";
    ghost.style.setProperty("--h", String(s.hue));
    ghost.style.background = "var(--cal-bg)";
    ghost.style.color = "var(--cal-ink)";
    ghost.style.borderLeft = "3px solid var(--cal-bar)";
    ghost.textContent = s.label;
    ghost.style.left = `${s.x}px`;
    ghost.style.top = `${s.y}px`;
    document.body.appendChild(ghost);
    s.ghost = ghost;
  }, []);

  useEffect(() => {
    const move = (e: PointerEvent) => {
      const s = state.current;
      if (!s || e.pointerId !== s.pointerId) return;
      const far = Math.hypot(e.clientX - s.x, e.clientY - s.y) > SLOP;
      if (!s.active) {
        if (!far) return;
        if (e.pointerType === "mouse") activate();
        else return finish(false); // moved before the hold: it's a scroll
      }
      s.ghost!.style.left = `${e.clientX}px`;
      s.ghost!.style.top = `${e.clientY}px`;
      const { el } = targetAt(e.clientX, e.clientY);
      if (el !== s.over) {
        s.over?.classList.remove("cal-drop");
        el?.classList.add("cal-drop");
        s.over = el;
      }
    };
    const up = (e: PointerEvent) => {
      if (state.current && e.pointerId === state.current.pointerId) finish(true, e.clientX, e.clientY);
    };
    const cancel = (e: PointerEvent) => {
      if (state.current && e.pointerId === state.current.pointerId) finish(false);
    };
    // Once a touch drag starts, the page mustn't scroll under the finger.
    const touchMove = (e: TouchEvent) => {
      if (state.current?.active) e.preventDefault();
    };
    const key = (e: KeyboardEvent) => e.key === "Escape" && finish(false);
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", cancel);
    window.addEventListener("keydown", key);
    document.addEventListener("touchmove", touchMove, { passive: false });
    return () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", cancel);
      window.removeEventListener("keydown", key);
      document.removeEventListener("touchmove", touchMove);
      finish(false);
    };
  }, [activate, finish]);

  /** Spread onto anything that can be dragged. */
  const handle = useCallback(
    (item: CalItem, label: string) => ({
      onPointerDown: (e: ReactPointerEvent<HTMLElement>) => {
        if (e.button !== 0) return;
        finish(false);
        let grab = 0;
        const column = e.currentTarget.closest<HTMLElement>("[data-drop-hours]");
        if (column && "start" in item && item.start !== null) {
          const top = e.currentTarget.getBoundingClientRect().top;
          grab = ((e.clientY - top) / (column.getBoundingClientRect().height / Number(column.dataset.dropHours))) * 60;
        }
        state.current = {
          item,
          pointerId: e.pointerId,
          x: e.clientX,
          y: e.clientY,
          active: false,
          timer: e.pointerType === "mouse" ? null : window.setTimeout(activate, HOLD_MS),
          ghost: null,
          over: null,
          grab,
          label,
          hue: item.hue,
        };
      },
      // Long-press on phones would otherwise open the browser's menu.
      onContextMenu: (e: React.MouseEvent) => {
        if (state.current) e.preventDefault();
      },
    }),
    [activate, finish],
  );

  /** True right after a drag, so the item's click (open editor) is skipped. */
  const justDragged = useCallback(() => suppressClick.current, []);

  return { handle, justDragged };
}
