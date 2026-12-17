import { test } from "node:test";
import assert from "node:assert/strict";
import { parseRoute, routeToHash, type Route } from "./route.ts";

test("parseRoute falls back to home", () => {
  for (const h of ["", "#", "#/", "#/nope", "#/week/extra/bits?x"]) {
    assert.deepEqual(parseRoute(h).screen, h.startsWith("#/week") ? "week" : "home", h);
  }
});

test("parseRoute reads course and week", () => {
  assert.deepEqual(parseRoute("#/course/abc"), { screen: "course", courseId: "abc" });
  assert.deepEqual(parseRoute("#/course"), { screen: "course", courseId: null });
  assert.deepEqual(parseRoute("#/course/a%20b"), { screen: "course", courseId: "a b" });
  assert.deepEqual(parseRoute("#/week"), { screen: "week" });
});

test("routeToHash round-trips", () => {
  const routes: Route[] = [
    { screen: "home" },
    { screen: "week" },
    { screen: "calendar" },
    { screen: "course", courseId: null },
    { screen: "course", courseId: "x y" },
  ];
  for (const r of routes) assert.deepEqual(parseRoute(routeToHash(r)), r);
});
