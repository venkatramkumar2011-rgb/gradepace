"use client";

/**
 * Who is using the app:
 * - "account": signed in; courses and the Canvas connection live in the account.
 * - "guest":   this server has accounts, but the visitor chose to try it without
 *              one; everything stays in this browser and Canvas/alerts are off.
 * - "local":   this server has no database (running on a laptop); single user,
 *              everything in this browser, as before accounts existed.
 */
import { resetExternalCalendar } from "./externalCalendar";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";

export type Mode = "account" | "guest" | "local";
export interface AccountUser {
  email: string;
  createdAt: string;
}

interface Account {
  ready: boolean;
  /** Does this server support accounts at all? */
  accounts: boolean;
  user: AccountUser | null;
  /** Chose "Try without an account". */
  guest: boolean;
  mode: Mode;
  signedIn(user: AccountUser): void;
  continueAsGuest(): void;
  /** Leave guest mode and show the sign-in screen. */
  showSignIn(): void;
  signOut(): Promise<void>;
  /** The server said this session ended (signed out elsewhere, password changed). */
  sessionEnded(): void;
}

const Ctx = createContext<Account | null>(null);
const GUEST_KEY = "gradepace:guest";

export async function postJson<T>(url: string, body: unknown, method = "POST"): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, { method, headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  } catch {
    throw new Error("Couldn't reach GradePace. Check your connection.");
  }
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) throw Object.assign(new Error(data.error ?? "Something went wrong."), { status: res.status, data });
  return data;
}

/** Remove everything this browser cached for a signed-in account (on sign-out). */
export function clearAccountCache() {
  try {
    for (const k of Object.keys(window.localStorage)) {
      if (k.startsWith("gradepace:cache:") || k === "gradepace:push") window.localStorage.removeItem(k);
    }
  } catch {}
}

export function AccountProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [accounts, setAccounts] = useState(false);
  const [user, setUser] = useState<AccountUser | null>(null);
  const [guest, setGuest] = useState(false);

  useEffect(() => {
    let cancelled = false;
    let isGuest = false;
    try {
      isGuest = window.localStorage.getItem(GUEST_KEY) === "1";
    } catch {}
    fetch("/api/auth/me", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : { accounts: false, user: null }))
      .catch(() => ({ accounts: false, user: null, offline: true }))
      .then((me: { accounts: boolean; user: AccountUser | null; offline?: boolean }) => {
        if (cancelled) return;
        // Offline with a cached account: keep showing the account's cached courses.
        let cachedUser: AccountUser | null = null;
        if (me.offline) {
          try {
            cachedUser = JSON.parse(window.localStorage.getItem("gradepace:cache:user") ?? "null");
          } catch {}
        }
        // The server says nobody is signed in (session expired or signed out elsewhere):
        // don't leave the last account's copies on this device.
        if (!me.offline && me.accounts && !me.user) clearAccountCache();
        setAccounts(me.accounts || Boolean(cachedUser));
        setUser(me.user ?? cachedUser);
        setGuest(isGuest);
        setReady(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const setGuestFlag = (on: boolean) => {
    try {
      if (on) window.localStorage.setItem(GUEST_KEY, "1");
      else window.localStorage.removeItem(GUEST_KEY);
    } catch {}
    setGuest(on);
  };

  const signedIn = useCallback((u: AccountUser) => {
    try {
      window.localStorage.setItem("gradepace:cache:user", JSON.stringify(u));
    } catch {}
    setGuestFlag(false);
    setUser(u);
  }, []);

  const sessionEnded = useCallback(() => {
    clearAccountCache();
    resetExternalCalendar();
    setUser(null);
  }, []);

  const signOut = useCallback(async () => {
    try {
      await postJson("/api/auth/logout", {});
    } catch {}
    try {
      const reg = await navigator.serviceWorker?.getRegistration("/");
      await (await reg?.pushManager.getSubscription())?.unsubscribe();
    } catch {}
    sessionEnded();
  }, [sessionEnded]);

  const value = useMemo<Account>(
    () => ({
      ready,
      accounts,
      user,
      guest,
      mode: !accounts ? "local" : user ? "account" : "guest",
      signedIn,
      continueAsGuest: () => setGuestFlag(true),
      showSignIn: () => setGuestFlag(false),
      signOut,
      sessionEnded,
    }),
    [ready, accounts, user, guest, signedIn, signOut, sessionEnded],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAccount(): Account {
  const v = useContext(Ctx);
  if (!v) throw new Error("useAccount must be used inside AccountProvider");
  return v;
}
