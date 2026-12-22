"use client";

/**
 * On-device text reading for the grade scanner, using Tesseract.js
 * (Apache-2.0). Everything runs in a Web Worker in the browser from files this
 * site serves itself (public/ocr, copied by scripts/copy-ocr.mjs): photos never
 * leave the device and each scan costs nothing. The first scan downloads the
 * reader (about 7 MB); after that the browser has it cached. The phone apps use
 * the phone's own reader instead (nativeOcr.ts), with this one as the backup.
 */
import type { Worker } from "tesseract.js";
import { cleanForOcr, estimateSkew, grayForOcr, isScreenshot, ocrScale } from "./ocrImage";
import { layoutText, type OcrWord } from "./ocrLayout";
import { nativeReader, readPageNatively } from "./nativeOcr";

export type OcrStage = "loading" | "reading";
export type OcrProgress = (stage: OcrStage, progress: number) => void;

let worker: Promise<Worker> | null = null;
let report: OcrProgress = () => {};

function getWorker(): Promise<Worker> {
  worker ??= (async () => {
    const { createWorker, OEM, PSM } = await import("tesseract.js");
    const w = await createWorker("eng", OEM.LSTM_ONLY, {
      workerPath: "/ocr/worker.min.js",
      corePath: "/ocr/",
      langPath: "/ocr",
      gzip: true,
      workerBlobURL: false,
      logger: (m: { status: string; progress: number }) =>
        report(m.status === "recognizing text" ? "reading" : "loading", m.progress ?? 0),
    });
    await w.setParameters({
      // Sparse text: find every word wherever it is, then rebuild the table
      // from word positions (ocrLayout.ts) instead of trusting the engine's
      // guess at reading order across columns.
      tessedit_pageseg_mode: PSM.SPARSE_TEXT,
      preserve_interword_spaces: "1",
      user_defined_dpi: "300",
      // Tesseract prints layout statistics for empty crops as console errors.
      debug_file: "/dev/null",
    });
    return w;
  })().catch((e) => {
    worker = null;
    throw e;
  });
  return worker;
}

/**
 * Loads the picture and scales it to a good size for OCR. A screenshot is only
 * turned to greyscale (its text is already crisp; a hard black-and-white pass
 * loses decimal points). A photo is straightened if it was taken at a slight
 * angle and cleaned up to black text on white, which copes with glare and shadow.
 */
async function prepare(image: Blob): Promise<HTMLCanvasElement> {
  const bitmap = await createImageBitmap(image);
  const scale = ocrScale(bitmap.width, bitmap.height);
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  ctx.imageSmoothingQuality = "high";
  let screenshot: boolean | null = null;
  const draw = (degrees: number) => {
    ctx.save();
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.translate(canvas.width / 2, canvas.height / 2);
    ctx.rotate((-degrees * Math.PI) / 180);
    ctx.drawImage(bitmap, -canvas.width / 2, -canvas.height / 2, canvas.width, canvas.height);
    ctx.restore();
    const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height);
    screenshot ??= isScreenshot(pixels.data, canvas.width, canvas.height);
    const prep = screenshot ? grayForOcr : cleanForOcr;
    pixels.data.set(prep(pixels.data, canvas.width, canvas.height));
    ctx.putImageData(pixels, 0, 0);
    return pixels;
  };
  const first = draw(0);
  if (!screenshot) {
    const tilt = estimateSkew(first.data, canvas.width, canvas.height);
    if (Math.abs(tilt) >= 0.3) draw(tilt);
  }
  bitmap.close();
  return canvas;
}

/**
 * Reads a gradebook picture into table text for the paste parser. A second
 * pass re-reads, one at a time, cells left blank in columns that are mostly
 * filled: a lone "50", "M" or "Ex" is easy to miss on a whole page and much
 * easier to read on its own.
 */
export async function readPage(image: Blob, onProgress: OcrProgress): Promise<{ text: string; unsure: number }> {
  const reader = nativeReader();
  if (reader) {
    try {
      return await readPageNatively(reader, image, (done) => onProgress("reading", done));
    } catch (e) {
      // A picture that won't open won't open here either; otherwise use the browser's reader.
      if (e instanceof DOMException) throw e;
    }
  }
  report = onProgress;
  const [w, canvas] = await Promise.all([getWorker(), prepare(image)]);
  const { PSM } = await import("tesseract.js");

  const { data } = await w.recognize(canvas, {}, { blocks: true, text: false });
  const words: OcrWord[] = [];
  for (const block of data.blocks ?? [])
    for (const para of block.paragraphs)
      for (const line of para.lines)
        for (const word of line.words) words.push({ text: word.text, conf: word.confidence, ...word.bbox });

  let page = layoutText(words);
  if (page.blanks.length > 0) {
    report = () => {};
    await w.setParameters({ tessedit_pageseg_mode: PSM.SINGLE_LINE });
    const found: OcrWord[] = [];
    try {
      for (const [i, b] of page.blanks.entries()) {
        onProgress("reading", 0.9 + (0.1 * i) / page.blanks.length);
        const left = Math.max(0, Math.round(b.x0));
        const top = Math.max(0, Math.round(b.y0));
        const width = Math.min(canvas.width, Math.round(b.x1)) - left;
        const height = Math.min(canvas.height, Math.round(b.y1)) - top;
        if (width < 4 || height < 4) continue;
        const { data: cell } = await w.recognize(canvas, { rectangle: { left, top, width, height } }, { text: true });
        const text = cell.text.trim().replace(/\s+/g, " ");
        if (text && text.length <= 12 && cell.confidence >= 40) found.push({ text, conf: cell.confidence, ...b });
      }
    } finally {
      await w.setParameters({ tessedit_pageseg_mode: PSM.SPARSE_TEXT });
    }
    if (found.length > 0) page = layoutText([...words, ...found]);
  }
  return { text: page.text, unsure: page.unsure };
}

/** Frees the reader's memory (it holds the engine and model, about 100 MB). */
export async function stopOcr() {
  const w = worker;
  worker = null;
  if (w) await (await w.catch(() => null))?.terminate();
}
