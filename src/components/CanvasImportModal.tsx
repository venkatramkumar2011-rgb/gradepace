"use client";

import { Check, Loader2, LogIn, RefreshCw, ShieldCheck, Unlink } from "lucide-react";
import { useEffect, useState } from "react";
import { useAccount } from "@/lib/account";
import { callCanvas, loadCanvasSettings, saveCanvasSettings } from "@/lib/canvasSettings";
import { useStore } from "@/lib/store";
import type { CanvasCourseData, CanvasCourseSummary } from "@/lib/types";
import { confirmFirst } from "./Confirm";
import { Button, Field, Input, Modal, cx } from "./ui";

export function CanvasImportModal({ onClose }: { onClose: () => void }) {
  const { mode, showSignIn } = useAccount();
  if (mode === "guest") {
    return (
      <Modal
        title="Connect Canvas"
        subtitle="Canvas needs an account, so your connection is kept safely and your courses stay in sync on every device."
        onClose={onClose}
        footer={
          <>
            <Button onClick={onClose}>Not now</Button>
            <Button variant="primary" onClick={showSignIn}>
              <LogIn className="size-4" />
              Sign in or create account
            </Button>
          </>
        }
      >
        <p className="text-sm text-ink-soft">
          Accounts are free. You can still paste grades from MiStar or add courses by hand without one.
        </p>
      </Modal>
    );
  }
  return <CanvasConnect onClose={onClose} account={mode === "account"} />;
}

function CanvasConnect({ onClose, account }: { onClose: () => void; account: boolean }) {
  const { state, syncCanvasCourse } = useStore();
  const [saved] = useState(loadCanvasSettings);
  const [baseUrl, setBaseUrl] = useState(saved.baseUrl ?? "");
  const [token, setToken] = useState(saved.token ?? "");
  // Staying connected is what lets linked courses update on their own.
  const [remember, setRemember] = useState(saved.token ? saved.autoSync !== false : true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [courses, setCourses] = useState<CanvasCourseSummary[] | null>(null);
  const [resolvedUrl, setResolvedUrl] = useState("");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [progress, setProgress] = useState<string | null>(null);
  const [result, setResult] = useState<{ name: string; added: number; skipped: number }[] | null>(null);
  // Accounts: is a Canvas connection already saved? Then go straight to the course list.
  const [checking, setChecking] = useState(account);

  const linked = (url: string) =>
    new Set(
      state.courses
        .filter((c) => c.source?.kind === "canvas" && c.source.baseUrl === url)
        .map((c) => c.source!.courseId),
    );

  const showCourses = (url: string, list: CanvasCourseSummary[]) => {
    setResolvedUrl(url);
    setCourses(list);
    // Pre-select courses that are already linked, so "sync" is one click.
    const already = linked(url);
    setSelected(new Set(list.filter((c) => already.has(c.id)).map((c) => c.id)));
  };

  useEffect(() => {
    if (!account) return;
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("/api/canvas", { cache: "no-store" });
        const status = (await res.json()) as { connected?: boolean; baseUrl?: string };
        if (status.connected && !cancelled) {
          const data = await callCanvas<{ baseUrl: string; courses: CanvasCourseSummary[] }>({ action: "courses" });
          if (!cancelled) showCourses(data.baseUrl, data.courses);
        }
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : null);
      } finally {
        if (!cancelled) setChecking(false);
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [account]);

  const disconnect = async () => {
    if (!(await confirmFirst({ title: "Disconnect Canvas?", text: "Your classes stay, but they stop updating and grade alerts turn off.", yes: "Disconnect", danger: true }))) return;
    setBusy(true);
    try {
      await callCanvas({ action: "disconnect" });
      saveCanvasSettings({});
      setCourses(null);
      setToken("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't disconnect.");
    } finally {
      setBusy(false);
    }
  };

  const connect = async () => {
    setBusy(true);
    setError(null);
    try {
      const data = await callCanvas<{ baseUrl: string; courses: CanvasCourseSummary[] }>({
        action: account ? "connect" : "courses", baseUrl, token,
      });
      // With an account the token now lives (encrypted) on the server; this browser keeps none.
      saveCanvasSettings(
        account
          ? { baseUrl: data.baseUrl, autoSync: true }
          : remember
            ? { baseUrl: data.baseUrl, token: token.trim(), autoSync: true }
            : { baseUrl: data.baseUrl },
      );
      setToken(account ? "" : token);
      showCourses(data.baseUrl, data.courses);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong.");
    } finally {
      setBusy(false);
    }
  };

  const importSelected = async () => {
    if (!courses) return;
    setBusy(true);
    setError(null);
    const done: { name: string; added: number; skipped: number }[] = [];
    try {
      for (const c of courses.filter((x) => selected.has(x.id))) {
        setProgress(`Fetching ${c.name}…`);
        const data = await callCanvas<{ baseUrl: string; course: CanvasCourseData }>(
          account ? { action: "course", courseId: c.id } : { action: "course", baseUrl: resolvedUrl, token, courseId: c.id },
        );
        if (data.course.categories.length === 0) {
          done.push({ name: c.name, added: -1, skipped: data.course.skipped });
          continue;
        }
        syncCanvasCourse(data.baseUrl, data.course);
        done.push({ name: c.name, added: data.course.assignments.length, skipped: data.course.skipped });
      }
      setResult(done);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong.");
      if (done.length > 0) setResult(done);
    } finally {
      setProgress(null);
      setBusy(false);
    }
  };

  if (result) {
    return (
      <Modal
        title="Canvas import finished"
        onClose={onClose}
        footer={<Button variant="primary" onClick={onClose}>Done</Button>}
      >
        <ul className="space-y-2">
          {result.map((r) => (
            <li key={r.name} className="flex items-start gap-2.5 text-sm">
              <Check className={cx("mt-0.5 size-4 shrink-0", r.added < 0 ? "text-warn" : "text-ok")} />
              <span>
                <b className="font-medium">{r.name}</b>
                <span className="block text-ink-soft">
                  {r.added < 0
                    ? "Skipped: Canvas has no graded assignment groups for this course yet."
                    : `${r.added} assignment${r.added === 1 ? "" : "s"} synced` +
                      (r.skipped > 0 ? `, ${r.skipped} that don't count toward the grade left out` : "")}
                </span>
              </span>
            </li>
          ))}
        </ul>
        {error && (
          <p role="alert" className="mt-3 rounded-lg bg-bad-soft px-3 py-2 text-sm text-bad">
            Stopped early: {error}
          </p>
        )}
        <p className="mt-4 text-sm text-ink-soft">
          New courses start with a 90% target and medium difficulty. Adjust them from the settings
          icon on each course card.
        </p>
      </Modal>
    );
  }

  if (courses) {
    const already = linked(resolvedUrl);
    const toggle = (id: string) =>
      setSelected((prev) => {
        const next = new Set(prev);
        if (next.has(id)) next.delete(id);
        else next.add(id);
        return next;
      });
    return (
      <Modal
        title="Choose courses"
        subtitle={new URL(resolvedUrl).hostname}
        onClose={onClose}
        footer={
          <>
            {account ? (
              <Button className="mr-auto" variant="ghost" onClick={disconnect} disabled={busy}>
                <Unlink className="size-4" />
                Disconnect
              </Button>
            ) : (
              <Button className="mr-auto" onClick={() => setCourses(null)} disabled={busy}>
                Back
              </Button>
            )}
            <Button onClick={onClose}>Cancel</Button>
            <Button variant="primary" onClick={importSelected} disabled={busy || selected.size === 0}>
              {busy ? <Loader2 className="size-4 animate-spin" /> : <RefreshCw className="size-4" />}
              {busy ? (progress ?? "Importing…") : `Import ${selected.size || ""} course${selected.size === 1 ? "" : "s"}`}
            </Button>
          </>
        }
      >
        {courses.length === 0 ? (
          <p className="text-sm text-ink-soft">
            Canvas didn&apos;t return any active courses where you&apos;re enrolled as a student.
          </p>
        ) : (
          <ul className="space-y-2">
            {courses.map((c) => (
              <li key={c.id}>
                <label
                  className={cx(
                    "flex cursor-pointer items-center gap-3 rounded-xl border px-3.5 py-3 transition-colors",
                    selected.has(c.id) ? "border-accent bg-accent-soft" : "border-line hover:bg-line-soft/60",
                  )}
                >
                  <input
                    type="checkbox"
                    checked={selected.has(c.id)}
                    onChange={() => toggle(c.id)}
                    className="size-4 accent-[var(--color-accent)]"
                  />
                  <span className="min-w-0 flex-1">
                    <span className="whole block text-sm font-medium">{c.name}</span>
                    <span className="whole block text-xs text-ink-soft">
                      {[c.code, c.term].filter(Boolean).join(" · ") || "Canvas course"}
                    </span>
                  </span>
                  {already.has(c.id) && (
                    <span className="shrink-0 rounded-full bg-line-soft px-2 py-0.5 text-xs text-ink-soft">
                      Linked · will update
                    </span>
                  )}
                </label>
              </li>
            ))}
          </ul>
        )}
        {error && (
          <p role="alert" className="mt-3 rounded-lg bg-bad-soft px-3 py-2 text-sm text-bad">
            {error}
          </p>
        )}
      </Modal>
    );
  }

  if (checking) {
    return (
      <Modal title="Connect Canvas" onClose={onClose}>
        <p className="flex items-center gap-2 text-sm text-ink-soft">
          <Loader2 className="size-4 animate-spin" /> Checking your Canvas connection…
        </p>
      </Modal>
    );
  }

  return (
    <Modal
      title="Connect Canvas"
      subtitle="Pull in your courses, grading weights, due dates and posted grades."
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" onClick={connect} disabled={busy || !baseUrl.trim() || !token.trim()}>
            {busy && <Loader2 className="size-4 animate-spin" />}
            {busy ? "Connecting…" : "Connect"}
          </Button>
        </>
      }
    >
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (!busy && baseUrl.trim() && token.trim()) void connect();
        }}
      >
        <Field label="Your school's Canvas address" hint="The site you log in to, e.g. school.instructure.com">
          <Input
            value={baseUrl}
            onChange={(e) => setBaseUrl(e.target.value)}
            placeholder="school.instructure.com"
            autoComplete="url"
            spellCheck={false}
            autoFocus
          />
        </Field>
        <Field label="Access token">
          <Input
            value={token}
            onChange={(e) => setToken(e.target.value)}
            type="password"
            placeholder="Paste your token"
            autoComplete="off"
            spellCheck={false}
          />
        </Field>

        <div className="rounded-xl border border-line bg-line-soft/50 px-4 py-3 text-sm text-ink-soft">
          <div className="font-medium text-ink">How to get a token</div>
          <ol className="mt-1.5 list-decimal space-y-1 pl-5">
            <li>In Canvas, open <b className="font-medium text-ink">Account → Settings</b>.</li>
            <li>
              Under Approved Integrations, choose{" "}
              <b className="font-medium text-ink">+ New Access Token</b>.
            </li>
            <li>Name it GradePace, generate it, and paste it above.</li>
          </ol>
        </div>

        {!account && <label className="flex items-start gap-2.5 text-sm">
          <input
            type="checkbox"
            checked={remember}
            onChange={(e) => {
              setRemember(e.target.checked);
              if (!e.target.checked) saveCanvasSettings({ baseUrl: saved.baseUrl });
            }}
            className="mt-0.5 size-4 accent-[var(--color-accent)]"
          />
          <span>
            Stay connected and update automatically
            <span className="block text-ink-soft">
              New assignments and grades from Canvas show up on their own. Saves the token in this
              browser, so leave it off on a shared computer.
            </span>
          </span>
        </label>}

        <p className="flex items-start gap-2 text-xs text-ink-faint">
          <ShieldCheck className="mt-0.5 size-3.5 shrink-0" />
          {account
            ? "The token is saved to your account, encrypted, so your courses keep updating on every device. It's only ever sent to your Canvas site. "
            : "The token is only sent to your Canvas site, through this app's own server. "}
          GradePace reads your courses and grades and never changes anything in Canvas.
        </p>

        {error && (
          <p role="alert" className="rounded-lg bg-bad-soft px-3 py-2 text-sm text-bad">
            {error}
          </p>
        )}
        <button type="submit" className="hidden" aria-hidden tabIndex={-1} />
      </form>
    </Modal>
  );
}
