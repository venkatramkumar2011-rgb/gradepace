import { test } from "node:test";
import assert from "node:assert/strict";
import { cleanForOcr, grayForOcr, isScreenshot, ocrScale } from "./ocrImage.ts";

/** A w×h picture filled by `shade(x, y)`, with a dark 4×4 "letter" in the middle. */
function picture(w: number, h: number, shade: (x: number, y: number) => number, ink: number) {
  const px = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const inLetter = Math.abs(x - w / 2) < 2 && Math.abs(y - h / 2) < 2;
      const v = inLetter ? ink : shade(x, y);
      px.set([v, v, v, 255], (y * w + x) * 4);
    }
  return px;
}
const at = (px: Uint8ClampedArray, w: number, x: number, y: number) => px[(y * w + x) * 4];

test("keeps dark text black and the background white", () => {
  const out = cleanForOcr(picture(40, 40, () => 235, 30), 40, 40);
  assert.equal(at(out, 40, 20, 20), 0);
  assert.equal(at(out, 40, 3, 3), 255);
});

test("flips dark mode to dark text on white", () => {
  const out = cleanForOcr(picture(40, 40, () => 25, 230), 40, 40);
  assert.equal(at(out, 40, 20, 20), 0);
  assert.equal(at(out, 40, 3, 3), 255);
});

test("reads text in a shadowed corner of a photo", () => {
  // Lighting falls from 250 on the left to 120 on the right; the letter sits in the shade.
  const shade = (x: number) => 250 - (130 * x) / 79;
  const w = 80;
  const px = picture(w, 40, shade, 0);
  for (let y = 18; y < 22; y++) for (let x = 60; x < 64; x++) px.set([70, 70, 70, 255], (y * w + x) * 4);
  const out = cleanForOcr(px, w, 40);
  assert.equal(at(out, w, 61, 20), 0, "shaded letter stays black");
  assert.equal(at(out, w, 70, 5), 255, "shaded background turns white");
});

test("scales small screenshots up and huge photos down", () => {
  assert.equal(ocrScale(1000, 600), 2);
  assert.equal(ocrScale(2000, 1500), 1);
  assert.equal(ocrScale(4000, 3000), 0.8);
});

test("measures how far a photo is tilted", async () => {
  const { estimateSkew } = await import("./ocrImage.ts");
  // Lines of "text" (dark bars with gaps) tilted by 2 degrees.
  const w = 600, h = 400, tilt = Math.tan((2 * Math.PI) / 180);
  const px = new Uint8ClampedArray(w * h * 4).fill(255);
  for (let row = 40; row < 360; row += 40)
    for (let x = 20; x < 580; x++) {
      if (x % 50 > 40) continue; // word gaps
      for (let t = 0; t < 10; t++) {
        const y = Math.round(row + t + x * tilt);
        const o = (y * w + x) * 4;
        px[o] = px[o + 1] = px[o + 2] = 0;
      }
    }
  const angle = estimateSkew(px, w, h);
  assert.ok(Math.abs(angle - 2) <= 0.3, `found ${angle}`);
  assert.ok(Math.abs(estimateSkew(new Uint8ClampedArray(w * h * 4).fill(255), w, h)) < 0.01, "blank page: no tilt");
});

test("tells a screenshot (one flat background) from a photo (no two pixels quite alike)", () => {
  assert.equal(isScreenshot(picture(200, 200, () => 255, 20), 200, 200), true);
  assert.equal(isScreenshot(picture(200, 200, () => 30, 220), 200, 200), true, "dark mode");
  // A photo: lighting drifts across the page and every pixel carries a little sensor noise.
  let seed = 7;
  const noise = () => ((seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31) * 8;
  assert.equal(isScreenshot(picture(200, 200, (x, y) => 150 + x / 4 + y / 8 + noise(), 30), 200, 200), false);
});

test("screenshots keep their grey edges, so small dots and thin digits survive", () => {
  // A light-grey decimal point on white: a hard threshold drops it, greyscale keeps it visible.
  const px = picture(40, 40, () => 255, 170);
  const out = grayForOcr(px, 40, 40);
  assert.ok(at(out, 40, 20, 20) < 100, "the dot stays clearly darker than the page");
  assert.equal(at(out, 40, 3, 3), 255);
  const dark = grayForOcr(picture(40, 40, () => 20, 200), 40, 40);
  assert.ok(at(dark, 40, 20, 20) < at(dark, 40, 3, 3), "dark mode is flipped to dark on light");
});
