"use client";

import { AlertTriangle, Camera, Check, ImagePlus, Loader2, ScanLine, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { parsePastedGrades } from "@/lib/gradePaste";
import { readPage, stopOcr, type OcrStage } from "@/lib/ocr";
import { readOverallPercent } from "@/lib/ocrLayout";
import { classesFromPages, matchCourse, type ScannedClass, type ScannedPage } from "@/lib/scanSchema";
import { useStore } from "@/lib/store";
import { PasteGradesModal } from "./PasteGradesModal";
import { Button, IconButton, Modal, cx, inputClass } from "./ui";

const MAX_PHOTOS = 6;
const NEW = "__new__";

interface Photo {
  id: string;
  file: File;
  url: string;
}

interface Found extends ScannedClass {
  target: string;
  saved: boolean;
  /** Numbers the reader wasn't sure about. */
  unsure: number;
}

interface Progress {
  stage: OcrStage;
  photo: number;
  of: number;
  pct: number;
}

export function ScanGradesModal({ onClose }: { onClose: () => void }) {
  const { state } = useStore();
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [progress, setProgress] = useState<Progress | null>(null);
  const busy = progress !== null;
  const [error, setError] = useState<string | null>(null);
  const [unread, setUnread] = useState<number[]>([]);
  const [found, setFound] = useState<Found[] | null>(null);
  const [reviewing, setReviewing] = useState<number | null>(null);
  const camera = useRef<HTMLInputElement>(null);
  const library = useRef<HTMLInputElement>(null);

  // Free the thumbnails and the reader's memory when the screen closes.
  const urls = useRef<string[]>([]);
  useEffect(
    () => () => {
      urls.current.forEach((u) => URL.revokeObjectURL(u));
      void stopOcr();
    },
    [],
  );

  const add = async (files: FileList | null) => {
    if (!files?.length) return;
    setError(null);
    const room = MAX_PHOTOS - photos.length;
    if (files.length > room) setError(`Up to ${MAX_PHOTOS} photos at a time.`);
    const next: Photo[] = [];
    for (const file of [...files].slice(0, room)) {
      if (!file.type.startsWith("image/")) {
        setError("One of those files isn't a picture.");
        continue;
      }
      const url = URL.createObjectURL(file);
      urls.current.push(url);
      next.push({ id: crypto.randomUUID(), file, url });
    }
    setPhotos((p) => [...p, ...next]);
  };

  // Reads each photo on this device, one at a time, then rebuilds its table.
  const read = async () => {
    setError(null);
    setUnread([]);
    const pages: ScannedPage[] = [];
    const failed: number[] = [];
    try {
      for (const [i, photo] of photos.entries()) {
        setProgress({ stage: "loading", photo: i + 1, of: photos.length, pct: 0 });
        let page;
        try {
          page = await readPage(photo.file, (stage, pct) =>
            setProgress({ stage, photo: i + 1, of: photos.length, pct }),
          );
        } catch (e) {
          // A picture that won't open is skipped; a reader that won't start stops the scan.
          if (!(e instanceof DOMException)) throw e;
          failed.push(i + 1);
          continue;
        }
        const { text, unsure } = page;
        if (process.env.NODE_ENV === "development") console.debug("[scan] photo", i + 1, "read as:\n" + text);
        const parsed = parsePastedGrades(text);
        if (parsed.assignments.length === 0) failed.push(i + 1);
        pages.push({ parsed, overallPercent: readOverallPercent(text), unsure });
      }
      const classes = classesFromPages(pages);
      if (classes.length === 0) {
        setError(
          "Couldn't find a grades table in " + (photos.length === 1 ? "that photo" : "those photos") +
            ". Screenshots read best: include the column headers (like Assignment and Score) and zoom in so the text is big.",
        );
        return;
      }
      setUnread(failed);
      setFound(classes.map((c) => ({ ...c, target: matchCourse(c.courseName, state.courses)?.id ?? NEW, saved: false })));
    } catch {
      setError("The grade reader couldn't start on this browser. Try again, or paste your grades instead.");
    } finally {
      setProgress(null);
    }
  };

  if (found && reviewing !== null) {
    const c = found[reviewing];
    return (
      <PasteGradesModal
        key={reviewing}
        initial={{ parsed: c, courseId: c.target === NEW ? null : c.target, label: c.courseName }}
        onClose={onClose}
        onBack={() => setReviewing(null)}
        onSaved={() => {
          setFound(found.map((f, i) => (i === reviewing ? { ...f, saved: true } : f)));
          setReviewing(null);
        }}
      />
    );
  }

  if (found) {
    const left = found.filter((f) => !f.saved).length;
    return (
      <Modal
        wide
        title={`Found ${found.length} class${found.length === 1 ? "" : "es"}`}
        subtitle="Review each one and fix anything that was misread before you add it."
        onClose={onClose}
        footer={
          <>
            <Button className="mr-auto" onClick={() => setFound(null)}>
              Scan more
            </Button>
            <Button variant={left === 0 ? "primary" : "secondary"} onClick={onClose}>
              {left === 0 ? "Done" : "Close"}
            </Button>
          </>
        }
      >
        {unread.length > 0 && (
          <p className="mb-3 rounded-lg bg-line-soft/60 px-3 py-2 text-sm text-ink-soft">
            {unread.length === 1 ? `Photo ${unread[0]} didn't` : `Photos ${unread.join(", ")} didn't`} look like a grades
            table, so {unread.length === 1 ? "it was" : "they were"} skipped.
          </p>
        )}
        <ul className="divide-y divide-line-soft rounded-xl ring-1 ring-line">
          {found.map((c, i) => {
            const graded = c.assignments.filter((a) => a.pointsEarned !== null).length;
            return (
              <li key={i} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
                <div className="min-w-0 flex-1 basis-48">
                  <div className="truncate font-medium">{c.courseName}</div>
                  <div className="mt-0.5 flex flex-wrap gap-x-2 text-xs text-ink-faint">
                    {c.teacher && <span>{c.teacher}</span>}
                    <span>
                      {c.assignments.length} assignment{c.assignments.length === 1 ? "" : "s"}, {graded} graded
                    </span>
                    {c.currentPercent !== null && (
                      <span className="tabular text-ink-soft">MiStar shows {Math.round(c.currentPercent * 10) / 10}%</span>
                    )}
                  </div>
                  {c.unsure > 0 && !c.saved && (
                    <div className="mt-1 flex items-center gap-1 text-xs text-warn">
                      <AlertTriangle className="size-3.5 shrink-0" />
                      {c.unsure} number{c.unsure === 1 ? " was" : "s were"} hard to read. Check {c.unsure === 1 ? "it" : "them"} in Review.
                    </div>
                  )}
                </div>
                {c.saved ? (
                  <span className="flex items-center gap-1 text-sm font-medium text-ok">
                    <Check className="size-4" /> Added
                  </span>
                ) : (
                  <div className="flex w-full items-center gap-2 sm:w-auto">
                    <select
                      aria-label={`Where to add ${c.courseName}`}
                      value={c.target}
                      onChange={(e) => setFound(found.map((f, j) => (j === i ? { ...f, target: e.target.value } : f)))}
                      className={cx(inputClass, "h-8 min-w-0 flex-1 text-[13px] sm:w-44 sm:flex-none")}
                    >
                      <option value={NEW}>New course</option>
                      {state.courses.map((s) => (
                        <option key={s.id} value={s.id}>
                          Update {s.name}
                        </option>
                      ))}
                    </select>
                    <Button size="sm" variant="primary" onClick={() => setReviewing(i)}>
                      Review
                    </Button>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      </Modal>
    );
  }

  const status =
    progress &&
    (progress.stage === "loading"
      ? "Getting the grade reader ready. The first time downloads it (about 7 MB)."
      : `Reading ${progress.of === 1 ? "your photo" : `photo ${progress.photo} of ${progress.of}`}…`);
  const overall = progress
    ? ((progress.photo - 1 + (progress.stage === "reading" ? progress.pct : 0)) / progress.of) * 100
    : 0;

  return (
    <Modal
      wide
      title="Scan your MiStar grades"
      subtitle="Take a photo of your screen or use screenshots. They're read right here on your device."
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" onClick={read} disabled={photos.length === 0 || busy}>
            {busy ? <Loader2 className="size-4 animate-spin" /> : <ScanLine className="size-4" />}
            {busy ? "Reading…" : "Read grades"}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <ol className="list-decimal space-y-1 rounded-xl bg-line-soft/60 py-3 pr-4 pl-8 text-sm text-ink-soft">
          <li>Open MiStar Student Connection and go to one class&apos;s assignments.</li>
          <li>Screenshot it (best), or take a straight-on photo of the screen without glare.</li>
          <li>Add one picture per class, up to {MAX_PHOTOS}. A long list can take two. Include the category weights if the page shows them.</li>
        </ol>

        <div className="flex flex-wrap gap-2">
          <Button onClick={() => camera.current?.click()} disabled={busy || photos.length >= MAX_PHOTOS}>
            <Camera className="size-4" />
            Take a photo
          </Button>
          <Button onClick={() => library.current?.click()} disabled={busy || photos.length >= MAX_PHOTOS}>
            <ImagePlus className="size-4" />
            Choose screenshots
          </Button>
          <input
            ref={camera}
            type="file"
            accept="image/*"
            capture="environment"
            className="hidden"
            onChange={(e) => { void add(e.target.files); e.target.value = ""; }}
          />
          <input
            ref={library}
            type="file"
            accept="image/*"
            multiple
            className="hidden"
            onChange={(e) => { void add(e.target.files); e.target.value = ""; }}
          />
        </div>

        {photos.length > 0 && (
          <ul className="grid grid-cols-3 gap-2 sm:grid-cols-6">
            {photos.map((p, i) => (
              <li key={p.id} className="relative aspect-[3/4] overflow-hidden rounded-lg bg-line-soft ring-1 ring-line">
                {/* eslint-disable-next-line @next/next/no-img-element -- local blob preview */}
                <img
                  src={p.url}
                  alt={`Photo ${i + 1}`}
                  className={cx("size-full object-cover", busy && progress?.photo === i + 1 && "scan-pulse")}
                />
                {!busy && (
                  <IconButton
                    label={`Remove photo ${i + 1}`}
                    className="absolute top-1 right-1 !size-7 bg-card/90"
                    onClick={() => setPhotos(photos.filter((x) => x.id !== p.id))}
                  >
                    <X className="size-3.5" />
                  </IconButton>
                )}
              </li>
            ))}
          </ul>
        )}

        {busy && (
          <div role="status" className="space-y-2">
            <p className="text-sm text-ink-soft">{status}</p>
            <div className="h-1.5 overflow-hidden rounded-full bg-line-soft">
              <div
                className="h-full rounded-full bg-accent transition-[width] duration-300 ease-out"
                style={{ width: `${Math.max(4, overall)}%` }}
              />
            </div>
          </div>
        )}
        <p className="text-xs text-ink-faint">
          Your photos never leave this device and nothing is uploaded. You check everything before it&apos;s added.
        </p>

        {error && (
          <p role="alert" className="rounded-lg bg-bad-soft px-3 py-2 text-sm text-bad">
            {error}
          </p>
        )}
      </div>
    </Modal>
  );
}
