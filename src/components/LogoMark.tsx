/** The GradePace lotus, as the app icon. Decorative next to the written name, so it says nothing. */
export function LogoMark({ className }: { className?: string }) {
  return <span aria-hidden className={["logo-mark block shrink-0", className].filter(Boolean).join(" ")} />;
}

/** The A's in the name: an arch with a small sun coming up inside, as tall as Tanker's capitals. */
function ArchA() {
  return (
    <svg viewBox="0 0 62 100" className="wordmark-a">
      <path fill="currentColor" fillRule="evenodd" d="M0 100V31a31 31 0 0 1 62 0v69H45V74H17v26zM17 60h28V31a14 14 0 0 0-28 0z" />
      <path className="wordmark-sun" d="M19 60a12 12 0 0 1 24 0z" />
    </svg>
  );
}

/** GRADEPACE as the logo writes it. Works on the server too. */
export function Wordmark({ className }: { className?: string }) {
  return (
    <span role="img" aria-label="GradePace" className={["wordmark", className].filter(Boolean).join(" ")}>
      <span aria-hidden>GR<ArchA />DEP<ArchA />CE</span>
    </span>
  );
}
