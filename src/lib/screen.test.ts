import assert from "node:assert/strict";
import { test } from "node:test";
import { SCREEN_INIT_SCRIPT } from "./screen.ts";

/** Runs the script on a pretend page and says what height it set. */
function height({ standalone = false, installed = false, innerHeight = 874 }) {
  let set: string | undefined;
  const style = { setProperty: (name: string, value: string) => name === "--app-height" && (set = value) };
  new Function("navigator", "matchMedia", "document", "innerHeight", SCREEN_INIT_SCRIPT)(
    { standalone },
    () => ({ matches: installed }),
    { documentElement: { style } },
    innerHeight,
  );
  return set;
}

test("a browser tab keeps the CSS units", () => {
  assert.equal(height({}), undefined);
});

test("opened from its icon, the page is as tall as its window", () => {
  assert.equal(height({ standalone: true, innerHeight: 812 }), "812px");
  assert.equal(height({ installed: true }), "874px");
});

test("a window with no size yet is left alone", () => {
  assert.equal(height({ standalone: true, innerHeight: 0 }), undefined);
});
