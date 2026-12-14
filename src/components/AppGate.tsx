"use client";

import { GraduationCap, Loader2 } from "lucide-react";
import { useMemo } from "react";
import { useAccount } from "@/lib/account";
import { createServerAdapter } from "@/lib/serverStorage";
import { closeWelcome, useWelcomeState } from "@/lib/welcome";
import { StoreProvider } from "@/lib/store";
import { Landing } from "./AuthScreens";
import { Welcome } from "./Welcome";
import { Dashboard } from "./Dashboard";

/** Picks what to show: the welcome/sign-in page, or the app with the right place to save courses. */
export function AppGate() {
  const { ready, mode, guest, user, sessionEnded } = useAccount();
  const email = user?.email ?? null;
  const welcome = useWelcomeState();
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
  // Tapping the logo in the app comes back here; Get started returns to the app.
  if (welcome === "opened") return <Welcome onStart={closeWelcome} />;
  // On this device only (no accounts), the welcome page also shows on the first visit.
  if (mode === "local" && welcome === "first") return <Welcome onStart={closeWelcome} />;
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
