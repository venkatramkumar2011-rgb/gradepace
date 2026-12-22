import type { ReactNode } from "react";

/** The app's own flat symbols, cut from the same shapes as the scenes: arch, flower, sprout, sunrise, rays. */
const make = (art: ReactNode) =>
  function Symbol({ className }: { className?: string }) {
    return (
      <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden className={className}>
        {art}
      </svg>
    );
  };

export const ArchIcon = make(<path d="M2.6 21.8V11a9.4 9.4 0 0 1 18.8 0v10.8h-5.2V11a4.2 4.2 0 0 0-8.4 0v10.8z" />);
export const FlowerIcon = make(
  <path fillRule="evenodd" d="M12 1.6a4.9 4.9 0 0 1 4.86 5.5 4.9 4.9 0 0 1 3 9.1 4.9 4.9 0 0 1-7.86 2.6 4.9 4.9 0 0 1-7.86-2.6 4.9 4.9 0 0 1 3-9.1A4.9 4.9 0 0 1 12 1.6zm0 8a2.6 2.6 0 1 0 0 5.2 2.6 2.6 0 0 0 0-5.2z" />,
);
export const SproutIcon = make(
  <>
    <rect x="10.8" y="2" width="2.4" height="20.5" />
    <path d="M10 10H7a5 5 0 0 1-5-5V2h3a5 5 0 0 1 5 5zM14 10h3a5 5 0 0 0 5-5V2h-3a5 5 0 0 0-5 5zM10 20H7a5 5 0 0 1-5-5v-3h3a5 5 0 0 1 5 5zM14 20h3a5 5 0 0 0 5-5v-3h-3a5 5 0 0 0-5 5z" />
  </>,
);
export const SunriseIcon = make(
  <>
    <path d="M6 17.2a6 6 0 0 1 12 0z" />
    <rect x="1.5" y="19" width="21" height="2.9" />
    {[0, 48, -48].map((a) => <rect key={a} x="10.7" y="3.6" width="2.6" height="5.2" transform={`rotate(${a} 12 17.2)`} />)}
  </>,
);
export const RaysIcon = make(
  <>
    {[0, 45, 90, 135].map((a) => (
      <g key={a} transform={`rotate(${a} 12 12)`}>
        <rect x="10.6" y="1" width="2.8" height="7.4" />
        <rect x="10.6" y="15.6" width="2.8" height="7.4" />
      </g>
    ))}
  </>,
);
