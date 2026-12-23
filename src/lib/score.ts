export interface Score {
  earned: number;
  /** Only when they typed what it was out of, like "18/20". */
  possible?: number;
}

const round = (n: number) => Math.round(n * 100) / 100;

/**
 * Reads a grade the way people type it: "45" (points), "90%", "18/20" or "18 out of 20".
 * `percent`: a plain number means percent, for keyboards without a % key.
 */
export function parseScore(raw: string, possible: number, percent = false): Score | null {
  const s = raw.trim().replace(/(\d),(\d)/g, "$1.$2");
  const num = String.raw`(\d+(?:\.\d*)?|\.\d+)`;
  const of = new RegExp(String.raw`^${num}\s*(?:/|out of|of)\s*${num}$`, "i").exec(s);
  if (of) return Number(of[2]) > 0 ? { earned: round(Number(of[1])), possible: round(Number(of[2])) } : null;
  const one = new RegExp(String.raw`^${num}\s*(%?)$`).exec(s);
  if (!one) return null;
  const n = Number(one[1]);
  return { earned: round(percent || one[2] ? (n / 100) * possible : n) };
}
