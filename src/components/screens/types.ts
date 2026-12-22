import type {
  StudyPlan, TargetRequirements, UpcomingWeight, calculateOverallSummary,
} from "@/lib/gradeEngine";
import type { Navigate } from "@/lib/useRoute";
import type { Assignment, Course } from "@/lib/types";
import type { MenuItem } from "../ui";

export type ModalState =
  | { kind: "none" }
  | { kind: "import" }
  | { kind: "canvas" }
  | { kind: "paste" }
  | { kind: "backup" }
  | { kind: "alerts" }
  | { kind: "scan" }
  | { kind: "settings" }
  | { kind: "finals"; courseId?: string }
  | { kind: "gpa" }
  | { kind: "share"; courseId: string }
  | { kind: "join" }
  | { kind: "schedule"; courseId?: string }
  | { kind: "course"; course: Course | null }
  | { kind: "assignment"; courseId: string; assignment: Assignment | null; /** Opened to enter a score. */ grading?: boolean };

/** Everything a screen needs, computed once by the shell. */
export interface ScreenProps {
  courses: Course[];
  requirements: Map<string, TargetRequirements>;
  upcoming: Map<string, UpcomingWeight[]>;
  plan: StudyPlan;
  summary: ReturnType<typeof calculateOverallSummary>;
  budget: number;
  setBudget: (hours: number) => void;
  addItems: MenuItem[];
  openModal: (m: ModalState) => void;
  navigate: Navigate;
}
