/** Theme preference: always light, always dark, or following the time of day. */
export type ThemePreference = "light" | "dark" | "time";
/** What the sky is doing right now, for "time of day". */
export type SkyTime = "dawn" | "day" | "sunset" | "night";

export const THEME_STORAGE_KEY = "gradepace-theme";

/** Browser-bar / status-bar colour for each theme (matches --paper). */
export const THEME_COLORS = { light: "#f8edd5", dark: "#111741" } as const;

/** How long dawn and sunset last around sunrise and sunset, in minutes. */
const GLOW = 75;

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

/** Dawn, day, sunset or night for a moment. */
export function skyTime(now: Date): SkyTime {
  const { rise, set } = sunTimes(now);
  const m = now.getHours() * 60 + now.getMinutes();
  if (m < rise - 30 || m >= set + 30) return "night";
  if (m < rise + GLOW) return "dawn";
  return m >= set - GLOW ? "sunset" : "day";
}

/**
 * Runs inline in <head> before the page paints, so a dark-mode user never
 * sees a flash of the light theme. Keep it tiny and dependency-free: the time
 * math is sunTimes() above, repeated in a form every browser can run.
 */
export const THEME_INIT_SCRIPT = `(function(){try{
var p=localStorage.getItem(${JSON.stringify(THEME_STORAGE_KEY)}),r=document.documentElement,d=p==="dark";
if(p!=="light"&&p!=="dark"){
var n=new Date(),y=n.getFullYear(),a=new Date(y,0,1).getTimezoneOffset(),b=new Date(y,6,1).getTimezoneOffset();
var k=(Date.UTC(y,n.getMonth(),n.getDate())-Date.UTC(y,0,1))/864e5;
var h=360+(a<b?-1:1)*82*Math.sin(2*Math.PI*(k-80)/365),c=735+(n.getTimezoneOffset()<Math.max(a,b)?60:0);
var m=n.getHours()*60+n.getMinutes(),u=Math.round(c-h),v=Math.round(c+h);
var s=m<u-30||m>=v+30?"night":m<u+${GLOW}?"dawn":m>=v-${GLOW}?"sunset":"day";
r.dataset.sky=s;d=s==="night";}
r.dataset.theme=d?"dark":"light";
var t=document.querySelector('meta[name="theme-color"]');
if(t)t.setAttribute("content",d?${JSON.stringify(THEME_COLORS.dark)}:${JSON.stringify(THEME_COLORS.light)});
}catch(e){}})();`;

/** The saved choice. Nothing saved (or the old "system" setting) means time of day. */
export function readThemePreference(): ThemePreference {
  try {
    const v = localStorage.getItem(THEME_STORAGE_KEY);
    return v === "light" || v === "dark" ? v : "time";
  } catch {
    return "time";
  }
}

/** Whether a preference is dark at a moment. */
export const isDark = (pref: ThemePreference, now = new Date()): boolean =>
  pref === "dark" || (pref === "time" && skyTime(now) === "night");

/** Apply a preference to the page and remember it. */
export function applyThemePreference(pref: ThemePreference, now = new Date()): void {
  try {
    if (pref === "time") localStorage.removeItem(THEME_STORAGE_KEY);
    else localStorage.setItem(THEME_STORAGE_KEY, pref);
  } catch {
    // Private mode etc.: still switch for this visit.
  }
  const dark = isDark(pref, now);
  const root = document.documentElement;
  if (pref === "time") root.dataset.sky = skyTime(now);
  else delete root.dataset.sky;
  root.dataset.theme = dark ? "dark" : "light";
  document
    .querySelector('meta[name="theme-color"]')
    ?.setAttribute("content", dark ? THEME_COLORS.dark : THEME_COLORS.light);
}
