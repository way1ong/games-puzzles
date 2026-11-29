// A line of the screen's sizes for the menu — TEMPORARY (29.11).
//
// The game scrolled by itself on the owner's phone and the fault could not be repeated in a browser here, so the
// menu shows what that phone reports: a screenshot of this line tells which height is wrong. Numbers and unit names
// only (no words: nothing for the dictionaries); hidden from screen readers. Remove with the fault.
import { seenHeight } from '../../../shared/ui/steady.ts';

/** Which build this is: seen on the screenshot, it tells that the new version has arrived. */
const BUILD = 'b2';

let maxScroll = 0;
let maxOffset = 0;

/** Remembers how far the page and the seen part of it have moved since the game was opened. */
export function watchScreen(): void {
  const note = (): void => {
    maxScroll = Math.max(maxScroll, window.scrollY);
    maxOffset = Math.max(maxOffset, window.visualViewport?.offsetTop ?? 0);
  };
  window.addEventListener('scroll', note, { passive: true });
  window.visualViewport?.addEventListener('scroll', note);
  note();
}

/** The height of `100<unit>` in CSS pixels, as the browser lays it out. */
function unit(name: string): number {
  const probe = document.createElement('div');
  probe.style.cssText = `position:fixed;top:0;left:0;width:0;height:100${name};visibility:hidden;pointer-events:none`;
  document.body.append(probe);
  const height = probe.getBoundingClientRect().height;
  probe.remove();
  return height;
}

const n = (value: number): string => String(Math.round(value * 10) / 10);

/** The sizes as one line of text. */
export function screenSizes(app: HTMLElement): string {
  const view = window.visualViewport;
  const standalone = window.matchMedia('(display-mode: standalone)').matches;
  return [
    BUILD,
    `in ${n(window.innerWidth)}×${n(window.innerHeight)}`,
    `vv ${n(seenHeight())}+${n(view?.offsetTop ?? 0)} ×${n(view?.scale ?? 1)}`,
    `doc ${n(document.documentElement.clientHeight)}/${n(document.documentElement.scrollHeight)}`,
    `svh ${n(unit('svh'))} dvh ${n(unit('dvh'))} lvh ${n(unit('lvh'))}`,
    `app ${n(app.getBoundingClientRect().height)}`,
    `y ${n(window.scrollY)} max ${n(maxScroll)}/${n(maxOffset)}`,
    `scr ${screen.width}×${screen.height}`,
    document.documentElement.classList.contains('steady') ? 'steady' : 'free',
    standalone ? 'app' : 'tab',
  ].join(' · ');
}
