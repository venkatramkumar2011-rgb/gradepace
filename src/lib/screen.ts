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
if(navigator.standalone&&innerHeight>innerWidth){
document.documentElement.style.setProperty("--launch-height",screen.height+"px");
document.documentElement.style.setProperty("--launch-home",(screen.height>2*screen.width?34:0)+"px");}
}catch(e){}})();`;

/** Whether GradePace was opened from its own icon, rather than in a browser tab. */
export function openedFromIcon(): boolean {
  return (navigator as { standalone?: boolean }).standalone === true || matchMedia("(display-mode: standalone)").matches;
}
