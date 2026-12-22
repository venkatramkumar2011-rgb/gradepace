/**
 * Draws each class as a card picture for the glass carousel, which can only
 * show images. Drawn with the 2D canvas (not SVG) so WebGL never sees a
 * "tainted" image, and so the cards use the page's own Geist and Bodoni fonts.
 */
import type { CourseStatus, TargetRequirements } from "./gradeEngine.ts";
import { prefs } from "./prefs.ts";

export interface ClassCardData {
  id: string;
  name: string;
  hue: number;
  req: TargetRequirements;
}

/* Class colors: courseHues() in calendar.ts. */

const W = 240;
const H = 312;
const SCALE = 2;

const STATUS: Record<CourseStatus, { label: string; color: string; soft: string }> = {
  ON_TRACK: { label: "On track", color: "#62d49d", soft: "rgba(98,212,157,0.16)" },
  STRETCH: { label: "Tight", color: "#ead06a", soft: "rgba(234,208,106,0.16)" },
  IMPOSSIBLE: { label: "Out of reach", color: "#ff8b80", soft: "rgba(255,139,128,0.16)" },
};

// With "hide grades" on, the cards (pictures, so they can't blur on tap) show dots instead.
const pct = (v: number | null) => (v === null ? "—" : prefs().hideGrades ? "••%" : `${v.toFixed(prefs().gradeDecimals ?? 1)}%`);

/** What the big number in the middle of the gauge says. */
export function cardFocus(req: TargetRequirements): { value: string; label: string } {
  if (req.status === "IMPOSSIBLE") return { value: pct(req.maxAchievable), label: "best you can finish with" };
  if (req.requiredAverage === null) return { value: pct(req.currentGrade), label: "final grade" };
  if (req.requiredAverage <= 0) return { value: "Locked", label: "target is secured" };
  return { value: pct(req.requiredAverage), label: "needed on what's left" };
}

/** A sentence for screen readers, matching what the picture shows. */
export function cardAlt(c: ClassCardData): string {
  const f = cardFocus(c.req);
  return `${c.name}: ${STATUS[c.req.status].label}. Now ${pct(c.req.currentGrade)}, target ${pct(c.req.targetGrade)}. ${f.value} ${f.label}.`;
}

/** Changes whenever anything drawn on a card changes. */
export function cardSignature(cards: ClassCardData[]): string {
  return cards
    .map((c) => [c.id, c.name, c.hue, c.req.status, c.req.currentGrade, c.req.targetGrade, c.req.requiredAverage, c.req.maxAchievable].join("~"))
    .join("|") + `|${prefs().hideGrades ? 1 : 0}${prefs().gradeDecimals ?? 1}`;
}

function fontVar(name: string, fallback: string) {
  const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return v ? `${v}, ${fallback}` : fallback;
}

/** Splits a name into at most two lines that fit, ending in an ellipsis if cut. */
function wrap(ctx: CanvasRenderingContext2D, text: string, max: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = "";
  for (const w of words) {
    const next = line ? `${line} ${w}` : w;
    if (ctx.measureText(next).width <= max || !line) line = next;
    else {
      lines.push(line);
      line = w;
    }
  }
  if (line) lines.push(line);
  const out = lines.slice(0, 2);
  if (lines.length > 2 || out.some((l) => ctx.measureText(l).width > max)) {
    let last = lines.length > 2 ? `${out[1]} ${lines.slice(2).join(" ")}` : out[out.length - 1];
    while (last.length > 1 && ctx.measureText(`${last}…`).width > max) last = last.slice(0, -1);
    out[out.length - 1] = `${last.trimEnd()}…`;
  }
  return out;
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

const angleFor = (grade: number) => Math.PI + (Math.min(Math.max(grade, 0), 100) / 100) * Math.PI;

/** Type sizes: `compact` is for phones, where the card is shown at about 60%. */
const TYPE = {
  roomy: { pad: 20, chip: 11, chipH: 22, name: 22, line: 26, now: 12.5, value: 38, label: 11, labelY: 2 },
  compact: { pad: 18, chip: 14, chipH: 27, name: 26, line: 29, now: 15.5, value: 39, label: 13.5, labelY: 5 },
};

function draw(ctx: CanvasRenderingContext2D, c: ClassCardData, sans: string, display: string, compact: boolean) {
  const t = TYPE[compact ? "compact" : "roomy"];
  const { hue, req } = c;
  const s = STATUS[req.status];
  ctx.setTransform(SCALE, 0, 0, SCALE, 0, 0);

  // Background: deep tint of the class colour with a glow in the top corner.
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, `hsl(${hue} 42% 21%)`);
  bg.addColorStop(1, `hsl(${hue} 38% 10%)`);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);
  const glow = ctx.createRadialGradient(W * 0.92, -10, 0, W * 0.92, -10, W * 0.95);
  glow.addColorStop(0, `hsl(${hue} 75% 55% / 0.55)`);
  glow.addColorStop(1, `hsl(${hue} 75% 55% / 0)`);
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);

  const pad = t.pad;
  // Status chip.
  ctx.font = `600 ${t.chip}px ${sans}`;
  const chipW = ctx.measureText(s.label).width + 18;
  ctx.fillStyle = s.soft;
  roundRect(ctx, pad, pad, chipW, t.chipH, t.chipH / 2);
  ctx.fill();
  ctx.fillStyle = s.color;
  ctx.textBaseline = "middle";
  ctx.fillText(s.label, pad + 9, pad + t.chipH / 2 + 0.5);

  // Name, up to two lines.
  ctx.font = `600 ${t.name}px ${sans}`;
  ctx.fillStyle = "#f4f7f5";
  ctx.textBaseline = "alphabetic";
  const lines = wrap(ctx, c.name, W - pad * 2);
  let y = pad + t.chipH + t.line + 6;
  for (const l of lines) {
    ctx.fillText(l, pad, y);
    y += t.line;
  }

  // Now and target.
  ctx.font = `500 ${t.now}px ${sans}`;
  ctx.fillStyle = "rgba(244,247,245,0.7)";
  ctx.fillText(`Now ${pct(req.currentGrade)}  ·  Target ${pct(req.targetGrade)}`, pad, y - 5);

  // Gauge: track, fill to the current grade, tick at the target.
  const cx = W / 2;
  const cy = H - 40;
  const r = 84;
  ctx.lineCap = "round";
  ctx.lineWidth = 13;
  ctx.strokeStyle = "rgba(255,255,255,0.11)";
  ctx.beginPath();
  ctx.arc(cx, cy, r, Math.PI, 2 * Math.PI);
  ctx.stroke();
  if (req.currentGrade !== null && req.currentGrade > 0) {
    const fill = ctx.createLinearGradient(cx - r, 0, cx + r, 0);
    fill.addColorStop(0, `hsl(${hue} 70% 52%)`);
    fill.addColorStop(1, `hsl(${hue} 85% 72%)`);
    ctx.strokeStyle = fill;
    ctx.beginPath();
    ctx.arc(cx, cy, r, Math.PI, angleFor(req.currentGrade));
    ctx.stroke();
  }
  const ta = angleFor(req.targetGrade);
  ctx.lineWidth = 3.5;
  ctx.strokeStyle = "#f4f7f5";
  ctx.beginPath();
  ctx.moveTo(cx + Math.cos(ta) * (r - 13), cy + Math.sin(ta) * (r - 13));
  ctx.lineTo(cx + Math.cos(ta) * (r + 13), cy + Math.sin(ta) * (r + 13));
  ctx.stroke();

  // The number that matters, in the display face, coloured by status.
  const f = cardFocus(req);
  ctx.textAlign = "center";
  ctx.fillStyle = s.color;
  ctx.font = `800 ${t.value}px ${display}`;
  ctx.fillText(f.value, cx, cy - 18);
  ctx.font = `500 ${t.label}px ${sans}`;
  ctx.fillStyle = "rgba(244,247,245,0.62)";
  ctx.fillText(f.label, cx, cy + t.labelY, 2 * r - 18);
  ctx.textAlign = "start";
}

/** Draws every card and returns object URLs, in order. Revoke them when done. */
export async function drawClassCards(cards: ClassCardData[], compact = false): Promise<string[]> {
  const sans = fontVar("--font-geist-sans", "ui-sans-serif, system-ui, sans-serif");
  const display = fontVar("--font-fraunces", "Georgia, serif");
  await Promise.all([
    document.fonts.load(`600 22px ${sans}`),
    document.fonts.load(`800 38px ${display}`),
  ]).catch(() => undefined);

  return Promise.all(
    cards.map((c) => {
      const canvas = document.createElement("canvas");
      canvas.width = W * SCALE;
      canvas.height = H * SCALE;
      const ctx = canvas.getContext("2d");
      if (!ctx) return Promise.resolve("");
      draw(ctx, c, sans, display, compact);
      return new Promise<string>((resolve) =>
        canvas.toBlob((blob) => resolve(blob ? URL.createObjectURL(blob) : ""), "image/png"),
      );
    }),
  );
}
