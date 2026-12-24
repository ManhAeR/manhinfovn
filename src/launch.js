// The countdown window over the home page (<!--launch-->…<!--/launch--> in public/index.html). The Worker writes the time left
// into it, so the visitor's clock does not matter, and leaves it out for good from the time in data-launch on.
// After the launch this file, public/js/launch.js and the marked part of index.html can be deleted.
const REGION = /<!--launch-->[\s\S]*?<!--\/launch-->\s*/;

export const withoutLaunchGate = (html) => html.replace(REGION, '');

// { html, waiting }: waiting = the window is still in the page
export function launchGate(html, now) {
  const left = Date.parse(/ data-launch="([^"]+)"/.exec(html)?.[1]) - now;
  return left > 0 ? { html: html.replace(' data-left=""', ` data-left="${left}"`), waiting: true } : { html: withoutLaunchGate(html), waiting: false };
}
