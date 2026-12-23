/**
 * Opened from an iPhone's Home Screen, `100svh` and `100dvh` can both be wrong by the height
 * of the clock bar, and which one is wrong changes (iOS 27.3 gave 874 and 812, then 812 and
 * 874, on the same phone). Even the window starts out short and grows a moment later, without
 * a resize event. So there, `--app-height` is measured: this script's first guess before the
 * page draws, then ScreenHeight follows the real space.
 *
 * The loading screen can't wait for that, and the space for the home bar starts out wrong too.
 * It has to line up with the launch picture, so it goes by the phone's own size, as
 * scripts/launch-art.mjs does: `--launch-height` and `--launch-home`.
 *
 * In a browser tab, and in the phone apps, none of it is set and the CSS units are used.
 */
export const SCREEN_INIT_SCRIPT = `(function(){try{
if((navigator.standalone||matchMedia("(display-mode: standalone)").matches)&&innerHeight)
document.documentElement.style.setProperty("--app-height",innerHeight+"px");
var w=screen.width,h=screen.height,side=innerWidth>innerHeight,button=w===768||w===810||h===1112;
if(navigator.standalone&&(side?w>743&&innerWidth===h:innerWidth===w)){
document.documentElement.style.setProperty("--launch-height",(side?w:h)+"px");
document.documentElement.style.setProperty("--launch-home",(h>2*w||w===466?34:w>743&&!button?20:0)+"px");}
}catch(e){}})();`;

/**
 * A screen that is wide but short: a phone on its side, or an iPhone Duo opened flat.
 * Things sit side by side there instead of stacking. `short:` in Tailwind (see globals.css).
 */
export const SHORT = "(min-width: 600px) and (max-height: 700px) and (orientation: landscape)";
/** Where the tab bar stands along the left edge instead of the bottom. `rail:` in Tailwind. */
export const RAIL = `(min-width: 1024px), ${SHORT}`;

/** Whether GradePace was opened from its own icon, rather than in a browser tab. */
export function openedFromIcon(): boolean {
  return (navigator as { standalone?: boolean }).standalone === true || matchMedia("(display-mode: standalone)").matches;
}
