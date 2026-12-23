/** Finds the biggest size at which names fit whole, so none has to be cut off. */

/** How wide `text` is at `size` px. */
export type Measure = (text: string, size: number) => number;

/** The splits of `words` into exactly `lines` lines, as evenly as they'll go. */
function even(words: string[], lines: number, wide: (s: string) => number): { lines: string[]; widest: number } {
  if (lines <= 1 || words.length <= 1) {
    const all = words.join(" ");
    return { lines: [all], widest: wide(all) };
  }
  let best: { lines: string[]; widest: number } | null = null;
  for (let i = 1; i <= words.length - lines + 1; i++) {
    const first = words.slice(0, i).join(" ");
    const rest = even(words.slice(i), lines - 1, wide);
    const widest = Math.max(wide(first), rest.widest);
    if (!best || widest < best.widest) best = { lines: [first, ...rest.lines], widest };
  }
  return best ?? even(words, 1, wide);
}

/** Splits a name into as few even lines as fit in `room`, or null when `most` lines aren't enough. */
export function wrapName(name: string, room: number, most: number, wide: (s: string) => number): string[] | null {
  const words = name.trim().split(/\s+/).filter(Boolean).slice(0, 14);
  if (words.length === 0) return [""];
  for (let n = 1; n <= Math.min(most, words.length); n++) {
    const got = even(words, n, wide);
    if (got.widest <= room) return got.lines;
  }
  return null;
}

/** The last resort for a name nothing else could fit: as much as there's room for, then dots. */
export function clipName(name: string, room: number, most: number, wide: (s: string) => number): string[] {
  const lines: string[] = [];
  let line = "";
  for (const word of name.trim().split(/\s+/).filter(Boolean)) {
    const next = line ? `${line} ${word}` : word;
    if (line && wide(next) > room) {
      lines.push(line);
      line = word;
    } else line = next;
  }
  if (line) lines.push(line);
  const over = lines.length > most;
  return lines.slice(0, most).map((l, i) => {
    if (wide(l) <= room && !(over && i === most - 1)) return l;
    let cut = l;
    while (cut.length > 1 && wide(`${cut}…`) > room) cut = cut.slice(0, -1);
    return `${cut.trimEnd()}…`;
  });
}

/**
 * One size for a whole set of names, so a row of labels matches: the first in `sizes`
 * (biggest first) where every name fits in `most` lines. Null when none does.
 */
export function fitNames(names: string[], room: number, sizes: number[], most: number, measure: Measure): { size: number; lines: string[][] } | null {
  for (const size of sizes) {
    const lines = names.map((n) => wrapName(n, room, most, (s) => measure(s, size)));
    if (lines.every((l) => l !== null)) return { size, lines: lines as string[][] };
  }
  return null;
}
