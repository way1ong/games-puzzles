// A game that fits the screen must not move under the finger.
//
// On a phone the browser may lay the page out taller than what the player sees (an installed game on Android was
// laid out 56 px taller, 29.11): then the page has room to scroll, and a finger that slides over the board pushes
// the game up and down. Two guards, both in the page's own style (see `.app` and `html.steady` in the game's CSS):
//   --seen-h on <html>  the height the player really sees, so the game is never laid out taller than that;
//   html.steady         the game fits what is seen, so one finger does not scroll the page (two still zoom);
//                       if the page is scrolled all the same (the browser kept an old position, a focus moved it),
//                       it goes back to the top: nothing of a game that fits is below the screen.
// With very large text the game is taller than the screen: no `steady`, the page scrolls as before. Zoomed in with
// two fingers, the player moves the picture with one: no `steady` either.

/** The height of the page the player sees, in CSS pixels. */
export function seenHeight(): number {
  return window.visualViewport?.height ?? window.innerHeight;
}

/** True while the page is zoomed in with two fingers. */
function zoomed(): boolean {
  const scale = window.visualViewport?.scale ?? 1;
  return Math.abs(scale - 1) > 0.01;
}

/** Whether a game this tall (its box and what overflows it) fits a screen this tall. */
export function fits(boxHeight: number, contentHeight: number, seen: number): boolean {
  return Math.max(boxHeight, contentHeight) <= seen + 1;
}

/** Watches the screen and the game's element (`#app`) and keeps `--seen-h` and `html.steady` up to date. */
export function keepSteady(app: HTMLElement): void {
  const root = document.documentElement;
  let queued = false;
  const check = (): void => {
    queued = false;
    if (zoomed()) {
      root.classList.remove('steady');
      return;
    }
    const seen = seenHeight();
    root.style.setProperty('--seen-h', `${seen}px`);
    root.classList.toggle('steady', fits(app.getBoundingClientRect().height, app.scrollHeight, seen));
    toTop();
  };
  const toTop = (): void => {
    if (root.classList.contains('steady') && window.scrollY > 0) window.scrollTo(0, 0);
  };
  const later = (): void => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(check);
  };
  window.visualViewport?.addEventListener('resize', later);
  window.addEventListener('resize', later);
  window.addEventListener('scroll', toTop, { passive: true });
  if ('ResizeObserver' in window) new ResizeObserver(later).observe(app);
  check();
}
