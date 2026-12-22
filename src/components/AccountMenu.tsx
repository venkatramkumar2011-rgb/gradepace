"use client";

import {
  ArrowLeftRight, Download, Ellipsis, FileText, KeyRound, LogIn, LogOut, MonitorSmartphone,
  RotateCcw, Settings, Trash2,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { postJson, useAccount } from "@/lib/account";
import { useStore } from "@/lib/store";
import { Button, Field, Input, Modal, cx } from "./ui";

/** Header controls: account menu when signed in; a "more" menu and Sign in otherwise. */
export function AccountMenu({ onBackup, onSettings }: { onBackup: () => void; onSettings: () => void }) {
  const { mode, user, signOut, showSignIn } = useAccount();
  const { resetDemo } = useStore();
  const [open, setOpen] = useState(false);
  const [dialog, setDialog] = useState<"password" | "delete" | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !ref.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", close);
    };
  }, [open]);

  useEffect(() => {
    if (!note) return;
    const t = setTimeout(() => setNote(null), 5000);
    return () => clearTimeout(t);
  }, [note]);

  const item = "flex w-full items-center gap-2.5 rounded-md px-3 py-2.5 text-left text-sm hover:bg-line-soft";
  const menu = "pop-in absolute right-0 z-30 mt-1.5 w-64 rounded-xl border border-line bg-card p-1 shadow-[var(--shadow-pop)]";

  // Guest or this-device-only: one "more" menu (backup, demo reset, privacy) plus Sign in.
  if (mode !== "account" || !user) {
    return (
      <div className="flex items-center gap-1">
        <div className="relative" ref={ref}>
          <Button
            variant="ghost"
            aria-label="More options"
            aria-haspopup="menu"
            aria-expanded={open}
            className="px-2.5"
            onClick={() => setOpen((v) => !v)}
          >
            <Ellipsis className="size-5" />
          </Button>
          {open && (
            <div role="menu" className={menu}>
              <button role="menuitem" className={item} onClick={() => { setOpen(false); onSettings(); }}>
                <Settings className="size-4 text-ink-soft" /> Settings
              </button>
              <button role="menuitem" className={item} onClick={() => { setOpen(false); onBackup(); }}>
                <ArrowLeftRight className="size-4 text-ink-soft" /> Backup file
              </button>
              <Link role="menuitem" className={item} href="/privacy" onClick={() => setOpen(false)}>
                <FileText className="size-4 text-ink-soft" /> Privacy &amp; terms
              </Link>
              <div className="my-1 border-t border-line-soft" />
              <button
                role="menuitem"
                className={item}
                onClick={() => {
                  setOpen(false);
                  if (window.confirm("Replace all your classes with the demo data? Make a backup first if you want to keep them.")) resetDemo();
                }}
              >
                <RotateCcw className="size-4 text-ink-soft" /> Reset demo data
              </button>
            </div>
          )}
        </div>
        {mode === "guest" && (
          <Button variant="primary" size="sm" className="shrink-0" onClick={showSignIn}>
            <LogIn className="tight-hide size-3.5" />
            Sign in
          </Button>
        )}
      </div>
    );
  }

  return (
    <div className="relative" ref={ref}>
      <Button variant="ghost" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
        <span className="flex size-7 items-center justify-center rounded-full bg-accent-soft text-sm font-semibold text-accent-ink uppercase">
          {user.email[0]}
        </span>
        <span className="hidden max-w-40 truncate sm:inline">{user.email}</span>
      </Button>
      {open && (
        <div role="menu" className={menu}>
          <div className="truncate px-3 py-2 text-xs text-ink-faint">Signed in as {user.email}</div>
          <button role="menuitem" className={item} onClick={() => { setOpen(false); onSettings(); }}>
            <Settings className="size-4 text-ink-soft" /> Settings
          </button>
          <button role="menuitem" className={item} onClick={() => { setOpen(false); onBackup(); }}>
            <ArrowLeftRight className="size-4 text-ink-soft" /> Backup file
          </button>
          <a role="menuitem" className={item} href="/api/auth/account" download onClick={() => setOpen(false)}>
            <Download className="size-4 text-ink-soft" /> Download my data
          </a>
          <button role="menuitem" className={item} onClick={() => { setOpen(false); setDialog("password"); }}>
            <KeyRound className="size-4 text-ink-soft" /> Change password
          </button>
          <button
            role="menuitem"
            className={item}
            onClick={async () => {
              setOpen(false);
              try {
                await postJson("/api/auth/logout-all", {});
                setNote("Signed out on all your other devices.");
              } catch (e) {
                setNote(e instanceof Error ? e.message : "Couldn't do that.");
              }
            }}
          >
            <MonitorSmartphone className="size-4 text-ink-soft" /> Sign out other devices
          </button>
          <Link role="menuitem" className={item} href="/privacy" onClick={() => setOpen(false)}>
            <FileText className="size-4 text-ink-soft" /> Privacy &amp; terms
          </Link>
          <div className="my-1 border-t border-line-soft" />
          <button role="menuitem" className={item} onClick={() => { setOpen(false); void signOut(); }}>
            <LogOut className="size-4 text-ink-soft" /> Sign out
          </button>
          <button role="menuitem" className={cx(item, "text-bad hover:bg-bad-soft")} onClick={() => { setOpen(false); setDialog("delete"); }}>
            <Trash2 className="size-4" /> Delete account
          </button>
        </div>
      )}
      {note && (
        <div role="status" className="pop-in absolute right-0 z-30 mt-1.5 w-64 rounded-xl border border-line bg-card px-3 py-2 text-sm shadow-[var(--shadow-pop)]">
          {note}
        </div>
      )}
      {dialog === "password" && <ChangePassword onClose={() => setDialog(null)} onDone={() => setNote("Password changed. Other devices were signed out.")} />}
      {dialog === "delete" && <DeleteAccount onClose={() => setDialog(null)} />}
    </div>
  );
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
          Want a copy first? Use <b className="font-medium text-ink">Download my data</b> in the account menu.
        </p>
        <Field label="Your password">
          <Input type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
        </Field>
        {error && <p role="alert" className="rounded-lg bg-bad-soft px-3 py-2 text-sm text-bad">{error}</p>}
      </div>
    </Modal>
  );
}
