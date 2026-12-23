"use client";

import {
  ArrowLeftRight, Bell, ChevronDown, Download, FileText, KeyRound, LogOut, MonitorSmartphone,
  RefreshCw, RotateCcw, Settings, Sun, Trash2, UserRound, X, type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState, type CSSProperties, type FormEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { postJson, useAccount } from "@/lib/account";
import { myName } from "@/lib/name";
import { useStore } from "@/lib/store";
import { settingsOf } from "@/lib/types";
import { openWelcome } from "@/lib/welcome";
import { confirmFirst } from "./Confirm";
import { CanvasNews, useCanvasSync } from "./CanvasAutoSync";
import { SkyPicker } from "./SkyPicker";
import { Button, Collapse, Field, Input, Modal, cx } from "./ui";

/**
 * One round button that stretches into everything about you: your name, the sky,
 * Canvas, settings and your account. It's the only control in the header.
 */
export function AccountMenu({ onBackup, onSettings, onCanvas, onAlerts }: {
  onBackup: () => void;
  onSettings: () => void;
  onCanvas: () => void;
  onAlerts: () => void;
}) {
  const { mode, user, signOut, showSignIn } = useAccount();
  const { state, resetDemo, setSettings } = useStore();
  const canvas = useCanvasSync();
  const [open, setOpen] = useState(false);
  // The panel stays a moment after closing, while it folds back into the button.
  const [there, setThere] = useState(false);
  const [more, setMore] = useState(false);
  const [dialog, setDialog] = useState<"password" | "delete" | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const name = myName(settingsOf(state));
  const signedIn = mode === "account" && user;
  const letter = [...(name || (signedIn ? user.email : ""))][0]?.toUpperCase();

  const toggle = () => {
    if (!open) {
      setThere(true);
      setMore(false);
    }
    setOpen(!open);
  };

  useEffect(() => {
    if (open || !there) return;
    const t = setTimeout(() => setThere(false), 320);
    return () => clearTimeout(t);
  }, [open, there]);

  useEffect(() => {
    if (!open) return;
    const close = (e: PointerEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent) {
        if (e.key !== "Escape") return;
        setOpen(false);
        button.current?.focus();
      } else if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", close);
    };
  }, [open]);

  useEffect(() => {
    if (!note) return;
    const t = setTimeout(() => setNote(null), 5000);
    return () => clearTimeout(t);
  }, [note]);

  /** Closes the panel, then does it. */
  const then = (go: () => void) => () => {
    setOpen(false);
    go();
  };

  return (
    <>
      <div ref={ref} className="account relative size-11 shrink-0">
        {there && (
          <div id="account-panel" role="dialog" aria-label="You and your settings" data-open={open} inert={!open}
            className="account-panel no-bar absolute -right-2 -top-2 z-10 w-[min(336px,calc(100vw-16px))] overflow-y-auto overscroll-contain bg-card px-5 pb-3 pt-3">
            <div className="drop flex h-9 items-center pr-11" style={{ "--i": 0 } as CSSProperties}>
              <NameLine name={name} onChange={(v) => setSettings({ name: v })} />
            </div>
            <p className="drop mt-0.5 truncate pr-11 text-[13.5px] text-ink-soft" style={{ "--i": 0 } as CSSProperties}>
              {signedIn ? user.email : "Saved on this device"}
            </p>

            <div className="drop mt-4" style={{ "--i": 1 } as CSSProperties}><SkyPicker /></div>

            <div className="drop mt-4 divide-y divide-line-soft border-t border-line-soft" style={{ "--i": 2 } as CSSProperties}>
              {canvas.state !== "none" && (
                <Row icon={RefreshCw} spin={canvas.state === "syncing"} label="Canvas" tone={canvas.state === "reconnect" ? "text-bad" : undefined}
                  hint={canvas.line} disabled={canvas.state === "syncing"}
                  onClick={canvas.state === "reconnect" || canvas.state === "off" ? then(onCanvas) : canvas.syncNow} />
              )}
              {canvas.state !== "none" && canvas.alerts !== null && <Row icon={Bell} label="Grade alerts" hint={canvas.alerts ? "On" : "Off"} onClick={then(onAlerts)} />}
              <Row icon={Settings} label="Settings" onClick={then(onSettings)} />
              <Row icon={ArrowLeftRight} label="Backup file" onClick={then(onBackup)} />
              {!signedIn && (
                <Row icon={RotateCcw} label="Bring back the sample classes" onClick={then(async () => {
                  if (await confirmFirst({ title: "Bring back the samples?", text: "They take the place of all your classes. Make a backup file first if you want to keep yours.", yes: "Replace", no: "Keep mine", danger: true })) resetDemo();
                })} />
              )}
              <Row icon={Sun} label="About GradePace" onClick={then(openWelcome)} />
              <Row icon={FileText} label="Privacy and terms" href="/privacy" />
              {signedIn && (
                <div>
                  <Row icon={UserRound} label="Your account" expanded={more} onClick={() => setMore(!more)} />
                  <Collapse open={more}>
                    <div className="pb-1 pl-8">
                      <Row icon={Download} label="Download my data" href="/api/auth/account" download />
                      <Row icon={KeyRound} label="Change password" onClick={then(() => setDialog("password"))} />
                      <Row icon={MonitorSmartphone} label="Sign out other devices" onClick={then(async () => {
                        try {
                          await postJson("/api/auth/logout-all", {});
                          setNote("Signed out on all your other devices.");
                        } catch (e) {
                          setNote(e instanceof Error ? e.message : "Couldn't do that.");
                        }
                      })} />
                      <Row icon={LogOut} label="Sign out" onClick={then(() => void signOut())} />
                      <Row icon={Trash2} label="Delete account" tone="text-bad" onClick={then(() => setDialog("delete"))} />
                    </div>
                  </Collapse>
                </div>
              )}
            </div>
            {mode === "guest" && (
              <button type="button" onClick={then(showSignIn)} style={{ "--i": 3 } as CSSProperties}
                className="drop press sun-button mb-2 mt-3 h-12 w-full rounded-full text-[16px] font-semibold">
                Sign in to save everywhere
              </button>
            )}
          </div>
        )}
        <button ref={button} type="button" onClick={toggle} aria-expanded={open} aria-controls="account-panel"
          aria-label={open ? "Close" : `You and your settings${canvas.state === "reconnect" ? ", Canvas needs you to reconnect" : ""}`}
          className="account-button press absolute inset-0 z-20 grid place-items-center rounded-full bg-card text-ink">
          <span aria-hidden className="account-face poster text-[23px] leading-none" data-shown={!open}>
            {letter ?? <UserRound className="size-5" strokeWidth={2.4} />}
          </span>
          <X aria-hidden className="account-face size-5" strokeWidth={2.4} data-shown={open} />
        </button>
        {canvas.state === "reconnect" && !open && <span aria-hidden className="absolute right-0 top-0 z-20 size-3 rounded-full border-2 border-card bg-bad" />}
      </div>

      {note && createPortal(
        <div role="status" className="pop-in fixed inset-x-4 top-[max(1rem,env(safe-area-inset-top))] z-50 mx-auto max-w-sm rounded-2xl bg-card px-4 py-3 text-center text-[15px] font-medium shadow-[var(--shadow-pop)]">
          {note}
        </div>, document.body)}
      {createHere(<CanvasNews sync={canvas} />)}
      {dialog === "password" && createHere(<ChangePassword onClose={() => setDialog(null)} onDone={() => setNote("Password changed. Other devices were signed out.")} />)}
      {dialog === "delete" && createHere(<DeleteAccount onClose={() => setDialog(null)} />)}
    </>
  );
}

/** Straight on the page, above the tab bar, rather than inside the header's own layer. */
const createHere = (what: ReactNode) => (typeof document === "undefined" ? null : createPortal(what, document.body));

/** Your name, big, and yours to change by tapping it. */
function NameLine({ name, onChange }: { name: string; onChange: (v: string) => void }) {
  const [draft, setDraft] = useState(name);
  const save = () => {
    const v = draft.replace(/\s+/g, " ").trim();
    setDraft(v);
    if (v !== name) onChange(v);
  };
  return (
    <input value={draft} onChange={(e) => setDraft(e.target.value)} onBlur={save} maxLength={24} aria-label="Your name" placeholder="Your name"
      autoComplete="given-name" enterKeyHint="done" onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
      className="poster w-full min-w-0 border-0 bg-transparent p-0 text-[31px] leading-none text-ink outline-none placeholder:text-ink-faint focus:underline focus:decoration-2 focus:underline-offset-4" />
  );
}

/** One line of the menu. */
function Row({ icon: Icon, label, hint, tone, spin, expanded, href, download, disabled, onClick }: {
  icon: LucideIcon; label: string; hint?: string; tone?: string; spin?: boolean; expanded?: boolean;
  href?: string; download?: boolean; disabled?: boolean; onClick?: () => void;
}) {
  const look = cx("press flex min-h-12 w-full items-center gap-3 py-2 text-left text-[16px] font-medium", tone ?? "text-ink");
  const inner = (
    <>
      <Icon aria-hidden className={cx("size-[18px] shrink-0", !tone && "text-ink-soft", spin && "animate-spin")} />
      <span className="min-w-0 flex-1 truncate">{label}</span>
      {hint && <span className="max-w-[60%] shrink-0 truncate text-[14px] font-normal text-ink-soft">{hint}</span>}
      {expanded !== undefined && <ChevronDown aria-hidden className={cx("size-4 text-ink-soft transition-transform duration-300", expanded && "rotate-180")} />}
    </>
  );
  if (href && download) return <a className={look} href={href} download>{inner}</a>;
  if (href) return <Link className={look} href={href}>{inner}</Link>;
  return <button type="button" className={look} onClick={onClick} disabled={disabled} aria-expanded={expanded}>{inner}</button>;
}

function ChangePassword({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const submit = async (e?: FormEvent) => {
    e?.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await postJson("/api/auth/password", { current, next });
      onDone();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't change it.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal
      title="Change password"
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" disabled={busy || !current || next.length < 10} onClick={() => void submit()}>
            Change password
          </Button>
        </>
      }
    >
      <form className="space-y-4" onSubmit={submit}>
        <Field label="Current password">
          <Input type="password" autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} />
        </Field>
        <Field label="New password" hint="At least 10 characters.">
          <Input type="password" autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} />
        </Field>
        {error && <p role="alert" className="rounded-lg bg-bad-soft px-3 py-2 text-sm text-bad">{error}</p>}
        <button type="submit" className="hidden" aria-hidden tabIndex={-1} />
      </form>
    </Modal>
  );
}

function DeleteAccount({ onClose }: { onClose: () => void }) {
  const { sessionEnded } = useAccount();
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      await postJson("/api/auth/account", { password }, "DELETE");
      sessionEnded();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't delete it.");
      setBusy(false);
    }
  };
  return (
    <Modal
      title="Delete account"
      subtitle="This permanently deletes your account, your courses, your Canvas connection and your grade alerts. It can't be undone."
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="danger" disabled={busy || !password} onClick={() => void submit()}>
            <Trash2 className="size-4" />
            Delete forever
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <p className="text-sm text-ink-soft">
          Want a copy first? Use <b className="font-medium text-ink">Download my data</b> under Your account.
        </p>
        <Field label="Your password">
          <Input type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
        </Field>
        {error && <p role="alert" className="rounded-lg bg-bad-soft px-3 py-2 text-sm text-bad">{error}</p>}
      </div>
    </Modal>
  );
}
