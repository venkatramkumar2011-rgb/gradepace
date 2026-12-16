// Copies the on-device text reader (Tesseract.js, Apache-2.0) into public/ocr
// so the site serves it itself: nothing loads from a CDN, the strict Content
// Security Policy stays intact, and photos never leave the device.
// Runs before `dev` and `build`; public/ocr is not committed.
import { copyFileSync, mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";

const require = createRequire(import.meta.url);
const out = join(process.cwd(), "public", "ocr");
mkdirSync(out, { recursive: true });

const tesseract = dirname(require.resolve("tesseract.js/package.json"));
const core = dirname(require.resolve("tesseract.js-core/package.json"));
const eng = dirname(require.resolve("@tesseract.js-data/eng/package.json"));

const files = [
  [join(tesseract, "dist", "worker.min.js"), "worker.min.js"],
  // The LSTM-only engine builds: the worker picks one by what the device supports.
  ...["tesseract-core-lstm.wasm.js", "tesseract-core-simd-lstm.wasm.js", "tesseract-core-relaxedsimd-lstm.wasm.js"].map(
    (f) => [join(core, f), f],
  ),
  // English model, integer-quantised: 2.8 MB, close to the full model's accuracy.
  [join(eng, "4.0.0_best_int", "eng.traineddata.gz"), "eng.traineddata.gz"],
];
for (const [from, name] of files) copyFileSync(from, join(out, name));
console.log(`Copied ${files.length} OCR files to public/ocr`);
