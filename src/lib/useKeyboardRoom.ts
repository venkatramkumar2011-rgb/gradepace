import { useEffect, type RefObject } from "react";

/**
 * Keeps a pop-up in the part of the screen the on-screen keyboard leaves free, so what
 * you're typing in is never behind it. Phones and iPads slide the page around under the
 * keyboard on their own, but not once you turn the screen, and never far enough for the
 * buttons below. Android's keyboard shrinks the page itself, so there it only has to keep
 * the field in view, which a turn would otherwise scroll away.
 */
export function useKeyboardRoom(roomRef: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const seen = window.visualViewport;
    if (!seen) return;
    let was = seen.height;
    const fit = () => {
      const el = roomRef.current;
      if (!el) return;
      const page = document.documentElement;
      // A pinch zoom shrinks what's seen too; that isn't a keyboard.
      const zoomed = seen.scale >= 1.02;
      const open = !zoomed && page.clientHeight - seen.height > 120;
      // Reaching for a field near the bottom, iPhones slide the page up until you see past the
      // end of it, under the sheet. The sheet is about to move clear anyway, so slide it back.
      if (open && seen.offsetTop > 1) window.scrollTo(0, seen.pageTop - seen.offsetTop);
      const zoom = page.hasAttribute("data-large-text") ? 1.15 : 1; // Settings, Larger text
      el.toggleAttribute("data-keys", open);
      el.style.top = open ? `${seen.offsetTop / zoom}px` : "";
      el.style.bottom = open ? "auto" : "";
      el.style.height = open ? `${seen.height / zoom}px` : "";
      const typing = document.activeElement;
      if (!zoomed && seen.height !== was && typing?.matches("input, textarea, select") && el.contains(typing))
        typing.scrollIntoView({ block: "nearest" });
      was = seen.height;
    };
    fit();
    seen.addEventListener("resize", fit);
    seen.addEventListener("scroll", fit);
    return () => {
      seen.removeEventListener("resize", fit);
      seen.removeEventListener("scroll", fit);
    };
  }, [roomRef]);
}
