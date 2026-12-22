/**
 * While a view transition plays, the browser shows pictures of the page, so a tap
 * lands on nothing and is lost. This ends the animation early and hands the tap to
 * whatever button is really there, so quick taps always count.
 */
export function tapThrough(vt: ViewTransition) {
  const onClick = (e: MouseEvent) => {
    if (e.target !== document.documentElement) return;
    const { clientX: x, clientY: y } = e;
    vt.skipTransition();
    vt.finished
      .catch(() => {})
      .then(() => {
        const el = document.elementFromPoint(x, y)?.closest<HTMLElement>("button, a, [role='button'], label");
        el?.click();
      });
  };
  window.addEventListener("click", onClick, true);
  const done = () => window.removeEventListener("click", onClick, true);
  vt.finished.then(done, done);
}
