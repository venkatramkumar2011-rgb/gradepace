"use client";

import { Download, Upload } from "lucide-react";
import { useRef, useState } from "react";
import { backupFileName, parseBackup, serializeBackup } from "@/lib/backup";
import { useStore } from "@/lib/store";
import { confirmFirst } from "./Confirm";
import { Button, Modal } from "./ui";

export function BackupModal({ onClose }: { onClose: () => void }) {
  const { state, restore } = useStore();
  const fileInput = useRef<HTMLInputElement>(null);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  const download = async () => {
    const name = backupFileName(new Date());
    const text = serializeBackup(state);
    const file = new File([text], name, { type: "application/json" });
    // On phones, the share sheet is the natural way to save or AirDrop a file.
    if (navigator.canShare?.({ files: [file] })) {
      try {
        await navigator.share({ files: [file], title: "GradePace backup" });
        return;
      } catch (e) {
        if (e instanceof DOMException && e.name === "AbortError") return;
      }
    }
    const url = URL.createObjectURL(file);
    const a = document.createElement("a");
    a.href = url;
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const pick = async (file: File | undefined) => {
    if (!file) return;
    try {
      const next = parseBackup(await file.text());
      const n = next.courses.length;
      if (!(await confirmFirst({ title: "Replace your classes?", text: `This backup has ${n} ${n === 1 ? "class" : "classes"}. ${n === 1 ? "It takes" : "They take"} the place of everything here now.`, yes: "Replace", danger: true }))) return;
      restore(next);
      setMessage({ ok: true, text: `Restored ${n} course${n === 1 ? "" : "s"}.` });
    } catch (e) {
      setMessage({ ok: false, text: e instanceof Error ? e.message : "That file couldn't be read." });
    }
  };

  return (
    <Modal
      title="Backup & move to another device"
      subtitle="Your courses are saved on this device only. Use a backup file to copy them to your phone or another computer."
      onClose={onClose}
      footer={<Button onClick={onClose}>Done</Button>}
    >
      <div className="space-y-4 text-sm">
        <div className="rounded-xl border border-line p-4">
          <p className="font-medium">1. On the device that has your courses</p>
          <p className="mt-1 text-ink-soft">Save a backup file, then send it to your other device (AirDrop, email, Google Drive…).</p>
          <Button variant="primary" className="mt-3" onClick={download}>
            <Download className="size-4" />
            Save backup ({state.courses.length} course{state.courses.length === 1 ? "" : "s"})
          </Button>
        </div>
        <div className="rounded-xl border border-line p-4">
          <p className="font-medium">2. On the other device</p>
          <p className="mt-1 text-ink-soft">Open GradePace there, choose the backup file, and its courses replace what&apos;s on that device.</p>
          <Button className="mt-3" onClick={() => fileInput.current?.click()}>
            <Upload className="size-4" />
            Restore from backup
          </Button>
          <input
            ref={fileInput}
            type="file"
            accept="application/json,.json"
            className="hidden"
            onChange={(e) => {
              void pick(e.target.files?.[0]);
              e.target.value = "";
            }}
          />
        </div>
        {message && (
          <p role="status" className={message.ok ? "rounded-lg bg-ok-soft px-3 py-2 text-ok" : "rounded-lg bg-bad-soft px-3 py-2 text-bad"}>
            {message.text}
          </p>
        )}
      </div>
    </Modal>
  );
}
