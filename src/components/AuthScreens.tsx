"use client";

import { Check, Copy, Loader2 } from "lucide-react";
import Link from "next/link";
import { useState, type FormEvent } from "react";
import { postJson, useAccount, type AccountUser } from "@/lib/account";
import { Welcome } from "./Welcome";
import { Button, Field, Input, cx } from "./ui";

type View = "signin" | "signup" | "forgot";

/** Shown to visitors who aren't signed in on a server that has accounts. */
export function Landing() {
  const [view, setView] = useState<View>("signup");
  const goTo = (v: View) => {
    setView(v);
    requestAnimationFrame(() => document.getElementById("account")?.scrollIntoView({ behavior: "smooth" }));
  };
  return (
    <Welcome onStart={() => goTo("signup")} secondary={{ label: "Sign in", onClick: () => goTo("signin") }}>
      <AuthPanel view={view} setView={setView} />
    </Welcome>
  );
}

function AuthPanel({ view, setView }: { view: View; setView: (v: View) => void }) {
  const { signedIn, continueAsGuest } = useAccount();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [ageOk, setAgeOk] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // After sign-up or reset: show the recovery code before entering the app.
  const [recovery, setRecovery] = useState<{ code: string; user: AccountUser } | null>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      if (view === "signin") {
        const r = await postJson<{ user: AccountUser }>("/api/auth/login", { email, password });
        signedIn(r.user);
      } else if (view === "signup") {
        const r = await postJson<{ user: AccountUser; recoveryCode: string }>("/api/auth/signup", { email, password, ageOk });
        setRecovery({ code: r.recoveryCode, user: r.user });
      } else {
        const r = await postJson<{ user: AccountUser; recoveryCode: string }>("/api/auth/reset", { email, code, password });
        setRecovery({ code: r.recoveryCode, user: r.user });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setBusy(false);
    }
  };

  if (recovery) return <RecoveryCode code={recovery.code} onDone={() => signedIn(recovery.user)} />;

  const tab = (v: View, label: string) => (
    <button
      type="button"
      role="tab"
      aria-selected={view === v}
      onClick={() => {
        setView(v);
        setError(null);
      }}
      className={cx(
        "flex-1 rounded-md py-1.5 text-sm font-medium transition-colors",
        view === v ? "bg-card text-ink shadow-[var(--shadow-surface)]" : "text-ink-soft hover:text-ink",
      )}
    >
      {label}
    </button>
  );

  return (
    <div>
      {view !== "forgot" ? (
        <div role="tablist" className="mb-5 flex gap-1 rounded-lg bg-line-soft p-1">
          {tab("signup", "Create account")}
          {tab("signin", "Sign in")}
        </div>
      ) : (
        <div className="mb-5">
          <h2 className="text-lg font-semibold tracking-[-0.01em]">Reset your password</h2>
          <p className="mt-1 text-sm text-ink-soft">Use the recovery code you saved when you made your account.</p>
        </div>
      )}

      <form className="space-y-4" onSubmit={submit}>
        <Field label="Email">
          <Input type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        </Field>
        {view === "forgot" && (
          <Field label="Recovery code">
            <Input
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="XXXXX-XXXXX-XXXXX-XXXXX"
              autoComplete="one-time-code"
              autoCapitalize="characters"
              spellCheck={false}
              required
            />
          </Field>
        )}
        <Field
          label={view === "signin" ? "Password" : "New password"}
          hint={view === "signin" ? undefined : "At least 10 characters. A few random words works well."}
        >
          <Input
            type="password"
            autoComplete={view === "signin" ? "current-password" : "new-password"}
            required
            minLength={view === "signin" ? 1 : 10}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </Field>

        {view === "signup" && (
          <label className="flex items-start gap-2.5 text-sm">
            <input
              type="checkbox"
              checked={ageOk}
              onChange={(e) => setAgeOk(e.target.checked)}
              className="mt-0.5 size-4 accent-[var(--color-accent)]"
              required
            />
            <span>
              I&apos;m 13 or older and agree to the{" "}
              <Link href="/terms" className="font-medium text-accent-ink hover:underline">Terms</Link> and{" "}
              <Link href="/privacy" className="font-medium text-accent-ink hover:underline">Privacy Policy</Link>.
            </span>
          </label>
        )}

        {error && <p role="alert" className="rounded-lg bg-bad-soft px-3 py-2 text-sm text-bad">{error}</p>}

        <Button type="submit" variant="primary" className="w-full" disabled={busy}>
          {busy && <Loader2 className="size-4 animate-spin" />}
          {view === "signin" ? "Sign in" : view === "signup" ? "Create account" : "Reset password"}
        </Button>
      </form>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-sm">
        {view === "signin" ? (
          <button type="button" className="tap font-medium text-accent-ink hover:underline" onClick={() => setView("forgot")}>
            Forgot password?
          </button>
        ) : view === "forgot" ? (
          <button type="button" className="tap font-medium text-accent-ink hover:underline" onClick={() => setView("signin")}>
            Back to sign in
          </button>
        ) : (
          <span />
        )}
        <button type="button" className="tap text-ink-soft hover:text-ink hover:underline" onClick={continueAsGuest}>
          Try it without an account
        </button>
      </div>
    </div>
  );
}

function RecoveryCode({ code, onDone }: { code: string; onDone: () => void }) {
  const [saved, setSaved] = useState(false);
  const [copied, setCopied] = useState(false);
  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-lg font-semibold tracking-[-0.01em]">Save your recovery code</h2>
        <p className="mt-1 text-sm text-ink-soft">
          If you forget your password, this code is the only way back into your account. Write it down or
          save it in your notes. It&apos;s shown only once.
        </p>
      </div>
      <div className="flex items-center justify-between gap-3 rounded-xl border border-accent/30 bg-accent-soft px-4 py-3">
        <code className="font-mono text-base font-semibold tracking-wider break-all text-accent-ink">{code}</code>
        <Button
          size="sm"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(code);
              setCopied(true);
            } catch {}
          }}
        >
          {copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
          {copied ? "Copied" : "Copy"}
        </Button>
      </div>
      <label className="flex items-start gap-2.5 text-sm">
        <input
          type="checkbox"
          checked={saved}
          onChange={(e) => setSaved(e.target.checked)}
          className="mt-0.5 size-4 accent-[var(--color-accent)]"
        />
        I&apos;ve saved my recovery code somewhere safe.
      </label>
      <Button variant="primary" className="w-full" disabled={!saved} onClick={onDone}>
        Continue to GradePace
      </Button>
    </div>
  );
}
