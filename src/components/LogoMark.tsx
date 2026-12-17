const join = (extra?: string) => ["block shrink-0", extra].filter(Boolean).join(" ");

/** The GradePace sun mark ("GP"). Decorative next to the written name, so it has no alt text. */
export function LogoMark({ className }: { className?: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src="/brand/logo-mark.svg" alt="" aria-hidden width={32} height={32} className={join(className)} />
  );
}

/** The full GradePace sun logo ("GRADE Pace"). */
export function Logo({ className }: { className?: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src="/brand/logo.svg" alt="GradePace" width={96} height={96} className={join(className)} />
  );
}

/** "GRADEPace" set in the logo's own faces. Server-safe (no client helpers). */
export function Wordmark({ className }: { className?: string }) {
  return (
    <span className={["wordmark", className].filter(Boolean).join(" ")} aria-label="GradePace">
      <span aria-hidden className="wordmark-grade">GRADE</span>
      <span aria-hidden className="wordmark-pace">Pace</span>
    </span>
  );
}
