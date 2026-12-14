/**
 * Geometry for the half-circle grade dial. Angles are degrees with 0 at the
 * top of the circle, growing clockwise; the dial spans -90 (left) to +90 (right).
 */

const MAX_LABEL_ANGLE = 80;

/** Angle of each course label on the outer ring, with `selected` at the top. */
export function labelAngles(count: number, selected: number, spread = 26): number[] {
  if (count <= 0) return [];
  const reach = Math.max(selected, count - 1 - selected);
  const step = reach === 0 ? spread : Math.min(spread, MAX_LABEL_ANGLE / reach);
  return Array.from({ length: count }, (_, i) => round((i - selected) * step));
}

/** Where a grade percentage sits on the dial. */
export function gradeToAngle(pct: number): number {
  const p = Math.min(100, Math.max(0, pct));
  return round(-90 + (p / 100) * 180);
}

export function pointAt(cx: number, cy: number, r: number, deg: number): [number, number] {
  const t = (deg * Math.PI) / 180;
  return [round(cx + r * Math.sin(t)), round(cy - r * Math.cos(t))];
}

/** SVG path for a clockwise arc from `fromDeg` to `toDeg`. */
export function arcPath(cx: number, cy: number, r: number, fromDeg: number, toDeg: number): string {
  const [x1, y1] = pointAt(cx, cy, r, fromDeg);
  const [x2, y2] = pointAt(cx, cy, r, toDeg);
  const large = toDeg - fromDeg > 180 ? 1 : 0;
  return `M ${x1} ${y1} A ${r} ${r} 0 ${large} 1 ${x2} ${y2}`;
}

function round(n: number): number {
  const v = Math.round(n * 100) / 100;
  return Object.is(v, -0) ? 0 : v;
}
