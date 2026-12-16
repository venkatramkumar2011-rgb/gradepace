"use client";

import { Camera, Check, ImagePlus, Loader2, ScanLine, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useAccount } from "@/lib/account";
import { matchCourse, type ScannedClass } from "@/lib/scanSchema";
import { useStore } from "@/lib/store";
import type { ScanGradesResponse } from "@/app/api/scan-grades/route";
import { PasteGradesModal } from "./PasteGradesModal";
import { Button, IconButton, Modal, cx, inputClass } from "./ui";

const MAX_PHOTOS = 6;
const NEW = "__new__";

interface Photo {
  id: string;
  blob: Blob;
  url: string;
}

interface Found extends ScannedClass {
  target: string;
  saved: boolean;
}

/** Shrinks a photo to a readable JPEG (long edge 1800 px) so several fit in one upload. */
async function shrink(file: File): Promise<Blob> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const scale = Math.min(1, 1800 / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(img.naturalWidth * scale);
    canvas.height = Math.round(img.naturalHeight * scale);
    canvas.getContext("2d")!.drawImage(img, 0, 0, canvas.width, canvas.height);
    return await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("encode"))), "image/jpeg", 0.8),
    );
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function ScanGradesModal({ onClose }: { onClose: () => void }) {
  const { state } = useStore();
  const { mode, showSignIn } = useAccount();
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [found, setFound] = useState<Found[] | null>(null);
  const [reviewing, setReviewing] = useState<number | null>(null);
  const camera = useRef<HTMLInputElement>(null);
  const library = useRef<HTMLInputElement>(null);

  // Free the thumbnails' memory when the screen closes.
  const urls = useRef<string[]>([]);
  useEffect(() => () => urls.current.forEach((u) => URL.revokeObjectURL(u)), []);

  const add = async (files: FileList | null) => {
    if (!files?.length) return;
    setError(null);
    const room = MAX_PHOTOS - photos.length;
    if (files.length > room) setError(`Up to ${MAX_PHOTOS} photos at a time.`);
    const next: Photo[] = [];
    for (const file of [...files].slice(0, room)) {
      try {
        const blob = await shrink(file);
        const url = URL.createObjectURL(blob);
        urls.current.push(url);
        next.push({ id: crypto.randomUUID(), blob, url });
      } catch {
        setError("One of those files couldn't be opened as a picture.");
      }
    }
    setPhotos((p) => [...p, ...next]);
  };

  const read = async () => {
    setBusy(true);
    setError(null);
    try {
      const form = new FormData();
      photos.forEach((p, i) => form.append("images", p.blob, `grades-${i + 1}.jpg`));
      let res: Response;
      try {
        res = await fetch("/api/scan-grades", { method: "POST", body: form });
      } catch {
        throw new Error("Couldn't reach GradePace. Check your connection.");
      }
      const data = (await res.json().catch(() => ({}))) as Partial<ScanGradesResponse> & { error?: string };
      if (!res.ok || !data.classes) throw new Error(data.error ?? "Couldn't read the photos.");
      setFound(
        data.classes.map((c) => ({ ...c, target: matchCourse(c.courseName, state.courses)?.id ?? NEW, saved: false })),
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't read the photos.");
    } finally {
      setBusy(false);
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
        subtitle="Review each one, fix anything that was misread, then add it."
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

  const needsSignIn = mode === "guest";

  return (
    <Modal
      wide
      title="Scan your MiStar grades"
      subtitle="Take a photo of your screen, or use screenshots. GradePace reads every class it can see."
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          {needsSignIn ? (
            <Button variant="primary" onClick={showSignIn}>Sign in to scan</Button>
          ) : (
            <Button variant="primary" onClick={read} disabled={photos.length === 0 || busy}>
              {busy ? <Loader2 className="size-4 animate-spin" /> : <ScanLine className="size-4" />}
              {busy ? "Reading…" : "Read grades"}
            </Button>
          )}
        </>
      }
    >
      <div className="space-y-4">
        <ol className="list-decimal space-y-1 rounded-xl bg-line-soft/60 py-3 pr-4 pl-8 text-sm text-ink-soft">
          <li>Open MiStar Student Connection and go to a class&apos;s assignments, or the grades overview.</li>
          <li>Screenshot it, or take a photo of the screen with the scores in focus.</li>
          <li>Add one photo per class (up to {MAX_PHOTOS}). Include the category weights if the page shows them.</li>
        </ol>

        {needsSignIn ? (
          <p className="rounded-xl border border-line bg-line-soft/50 px-4 py-3 text-sm">
            Scanning uses AI to read your photos, so it needs a free account. You can still{" "}
            <b className="font-medium">paste grades</b> without one.
          </p>
        ) : (
          <>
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
                    <img src={p.url} alt={`Photo ${i + 1}`} className={cx("size-full object-cover", busy && "scan-pulse")} />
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
              <p role="status" className="text-sm text-ink-soft">
                Reading your grades. This usually takes 15 to 30 seconds.
              </p>
            )}
            <p className="text-xs text-ink-faint">
              Photos are sent to GradePace&apos;s AI reader only to pull out your grades, and aren&apos;t stored.
              You check everything before it&apos;s added.
            </p>
          </>
        )}

        {error && (
          <p role="alert" className="rounded-lg bg-bad-soft px-3 py-2 text-sm text-bad">
            {error}
          </p>
        )}
      </div>
    </Modal>
  );
}
