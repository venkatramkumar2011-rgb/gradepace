/**
 * Canvas LMS integration helpers. Pure functions plus a fetch wrapper that
 * takes `fetch` as an argument, so everything here is unit-testable without
 * a network.
 *
 * Auth is a personal access token the student generates in Canvas
 * (Account → Settings → New Access Token). It is sent per request. The only
 * place it is kept on a server is the optional phone-notification store,
 * encrypted (see src/lib/push).
 */
import { prefs } from "./prefs.ts";
import type { CanvasCourseData, CanvasCourseSummary, Course, SubmitKind } from "./types.ts";

export class CanvasError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

/**
 * Turn what the user typed ("school.instructure.com", a full dashboard URL…)
 * into a safe origin. Only public https hosts are allowed, because the server
 * makes the request on the user's behalf.
 */
export function normalizeCanvasBaseUrl(input: string): string {
  const raw = input.trim();
  if (!raw) throw new CanvasError("Enter your school's Canvas address.", 400);
  let url: URL;
  try {
    url = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(raw) ? raw : `https://${raw}`);
  } catch {
    throw new CanvasError("That doesn't look like a web address.", 400);
  }
  const host = url.hostname.toLowerCase();
  const isIp = /^\d{1,3}(\.\d{1,3}){3}$/.test(host) || host.includes(":") || host.startsWith("[");
  if (
    url.protocol !== "https:" || url.username || url.password || (url.port && url.port !== "443") ||
    isIp || !host.includes(".") || host === "localhost" ||
    /\.(local|localhost|internal|lan|home|test|invalid)$/.test(host)
  ) {
    throw new CanvasError(
      "Use your school's public Canvas address, like school.instructure.com.",
      400,
    );
  }
  return `https://${host}`;
}

function nextLink(header: string | null): string | null {
  if (!header) return null;
  for (const part of header.split(",")) {
    const m = /<([^>]+)>\s*;\s*rel="next"/.exec(part);
    if (m) return m[1];
  }
  return null;
}

/** GET a Canvas collection, following `Link: rel="next"` pagination. */
export async function canvasGetAll<T>(
  baseUrl: string,
  path: string,
  token: string,
  fetchImpl: typeof fetch = fetch,
  maxPages = 20,
): Promise<T[]> {
  const out: T[] = [];
  let url: string | null = `${baseUrl}${path}`;
  for (let page = 0; url && page < maxPages; page++) {
    // Never send the token anywhere but the host the user named.
    if (new URL(url).origin !== baseUrl) break;
    let res: Response;
    try {
      res = await fetchImpl(url, {
        headers: { Authorization: `Bearer ${token}`, Accept: "application/json" },
        redirect: "error",
        cache: "no-store",
      });
    } catch {
      throw new CanvasError(
        "Couldn't reach Canvas at that address. Check the URL and your connection.",
        502,
      );
    }
    if (res.status === 401) {
      throw new CanvasError("Canvas rejected that access token. Check it or create a new one.", 401);
    }
    if (res.status === 403) {
      throw new CanvasError("Canvas denied access to that data with this token.", 403);
    }
    if (res.status === 404) {
      throw new CanvasError("Canvas couldn't find that. Is the address right?", 404);
    }
    if (!res.ok) throw new CanvasError(`Canvas returned an error (${res.status}).`, 502);
    let body: unknown;
    try {
      body = await res.json();
    } catch {
      throw new CanvasError("That address didn't respond like a Canvas site.", 502);
    }
    if (Array.isArray(body)) out.push(...(body as T[]));
    else out.push(body as T);
    url = nextLink(res.headers.get("link"));
  }
  return out;
}

/* ---- Raw Canvas API shapes (only the fields used) ---- */

export interface RawCanvasCourse {
  id: number | string;
  name?: string;
  course_code?: string;
  apply_assignment_group_weights?: boolean;
  term?: { name?: string } | null;
  access_restricted_by_date?: boolean;
}

export interface RawCanvasAssignment {
  id: number | string;
  name?: string;
  due_at?: string | null;
  points_possible?: number | null;
  published?: boolean;
  omit_from_final_grade?: boolean;
  grading_type?: string;
  submission_types?: string[] | null;
  submission?: {
    score?: number | null;
    workflow_state?: string;
    excused?: boolean | null;
    missing?: boolean | null;
    submitted_at?: string | null;
  } | null;
}

export interface RawCanvasGroup {
  id: number | string;
  name?: string;
  group_weight?: number | null;
  rules?: { drop_lowest?: number | null } | null;
  assignments?: RawCanvasAssignment[];
}

export function mapCanvasCourses(raw: RawCanvasCourse[]): CanvasCourseSummary[] {
  return raw
    .filter((c) => c && c.name && !c.access_restricted_by_date)
    .map((c) => ({
      id: String(c.id),
      name: c.name as string,
      code: c.course_code && c.course_code !== c.name ? c.course_code : null,
      term: c.term?.name && !/default term/i.test(c.term.name) ? c.term.name : null,
    }));
}

/**
 * Convert a Canvas course and its assignment groups into GradePace's model.
 *
 * - Weighted courses use each group's `group_weight`.
 * - Total-points courses get weights from each group's share of all points,
 *   which reproduces Canvas's points-based grade.
 * - Unpublished, excused, zero-point and "omit from final grade" assignments
 *   are skipped because they do not affect the grade.
 */
/** How an assignment is handed in, from Canvas's submission types. */
export function submitKind(types: string[] | null | undefined): SubmitKind | undefined {
  if (!types?.length) return undefined;
  const online = ["online_upload", "online_text_entry", "online_url", "media_recording", "online_quiz", "student_annotation", "discussion_topic"];
  if (types.some((t) => online.includes(t))) return "online";
  if (types.includes("external_tool")) return "external";
  if (types.includes("on_paper")) return "paper";
  return "none";
}

export function mapCanvasCourse(course: RawCanvasCourse, groups: RawCanvasGroup[]): CanvasCourseData {
  let skipped = 0;
  const mapped = groups.map((g) => {
    const assignments = (g.assignments ?? []).flatMap((a) => {
      const points = Number(a.points_possible);
      const counts =
        a.published !== false && !a.omit_from_final_grade && a.grading_type !== "not_graded" &&
        !a.submission?.excused && Number.isFinite(points) && points > 0;
      if (!counts) {
        skipped += 1;
        return [];
      }
      const score = a.submission?.score;
      const graded =
        typeof score === "number" && Number.isFinite(score) &&
        a.submission?.workflow_state === "graded";
      const submit = submitKind(a.submission_types);
      const state = a.submission?.workflow_state;
      const canvasMissing = a.submission?.missing === true;
      return [{
        externalId: String(a.id),
        categoryExternalId: String(g.id),
        title: (a.name ?? "Untitled assignment").trim(),
        dueAt: a.due_at ?? null,
        pointsPossible: points,
        pointsEarned: graded ? (score as number) : null,
        ...(submit ? { submit } : {}),
        ...(!graded && (state === "submitted" || state === "pending_review" || Boolean(a.submission?.submitted_at)) ? { submitted: true } : {}),
        ...(canvasMissing ? { canvasMissing: true } : {}),
        // A grade on work Canvas calls missing is its missing-work policy, not a teacher's grade.
        ...(graded && canvasMissing ? { autoGrade: true } : {}),
      }];
    });
    return {
      externalId: String(g.id),
      name: (g.name ?? "Assignments").trim(),
      rawWeight: Math.max(0, Number(g.group_weight) || 0),
      dropLowest: Math.max(0, Math.floor(Number(g.rules?.drop_lowest) || 0)),
      points: assignments.reduce((s, a) => s + a.pointsPossible, 0),
      assignments,
    };
  });

  const weighted =
    Boolean(course.apply_assignment_group_weights) && mapped.some((g) => g.rawWeight > 0);
  const totalPoints = mapped.reduce((s, g) => s + g.points, 0);
  const kept = mapped.filter((g) => (weighted ? g.rawWeight > 0 : g.points > 0));
  // An empty group in a points-based course carries no weight and is dropped;
  // its assignments (none) go with it.
  skipped += mapped.filter((g) => !kept.includes(g)).reduce((s, g) => s + g.assignments.length, 0);

  return {
    id: String(course.id),
    name: course.name ?? "Canvas course",
    weighted,
    categories: kept.map((g) => ({
      externalId: g.externalId,
      name: g.name,
      weight: weighted
        ? g.rawWeight
        : Math.round((g.points / totalPoints) * 10000) / 100,
      dropLowest: g.dropLowest,
    })),
    assignments: kept.flatMap((g) => g.assignments),
    skipped,
  };
}

/** ISO timestamp → the local calendar date it falls on, as YYYY-MM-DD. */
export function isoToLocalDate(iso: string | null): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

const catId = (courseId: string, groupId: string) => `canvas-${courseId}-g-${groupId}`;

/**
 * Build a new course from Canvas data, or merge a re-sync into an existing one.
 *
 * On re-sync the user's name, target and difficulty are kept, assignments they
 * added by hand are kept, and a grade they logged locally survives until
 * Canvas posts its own.
 */
export function mergeCanvasCourse(
  existing: Course | null,
  data: CanvasCourseData,
  baseUrl: string,
  now: Date,
  newId: () => string,
): Course {
  const categories = data.categories.map((c) => ({
    id: catId(data.id, c.externalId),
    name: c.name,
    weight: c.weight,
    dropLowest: c.dropLowest,
  }));
  const categoryIds = new Set(categories.map((c) => c.id));
  const previous = new Map(
    (existing?.assignments ?? []).filter((a) => a.externalId).map((a) => [a.externalId, a]),
  );

  const fromCanvas = data.assignments.map((a) => {
    const old = previous.get(a.externalId);
    // Checked off or graded here first: stays that way until Canvas posts a grade.
    const keepLocal = a.pointsEarned === null && old?.status === "completed";
    return {
      id: old?.id ?? newId(),
      externalId: a.externalId,
      categoryId: catId(data.id, a.categoryExternalId),
      title: a.title,
      dueDate: isoToLocalDate(a.dueAt),
      pointsPossible: a.pointsPossible,
      pointsEarned: keepLocal ? old.pointsEarned : a.pointsEarned,
      status:
        a.pointsEarned !== null || keepLocal ? ("completed" as const) : ("upcoming" as const),
      ...(old?.steps ? { steps: old.steps } : {}),
      ...(a.submit ? { submit: a.submit } : {}),
      ...(a.submitted ? { submitted: true } : {}),
      ...(a.canvasMissing ? { canvasMissing: true } : {}),
      ...(a.autoGrade ? { autoGrade: true } : {}),
      // Your "is it really missing?" answer stays until Canvas posts a real grade.
      ...(old?.missing && !(a.pointsEarned !== null && !a.autoGrade) ? { missing: old.missing } : {}),
    };
  });
  const manual = (existing?.assignments ?? []).filter(
    (a) => !a.externalId && categoryIds.has(a.categoryId),
  );

  return {
    id: existing?.id ?? newId(),
    name: existing?.name ?? data.name,
    targetGrade: existing?.targetGrade ?? prefs().defaultTarget ?? 90,
    difficulty: existing?.difficulty ?? 3,
    createdAt: existing?.createdAt ?? now.toISOString(),
    categories,
    assignments: [...fromCanvas, ...manual],
    source: { kind: "canvas", baseUrl, courseId: data.id, syncedAt: now.toISOString() },
  };
}

export interface CanvasSyncChanges {
  /** Titles of assignments Canvas has that the course didn't have before. */
  newAssignments: string[];
  /** Titles of assignments that just got a grade from Canvas. */
  newGrades: string[];
}

/** What a sync changed, for the "Canvas update" note. Compares by Canvas id. */
export function summarizeCanvasChanges(before: Course | null, after: Course): CanvasSyncChanges {
  if (!before) return { newAssignments: [], newGrades: [] };
  const old = new Map(before.assignments.filter((a) => a.externalId).map((a) => [a.externalId!, a]));
  const newAssignments: string[] = [];
  const newGrades: string[] = [];
  for (const a of after.assignments) {
    if (!a.externalId) continue;
    const prev = old.get(a.externalId);
    if (!prev) newAssignments.push(a.title);
    else if (prev.pointsEarned === null && a.pointsEarned !== null) newGrades.push(a.title);
    else if (prev.pointsEarned !== null && a.pointsEarned !== null && prev.pointsEarned !== a.pointsEarned) {
      newGrades.push(a.title);
    }
  }
  return { newAssignments, newGrades };
}

/** One course's details, assignment groups and the student's grades. */
export async function fetchCanvasCourse(
  baseUrl: string,
  token: string,
  courseId: string,
  fetchImpl: typeof fetch = fetch,
): Promise<CanvasCourseData> {
  if (!/^\d{1,20}$/.test(courseId)) throw new CanvasError("Unknown course.", 400);
  const [[course], groups] = await Promise.all([
    canvasGetAll<RawCanvasCourse>(baseUrl, `/api/v1/courses/${courseId}`, token, fetchImpl),
    canvasGetAll<RawCanvasGroup>(
      baseUrl,
      `/api/v1/courses/${courseId}/assignment_groups?include[]=assignments&include[]=submission&per_page=100`,
      token,
      fetchImpl,
    ),
  ]);
  return mapCanvasCourse(course, groups);
}
