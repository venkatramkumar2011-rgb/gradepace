// Paints the pictures in public/launch (see src/lib/launch.ts): the welcome page's sky with
// everything else hidden, photographed at every iPhone and iPad size.
//   npm run dev, then: node scripts/launch-art.mjs [http://localhost:3000]
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { SCREENS, launchFile } from "../src/lib/launch.ts";

const base = process.argv[2] ?? "http://localhost:3000";
const out = path.join(import.meta.dirname, "../public/launch");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const profile = fs.mkdtempSync(path.join(os.tmpdir(), "launch-art-"));
const chrome = spawn(
  process.env.CHROME ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  ["--headless=new", "--remote-debugging-port=9377", `--user-data-dir=${profile}`, "--no-first-run", "--hide-scrollbars", "--use-angle=metal", "about:blank"],
  { stdio: "ignore" },
);
const devtools = "http://localhost:9377/json";
for (let i = 0; i < 80 && !(await fetch(devtools).then((r) => r.ok, () => false)); i++) await sleep(100);

/** One browser tab, ready for commands. */
async function openTab() {
  const { webSocketDebuggerUrl } = await fetch(`${devtools}/new?about:blank`, { method: "PUT" }).then((r) => r.json());
  const socket = new WebSocket(webSocketDebuggerUrl);
  await new Promise((r) => (socket.onopen = r));
  let last = 0;
  const waiting = new Map();
  socket.onmessage = (m) => {
    const d = JSON.parse(m.data);
    waiting.get(d.id)?.(d.result);
  };
  return (method, params = {}) => new Promise((r) => {
    waiting.set(++last, r);
    socket.send(JSON.stringify({ id: last, method, params }));
  });
}

async function paint(send, sky, s) {
  await send("Emulation.setDeviceMetricsOverride", { width: s.w, height: s.h, deviceScaleFactor: s.dpr, mobile: true });
  // Screens without a home button keep a strip free at the bottom, which lifts the horizon.
  await send("Emulation.setSafeAreaInsetsOverride", { insets: { bottom: s.bottom ?? (s.h / s.w > 2 ? 34 : 0), right: s.right ?? 0 } });
  await send("Page.navigate", { url: base });
  await sleep(1500);
  await send("Runtime.evaluate", { expression: `document.head.insertAdjacentHTML("beforeend", "<style>section header, section > div:not([aria-hidden]), nextjs-portal { visibility: hidden !important }</style>")` });
  await sleep(2600); // the sun has finished rising
  const { data } = await send("Page.captureScreenshot", { format: "jpeg", quality: 72 });
  fs.writeFileSync(path.join(out, launchFile(s, sky)), Buffer.from(data, "base64"));
}

fs.mkdirSync(out, { recursive: true });
for (const sky of ["day", "night"]) {
  const tabs = await Promise.all([1, 2, 3].map(openTab));
  for (const send of tabs) {
    await send("Page.enable");
    await send("Emulation.setFocusEmulationEnabled", { enabled: true });
  }
  await tabs[0]("Page.navigate", { url: `${base}/robots.txt` });
  await sleep(500);
  await tabs[0]("Runtime.evaluate", { expression: `localStorage.clear(); localStorage.setItem("gradepace-theme", "${sky}")` });
  const left = [...SCREENS];
  await Promise.all(tabs.map(async (send) => {
    for (let s = left.shift(); s; s = left.shift()) await paint(send, sky, s);
    await send("Page.close");
  }));
}
chrome.kill();
await sleep(500);
fs.rmSync(profile, { recursive: true, force: true, maxRetries: 3 });
console.log(`Painted ${SCREENS.length * 2} pictures in public/launch`);
process.exit(0); // the tabs' sockets would keep it running
