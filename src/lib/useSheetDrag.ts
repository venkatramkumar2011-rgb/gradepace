"use client";

import { useEffect, useRef, type RefObject } from "react";

/**
 * How far down a sheet has to slide to be off the screen. Not its own height: with the
 * keyboard up it's squeezed into the top half, and that would leave it standing halfway.
 */
export function offScreen(el: HTMLElement): string {
  const moved = getComputedStyle(el).transform;
  const already = moved === "none" ? 0 : new DOMMatrix(moved).m42;
  const floor = Math.max(document.documentElement.clientHeight, window.innerHeight);
  return `translateY(${Math.ceil(floor - el.getBoundingClientRect().top + already) + 24}px)`;
}

/**
 * Drag-to-dismiss for bottom sheets, the way iOS sheets feel:
 * - the sheet follows the finger 1:1 downward, with rubber-band friction upward;
 * - a quick flick closes it even if it only moved a little (velocity check);
 * - it starts from the handle/header anywhere, and from the body only when that
 *   body is scrolled to the top, so scrolling the content still works;
 * - the scrim fades as the sheet travels.
 * Returns `close()`, which plays the exit animation, then calls `onClose`.
 */
export function useSheetDrag({
  sheet, scrim, body, onClose, enabled,
}: {
  sheet: RefObject<HTMLElement | null>;
  scrim: RefObject<HTMLElement | null>;
  body: RefObject<HTMLElement | null>;
  onClose: () => void;
  enabled: boolean;
}) {
  const closing = useRef(false);
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  const close = () => {
    if (closing.current) return;
    closing.current = true;
    const el = sheet.current;
    const bg = scrim.current;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches
      || document.documentElement.hasAttribute("data-reduce-motion");
    const phone = window.matchMedia("(max-width: 639px)").matches;
    const gone = () => {
      // Already away, so Modal doesn't play it again.
      el?.setAttribute("data-left", "");
      onCloseRef.current();
    };
    if (!el || reduce) return gone();
    const current = getComputedStyle(el).transform;
    const from = current === "none" ? "translateY(0)" : current;
    const to = phone ? offScreen(el) : "translateY(12px) scale(0.97)";
    const sheetAnim = el.animate(
      [{ transform: from, opacity: 1 }, { transform: to, opacity: phone ? 1 : 0 }],
      { duration: phone ? 300 : 160, easing: "cubic-bezier(0.32, 0.72, 0, 1)", fill: "forwards" },
    );
    bg?.animate([{ opacity: getComputedStyle(bg).opacity }, { opacity: 0 }], {
      duration: phone ? 300 : 160, easing: "ease-out", fill: "forwards",
    });
    sheetAnim.onfinish = gone;
  };

  const closeRef = useRef(close);
  useEffect(() => {
    closeRef.current = close;
  });

  useEffect(() => {
    const el = sheet.current;
    if (!el || !enabled) return;

    let startY = 0;
    let startT = 0;
    let lastY = 0;
    let lastT = 0;
    let dragging = false;
    let pointerId: number | null = null;
    let height = 1;

    const set = (dy: number) => {
      // Upward drags meet growing resistance instead of a wall.
      const y = dy >= 0 ? dy : -Math.sqrt(-dy) * 2.2;
      el.style.transform = `translateY(${y}px)`;
      if (scrim.current) scrim.current.style.opacity = String(Math.max(0.15, 1 - Math.max(0, dy) / height));
    };

    const down = (e: PointerEvent) => {
      if (pointerId !== null || closing.current) return; // ignore a second finger
      if (!window.matchMedia("(max-width: 639px)").matches) return;
      const target = e.target as HTMLElement;
      if (target.closest("input, textarea, select, [data-no-drag], [role='slider'], [role='radiogroup']")) return;
      const inBody = body.current?.contains(target);
      if (inBody && (body.current?.scrollTop ?? 0) > 0) return;
      pointerId = e.pointerId;
      startY = lastY = e.clientY;
      startT = lastT = performance.now();
      height = el.getBoundingClientRect().height;
      dragging = false;
    };

    const move = (e: PointerEvent) => {
      if (e.pointerId !== pointerId) return;
      const dy = e.clientY - startY;
      if (!dragging) {
        // Only claim the gesture once it is clearly a downward pull.
        if (dy < 6) {
          if (dy < -6) pointerId = null;
          return;
        }
        dragging = true;
        try {
          el.setPointerCapture(e.pointerId);
        } catch {
          // The pointer is already gone; the drag still works without capture.
        }
        el.style.transition = "none";
        el.style.animation = "none";
      }
      e.preventDefault();
      lastY = e.clientY;
      lastT = performance.now();
      set(dy);
    };

    const up = (e: PointerEvent) => {
      if (e.pointerId !== pointerId) return;
      pointerId = null;
      if (!dragging) return;
      dragging = false;
      const dy = lastY - startY;
      const elapsed = Math.max(1, performance.now() - startT);
      const recent = Math.max(1, performance.now() - lastT);
      const velocity = dy / elapsed; // px per ms over the whole drag
      const stillMoving = recent < 80;
      if (dy > height * 0.33 || (velocity > 0.45 && stillMoving && dy > 24)) {
        closeRef.current();
        return;
      }
      el.style.transition = "transform 420ms cubic-bezier(0.32, 0.72, 0, 1)";
      el.style.transform = "translateY(0)";
      if (scrim.current) {
        scrim.current.style.transition = "opacity 300ms ease-out";
        scrim.current.style.opacity = "1";
      }
    };

    el.addEventListener("pointerdown", down);
    el.addEventListener("pointermove", move, { passive: false });
    el.addEventListener("pointerup", up);
    el.addEventListener("pointercancel", up);
    return () => {
      el.removeEventListener("pointerdown", down);
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerup", up);
      el.removeEventListener("pointercancel", up);
    };
  }, [sheet, scrim, body, enabled]);

  return close;
}
