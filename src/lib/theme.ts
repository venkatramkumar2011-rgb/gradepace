/** What the sky is doing. Three of them are light; night is dark. */
export type SkyTime = "sunrise" | "day" | "sunset" | "night";
/** Follow the real day, or stay at one time of it for good. */
export type ThemePreference = "auto" | SkyTime;

/** The sky at a moment: `t` of the way from one look to the next, with the sun `sun` of the way across. */
export interface SkyNow {
  time: SkyTime;
  from: SkyTime;
  to: SkyTime;
  t: number;
  /** 0 at sunrise, 0.5 at midday, 1 at sunset. */
  sun: number;
}

export const THEME_STORAGE_KEY = "gradepace-theme";

/** Browser-bar / status-bar colour for each sky (matches --paper). */
export const THEME_COLORS: Record<SkyTime, string> = { sunrise: "#fbe6e0", day: "#f8edd5", sunset: "#fcdcc6", night: "#111741" };

/** Minutes around sunrise and sunset when the sky changes: night's edge, full color, back to day. */
const EDGE = { up: 25, glow: 40, day: 130, down: 30 };
/** Sunrise turns into day (and day into sunset) halfway through its slow change. */
const TURN = (EDGE.glow + EDGE.day) / 2;

/**
 * Roughly when the sun rises and sets, in minutes after midnight on the device's
 * clock. No location is asked for: it's the day length around 40° north (or
 * south), which is within half an hour or so for most of the US and Europe.
 * Written as plain old JavaScript on purpose: THEME_INIT_SCRIPT runs a copy of it.
 */
export function sunTimes(now: Date): { rise: number; set: number } {
  const y = now.getFullYear();
  // Clocks move forward for summer, so the smaller offset is summer; that also tells north from south.
  const jan = new Date(y, 0, 1).getTimezoneOffset();
  const jul = new Date(y, 6, 1).getTimezoneOffset();
  const day = (Date.UTC(y, now.getMonth(), now.getDate()) - Date.UTC(y, 0, 1)) / 864e5;
  const south = jan < jul ? -1 : 1;
  const half = 360 + south * 82 * Math.sin((2 * Math.PI * (day - 80)) / 365);
  const noon = 735 + (now.getTimezoneOffset() < Math.max(jan, jul) ? 60 : 0);
  return { rise: Math.round(noon - half), set: Math.round(noon + half) };
}

const minutes = (now: Date) => now.getHours() * 60 + now.getMinutes();

/** Sunrise, day, sunset or night for a moment. */
export function skyTime(now: Date): SkyTime {
  const { rise, set } = sunTimes(now);
  const m = minutes(now);
  if (m < rise - EDGE.up || m >= set + EDGE.down) return "night";
  if (m < rise + TURN) return "sunrise";
  return m >= set - TURN ? "sunset" : "day";
}

/** Where a sky you've picked for good has its sun. */
const PINNED: Record<SkyTime, number> = { sunrise: 0.04, day: 0.42, sunset: 0.97, night: 0.5 };

/** The whole sky for a moment: which looks it's between, how far along, and where the sun is. */
export function skyNow(pref: ThemePreference, now: Date): SkyNow {
  if (pref !== "auto") return { time: pref, from: pref, to: pref, t: 0, sun: PINNED[pref] };
  const { rise, set } = sunTimes(now);
  const m = minutes(now);
  const time = skyTime(now);
  if (time === "night") return { time, from: "night", to: "night", t: 0, sun: PINNED.night };
  const sun = Math.min(1, Math.max(0, (m - rise) / (set - rise)));
  const ease = (x: number) => {
    const k = Math.min(1, Math.max(0, x));
    return k * k * (3 - 2 * k);
  };
  const span = EDGE.day - EDGE.glow;
  return m < (rise + set) / 2
    ? { time, from: "sunrise", to: "day", t: ease((m - rise - EDGE.glow) / span), sun }
    : { time, from: "day", to: "sunset", t: ease((m - set + EDGE.day) / span), sun };
}

/** Changes whenever the sky has moved on enough to be worth painting again: every few minutes. */
const step = (s: SkyNow) => `${s.from}-${s.to}-${Math.round(s.t * 16)}-${Math.round(s.sun * 32)}`;

/**
 * Runs inline in <head> before the page paints, so nobody sees a flash of the
 * wrong sky. Keep it tiny and dependency-free: the time math is sunTimes() and
 * skyTime() above, repeated in a form every browser can run.
 */
export const THEME_INIT_SCRIPT = `(function(){try{
var s=localStorage.getItem(${JSON.stringify(THEME_STORAGE_KEY)}),r=document.documentElement,c=${JSON.stringify(THEME_COLORS)};
s=s==="light"?"day":s==="dark"?"night":s;
if(!c[s]){
var n=new Date(),y=n.getFullYear(),a=new Date(y,0,1).getTimezoneOffset(),b=new Date(y,6,1).getTimezoneOffset();
var k=(Date.UTC(y,n.getMonth(),n.getDate())-Date.UTC(y,0,1))/864e5;
var h=360+(a<b?-1:1)*82*Math.sin(2*Math.PI*(k-80)/365),o=735+(n.getTimezoneOffset()<Math.max(a,b)?60:0);
var m=n.getHours()*60+n.getMinutes(),u=Math.round(o-h),v=Math.round(o+h);
s=m<u-${EDGE.up}||m>=v+${EDGE.down}?"night":m<u+${TURN}?"sunrise":m>=v-${TURN}?"sunset":"day";}
r.dataset.sky=s;r.dataset.theme=s==="night"?"dark":"light";
var t=document.querySelector('meta[name="theme-color"]');
if(t)t.setAttribute("content",c[s]);
}catch(e){}})();`;

/** The saved choice. Before skies there were light and dark: those are day and night now. */
export function parseThemePreference(v: string | null): ThemePreference {
  if (v === "light") return "day";
  if (v === "dark") return "night";
  return v === "sunrise" || v === "day" || v === "sunset" || v === "night" ? v : "auto";
}

export function readThemePreference(): ThemePreference {
  try {
    return parseThemePreference(localStorage.getItem(THEME_STORAGE_KEY));
  } catch {
    return "auto";
  }
}

/** The sky the page is showing right now. */
export function currentSky(now = new Date()): SkyNow {
  const s = skyNow(readThemePreference(), now);
  // The page's colors change with data-sky, so the pictures wait for it too.
  const shown = document.documentElement.dataset.sky as SkyTime | undefined;
  return !shown || shown === s.time ? s : skyNow(shown, now);
}

/** Puts a sky on the page: its colors, and a nudge for the pictures to paint again. */
export function showSky(s: SkyNow): void {
  const root = document.documentElement;
  root.dataset.sky = s.time;
  root.dataset.theme = s.time === "night" ? "dark" : "light";
  root.dataset.skyStep = step(s);
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", THEME_COLORS[s.time]);
}

/** Apply a preference to the page and remember it. */
export function applyThemePreference(pref: ThemePreference, now = new Date()): void {
  try {
    if (pref === "auto") localStorage.removeItem(THEME_STORAGE_KEY);
    else localStorage.setItem(THEME_STORAGE_KEY, pref);
  } catch {
    // Private mode etc.: still switch for this visit.
  }
  showSky(skyNow(pref, now));
}
