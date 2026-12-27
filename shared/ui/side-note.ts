// A game's word (how to play, a hint, what has happened) on a phone on its side.
//
// Lying, the screen's height limits the field, and a column wide enough for a sentence takes a third of the width
// from it (decision of 01.12). So there the tools are a narrow column of signs, and the word lies over an edge of the
// field instead of beside it (the game's own styles put `.note` there). This module gives that word its manners:
//   - a new word comes into view; the player puts it away with its cross (or a tap on it) — `.is-away`;
//   - the "?" tool brings it back — show();
//   - it never covers what it speaks about: if it lies over a marked cell, it moves to the other edge — `.is-up`.
// Upright (and wherever the game's styles leave the note in its row) none of this is seen: the cross is hidden by
// shared/styles/ui.css, and a note that covers nothing never moves.
import { h } from './dom.ts';

export interface SideNote {
  /** After the note's text is drawn: a new word comes back into view. */
  drawn(text: string): void;
  /** Brings the word back (the "?" tool). */
  show(): void;
  /** True while the player has put the word away. */
  away(): boolean;
  /** Keeps the note off these elements (what a hint marks): tries the usual edge first, then the other. */
  keepClear(marked: Iterable<Element>): void;
}

/** Do two boxes share more than a hair of the screen? */
export function overlap(a: DOMRect, b: DOMRect): boolean {
  return Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1;
}

export function sideNote(note: HTMLElement, closeLabel: () => string): SideNote {
  const close = h('button', { class: 'note__close', type: 'button' }, h('span', { class: 'note__cross', 'aria-hidden': 'true' }));
  note.append(close);
  let last = '';
  const putAway = (): void => {
    note.classList.add('is-away');
  };
  close.addEventListener('click', (event) => {
    event.stopPropagation();
    putAway();
  });
  // A tap on the word itself puts it away too (its own buttons do what they say).
  note.addEventListener('click', (event) => {
    if (event.target instanceof Element && event.target.closest('button')) return;
    if (getComputedStyle(close).display !== 'none') putAway();
  });
  return {
    drawn(text) {
      close.setAttribute('aria-label', closeLabel());
      if (text !== last) note.classList.remove('is-away');
      last = text;
    },
    show() {
      note.classList.remove('is-away');
    },
    away: () => note.classList.contains('is-away'),
    keepClear(marked) {
      const cells = [...marked];
      note.classList.remove('is-up');
      if (!cells.length || getComputedStyle(note).visibility === 'hidden' || !note.getClientRects().length) return;
      const covers = (): boolean => {
        const box = note.getBoundingClientRect();
        return cells.some((cell) => overlap(box, cell.getBoundingClientRect()));
      };
      if (!covers()) return;
      note.classList.add('is-up');
      // both edges cover something marked: the usual one, so the note keeps its place
      if (covers()) note.classList.remove('is-up');
    },
  };
}
