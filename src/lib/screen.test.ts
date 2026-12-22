import assert from "node:assert/strict";
import { test } from "node:test";
import { SCREEN_INIT_SCRIPT } from "./screen.ts";

/** Runs the script on a pretend page and says what it set. */
function sizes({ standalone = false, installed = false, innerWidth = 402, innerHeight = 874, screen = { width: 402, height: 874 } }) {
  const set: Record<string, string> = {};
  const style = { setProperty: (name: string, value: string) => { set[name] = value; } };
  new Function("navigator", "matchMedia", "document", "innerWidth", "innerHeight", "screen", SCREEN_INIT_SCRIPT)(
    { standalone },
    () => ({ matches: installed }),
    { documentElement: { style } },
    innerWidth,
    innerHeight,
    screen,
  );
  return set;
}

test("a browser tab keeps the CSS units", () => {
  assert.deepEqual(sizes({}), {});
});

test("opened from its icon, the page is as tall as its window", () => {
  assert.equal(sizes({ standalone: true, innerHeight: 812 })["--app-height"], "812px");
  assert.deepEqual(sizes({ installed: true }), { "--app-height": "874px" });
});

test("on iPhone, the loading screen is as tall as the phone, however short the window starts", () => {
  const { "--launch-height": tall, "--launch-home": home } = sizes({ standalone: true, innerHeight: 812 });
  assert.deepEqual([tall, home], ["874px", "34px"]);
  const button = sizes({ standalone: true, innerWidth: 375, innerHeight: 647, screen: { width: 375, height: 667 } });
  assert.deepEqual([button["--launch-height"], button["--launch-home"]], ["667px", "0px"]);
  assert.equal(sizes({ standalone: true, innerWidth: 874, innerHeight: 402 })["--launch-height"], undefined, "on its side");
});

test("a window with no size yet is left alone", () => {
  assert.deepEqual(sizes({ standalone: true, innerHeight: 0 }), {});
});
