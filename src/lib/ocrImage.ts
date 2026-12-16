/**
 * Cleans up a screenshot or photo before OCR: greyscale, dark mode flipped to
 * dark-on-light, then an adaptive threshold (Bradley and Roth, "Adaptive
 * Thresholding Using the Integral Image") that compares each pixel with its
 * neighbourhood instead of one cut-off for the whole picture. That keeps text
 * readable under uneven lighting, glare and shaded or highlighted table rows,
 * which is where photos of a laptop screen usually go wrong.
 *
 * Pure: takes and returns RGBA pixels, so it is tested without a browser.
 */
export function cleanForOcr(rgba: Uint8ClampedArray, width: number, height: number): Uint8ClampedArray {
  const n = width * height;
  const gray = new Float64Array(n);
  let total = 0;
  for (let i = 0; i < n; i++) {
    const g = 0.299 * rgba[i * 4] + 0.587 * rgba[i * 4 + 1] + 0.114 * rgba[i * 4 + 2];
    gray[i] = g;
    total += g;
  }
  // Dark mode (light text on dark): flip it, OCR expects dark text.
  if (total / n < 110) for (let i = 0; i < n; i++) gray[i] = 255 - gray[i];

  // Integral image: the sum of any rectangle in four lookups.
  const integral = new Float64Array((width + 1) * (height + 1));
  for (let y = 0; y < height; y++) {
    let row = 0;
    for (let x = 0; x < width; x++) {
      row += gray[y * width + x];
      integral[(y + 1) * (width + 1) + x + 1] = integral[y * (width + 1) + x + 1] + row;
    }
  }

  const half = Math.max(8, Math.round(width / 32));
  const strength = 0.15;
  const out = new Uint8ClampedArray(n * 4);
  for (let y = 0; y < height; y++) {
    const ya = Math.max(0, y - half);
    const yb = Math.min(height, y + half + 1);
    for (let x = 0; x < width; x++) {
      const xa = Math.max(0, x - half);
      const xb = Math.min(width, x + half + 1);
      const area = (xb - xa) * (yb - ya);
      const sum =
        integral[yb * (width + 1) + xb] -
        integral[ya * (width + 1) + xb] -
        integral[yb * (width + 1) + xa] +
        integral[ya * (width + 1) + xa];
      const v = gray[y * width + x] * area <= sum * (1 - strength) ? 0 : 255;
      const o = (y * width + x) * 4;
      out[o] = out[o + 1] = out[o + 2] = v;
      out[o + 3] = 255;
    }
  }
  return out;
}

/** The scale that gives OCR text big enough to read without a huge image. */
export function ocrScale(width: number, height: number): number {
  const long = Math.max(width, height);
  if (long < 1400) return Math.min(2, 2800 / long);
  if (long > 3200) return 3200 / long;
  return 1;
}

/**
 * How many degrees the text in a cleaned (black and white) picture slopes
 * down to the right, from -6 to 6. Projection profile method: at the right
 * angle, the rows of text line up and the row histogram is at its spikiest.
 */
export function estimateSkew(binary: Uint8ClampedArray, width: number, height: number): number {
  const step = Math.max(1, Math.ceil(width / 800));
  const xs: number[] = [];
  const ys: number[] = [];
  for (let y = 0; y < height; y += step)
    for (let x = 0; x < width; x += step)
      if (binary[(y * width + x) * 4] < 128) {
        xs.push(x);
        ys.push(y);
      }
  // Mostly empty or mostly ink: nothing to measure.
  if (xs.length < 50 || xs.length > (width * height) / (step * step) / 2) return 0;

  const span = Math.ceil(height + width * Math.tan((6 * Math.PI) / 180)) + 1;
  const bins = new Float64Array(Math.ceil((2 * span) / step) + 1);
  const score = (deg: number) => {
    const t = Math.tan((deg * Math.PI) / 180);
    bins.fill(0);
    for (let i = 0; i < xs.length; i++) bins[Math.round((ys[i] - xs[i] * t + span) / step)]++;
    let sum = 0;
    for (const b of bins) sum += b * b;
    return sum;
  };
  const best = (angles: number[]) =>
    angles.reduce((a, b) => (score(b) > score(a) * 1.0001 ? b : a), angles[0]);

  // Coarse sweep from straight outwards, so ties stay straight, then refine.
  const coarse = [0];
  for (let d = 0.25; d <= 6; d += 0.25) coarse.push(d, -d);
  const rough = best(coarse);
  const fine = [rough];
  for (let d = 0.05; d < 0.25; d += 0.05) fine.push(rough + d, rough - d);
  return Math.round(best(fine) * 100) / 100;
}
