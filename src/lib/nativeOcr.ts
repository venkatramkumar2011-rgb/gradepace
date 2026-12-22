"use client";

/**
 * Grade scanning with the phone's own text reader, in the iPhone and Android apps:
 * Apple's Vision (ios/App/App/TextReader.swift) or Google's ML Kit
 * (android/.../TextReaderPlugin.java). Both are free, work offline and keep the
 * picture on the phone, and read photos far better than the browser's reader.
 */
import { nativePlugin } from "./native";
import { layoutText, straighten, type OcrWord } from "./ocrLayout";

interface TextReader {
  read(o: { image: string }): Promise<{ words: OcrWord[] }>;
}

export const nativeReader = () => nativePlugin<TextReader>("TextReader");

/** The canvas as a base64 JPEG, without the "data:" part. */
const base64 = (canvas: HTMLCanvasElement) => canvas.toDataURL("image/jpeg", 1).split(",")[1];

/**
 * These readers do best with a picture at its own size: enlarging a soft photo
 * loses decimal points ("HW 1.2" becomes "HW12"). Only tiny pictures are doubled,
 * and huge ones brought down to a size that is quick to hand over.
 */
const sizeFor = (long: number) => (long < 1000 ? 2 : Math.min(1, 3200 / long));

/** Draws the picture upright (photos carry their turn as a tag). */
async function draw(image: Blob): Promise<HTMLCanvasElement> {
  const bitmap = await createImageBitmap(image);
  const scale = sizeFor(Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const ctx = canvas.getContext("2d")!;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return canvas;
}

export async function readPageNatively(
  reader: TextReader,
  image: Blob,
  onProgress: (done: number) => void,
): Promise<{ text: string; unsure: number }> {
  const canvas = await draw(image);
  onProgress(0.2);
  const { words, angle } = straighten((await reader.read({ image: base64(canvas) })).words);
  onProgress(0.8);
  let page = layoutText(words);

  // A lone "M" or "Ex" is easy to miss on a whole page: look again, up close, at
  // cells left blank in columns that are mostly filled.
  const found: OcrWord[] = [];
  const zoom = 2;
  for (const [i, b] of page.blanks.entries()) {
    const cell = document.createElement("canvas");
    cell.width = Math.ceil((b.x1 - b.x0) * zoom);
    cell.height = Math.ceil((b.y1 - b.y0) * zoom);
    if (cell.width < 8 || cell.height < 8) continue;
    const ctx = cell.getContext("2d")!;
    ctx.scale(zoom, zoom);
    ctx.translate(-b.x0, -b.y0);
    ctx.rotate((-angle * Math.PI) / 180);
    ctx.drawImage(canvas, 0, 0);
    const read = await reader.read({ image: base64(cell) });
    const text = read.words.map((w) => w.text).join(" ").trim();
    const conf = Math.min(...read.words.map((w) => w.conf));
    if (text && text.length <= 12 && /[a-z0-9]/i.test(text) && conf >= 40) found.push({ text, conf, ...b });
    onProgress(0.8 + (0.2 * (i + 1)) / page.blanks.length);
  }
  if (found.length > 0) page = layoutText([...words, ...found]);
  return { text: page.text, unsure: page.unsure };
}
