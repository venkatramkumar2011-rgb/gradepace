"use client";

import {
  createContext, useCallback, useContext, useEffect, useMemo, useRef, useState,
  type ReactNode,
} from "react";
import { createSeedState, DEFAULT_BUDGET } from "./seed";
import { localStorageAdapter, type StorageAdapter } from "./storage";
import { mergeCanvasCourse, summarizeCanvasChanges, type CanvasSyncChanges } from "./canvas";
import { finishTimer } from "./study";
import { gradeReaction, type GradeReaction } from "./insights";
import type { ActiveTimer, AppState, Assignment, CanvasCourseData, Course, Settings } from "./types";


export const newId = () =>
  typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : Math.random().toString(36).slice(2) + Date.now().toString(36);

export type CourseDraft = Omit<Course, "id" | "createdAt" | "source">;
export type AssignmentDraft = Omit<Assignment, "id">;

interface Store {
  /** False until persisted state has been loaded on the client. */
  hydrated: boolean;
  state: AppState;
  /** "Today", fixed at load so every calculation in a render agrees. */
  now: Date;
  setBudget(hours: number): void;
  setSettings(patch: Partial<Settings>): void;
  addCourse(draft: CourseDraft): string;
  updateCourse(id: string, patch: Partial<CourseDraft>): void;
  deleteCourse(id: string): void;
  addAssignment(courseId: string, draft: AssignmentDraft): void;
  updateAssignment(courseId: string, id: string, patch: Partial<AssignmentDraft>): void;
  deleteAssignment(courseId: string, id: string): void;
  logGrade(courseId: string, id: string, earned: number, possible?: number): void;
  /** What the last grade logged in this visit did to its class, until dismissed. */
  lastGrade: GradeReaction | null;
  dismissGrade(): void;
  /** Create a course from Canvas, or update the one already linked to it. */
  syncCanvasCourse(baseUrl: string, data: CanvasCourseData): CanvasSyncChanges;
  /** Starts a study timer for a class. A timer already running for another class is saved first. */
  startTimer(courseId: string): void;
  /** Stops the running timer and logs it. Returns the minutes logged, or null when it ran under a minute. */
  stopTimer(): number | null;
  /** Throws the running timer away without logging it. Returns it, so it can be put back. */
  cancelTimer(): ActiveTimer | null;
  /** Puts a discarded timer back, unless another timer has started since or its class is gone. */
  restoreTimer(timer: ActiveTimer): void;
  /** Logs study time by hand (forgot to start the timer). */
  addSession(courseId: string, minutes: number, startedAt?: Date): void;
  deleteSession(id: string): void;
  resetDemo(): void;
  /** Replaces everything with a restored backup. */
  restore(next: AppState): void;
}

const StoreContext = createContext<Store | null>(null);

const EMPTY: AppState = { version: 1, weeklyStudyBudget: DEFAULT_BUDGET, courses: [] };

export function StoreProvider({
  children,
  adapter = localStorageAdapter,
  seedDemo = true,
}: {
  children: ReactNode;
  /** Where courses are saved: this browser (default) or the signed-in account. */
  adapter?: StorageAdapter;
  /** Start with the demo courses when nothing is saved (guests); accounts start empty. */
  seedDemo?: boolean;
}) {
  const [state, setState] = useState<AppState>(EMPTY);
  const [hydrated, setHydrated] = useState(false);
  const [lastGrade, setLastGrade] = useState<GradeReaction | null>(null);
  const [now, setNow] = useState<Date>(() => new Date(0));
  const loaded = useRef(false);
  const stateRef = useRef(state);
  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  useEffect(() => {
    let cancelled = false;
    adapter.load().then((saved) => {
      if (cancelled) return;
      const today = new Date();
      setNow(today);
      setState(saved ?? (seedDemo ? createSeedState(today) : EMPTY));
      loaded.current = true;
      setHydrated(true);
    });
    return () => {
      cancelled = true;
    };
  }, [adapter, seedDemo]);

  // A newer copy from another device replaces what's shown, without saving it back.
  const fromRemote = useRef(false);
  useEffect(
    () =>
      adapter.onRemoteChange?.((next) => {
        fromRemote.current = true;
        setState(next);
      }),
    [adapter],
  );

  useEffect(() => {
    if (!loaded.current) return;
    if (fromRemote.current) {
      fromRemote.current = false;
      return;
    }
    void adapter.save(state);
  }, [state, adapter]);

  const mapCourse = useCallback((id: string, fn: (c: Course) => Course) => {
    setState((s) => ({ ...s, courses: s.courses.map((c) => (c.id === id ? fn(c) : c)) }));
  }, []);

  const store = useMemo<Store>(
    () => ({
      hydrated,
      state,
      now,
      setBudget: (hours) => setState((s) => ({ ...s, weeklyStudyBudget: hours })),
      setSettings: (patch) => setState((s) => ({ ...s, settings: { ...s.settings, ...patch } })),
      addCourse: (draft) => {
        const id = newId();
        setState((s) => ({
          ...s,
          courses: [...s.courses, { ...draft, id, createdAt: new Date().toISOString() }],
        }));
        return id;
      },
      updateCourse: (id, patch) =>
        mapCourse(id, (c) => {
          const next = { ...c, ...patch };
          // Removing a category removes its assignments too.
          const ids = new Set(next.categories.map((cat) => cat.id));
          return { ...next, assignments: next.assignments.filter((a) => ids.has(a.categoryId)) };
        }),
      deleteCourse: (id) =>
        setState((s) => withoutTimer(
          {
            ...s,
            courses: s.courses.filter((c) => c.id !== id),
            sessions: s.sessions?.filter((x) => x.courseId !== id),
          },
          s.timer?.courseId === id,
        )),
      addAssignment: (courseId, draft) =>
        mapCourse(courseId, (c) => ({
          ...c,
          assignments: [...c.assignments, { ...draft, id: newId() }],
        })),
      updateAssignment: (courseId, id, patch) =>
        mapCourse(courseId, (c) => ({
          ...c,
          assignments: c.assignments.map((a) => (a.id === id ? { ...a, ...patch } : a)),
        })),
      deleteAssignment: (courseId, id) =>
        mapCourse(courseId, (c) => ({
          ...c,
          assignments: c.assignments.filter((a) => a.id !== id),
        })),
      lastGrade,
      dismissGrade: () => setLastGrade(null),
      logGrade: (courseId, id, earned, possible) => {
        const course = stateRef.current.courses.find((c) => c.id === courseId);
        setLastGrade(course ? gradeReaction(course, id, earned, possible) : null);
        mapCourse(courseId, (c) => ({
          ...c,
          assignments: c.assignments.map((a) =>
            a.id === id
              ? {
                  ...a,
                  pointsEarned: earned,
                  pointsPossible: possible ?? a.pointsPossible,
                  status: "completed",
                }
              : a,
          ),
        }));
      },
      syncCanvasCourse: (baseUrl, data) => {
        const linkedTo = (c: Course) =>
          c.source?.kind === "canvas" && c.source.baseUrl === baseUrl && c.source.courseId === data.id;
        const syncedAt = new Date();
        const before = stateRef.current.courses.find(linkedTo) ?? null;
        setState((s) => {
          const existing = s.courses.find(linkedTo) ?? null;
          const merged = mergeCanvasCourse(existing, data, baseUrl, syncedAt, newId);
          return {
            ...s,
            courses: existing
              ? s.courses.map((c) => (c.id === existing.id ? merged : c))
              : [...s.courses, merged],
          };
        });
        return summarizeCanvasChanges(before, mergeCanvasCourse(before, data, baseUrl, syncedAt, newId));
      },
      startTimer: (courseId) => {
        const end = new Date();
        setState((s) => {
          if (s.timer?.courseId === courseId) return s;
          const logged = s.timer ? stopped(s, end) : s;
          return { ...logged, timer: { courseId, startedAt: end.toISOString() } };
        });
      },
      stopTimer: () => {
        const timer = stateRef.current.timer;
        if (!timer) return null;
        const end = new Date();
        setState((s) => stopped(s, end));
        return finishTimer(timer, end);
      },
      cancelTimer: () => {
        const timer = stateRef.current.timer ?? null;
        setState((s) => withoutTimer(s, true));
        return timer;
      },
      restoreTimer: (timer) =>
        setState((s) => (s.timer || !s.courses.some((c) => c.id === timer.courseId) ? s : { ...s, timer })),
      addSession: (courseId, minutes, startedAt = new Date()) =>
        setState((s) => ({
          ...s,
          sessions: [...(s.sessions ?? []), { id: newId(), courseId, startedAt: startedAt.toISOString(), minutes }],
        })),
      deleteSession: (id) => setState((s) => ({ ...s, sessions: s.sessions?.filter((x) => x.id !== id) })),
      resetDemo: () => {
        const today = new Date();
        setNow(today);
        setState(createSeedState(today));
      },
      restore: (next) => setState(next),
    }),
    [hydrated, state, now, mapCourse, lastGrade],
  );

  return <StoreContext.Provider value={store}>{children}</StoreContext.Provider>;
}

function withoutTimer(s: AppState, drop: boolean): AppState {
  if (!drop) return s;
  const rest = { ...s };
  delete rest.timer;
  return rest;
}

/** Ends the running timer and logs it as a session (unless it ran under a minute). */
function stopped(s: AppState, end: Date): AppState {
  if (!s.timer) return s;
  const minutes = finishTimer(s.timer, end);
  const next = withoutTimer(s, true);
  if (minutes === null) return next;
  return {
    ...next,
    sessions: [...(s.sessions ?? []), { id: newId(), courseId: s.timer.courseId, startedAt: s.timer.startedAt, minutes }],
  };
}

export function useStore(): Store {
  const store = useContext(StoreContext);
  if (!store) throw new Error("useStore must be used inside <StoreProvider>");
  return store;
}
