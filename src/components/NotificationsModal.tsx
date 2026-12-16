"use client";

import { BellOff, BellRing, Loader2, Share, SquarePlus } from "lucide-react";
import { useEffect, useState } from "react";
import { useAccount } from "@/lib/account";
import { canvasStatus } from "@/lib/canvasSettings";
import {
  disablePush, enablePush, loadPushLocal, pushSupport, serverPushConfig, type PushSupport,
} from "@/lib/pushClient";
import { useStore } from "@/lib/store";
import { settingsOf } from "@/lib/types";
import { Button, Modal } from "./ui";

export function NotificationsModal({ onClose }: { onClose: () => void }) {
  const { state } = useStore();
  const reminders = settingsOf(state).dueReminders;
  const { mode, showSignIn } = useAccount();
  // This screen only opens from a tap, so the browser APIs are available here.
  const [support] = useState<PushSupport>(pushSupport);
  const [serverReady, setServerReady] = useState<boolean | null>(() => (mode === "account" ? null : false));
  const [on, setOn] = useState(
    () => Boolean(loadPushLocal()) && "Notification" in window && Notification.permission === "granted",
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const [canvas, setCanvas] = useState<{ connected: boolean; baseUrl: string | null } | null>(null);
  const linked = state.courses.filter(
    (c) => c.source?.kind === "canvas" && c.source.baseUrl === canvas?.baseUrl,
  );

  useEffect(() => {
    if (mode !== "account") return;
    void Promise.all([serverPushConfig(), canvasStatus()]).then(([c, s]) => {
      setCanvas(s);
      setServerReady(c.enabled);
    });
  }, [mode]);

  const turnOn = async () => {
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      await enablePush({
        ids: linked.map((c) => c.source!.courseId),
        names: Object.fromEntries(linked.map((c) => [c.source!.courseId, c.name])),
      });
      setOn(true);
      setMessage("Done. You should get a test notification in a few seconds.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't turn on notifications.");
    } finally {
      setBusy(false);
    }
  };

  const turnOff = async () => {
    setBusy(true);
    await disablePush();
    setOn(false);
    setBusy(false);
    setMessage("Notifications are off. Your Canvas token was deleted from the server.");
  };

  const blocker = (() => {
    if (serverReady === null) return null;
    if (mode === "guest") {
      return (
        <div className="space-y-3">
          <p>Alerts need a free account, so GradePace can check your classes for you while the app is closed.</p>
          <Button variant="primary" onClick={showSignIn}>Sign in or create account</Button>
        </div>
      );
    }
    if (mode === "local") return <p>Grade alerts need the online version of GradePace, with accounts turned on.</p>;
    if (!support.ok && support.reason === "insecure") {
      return <p>Notifications need the online version of GradePace (an address starting with https://). They can&apos;t work from your laptop over Wi-Fi.</p>;
    }
    if (!serverReady) return <p>Notifications aren&apos;t set up on this server yet. See &quot;Phone notifications&quot; in the README.</p>;
    if (!support.ok && support.reason === "install-ios") {
      return (
        <div className="space-y-2">
          <p className="font-medium">First, add GradePace to your Home Screen</p>
          <p className="text-ink-soft">iPhones only send notifications to apps opened from the Home Screen.</p>
          <ol className="list-decimal space-y-1.5 pl-5 text-ink-soft">
            <li>
              In Safari, tap Share <Share className="inline size-3.5 align-[-2px]" />.
            </li>
            <li>
              Tap <b className="font-medium text-ink">Add to Home Screen</b>{" "}
              <SquarePlus className="inline size-3.5 align-[-2px]" />, then Add.
            </li>
            <li>Open GradePace from its new icon and come back here.</li>
          </ol>
        </div>
      );
    }
    if (!support.ok && support.reason === "unsupported") return <p>This browser can&apos;t receive notifications. On iPhone, use Safari and add GradePace to the Home Screen; on Android, use Chrome.</p>;
    if (!support.ok && support.reason === "denied") {
      return <p>Notifications are blocked for GradePace. Allow them in your phone&apos;s Settings → Notifications → GradePace, then try again.</p>;
    }
    return null;
  })();

  return (
    <Modal
      title="Alerts and reminders"
      subtitle="A reminder the evening before work is due, plus a notification when Canvas posts a grade, even when GradePace is closed."
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Close</Button>
          {!blocker && serverReady !== null && (on ? (
            <Button onClick={turnOff} disabled={busy}>
              <BellOff className="size-4" />
              Turn off
            </Button>
          ) : (
            <Button variant="primary" onClick={turnOn} disabled={busy}>
              {busy ? <Loader2 className="size-4 animate-spin" /> : <BellRing className="size-4" />}
              {busy ? "Turning on…" : "Turn on alerts"}
            </Button>
          ))}
        </>
      }
    >
      <div className="space-y-4 text-sm">
        {serverReady === null ? (
          <p className="flex items-center gap-2 text-ink-soft">
            <Loader2 className="size-4 animate-spin" /> Checking this device…
          </p>
        ) : blocker ? (
          <div className="rounded-xl border border-line bg-line-soft/50 px-4 py-3">{blocker}</div>
        ) : (
          <>
            <p>
              {on ? "On" : "Off"}: due-date reminders for all your classes
              {linked.length > 0 && (
                <>
                  , and grade alerts for {linked.length} Canvas course{linked.length === 1 ? "" : "s"}:{" "}
                  <span className="text-ink-soft">{linked.map((c) => c.name).join(", ")}</span>
                </>
              )}
              .
            </p>
            {!reminders && (
              <p className="rounded-lg bg-warn-soft px-3 py-2 text-warn">
                Due-date reminders are turned off in Settings.
              </p>
            )}
            {linked.length > 0 && (
              <p className="text-ink-soft">
                GradePace checks Canvas about every 15 minutes. To do that while the app is closed, your
                Canvas access token is stored on the GradePace server, encrypted. Turning alerts off
                deletes it.
              </p>
            )}
          </>
        )}
        {message && <p role="status" className="rounded-lg bg-ok-soft px-3 py-2 text-ok">{message}</p>}
        {error && <p role="alert" className="rounded-lg bg-bad-soft px-3 py-2 text-bad">{error}</p>}
      </div>
    </Modal>
  );
}
