"use client";

import { GraduationCap, Loader2 } from "lucide-react";
import { useMemo, useSyncExternalStore } from "react";
import { useAccount } from "@/lib/account";
import { createServerAdapter } from "@/lib/serverStorage";
import { StoreProvider } from "@/lib/store";
import { Landing } from "./AuthScreens";
import { Welcome } from "./Welcome";
import { Dashboard } from "./Dashboard";

const WELCOMED_KEY = "gradepace:welcomed";
const WELCOMED_EVENT = "gradepace-welcomed";
const subscribeWelcomed = (cb: () => void) => {
  window.addEventListener(WELCOMED_EVENT, cb);
  return () => window.removeEventListener(WELCOMED_EVENT, cb);
};
const readWelcomed = () => {
  try {
    return localStorage.getItem(WELCOMED_KEY) === "1";
  } catch {
    return true; // storage blocked: skip the welcome rather than show it every time
  }
};
const markWelcomed = () => {
  try {
    localStorage.setItem(WELCOMED_KEY, "1");
  } catch {}
  window.dispatchEvent(new Event(WELCOMED_EVENT));
  window.scrollTo({ top: 0 });
};

/** Picks what to show: the welcome/sign-in page, or the app with the right place to save courses. */
export function AppGate() {
  const { ready, mode, guest, user, sessionEnded } = useAccount();
  const email = user?.email ?? null;
  const welcomed = useSyncExternalStore(subscribeWelcomed, readWelcomed, () => true);
  const serverAdapter = useMemo(() => (email ? createServerAdapter(sessionEnded) : null), [email, sessionEnded]);

  if (!ready) {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center gap-4 text-ink-soft">
        <div className="flex size-10 items-center justify-center rounded-full bg-accent text-on-accent">
          <GraduationCap className="size-5" strokeWidth={2} />
        </div>
        <Loader2 className="size-5 animate-spin" aria-label="Loading" />
      </div>
    );
  }
  if (mode === "guest" && !guest) return <Landing />;
  // On this device only (no accounts), the welcome page shows on the first visit.
  if (mode === "local" && !welcomed) return <Welcome onStart={markWelcomed} />;
  if (mode === "account" && serverAdapter) {
    return (
      <StoreProvider key={email} adapter={serverAdapter} seedDemo={false}>
        <Dashboard />
      </StoreProvider>
    );
  }
  return (
    <StoreProvider key="this-device">
      <Dashboard />
    </StoreProvider>
  );
}
