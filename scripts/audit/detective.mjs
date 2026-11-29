// Browser audit of Detective: a whole story case on every size and look (the list of cases, the story, the
// room, a hint, every thing found, the suspects, a wrong and a right name, the end), the menu with the large
// mode and the sound, the night case, every other story case from the story to the end with the sound on (a harder
// case — by naming a reason for everybody set aside; the harder case again on every size and look), every room of
// free search, the case of the day, a saved game after a reload, the keyboard, large system text; phones on their
// side (a case and a harder one to the end, nothing to scroll while the room is looked over). And the drawings
// themselves: in every case and room every thing stays inside its size and rests on its line.
import { join } from 'node:path';
import { LOOKS, SIZES, checkFocusVisible, inspectScreen, watch } from './common.mjs';

/** Runs in the page: the things in the room — inside their boxes, resting on their lines, inside the room. */
function inspectThings() {
  const out = [];
  const scene = document.querySelector('.room__scroll .scene');
  if (!scene) return ['no room on the screen'];
  const view = scene.viewBox.baseVal;
  const sceneBox = scene.getBoundingClientRect();
  const scale = sceneBox.width / view.width;
  for (const el of scene.querySelectorAll('[data-thing]')) {
    const name = el.getAttribute('data-thing');
    const [w, h] = el.getAttribute('data-box').split(' ').map(Number);
    // the thing's own point (the middle of its bottom edge) and its drawing as the eye sees it, in scene units
    const origin = new DOMPoint(0, 0).matrixTransform(el.getScreenCTM());
    const box = el.getBoundingClientRect();
    const b = { left: (box.left - origin.x) / scale, right: (box.right - origin.x) / scale, top: (box.top - origin.y) / scale, bottom: (box.bottom - origin.y) / scale };
    const x = (origin.x - sceneBox.left) / scale;
    const y = (origin.y - sceneBox.top) / scale;
    if (x < 0 || x > view.width || y < 0 || y > view.height) out.push(`${name}: outside the room`);
    const size = `${Math.round(b.right - b.left)}×${Math.round(b.bottom - b.top)}`;
    if (b.right - b.left < w * 0.5 || b.bottom - b.top < h * 0.4) out.push(`${name}: the drawing ${size} is much smaller than its box ${w}×${h}`);
    // a turned thing lies on the floor: only its size can be told
    if (/rotate/.test(el.getAttribute('transform'))) continue;
    const slack = 2.5;
    if (b.left < -w / 2 - slack || b.right > w / 2 + slack || b.top < -h - slack) out.push(`${name}: the drawing ${size} leaves its box ${w}×${h}`);
    // the bottom of the drawing is the line the thing rests on
    if (Math.abs(b.bottom) > 3) out.push(`${name}: its bottom is ${b.bottom.toFixed(1)} off its line — it would hang in the air or sink`);
  }
  return out;
}

/** The middle of a thing on the screen, after scrolling the room to it. */
async function bringThing(page, thing) {
  return page.evaluate((t) => {
    const el = document.querySelector(`[data-thing="${t}"]`);
    if (!el) return null;
    const scroll = document.querySelector('.room__scroll');
    const b = el.getBoundingClientRect();
    const s = scroll.getBoundingClientRect();
    scroll.scrollLeft += b.left + b.width / 2 - (s.left + s.width / 2);
    scroll.scrollTop += b.top + b.height / 2 - (s.top + s.height / 2);
    const a = el.getBoundingClientRect();
    return { x: a.left + a.width / 2, y: a.top + a.height / 2 };
  }, thing);
}

const thingsLeft = (page) => page.evaluate(() => [...document.querySelectorAll('.room__scroll [data-thing]:not(.is-found)')].map((e) => e.getAttribute('data-thing')));
const foundCount = (page) => page.evaluate(() => document.querySelectorAll('.thing-chip.is-found').length);

export async function audit({ browser, origin, axe, fail, shots }) {
  const base = `${origin}/detective/`;
  const check = async (page, label) => {
    for (const p of [...(await page.evaluate(inspectScreen, page.viewportSize().width)), ...(await axe(page))]) fail(`detective ${label}: ${p}`);
  };
  const touch = async (page, point, hasTouch) => (hasTouch ? page.touchscreen.tap(point.x, point.y) : page.mouse.click(point.x, point.y));
  /**
   * Before a page is loaded anew: the game's service worker has taken the page over (a load caught halfway makes the
   * browser warn that the script it fetched ahead went unused — harmless for a player, noise here).
   */
  const settled = (page) =>
    page.evaluate(() =>
      navigator.serviceWorker.ready.then(
        () => new Promise((done) => (navigator.serviceWorker.controller ? done(true) : navigator.serviceWorker.addEventListener('controllerchange', () => done(true), { once: true }))),
      ),
    );

  async function findEverything(page, hasTouch, label) {
    for (const thing of await thingsLeft(page)) {
      const before = await foundCount(page);
      const point = await bringThing(page, thing);
      if (!point) {
        fail(`${label}: ${thing} is not in the room`);
        continue;
      }
      await touch(page, point, hasTouch);
      await page.waitForFunction((n) => document.querySelectorAll('.thing-chip.is-found').length > n || !document.querySelector('.things'), before, { timeout: 3000 }).catch(() => fail(`${label}: a touch on ${thing} did not find it`));
    }
  }

  /**
   * A harder case from the suspects to the end: for everybody, "set aside — name the reason" and the reasons
   * in turn until one holds (the first that does not is looked over as a screen); nothing holds for the one
   * who did it, who is named last. `look` checks a screen; `shot` takes its picture.
   */
  async function playHarder(page, label, look, shot = async () => {}) {
    const people = await page.locator('.person').count();
    let slipSeen = false;
    let stuck = -1;
    for (let who = 0; who < people; who++) {
      await page.locator('.person').nth(who).click();
      await page.waitForSelector('dialog[open] [data-act=rule]');
      if (who === 0) {
        await look(`${label} a person`);
        await shot('h2-person');
      }
      await page.locator('dialog[open] [data-act=rule]').click();
      await page.waitForSelector('dialog[open] .reasons');
      if (who === 0) {
        await look(`${label} reasons`);
        await shot('h3-reasons');
      }
      const reasons = await page.locator('dialog[open] .reason').count();
      // the hard level: reasons are picked (one, or two together) and then checked
      const several = (await page.locator('dialog[open] [data-act=check]').count()) > 0;
      if (several && !(await page.locator('dialog[open] [data-act=check]').isHidden())) fail(`detective ${label}: "check" is offered with nothing picked`);
      const sets = [];
      for (let a = 0; a < reasons; a++) sets.push([a]);
      for (let a = 0; several && a < reasons; a++) for (let b = a + 1; b < reasons; b++) sets.push([a, b]);
      let aside = false;
      for (const set of sets) {
        for (const r of set) await page.locator('dialog[open] .reason').nth(r).click();
        if (several) {
          if ((await page.locator('dialog[open] .reason[aria-pressed=true]').count()) !== set.length) fail(`detective ${label}: ${set.length} reason(s) picked, another number marked`);
          await page.locator('dialog[open] [data-act=check]').click();
        }
        aside = !(await page.locator('dialog[open]').count());
        if (aside) break;
        if (!(await page.locator('dialog[open] .person-card__note').textContent()).trim()) fail(`detective ${label}: a reason that does not hold is answered with nothing`);
        if (!slipSeen) {
          slipSeen = true;
          await look(`${label} a reason that does not hold`);
          await shot('h4-slip');
        }
        // take the picked reasons back before the next try
        if (several) for (const r of set) await page.locator('dialog[open] .reason').nth(r).click();
      }
      if (aside) {
        if (!(await page.locator('.suspects__note').textContent()).trim()) fail(`detective ${label}: setting a person aside says nothing`);
        continue;
      }
      // nothing rules this person out: back to the card, and on
      if (stuck >= 0) fail(`detective ${label}: no reason rules out two people`);
      stuck = who;
      await page.locator('dialog[open] [data-act=back]').click();
      await page.locator('dialog[open] .btn--ghost').first().click();
    }
    if ((await page.locator('.person.is-aside').count()) !== people - 1) fail(`detective ${label}: not everybody but one is set aside`);
    await look(`${label} one person left`);
    await shot('h5-left');
    // a person set aside says what for, and cannot be named
    const other = stuck === 0 ? 1 : 0;
    await page.locator('.person').nth(other).click();
    await page.waitForSelector('dialog[open]');
    if (!(await page.locator('dialog[open] .person-card__note').textContent()).trim()) fail(`detective ${label}: a person set aside does not say what for`);
    if (await page.locator('dialog[open] [data-act]').count()) fail(`detective ${label}: a person set aside can still be named or set aside`);
    await page.locator('dialog[open] .btn--ghost').first().click();
    await page.locator('.person').nth(stuck).click();
    await page.waitForSelector('dialog[open] [data-act=accuse]');
    await look(`${label} the last person`);
    await page.locator('dialog[open] [data-act=accuse]').click();
    await page.waitForSelector('.result');
    await look(`${label} solved`);
    await shot('h6-solved');
  }

  // ---------- a whole story case on every size, in every language and theme ----------
  for (const [width, height] of SIZES) {
    for (const [locale, colorScheme] of LOOKS) {
      const label = `${width}×${height} ${locale} ${colorScheme}`;
      const hasTouch = width < 1024;
      const ctx = await browser.newContext({ viewport: { width, height }, locale, colorScheme, isMobile: width < 768, hasTouch });
      const page = await ctx.newPage();
      watch(page, `detective ${label}`, origin, fail);
      const shot = async (name) => {
        if (shots) await page.screenshot({ path: join(shots, `detective-${width}x${height}-${locale}-${name}.png`) });
      };
      await page.goto(base);
      await page.waitForSelector('.case-card');
      await check(page, `${label} cases`);
      await shot('1-cases');

      // the first story
      await page.locator('.case-card[data-kind="story"]').first().click();
      await page.waitForSelector('.intro');
      await check(page, `${label} story`);
      await page.locator('.intro .btn--primary').click();
      await page.waitForSelector('.room__scroll .scene');
      await page.waitForFunction(() => Number(document.querySelector('.room__scroll .scene').getAttribute('width')) > 0);
      await check(page, `${label} room`);
      for (const p of await page.evaluate(inspectThings)) fail(`detective ${label}: ${p}`);
      const room = await page.evaluate(() => {
        const r = document.querySelector('.room__scroll').getBoundingClientRect();
        return { w: r.width, h: r.height, pageScroll: document.scrollingElement.scrollHeight > window.innerHeight + 1 };
      });
      if (room.h < 180) fail(`detective ${label}: the room is only ${Math.round(room.h)} px tall`);
      if (room.pageScroll && height >= 760) fail(`detective ${label}: the page scrolls while the room is looked over`);
      await shot('2-room');

      // size buttons: closer makes the room bigger; farther — back to the whole room, then the button rests
      const sceneWidth = () => page.evaluate(() => Number(document.querySelector('.room__scroll .scene').getAttribute('width')));
      const w0 = await sceneWidth();
      await page.locator('.room__zoom .icon-btn').nth(1).click();
      if ((await sceneWidth()) <= w0) fail(`detective ${label}: "closer" did not bring the room closer`);
      for (let i = 0; i < 8 && !(await page.locator('.room__zoom .icon-btn').nth(0).isDisabled()); i++) await page.locator('.room__zoom .icon-btn').nth(0).click();
      const whole = await page.evaluate(() => {
        const s = document.querySelector('.room__scroll');
        return s.scrollWidth <= s.clientWidth + 1 && s.scrollHeight <= s.clientHeight + 1;
      });
      if (!whole) fail(`detective ${label}: the farthest view does not show the whole room`);
      await shot('3-whole-room');

      // a hint: the ring and the words
      await page.locator('.panel__head .btn').click();
      if (!(await page.locator('.scene__marks .hint').count())) fail(`detective ${label}: no ring after a hint`);
      if (!(await page.locator('.status').textContent()).trim()) fail(`detective ${label}: a hint says nothing`);

      await findEverything(page, hasTouch, label);
      await page.waitForSelector('.panel__end .btn--primary');
      await check(page, `${label} everything found`);
      await shot('4-found');
      await page.locator('.panel__end .btn--primary').click();
      await page.waitForSelector('.people');
      await check(page, `${label} suspects`);
      await shot('5-suspects');

      // a wrong name, then setting a person aside, then the right name
      await page.locator('.person').nth(0).click();
      await page.waitForSelector('dialog[open]');
      await check(page, `${label} a person`);
      await shot('6-person');
      await page.locator('dialog[open] .btn--primary').click();
      await page.waitForFunction(() => document.querySelector('dialog[open] .person-card__note')?.textContent.trim());
      await check(page, `${label} a wrong name`);
      await page.locator('dialog[open] .btn--ghost').first().click();
      if (!(await page.locator('.person.is-aside').count())) fail(`detective ${label}: a wrongly named person is not set aside`);
      await page.locator('.person').nth(1).click();
      await page.locator('dialog[open] .btn--ghost').nth(1).click(); // set aside
      if ((await page.locator('.person.is-aside').count()) !== 2) fail(`detective ${label}: "set aside" did not set the person aside`);
      await check(page, `${label} set aside`);
      await page.locator('.person').nth(2).click();
      await page.locator('dialog[open] .btn--primary').click();
      await page.waitForSelector('.result');
      await check(page, `${label} solved`);
      await shot('7-solved');

      // the menu: every switch on — the large mode and the sound
      await page.locator('.top .icon-btn').last().click();
      await page.waitForSelector('dialog[open]');
      await check(page, `${label} menu`);
      for (const box of await page.locator('dialog[open] input[type=checkbox]').all()) await box.check();
      await page.locator('dialog[open] .btn--primary').click();
      await check(page, `${label} large mode, sound, solved`);
      await page.locator('.result .btn--primary').click();
      await page.waitForSelector('.case-card');
      await check(page, `${label} large mode, cases`);
      if ((await page.locator('.badge--solved').count()) !== 1) fail(`detective ${label}: the solved case is not marked in the list`);

      // the night case in the large mode: the room and the things
      await page.locator('.case-card[data-kind="story"]').nth(1).click();
      await page.locator('.intro .btn--primary').click();
      await page.waitForSelector('.room__scroll .scene');
      await page.waitForFunction(() => Number(document.querySelector('.room__scroll .scene').getAttribute('width')) > 0);
      await check(page, `${label} large mode, night room`);
      for (const p of await page.evaluate(inspectThings)) fail(`detective ${label} night: ${p}`);
      await shot('8-night-large');
      await ctx.close();
    }
  }

  // ---------- every other story case from the story to the end; every room of free search ----------
  let stories = 0;
  let searches = 0;
  /** Story cases of the harder levels, by their place in the list. */
  const harder = [];
  {
    const label = 'every case';
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'uk-UA', isMobile: true, hasTouch: true });
    const page = await ctx.newPage();
    watch(page, `detective ${label}`, origin, fail);
    await page.goto(base);
    await page.waitForSelector('.case-card');
    // the sound on (the menu's second switch): every case below plays its sounds too
    await page.locator('.top .icon-btn').last().click();
    await page.locator('dialog[open] input[type=checkbox]').nth(1).check();
    await page.locator('dialog[open] .btn--primary').click();
    stories = await page.locator('.case-card[data-kind="story"]').count();
    searches = await page.locator('[data-kind="search"]').count();
    const openRoom = async () => {
      await page.waitForSelector('.room__scroll .scene');
      await page.waitForFunction(() => Number(document.querySelector('.room__scroll .scene').getAttribute('width')) > 0);
    };
    // the first two stories are played above on every size
    for (let i = 2; i < stories; i++) {
      const name = `${label} ${i + 1}`;
      await page.locator('.case-card[data-kind="story"]').nth(i).click();
      await page.waitForSelector('.intro');
      await check(page, `${name} story`);
      await page.locator('.intro .btn--primary').click();
      await openRoom();
      await check(page, `${name} room`);
      for (const p of await page.evaluate(inspectThings)) fail(`detective ${name}: ${p}`);
      await findEverything(page, true, name);
      await page.waitForSelector('.panel__end .btn--primary');
      await page.locator('.panel__end .btn--primary').click();
      await page.waitForSelector('.people');
      await check(page, `${name} suspects`);
      if (await page.locator('.clues--wide').count()) {
        harder.push(i);
        await playHarder(page, name, (what) => check(page, what));
      }
      // an easy case: name everybody in turn until the case is solved
      for (let who = 0; who < 12 && !(await page.locator('.result').count()); who++) {
        await page.locator('.person').nth(who).click();
        await page.locator('dialog[open] .btn--primary').click();
        if (await page.locator('dialog[open]').count()) await page.locator('dialog[open] .btn--ghost').first().click();
      }
      await page.waitForSelector('.result');
      await check(page, `${name} solved`);
      await page.locator('.result .btn--primary').click();
      await page.waitForSelector('.case-card');
    }
    if ((await page.locator('.badge--solved').count()) !== Math.max(0, stories - 2)) fail(`detective ${label}: not every story played here is marked solved`);
    for (let i = 0; i < searches; i++) {
      await page.locator('[data-kind="search"]').nth(i).click();
      await openRoom();
      await check(page, `${label} search ${i + 1}`);
      for (const p of await page.evaluate(inspectThings)) fail(`detective ${label} search ${i + 1}: ${p}`);
      await page.locator('.top .icon-btn').first().click();
      await page.waitForSelector('.case-card');
    }
    await ctx.close();
  }

  // ---------- a harder case from the suspects to the end on every size, in every language and theme ----------
  if (harder.length === 0) fail('detective: no case of a harder level in the list');
  for (const [width, height] of harder.length ? SIZES : []) {
    for (const [locale, colorScheme] of LOOKS) {
     for (const which of harder) {
      const label = `${width}×${height} ${locale} ${colorScheme} harder ${which + 1}`;
      const ctx = await browser.newContext({ viewport: { width, height }, locale, colorScheme, isMobile: width < 768, hasTouch: width < 1024 });
      const page = await ctx.newPage();
      watch(page, `detective ${label}`, origin, fail);
      const shot = async (name) => {
        if (shots) await page.screenshot({ path: join(shots, `detective-${width}x${height}-${locale}-${which + 1}-${name}.png`) });
      };
      await page.goto(base);
      await page.waitForSelector('.case-card');
      await page.locator('.case-card[data-kind="story"]').nth(which).click();
      await page.waitForSelector('.intro');
      await check(page, `${label} story`);
      await shot('h1-story');
      await page.locator('.intro .btn--primary').click();
      await page.waitForSelector('.room__scroll .scene');
      // the room is played above; here its things are taken as found
      await page.evaluate(() => {
        const key = Object.keys(localStorage).find((k) => k.includes(':case:') && JSON.parse(localStorage.getItem(k)).stage === 'search');
        const saved = JSON.parse(localStorage.getItem(key));
        saved.found = [...document.querySelectorAll('.room__scroll [data-thing]')].map((e) => e.getAttribute('data-thing'));
        saved.stage = 'suspects';
        localStorage.setItem(key, JSON.stringify(saved));
      });
      await settled(page);
      await page.reload();
      await page.waitForSelector('.people');
      await check(page, `${label} suspects`);
      await shot('h1-suspects');
      await playHarder(page, label, (what) => check(page, what), shot);
      await ctx.close();
     }
    }
  }

  // ---------- the case of the day and free search; a saved game after a reload ----------
  {
    const label = 'day and search';
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'uk-UA', isMobile: true, hasTouch: true });
    const page = await ctx.newPage();
    watch(page, `detective ${label}`, origin, fail);
    await page.goto(base);
    await page.locator('.case-card[data-kind="daily"]').click();
    await page.waitForSelector('.intro');
    await page.locator('.intro .btn--primary').click();
    await page.waitForSelector('.room__scroll .scene');
    await page.waitForFunction(() => Number(document.querySelector('.room__scroll .scene').getAttribute('width')) > 0);
    for (const p of await page.evaluate(inspectThings)) fail(`detective ${label}: ${p}`);
    const [first, second] = await thingsLeft(page);
    for (const thing of [first, second]) await page.touchscreen.tap(...Object.values(await bringThing(page, thing)));
    await page.waitForFunction(() => document.querySelectorAll('.thing-chip.is-found').length === 2);
    await settled(page);
    await page.reload();
    await page.waitForSelector('.room__scroll .scene');
    if ((await foundCount(page)) !== 2) fail(`detective ${label}: the saved game did not come back after a reload`);
    if ((await thingsLeft(page)).includes(first)) fail(`detective ${label}: a found thing is in the room again after a reload`);
    await findEverything(page, true, label);
    await page.locator('.panel__end .btn--primary').click();
    // name everybody in turn until the case is solved
    for (let i = 0; i < 6 && !(await page.locator('.result').count()); i++) {
      await page.locator('.person').nth(i).click();
      await page.locator('dialog[open] .btn--primary').click();
      if (await page.locator('dialog[open]').count()) await page.locator('dialog[open] .btn--ghost').first().click();
    }
    await page.waitForSelector('.result');
    if (!(await page.locator('.result .copy-out').count())) fail(`detective ${label}: no "copy result" for the case of the day`);
    await check(page, `${label} day solved`);
    await page.locator('.result .btn--primary').click();
    await page.waitForSelector('.home__streak');

    // free search: no story, ends with the last thing, "once more" hides the things anew
    await page.locator('[data-kind="search"]').first().click();
    await page.waitForSelector('.room__scroll .scene');
    await page.waitForFunction(() => Number(document.querySelector('.room__scroll .scene').getAttribute('width')) > 0);
    const placesOf = () => page.evaluate(() => [...document.querySelectorAll('.room__scroll [data-thing]')].map((e) => `${e.getAttribute('data-thing')}@${e.getAttribute('transform')}`).sort().join());
    const before = await placesOf();
    for (const p of await page.evaluate(inspectThings)) fail(`detective ${label} search: ${p}`);
    await findEverything(page, true, `${label} search`);
    await page.waitForSelector('.result');
    await check(page, `${label} search done`);
    await page.locator('.result .btn--ghost').click();
    await page.waitForSelector('.room__scroll .scene');
    if ((await placesOf()) === before) fail(`detective ${label}: "once more" kept the same places`);
    await ctx.close();
  }

  // ---------- keyboard: focus is visible; the pointer finds a thing ----------
  {
    const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 }, locale: 'en-GB' });
    const page = await ctx.newPage();
    watch(page, 'detective keyboard', origin, fail);
    await page.goto(base);
    await page.waitForSelector('.case-card');
    await checkFocusVisible(page, 7, fail, 'detective keyboard, cases');
    await page.locator('.case-card[data-kind="story"]').first().focus();
    await page.keyboard.press('Enter');
    await page.waitForSelector('.intro');
    await page.locator('.intro .btn--primary').focus();
    await page.keyboard.press('Enter');
    await page.waitForSelector('.room__scroll .scene');
    await page.waitForFunction(() => Number(document.querySelector('.room__scroll .scene').getAttribute('width')) > 0);
    await checkFocusVisible(page, 6, fail, 'detective keyboard, room');
    await page.locator('.room__scroll').focus();
    await page.keyboard.press('ArrowRight');
    if (!(await page.locator('.scene__marks .pointer').count())) fail('detective keyboard: no pointer after an arrow key');
    // walk the pointer to the first thing and touch it
    const steps = await page.evaluate(() => {
      const scene = document.querySelector('.room__scroll .scene');
      const scale = Number(scene.getAttribute('width')) / scene.viewBox.baseVal.width;
      const at = (el) => {
        const b = el.getBoundingClientRect();
        const s = scene.getBoundingClientRect();
        return { x: (b.left + b.width / 2 - s.left) / scale, y: (b.top + b.height / 2 - s.top) / scale };
      };
      const thing = at(document.querySelector('.room__scroll [data-thing]'));
      const pointer = at(document.querySelector('.scene__marks .pointer'));
      return { dx: thing.x - pointer.x, dy: thing.y - pointer.y };
    });
    const press = async (key, n) => {
      for (let i = 0; i < n; i++) await page.keyboard.press(key);
    };
    const walk = async (delta, back, forth) => {
      const big = Math.floor(Math.abs(delta) / 80);
      const small = Math.round((Math.abs(delta) - big * 80) / 16);
      await press(`Shift+${delta < 0 ? back : forth}`, big);
      await press(delta < 0 ? back : forth, small);
    };
    await walk(steps.dx, 'ArrowLeft', 'ArrowRight');
    await walk(steps.dy, 'ArrowUp', 'ArrowDown');
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => document.querySelectorAll('.thing-chip.is-found').length === 1, null, { timeout: 3000 }).catch(() => fail('detective keyboard: Enter on a thing did not find it'));
    if (!/Found/.test(await page.locator('.status').textContent())) fail('detective keyboard: nothing is said after a find');
    await press('Shift+ArrowDown', 12);
    await page.keyboard.press('Enter');
    if (!/Nothing/.test(await page.locator('.status').textContent())) fail('detective keyboard: nothing is said after a touch on nothing');
    const w0 = await page.evaluate(() => Number(document.querySelector('.room__scroll .scene').getAttribute('width')));
    await page.keyboard.press('+');
    if ((await page.evaluate(() => Number(document.querySelector('.room__scroll .scene').getAttribute('width')))) <= w0) fail('detective keyboard: "+" did not bring the room closer');
    await ctx.close();
  }

  // ---------- phones on their side (decision of 25.11) ----------
  // The room on the left as tall as the screen and the list beside it: the page never scrolls while the room is
  // looked over, and once all is found the way on is in view; the people stay in view beside what is known; a
  // story and a harder case to the end. 740 × 290 is a phone in a browser whose own bar takes part of the height.
  for (const [width, height, locale, colorScheme] of [
    [640, 360, 'uk-UA', 'light'],
    [740, 360, 'hu-HU', 'dark'],
    [863, 360, 'en-GB', 'light'],
    [915, 412, 'uk-UA', 'dark'],
    [740, 290, 'en-GB', 'light'],
  ]) {
    const label = `${width}×${height} side ${locale} ${colorScheme}`;
    const ctx = await browser.newContext({ viewport: { width, height }, locale, colorScheme, isMobile: true, hasTouch: true });
    const page = await ctx.newPage();
    watch(page, `detective ${label}`, origin, fail);
    const shot = async (name) => {
      if (shots) await page.screenshot({ path: join(shots, `detective-side-${width}x${height}-${name}.png`) });
    };
    const noScroll = async (what) => {
      const scroll = await page.evaluate(() => document.scrollingElement.scrollHeight - innerHeight);
      if (scroll > 1) fail(`detective ${label} ${what}: the page scrolls ${scroll} px`);
    };
    await page.goto(base);
    await page.waitForSelector('.case-card');
    await check(page, `${label} cases`);
    await page.locator('.case-card[data-kind="story"]').first().click();
    await page.waitForSelector('.intro');
    await check(page, `${label} story`);
    await shot('1-story');
    await page.locator('.intro .btn--primary').click();
    await page.waitForSelector('.room__scroll .scene');
    await page.waitForFunction(() => Number(document.querySelector('.room__scroll .scene').getAttribute('width')) > 0);
    await check(page, `${label} room`);
    await noScroll('room');
    const room = await page.evaluate(() => document.querySelector('.room__scroll').getBoundingClientRect().height);
    if (room < height * 0.6) fail(`detective ${label}: the room is only ${Math.round(room)} px tall`);
    await page.locator('.panel__head .btn').click();
    await findEverything(page, true, label);
    await page.waitForSelector('.panel__end .btn--primary');
    await check(page, `${label} everything found`);
    await noScroll('everything found');
    const way = await page.evaluate(() => {
      const b = document.querySelector('.panel__end .btn--primary').getBoundingClientRect();
      const e = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2);
      return b.bottom <= innerHeight + 1 && !!e?.closest('.panel__end');
    });
    if (!way) fail(`detective ${label}: once all is found, the way to the suspects is not in view`);
    await shot('2-found');
    await page.locator('.panel__end .btn--primary').click();
    await page.waitForSelector('.people');
    await check(page, `${label} suspects`);
    const people = await page.evaluate(() => [...document.querySelectorAll('.person')].every((p) => p.getBoundingClientRect().bottom <= innerHeight + 1));
    if (!people && height >= 340) fail(`detective ${label}: not every person is in view on the suspects' screen`);
    await shot('3-suspects');
    await page.locator('.person').nth(0).click();
    await page.waitForSelector('dialog[open]');
    await check(page, `${label} a person`);
    await page.locator('dialog[open] .btn--primary').click();
    await page.waitForFunction(() => document.querySelector('dialog[open] .person-card__note')?.textContent.trim());
    await page.locator('dialog[open] .btn--ghost').first().click();
    await page.locator('.person').nth(1).click();
    await page.locator('dialog[open] .btn--ghost').nth(1).click();
    await page.locator('.person').nth(2).click();
    await page.locator('dialog[open] .btn--primary').click();
    await page.waitForSelector('.result');
    await check(page, `${label} solved`);
    await shot('4-solved');
    if (harder.length && width === 740) {
      // a harder case from its suspects to the end (its room is the same as above)
      await page.locator('.result .btn--primary').click();
      await page.waitForSelector('.case-card');
      await page.locator('.case-card[data-kind="story"]').nth(harder.at(-1)).click();
      await page.waitForSelector('.intro');
      await check(page, `${label} harder story`);
      await page.locator('.intro .btn--primary').click();
      await page.waitForSelector('.room__scroll .scene');
      await page.evaluate(() => {
        const key = Object.keys(localStorage).find((k) => k.includes(':case:') && JSON.parse(localStorage.getItem(k)).stage === 'search');
        const saved = JSON.parse(localStorage.getItem(key));
        saved.found = [...document.querySelectorAll('.room__scroll [data-thing]')].map((e) => e.getAttribute('data-thing'));
        saved.stage = 'suspects';
        localStorage.setItem(key, JSON.stringify(saved));
      });
      await settled(page);
      await page.reload();
      await page.waitForSelector('.people');
      await check(page, `${label} harder suspects`);
      const inView = await page.evaluate(() => [...document.querySelectorAll('.person')].every((p) => p.getBoundingClientRect().bottom <= innerHeight + 1));
      if (!inView && height >= 340) fail(`detective ${label}: in a harder case not every person is in view beside what is known`);
      await shot('5-harder');
      await playHarder(page, `${label} harder`, (what) => check(page, what));
    }
    await ctx.close();
  }

  // ---------- large system text ----------
  for (const [width, height, size] of [
    [320, 640, 150],
    [390, 844, 200],
    [1366, 768, 200],
  ]) {
    const label = `${width}×${height} text ${size}%`;
    const ctx = await browser.newContext({ viewport: { width, height }, locale: 'uk-UA', isMobile: width < 768, hasTouch: width < 1024 });
    const page = await ctx.newPage();
    await page.addInitScript((s) => {
      document.addEventListener('DOMContentLoaded', () => {
        const style = document.createElement('style');
        style.textContent = `html { font-size: ${s}% !important; }`;
        document.head.append(style);
      });
    }, size);
    await page.goto(base);
    await page.waitForSelector('.case-card');
    await check(page, `${label} cases`);
    await page.locator('.case-card[data-kind="story"]').first().click();
    await page.waitForSelector('.intro');
    await check(page, `${label} story`);
    await page.locator('.intro .btn--primary').click();
    await page.waitForSelector('.room__scroll .scene');
    await check(page, `${label} room`);
    const roomHeight = await page.evaluate(() => document.querySelector('.room__scroll').getBoundingClientRect().height);
    if (roomHeight < 150) fail(`detective ${label}: the room is only ${Math.round(roomHeight)} px tall`);
    await findEverything(page, width < 1024, label);
    await page.locator('.panel__end .btn--primary').click();
    await page.waitForSelector('.people');
    await check(page, `${label} suspects`);
    await page.locator('.person').nth(0).click();
    await check(page, `${label} a person`);
    await ctx.close();
  }
  return `${SIZES.length} sizes × ${LOOKS.length} looks through a whole case and through ${harder.length} harder ones from the suspects on, ${stories} story cases and ${searches} rooms of free search, the case of the day, a reload, keyboard, large text, phones on their side`;
}
