"use client";

import { Upload } from "lucide-react";
import { useState } from "react";
import { useAccount } from "@/lib/account";
import { withoutSample } from "@/lib/seed";
import { readLocalState } from "@/lib/storage";
import { useStore } from "@/lib/store";
import { Button } from "./ui";

/**
 * A brand-new account starts empty. If this browser has courses of your own
 * saved from before (guest mode or the laptop version), offer to move them in.
 * The demo classes don't count and are never moved.
 */
export function MoveLocalCourses() {
  const { mode } = useAccount();
  const { state, restore } = useStore();
  const [dismissed, setDismissed] = useState(false);
  const [local] = useState(() => {
    const saved = typeof window === "undefined" ? null : readLocalState();
    return saved ? withoutSample(saved) : null;
  });

  if (mode !== "account" || dismissed || state.courses.length > 0 || !local || local.courses.length === 0) return null;
  const n = local.courses.length;
  return (
    <div className="relative z-10 mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-card px-5 py-4 shadow-[var(--shadow-pop)]">
      <p className="text-sm">
        <b className="font-medium">This device has {n} course{n === 1 ? "" : "s"} saved from before you signed in</b>{" "}
        <span className="text-ink-soft">({local.courses.map((c) => c.name).join(", ")}).</span>
      </p>
      <div className="flex gap-2">
        <Button size="sm" variant="ghost" onClick={() => setDismissed(true)}>No thanks</Button>
        <Button size="sm" variant="primary" onClick={() => restore(local)}>
          <Upload className="size-3.5" />
          Add to my account
        </Button>
      </div>
    </div>
  );
}
