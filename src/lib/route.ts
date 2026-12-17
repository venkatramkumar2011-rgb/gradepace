/**
 * In-app screens, kept in the URL hash so the back button and links work
 * without remounting the store (see docs/superpowers/specs/2026-12-14-screens-and-welcome-design.md).
 */
export type Route =
  | { screen: "home" }
  | { screen: "course"; courseId: string | null }
  | { screen: "week" }
  | { screen: "calendar" }
  | { screen: "focus" };

export function parseRoute(hash: string): Route {
  const parts = hash.replace(/^#\/?/, "").split(/[?]/)[0].split("/").filter(Boolean);
  if (parts[0] === "week") return { screen: "week" };
  if (parts[0] === "calendar") return { screen: "calendar" };
  if (parts[0] === "focus") return { screen: "focus" };
  if (parts[0] === "course") {
    let id: string | null = null;
    try {
      id = parts[1] ? decodeURIComponent(parts[1]) : null;
    } catch {
      id = null;
    }
    return { screen: "course", courseId: id };
  }
  return { screen: "home" };
}

export function routeToHash(r: Route): string {
  if (r.screen === "week") return "#/week";
  if (r.screen === "calendar") return "#/calendar";
  if (r.screen === "focus") return "#/focus";
  if (r.screen === "course") return r.courseId ? `#/course/${encodeURIComponent(r.courseId)}` : "#/course";
  return "#/";
}
