"use client";

import { CloudOff } from "lucide-react";
import { useOffline } from "@/lib/online";

/** A quiet note in the top row while there's no connection: everything still works and saves here. */
export function OfflineBadge() {
  const offline = useOffline();
  return (
    <div role="status" className="ml-auto min-w-0">
      {offline && (
        <p className="surface inline-flex h-9 items-center gap-2 whitespace-nowrap rounded-full px-3.5 text-[13px] font-medium text-ink transition-opacity duration-300 starting:opacity-0">
          <CloudOff className="size-4 shrink-0 text-ink-soft" aria-hidden />
          Offline<span className="-ml-1.5 max-[390px]:sr-only">, still saving</span>
        </p>
      )}
    </div>
  );
}
