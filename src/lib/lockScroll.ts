let locks = 0;

/** Holds the page still behind a sheet. Several can hold it at once: it moves again when the last one lets go. */
export function lockScroll(): () => void {
  if (locks++ === 0) document.body.style.overflow = "hidden";
  let held = true;
  return () => {
    if (!held) return;
    held = false;
    if (--locks === 0) document.body.style.overflow = "";
  };
}
