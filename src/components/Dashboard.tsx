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
import { AccountMenu } from "./AccountMenu";
import { SkyClock } from "./SkyTheme";
import { MoveLocalCourses } from "./MoveLocalCourses";
import { PageScenery } from "./scene/PageScenery";
import { SkyBand } from "./scene/SkyBand";
import { useSize } from "./scene/useLive";
import { Warmup } from "./scene/Warmup";
import { AssignmentFormModal } from "./AssignmentFormModal";
import { BackupModal } from "./BackupModal";
import { AppPreferences } from "./AppPreferences";
import { HomeWidgetSync } from "./HomeWidgetSync";
import { LaunchSky } from "./LaunchSky";
import { OfflineBadge } from "./OfflineBadge";
import { ScheduledFocusNudge } from "./ScheduledFocus";
import { QuickStartClass } from "./Onboarding";
import { CanvasImportModal } from "./CanvasImportModal";
import { ConfirmHost } from "./Confirm";
import { CourseFormModal } from "./CourseFormModal";
import { ImportSyllabusModal } from "./ImportSyllabusModal";
import { NotificationsModal } from "./NotificationsModal";
import { PasteGradesModal } from "./PasteGradesModal";
import { ScanGradesModal } from "./ScanGradesModal";
import { SettingsModal } from "./SettingsModal";
import { NavBar } from "./NavBar";
import { TimerDock } from "./StudyTimer";
import { UndoHost } from "./UndoNote";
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
  if (!hydrated) screen = null;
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
    <div className="relative isolate min-h-app overflow-x-clip pb-[calc(9.5rem+env(safe-area-inset-bottom))] rail:pb-40 rail:pl-[calc(max(16px,env(safe-area-inset-left))+80px)]">
      {!hydrated && <LaunchSky />}
      {hydrated && <PageScenery key={`${route.screen}|${state.courses.length === 0}`} />}
      <div className="mx-auto w-full max-w-6xl px-page rail:pl-8 lg:pl-10">
        <header className="relative z-40 flex h-(--header) items-center justify-between gap-4">
          <p className="whitespace-nowrap text-[17px] font-semibold tracking-[-0.01em] text-ink">
            {hydrated && now.toLocaleDateString(undefined, { weekday: "long", month: "short", day: "numeric" })}
          </p>
          {hydrated && <OfflineBadge />}
          <AccountMenu onBackup={() => setModal({ kind: "backup" })} onSettings={() => setModal({ kind: "settings" })}
            onCanvas={() => setModal({ kind: "canvas" })} onAlerts={() => setModal({ kind: "alerts" })} />
        </header>

        {hydrated && <MoveLocalCourses />}
        {hydrated && <AppPreferences />}
        <SkyClock />
        {/* Starts over when a display setting changes, like hiding grades. */}
        {hydrated && <HomeWidgetSync key={gradingKey} courses={state.courses} requirements={derived.requirements} now={now} />}
        {hydrated && state.courses.length > 0 && <Warmup courses={state.courses} requirements={derived.requirements} />}
        {hydrated && route.screen !== "focus" && settingsOf(state).focusNudge !== false && <ScheduledFocusNudge onFocus={() => navigate({ screen: "focus" })} />}
        <main key={`${route.screen === "course" ? "course" : route.screen}|${displayKey(settingsOf(state))}`} className="screen">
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
      <ConfirmHost />
      <UndoHost />
    </div>
  );
}

function EmptyState({ items, quick }: { items: MenuItem[]; quick: ReactNode }) {
  const [head, setHead] = useState<HTMLElement | null>(null);
  const size = useSize(head);
  return (
    <section>
      <SkyBand own="noon" sunAt={0.76} horizon={size.h ? size.h + 74 : 0} column={head} />
      <div ref={setHead} className="@container rise relative z-10 pt-3 sm:pt-8 short:pt-2">
        <h2 className="poster text-[min(23cqi,100px)] leading-[0.88] sm:text-[132px] short:text-[72px]">Add your <br />first class</h2>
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
