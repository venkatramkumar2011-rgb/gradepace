"use client";

import { Loader2 } from "lucide-react";
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { useAccount } from "@/lib/account";
import { createServerAdapter } from "@/lib/serverStorage";
import { inviteIn } from "@/lib/share";
import { closeWelcome, useWelcomeState } from "@/lib/welcome";
import { StoreProvider } from "@/lib/store";
import { Landing } from "./AuthScreens";
import { Welcome } from "./Welcome";
import { Dashboard } from "./Dashboard";
import { HomeWidgetClear } from "./HomeWidgetSync";

const hasInvite = () => typeof window !== "undefined" && inviteIn(window.location.hash) !== null;
const onHash = (cb: () => void) => {
  window.addEventListener("hashchange", cb);
  return () => window.removeEventListener("hashchange", cb);
};

/** Picks what to show: the welcome/sign-in page, or the app with the right place to save courses. */
export function AppGate() {
  const { ready, mode, guest, user, sessionEnded, continueAsGuest } = useAccount();
  const email = user?.email ?? null;
  const welcome = useWelcomeState();
  const serverAdapter = useMemo(() => (email ? createServerAdapter(sessionEnded) : null), [email, sessionEnded]);

  // A friend's invite goes straight to the room: no front page, and no sample classes that aren't theirs.
  const invited = useSyncExternalStore(onHash, hasInvite, () => false);
  const [cameInvited] = useState(hasInvite);
  const letIn = ready && mode === "guest" && !guest && invited;
  useEffect(() => {
    if (letIn) continueAsGuest();
  }, [letIn, continueAsGuest]);

  if (!ready || letIn) {
    return (
      // The sky from the launch picture, so opening the app is one sky from the first moment.
      <div className="launch-sky grid place-items-center">
        <Loader2 className="launch-wait size-6 text-ink" aria-label="Loading" />
      </div>
    );
  }
  if (mode === "guest" && !guest) return <><HomeWidgetClear /><Landing /></>;
  // Tapping the logo in the app comes back here; Get started returns to the app.
  if (welcome === "opened") return <Welcome onStart={closeWelcome} />;
  // On this device only (no accounts), the welcome page also shows on the first visit.
  if (mode === "local" && welcome === "first" && !cameInvited) return <Welcome onStart={closeWelcome} />;
  if (mode === "account" && serverAdapter) {
    return (
      <StoreProvider key={email} adapter={serverAdapter} seedDemo={false}>
        <Dashboard />
      </StoreProvider>
    );
  }
  return (
    <StoreProvider key="this-device" seedDemo={!cameInvited}>
      <Dashboard />
    </StoreProvider>
  );
}
