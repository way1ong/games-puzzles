// Menu (docs/jigsaw/SPEC.md, "Налаштування"): language; the pale picture on the board (decision of 28.11: on, a
// switch here), the time, sound (28.11), vibration; the look; installing; clearing progress; statistics of each size;
// about the game and the "Made by way1ong" line.
import { h } from '../../../shared/ui/dom.ts';
import { install, installWay } from '../../../shared/ui/install.ts';
import { updateLine } from '../../../shared/ui/update-view.ts';
import { DIFFICULTIES, JIGSAW } from '../config.ts';
import type { JigsawStats } from '../core/stats.ts';
import { dict, LANGS, num, plural, type Dict } from './i18n.ts';
import type { Look, Settings } from './storage.ts';
import { clockText } from './time.ts';

export interface MenuActions {
  setLang(lang: string): void;
  set(patch: Partial<Settings>): void;
  clearProgress(): void;
}

export interface MenuContent {
  d: Dict;
  lang: string;
  settings: Settings;
  stats: JigsawStats;
  /** The longest run of days with the puzzle of the day put together. */
  longest: number;
}

/** Vibration only where the device has it and the page may use it (not inside another page's frame, where browsers
 * block it), so the switch never does nothing. */
const canVibrate = (): boolean => 'vibrate' in navigator && window.self === window.top;

export function createMenuDialog(): { el: HTMLDialogElement; open(content: MenuContent, actions: MenuActions): void } {
  const el = h('dialog', { class: 'dialog dialog--menu', 'aria-labelledby': 'menu-title' });
  const menu = {
    el,
    open(content: MenuContent, actions: MenuActions): void {
      const { d, lang, settings, stats } = content;
      const s = d.settings;

      /** Buttons of which one is chosen. */
      const choices = <T extends string>(label: string, options: readonly { value: T; text: string }[], current: T, choose: (value: T) => void) => {
        const group = h('div', { class: 'choices', role: 'group', 'aria-label': label });
        for (const o of options) {
          const b = h('button', { class: 'choices__btn', type: 'button', 'aria-pressed': String(o.value === current) }, o.text);
          b.addEventListener('click', () => {
            for (const other of group.querySelectorAll('button')) other.setAttribute('aria-pressed', String(other === b));
            choose(o.value);
          });
          group.append(b);
        }
        return [h('p', { class: 'dialog__label' }, label), group];
      };

      const toggle = (label: string, checked: boolean, onChange: (on: boolean) => void) => {
        const input = h('input', { type: 'checkbox', checked });
        input.addEventListener('change', () => onChange(input.checked));
        return h('label', { class: 'toggle' }, input, h('span', {}, label));
      };

      const langs = h('div', { class: 'choices', role: 'group', 'aria-label': s.language });
      for (const code of LANGS) {
        const b = h('button', { class: 'choices__btn', type: 'button', lang: code, 'aria-pressed': String(code === lang) }, dict(code).meta.langName);
        b.addEventListener('click', () => actions.setLang(code));
        langs.append(b);
      }

      const play = [
        toggle(s.ghost, settings.ghost, (on) => actions.set({ ghost: on })),
        h('p', { class: 'dialog__note' }, s.ghostNote),
        toggle(s.turning, settings.turning, (on) => actions.set({ turning: on })),
        h('p', { class: 'dialog__note' }, s.turningNote),
        toggle(s.time, settings.time, (on) => actions.set({ time: on })),
        toggle(s.sound, settings.sound, (on) => actions.set({ sound: on })),
        canVibrate() ? toggle(s.vibration, settings.vibration, (on) => actions.set({ vibration: on })) : null,
      ];
      const look = [
        toggle(s.big, settings.big, (on) => actions.set({ big: on })),
        toggle(s.leftHand, settings.leftHand, (on) => actions.set({ leftHand: on })),
        ...choices<Look>(
          s.theme,
          [
            { value: 'system', text: s.themeSystem },
            { value: 'light', text: s.themeLight },
            { value: 'dark', text: s.themeDark },
          ],
          settings.theme,
          (theme) => actions.set({ theme }),
        ),
      ];

      let armed = false;
      const reset = h('button', { class: 'btn btn--ghost', type: 'button' }, s.reset);
      const resetNote = h('output', { class: 'dialog__note' });
      reset.addEventListener('click', () => {
        if (!armed) {
          armed = true;
          resetNote.textContent = s.resetSure;
          return;
        }
        armed = false;
        actions.clearProgress();
        resetNote.textContent = s.resetDone;
      });

      // Install: the browser's window (the menu is drawn again afterwards: the offer works once) or how to.
      const way = installWay();
      let installPart: HTMLElement | null = null;
      if (way === 'prompt') {
        const button = h('button', { class: 'btn btn--ghost', type: 'button' }, s.install);
        button.addEventListener('click', async () => {
          await install();
          if (el.open) menu.open(content, actions);
        });
        installPart = button;
      } else if (way === 'ios') {
        installPart = h('p', { class: 'dialog__note' }, s.installIos);
      }

      const st = d.stats;
      const value = (n: number | null) => (n === null ? st.none : num(lang, n));
      /** A table of statistics that fits a phone; were the text so large that it does not, it scrolls, and then the
       * keys reach it too. */
      const table = (name: string, heads: string[], rows: (string | number | null)[][]) => {
        const t = h(
          'table',
          { class: 'stats' },
          h('thead', {}, h('tr', {}, ...heads.map((x) => h('th', { scope: 'col' }, x)))),
          h('tbody', {}, ...rows.map(([first, ...rest]) => h('tr', {}, h('th', { scope: 'row' }, String(first)), ...rest.map((x) => h('td', {}, typeof x === 'string' ? x : value(x)))))),
        );
        const wrap = h('div', { class: 'stats-wrap' }, t);
        new ResizeObserver(() => {
          if (wrap.scrollWidth > wrap.clientWidth + 1) {
            wrap.tabIndex = 0;
            wrap.setAttribute('role', 'region');
            wrap.setAttribute('aria-label', name);
          } else {
            wrap.removeAttribute('tabindex');
            wrap.removeAttribute('role');
            wrap.removeAttribute('aria-label');
          }
        }).observe(wrap);
        return wrap;
      };
      const sizes = table(
        st.title,
        [st.size, st.played, st.won, st.clean, st.best],
        DIFFICULTIES.map((diff) => {
          const x = stats[diff];
          const { cols, rows } = JIGSAW.sizes[diff];
          return [`${d.difficulty[diff]} · ${num(lang, cols * rows)}`, x.played, x.won, x.clean, x.bestMs === null ? st.none : clockText(x.bestMs)];
        }),
      );

      const site = JIGSAW.links.site;
      const credit = site ? h('a', { href: site }, d.about.credit) : h('span', {}, d.about.credit);
      // Close at the top (the menu is long: the focus starts here, not at the end) and once more at the end.
      const close = h('button', { class: 'btn btn--ghost', type: 'button' }, d.app.close);
      const closeEnd = h('button', { class: 'btn btn--primary', type: 'button' }, d.app.close);
      close.addEventListener('click', () => el.close());
      closeEnd.addEventListener('click', () => el.close());

      el.replaceChildren(
        h(
          'div',
          { class: 'dialog__body' },
          h('div', { class: 'dialog__head' }, h('h2', { id: 'menu-title' }, s.title), close),
          updateLine(d.update),
          h('p', { class: 'dialog__label' }, s.language),
          langs,
          h('h3', {}, s.play),
          ...play,
          h('h3', {}, s.look),
          ...look,
          installPart,
          reset,
          resetNote,
          h('h2', {}, st.title),
          sizes,
          h('p', { class: 'dialog__note' }, st.note),
          h('p', {}, plural(lang, content.longest, st.longest, { n: content.longest, title: d.home.daily })),
          h('h2', {}, d.about.title),
          h('p', {}, d.about.how),
          h('p', {}, d.about.zoom),
          h('p', {}, d.about.text),
          h('p', { class: 'dialog__note' }, d.about.keys),
          h('p', { class: 'dialog__note' }, d.about.keysTurn),
          h('p', { class: 'dialog__credit' }, credit),
          h('div', { class: 'dialog__actions' }, closeEnd),
        ),
      );
      if (!el.open) el.showModal();
      close.focus();
    },
  };
  return menu;
}
