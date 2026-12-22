"use client";

import { displayKey } from "@/lib/prefs";
import { FinalCalcModal } from "./FinalCalcModal";
import { GpaModal } from "./GpaModal";
import { ClassInfoModal, JoinClassModal, ShareClassModal } from "./ClassInfo";
import { Camera, ClipboardPaste, FileUp, Link2, Plus, Users } from "lucide-react";
import { useMemo, useState, type ReactNode } from "react";
import {
  allocateWeeklyStudyHours, calculateOverallSummary, calculateTargetRequirements,
  calculateUpcomingWeights,
} from "@/lib/gradeEngine";
import { useStore } from "@/lib/store";
import { settingsOf } from "@/lib/types";
import { useRoute } from "@/lib/useRoute";
import { openWelcome } from "@/lib/welcome";
import { LogoMark, Wordmark } from "./LogoMark";
import { AccountMenu } from "./AccountMenu";
import { SkyClock, ThemeToggle } from "./ThemeToggle";
import { MoveLocalCourses } from "./MoveLocalCourses";
import { SkyBand } from "./scene/SkyBand";
import { useSize } from "./scene/useLive";
import { AssignmentFormModal } from "./AssignmentFormModal";
import { BackupModal } from "./BackupModal";
import { CanvasAutoSync } from "./CanvasAutoSync";
import { AppPreferences } from "./AppPreferences";
import { HomeWidgetSync } from "./HomeWidgetSync";
import { OfflineBadge } from "./OfflineBadge";
import { ScheduledFocusNudge } from "./ScheduledFocus";
import { DemoBanner, QuickStartClass } from "./Onboarding";
import { CanvasImportModal } from "./CanvasImportModal";
import { CourseFormModal } from "./CourseFormModal";
import { ImportSyllabusModal } from "./ImportSyllabusModal";
import { NotificationsModal } from "./NotificationsModal";
import { PasteGradesModal } from "./PasteGradesModal";
import { ScanGradesModal } from "./ScanGradesModal";
import { SettingsModal } from "./SettingsModal";
import { NavBar } from "./NavBar";
import { TimerDock } from "./StudyTimer";
import { CourseScreen } from "./screens/CourseScreen";
import { HomeScreen } from "./screens/HomeScreen";
import type { ModalState, ScreenProps } from "./screens/types";
import { CalendarScreen } from "./screens/CalendarScreen";
import { FocusScreen } from "./screens/FocusScreen";
import { cx, type MenuItem } from "./ui";

export function Dashboard() {
  const store = useStore();
  const { state, hydrated, now } = store;
  const [modal, setModal] = useState<ModalState>({ kind: "none" });
  const close = () => setModal({ kind: "none" });
  const [route, navigate] = useRoute();
  const [lastCourseId, setLastCourseId] = useState<string | null>(null);

  // Everything below is derived from state on every change, so logging one
  // grade updates every number on every screen in the same render.
  // Grading settings (missing work, scale) change these numbers too.
  const gradingKey = displayKey(settingsOf(state));
  const derived = useMemo(() => {
    void gradingKey;
    const requirements = new Map(
      state.courses.map((c) => [c.id, calculateTargetRequirements(c)]),
    );
    const upcoming = new Map(state.courses.map((c) => [c.id, calculateUpcomingWeights(c, now)]));
    return {
      requirements,
      upcoming,
      plan: allocateWeeklyStudyHours(state.courses, state.weeklyStudyBudget, now),
      summary: calculateOverallSummary(state.courses),
    };
  }, [state.courses, state.weeklyStudyBudget, now, gradingKey]);

  const modalCourse =
    modal.kind === "assignment" ? state.courses.find((c) => c.id === modal.courseId) : undefined;

  const ownGrades = settingsOf(state).gradeEntry === "own";
  const allItems: MenuItem[] = [
    {
      label: "Connect Canvas",
      hint: "Import courses, weights and grades",
      icon: <Link2 className="size-4" />,
      onSelect: () => setModal({ kind: "canvas" }),
    },
    {
      label: "Scan MiStar grades",
      hint: "Take a photo or use screenshots",
      icon: <Camera className="size-4" />,
      onSelect: () => setModal({ kind: "scan" }),
    },
    {
      label: "Paste from MiStar",
      hint: "Or any school portal's grade table",
      icon: <ClipboardPaste className="size-4" />,
      onSelect: () => setModal({ kind: "paste" }),
    },
    {
      label: "Import a syllabus",
      hint: "Paste text or upload a PDF",
      icon: <FileUp className="size-4" />,
      onSelect: () => setModal({ kind: "import" }),
    },
    {
      label: "Join with a class code",
      hint: "Start from a friend's setup",
      icon: <Users className="size-4" />,
      onSelect: () => setModal({ kind: "join" }),
    },
    {
      label: "Add manually",
      hint: "Set up categories yourself",
      icon: <Plus className="size-4" />,
      onSelect: () => setModal({ kind: "course", course: null }),
    },
  ];
  // "Just use Canvas" keeps the add menu to Canvas only.
  const addItems = ownGrades ? allItems : allItems.slice(0, 1);

  // A course link to a deleted course, or none at all, lands on the last one viewed, else the first.
  const courseFor = (id: string | null) =>
    state.courses.find((c) => c.id === id) ??
    state.courses.find((c) => c.id === lastCourseId) ??
    state.courses[0];

  const props: ScreenProps = {
    courses: state.courses,
    requirements: derived.requirements,
    upcoming: derived.upcoming,
    plan: derived.plan,
    summary: derived.summary,
    budget: state.weeklyStudyBudget,
    setBudget: store.setBudget,
    addItems,
    openModal: setModal,
    navigate,
  };

  let screen: React.ReactNode;
  if (!hydrated) screen = <Skeleton />;
  // Focus works without classes, so an invite from a friend always lands somewhere.
  else if (state.courses.length === 0 && route.screen !== "focus")
    screen = <EmptyState items={addItems} quick={ownGrades ? <QuickStartClass onAdded={(courseId) => navigate({ screen: "course", courseId })} /> : null} />;
  else if (route.screen === "course") {
    const course = courseFor(route.courseId)!;
    screen = (
      <CourseScreen
        {...props}
        course={course}
        onSeen={setLastCourseId}
      />
    );
  } else if (route.screen === "calendar") screen = <CalendarScreen {...props} />;
  else if (route.screen === "focus") screen = <FocusScreen {...props} />;
  else screen = <HomeScreen {...props} />;

  return (
    <div className="relative min-h-app overflow-x-clip pb-28 lg:pb-16 lg:pl-24">
      <div className="mx-auto w-full max-w-6xl px-4 sm:px-6 lg:px-10">
        <header className="relative z-20 flex items-center justify-between gap-2 py-4 sm:gap-4">
          <button
            type="button"
            onClick={openWelcome}
            className="press flex min-w-0 items-center gap-2 rounded-lg sm:gap-2.5"
            aria-label="GradePace, back to the welcome page"
          >
            <LogoMark className="size-9" />
            <Wordmark className="text-[19px]" />
          </button>
          <div className="flex items-center gap-0.5">
            {hydrated && state.courses.length > 0 && (
              <CanvasAutoSync
                onReconnect={() => setModal({ kind: "canvas" })}
                onAlerts={() => setModal({ kind: "alerts" })}
              />
            )}
            <ThemeToggle />
            <AccountMenu onBackup={() => setModal({ kind: "backup" })} onSettings={() => setModal({ kind: "settings" })} />
          </div>
        </header>

        {hydrated && <MoveLocalCourses />}
        {hydrated && <AppPreferences />}
        <SkyClock />
        {/* Starts over when a display setting changes, like hiding grades. */}
        {hydrated && <HomeWidgetSync key={gradingKey} courses={state.courses} requirements={derived.requirements} now={now} />}
        {hydrated && <OfflineBadge />}
        {hydrated && route.screen !== "focus" && settingsOf(state).focusNudge !== false && <ScheduledFocusNudge onFocus={() => navigate({ screen: "focus" })} />}
        <main key={`${route.screen === "course" ? "course" : route.screen}|${displayKey(settingsOf(state))}`} className="screen">
          {hydrated && route.screen === "home" && <DemoBanner />}
          {screen}
        </main>
      </div>

      {hydrated && (state.courses.length > 0 || route.screen === "focus") && (
        <NavBar route={route} navigate={navigate} lastCourseId={lastCourseId} />
      )}
      {hydrated && <TimerDock onOpenCourse={(courseId) => navigate({ screen: "course", courseId })} />}

      {modal.kind === "import" && <ImportSyllabusModal onClose={close} />}
      {modal.kind === "canvas" && <CanvasImportModal onClose={close} />}
      {modal.kind === "paste" && <PasteGradesModal onClose={close} />}
      {modal.kind === "backup" && <BackupModal onClose={close} />}
      {modal.kind === "alerts" && <NotificationsModal onClose={close} />}
      {modal.kind === "scan" && <ScanGradesModal onClose={close} />}
      {modal.kind === "finals" && <FinalCalcModal courseId={modal.courseId} onClose={close} />}
      {modal.kind === "gpa" && <GpaModal onClose={close} />}
      {modal.kind === "schedule" && modal.courseId && <ClassInfoModal courseId={modal.courseId} onClose={close} />}
      {modal.kind === "share" && <ShareClassModal courseId={modal.courseId} onClose={close} />}
      {modal.kind === "join" && <JoinClassModal onClose={close} onJoined={(courseId) => navigate({ screen: "course", courseId })} />}
      {modal.kind === "settings" && <SettingsModal onClose={close} onAlerts={() => setModal({ kind: "alerts" })} onBackup={() => setModal({ kind: "backup" })} />}
      {modal.kind === "course" && <CourseFormModal course={modal.course} onClose={close} />}
      {modal.kind === "assignment" && modalCourse && (
        <AssignmentFormModal course={modalCourse} assignment={modal.assignment} grading={modal.grading} onClose={close} />
      )}
    </div>
  );
}

function EmptyState({ items, quick }: { items: MenuItem[]; quick: ReactNode }) {
  const [head, setHead] = useState<HTMLElement | null>(null);
  const size = useSize(head);
  return (
    <section>
      <SkyBand own="noon" sunAt={0.76} horizon={size.h ? size.h + 74 : 0} column={head} />
      <div ref={setHead} className="rise relative z-10 pt-3 sm:pt-8">
        <h2 className="poster text-[min(21vw,100px)] leading-[0.88] sm:text-[132px]">Add your <br />first class</h2>
        <p className="mt-3 max-w-[30ch] text-[18px] font-semibold leading-tight tracking-[-0.01em] sm:max-w-md sm:text-[21px]">
          You&apos;ll see the average you need on what&apos;s left, and where your hours should go.
        </p>
      </div>
      <div className="relative z-10 pt-[166px]">
      {quick}
      {quick && <p className="mt-7 text-[13px] font-medium text-ink-soft">Or bring it in from somewhere</p>}
      <div className={cx("grid max-w-2xl gap-2 sm:grid-cols-2", quick ? "mt-2" : "mt-7")}>
        {items.map((item) => (
          <button
            key={item.label}
            type="button"
            onClick={item.onSelect}
            className="press surface flex items-start gap-3 p-4 text-left hover:border-accent/40"
          >
            <span className="mt-0.5 text-accent-ink">{item.icon}</span>
            <span>
              <span className="block text-sm font-medium">{item.label}</span>
              <span className="block text-[13px] text-ink-soft">{item.hint}</span>
            </span>
          </button>
        ))}
      </div>
      </div>
    </section>
  );
}

function Skeleton() {
  return (
    <div className="space-y-6">
      {/* Pure CSS: appears after 8s even if the page's JavaScript never starts. */}
      <div className="stuck-hint rounded-2xl border border-warn/30 bg-warn-soft px-5 py-4 text-sm text-warn">
        <p className="font-medium">Still loading? The page didn&apos;t start properly.</p>
        {process.env.NODE_ENV === "production" ? (
          <p className="mt-2">
            Refresh the page. If it keeps happening, check that your browser isn&apos;t blocking
            scripts for this site, or try another browser.
          </p>
        ) : (
          <ol className="mt-2 list-decimal space-y-1 pl-5">
            <li>
              Make sure the address bar says exactly <code className="font-mono">localhost</code>{" "}
              (for example <code className="font-mono">http://localhost:3000</code>), not a number
              like 127.0.0.1 or 192.168…
            </li>
            <li>
              Stop the app with Ctrl+C, delete the <code className="font-mono">.next</code> folder,
              run <code className="font-mono">npm run dev</code> again and hard-refresh.
            </li>
            <li>
              Still stuck? Run <code className="font-mono">npm run local</code> instead, then open{" "}
              <code className="font-mono">http://localhost:3000</code>.
            </li>
          </ol>
        )}
        <p className="mt-2">Your classes are safe. They show up as soon as the page starts.</p>
      </div>
    <div className="animate-pulse pt-6 sm:pt-10" aria-busy="true" aria-label="Loading">
      <div className="h-8 w-3/4 max-w-xl rounded-lg bg-line-soft" />
      <div className="mt-3 h-8 w-1/2 max-w-sm rounded-lg bg-line-soft" />
      <div className="mt-8 h-10 w-full max-w-sm rounded-lg bg-line-soft" />
      <div className="mt-10 space-y-3">
        <div className="h-24 rounded-2xl bg-line-soft" />
        <div className="h-24 rounded-2xl bg-line-soft" />
        <div className="h-24 rounded-2xl bg-line-soft" />
      </div>
    </div>
    </div>
  );
}
