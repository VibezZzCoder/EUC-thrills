/*! EUC Thrills — (c) 2026 VibezZzCoder — MIT — https://github.com/VibezZzCoder/EUC-thrills */
import { expect, test, type Page } from '@playwright/test';
import { bootToTitle, collectErrors } from './harness.ts';

/**
 * Setting up a controller the browser does not vouch for (PLANS §52), through
 * the real page with a made-up one. What a movement means is proven headless
 * in `src/input/padSetup.test.ts`; this is the way a player goes.
 */

const RECORD = 'euc-thrills.v1.controllers';

interface FakePad {
  index: number; id: string; connected: boolean; mapping: string;
  axes: number[]; buttons: { pressed: boolean; value: number }[];
}
interface PadWindow { pads: (FakePad | null)[] }

/** A radio remote: axis 2 and the switches stay where they are left, axis 1 is the stick to ride with. */
async function plugRemote(page: Page, standardBeside = false): Promise<void> {
  await page.addInitScript((beside) => {
    const buttons = (count: number) => Array.from({ length: count }, () => ({ pressed: false, value: 0 }));
    const pads: unknown[] = [{
      index: 0, id: 'RC Remote Joystick (Vendor: 0000 Product: 0001)', connected: true, mapping: '',
      axes: [0, 0.01, -1, 0, -1, 0, 0, 0], buttons: buttons(24),
    }];
    if (beside) pads.push({ index: 1, id: 'fake standard pad', connected: true, mapping: 'standard', axes: [0, 0, 0, 0], buttons: buttons(17) });
    (window as unknown as { pads: unknown[] }).pads = pads;
    navigator.getGamepads = () => pads as never;
  }, standardBeside);
}

const axis = (page: Page, index: number, value: number): Promise<void> => page.evaluate(([i, v]) => {
  (window as unknown as PadWindow).pads[0]!.axes[i] = v;
}, [index, value]);
const button = (page: Page, index: number, on: boolean, pad = 0): Promise<void> => page.evaluate(([i, down, p]) => {
  (window as unknown as PadWindow).pads[p as number]!.buttons[i as number] = { pressed: down as boolean, value: down ? 1 : 0 };
}, [index, on, pad] as const);

const question = (page: Page) => page.locator('[data-pad="question"]');
const hint = (page: Page) => page.locator('[data-pad="hint"]');
const inPanel = (page: Page, action: string) => page.locator(`.euc-menu--pad-setup [data-menu="${action}"]`);
const record = (page: Page): Promise<string | null> => page.evaluate((key) => localStorage.getItem(key), RECORD);
const frames = (page: Page): Promise<void> => page.evaluate(() => new Promise<void>((resolve) => {
  requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
}));

type Shot = (name: string) => Promise<void>;
const PICTURES = process.env.EUC_PAD_PICTURES;
const shooter = (page: Page, size: string): Shot => async (name) => {
  if (PICTURES) await page.screenshot({ path: `${PICTURES}/${size}-${name}.png` });
};

/** Every question of a first time through, answered on the remote. Ends in "Try it". */
async function answerAll(page: Page, shot: Shot): Promise<void> {
  await expect(question(page)).toHaveText(/Move a stick or press a button/);
  await shot('01-find');
  await button(page, 23, true);
  await expect(question(page)).toHaveText(/Let go of everything|Push the stick forward/);
  await button(page, 23, false);

  await expect(question(page)).toHaveText(/Push the stick forward/);
  await shot('02-forward');
  await axis(page, 1, 0.9);
  await expect(hint(page)).toHaveText(/Now let go/);
  await shot('03-now-let-go');
  await axis(page, 1, 0.01);

  // The same stick for steering is refused, in words.
  await expect(question(page)).toHaveText(/to the right/);
  await axis(page, 1, 0.9);
  await expect(hint(page)).toHaveText(/Now let go/);
  await axis(page, 1, 0.01);
  await expect(hint(page)).toHaveText('That is your forward and back already');
  await expect(inPanel(page, 'pad-use')).toBeHidden();
  await shot('04-taken');
}

async function answerRest(page: Page, shot: Shot): Promise<void> {
  await expect(question(page)).toHaveText(/to the right/);
  await axis(page, 0, 1);
  await expect(hint(page)).toHaveText(/Now let go/);
  await axis(page, 0, 0);

  await expect(question(page)).toHaveText(/for HOP/);
  await shot('05-hop');
  await button(page, 4, true);
  await expect(hint(page)).toHaveText(/Now let go/);
  await button(page, 4, false);

  // CHARGE on a switch that stays.
  await expect(question(page)).toHaveText(/for CHARGE/);
  await axis(page, 4, 1);
  await expect(question(page)).toHaveText(/for PAUSE/, { timeout: 8000 });
}

/** From Settings to the question for HOP, without the detours. */
async function toHop(page: Page): Promise<void> {
  await page.locator('.euc-menu--settings [data-menu="pad-setup"]').click();
  await toHopFromFind(page);
}
async function toHopFromFind(page: Page): Promise<void> {
  await expect(question(page)).toHaveText(/Move a stick/);
  await frames(page);
  await button(page, 23, true);
  await expect(question(page)).toHaveText(/Let go|forward/);
  await button(page, 23, false);
  for (const [words, index] of [[/forward/, 1], [/to the right/, 0]] as const) {
    await expect(question(page)).toHaveText(words);
    await axis(page, index, 1);
    await expect(hint(page)).toHaveText(/Now let go/);
    await axis(page, index, 0);
  }
  await expect(question(page)).toHaveText(/for HOP/);
}
/** Down until it is seen, then up. */
async function answer(page: Page, index: number): Promise<void> {
  await expect(hint(page)).not.toHaveText('');
  await page.waitForTimeout(400);
  await button(page, index, true);
  await expect(hint(page)).toHaveText(/Now let go/);
  await button(page, index, false);
}

/** The stick all the way round, and what was not seen goes away. */
async function tryItOut(page: Page, shot: Shot): Promise<void> {
  await expect(question(page)).toHaveText('Try it');
  await expect(page.locator('[data-pad="unseen-brake"]')).toBeVisible();
  await expect(page.locator('[data-pad="unseen-brake"]')).toContainText('Not seen yet: braking');
  await shot('07-try-not-seen');
  // It sends nothing for a moment, so that a stick already held is no answer.
  await page.waitForTimeout(600);
  await axis(page, 1, -0.7);
  await expect(page.locator('[data-pad="unseen-brake"]')).toBeHidden();
  await axis(page, 1, 0.01);
  await axis(page, 0, -1);
  await expect(page.locator('[data-pad="unseen-left"]')).toBeHidden();
  await button(page, 4, true);
  await expect(page.locator('[data-pad-row="hop"]')).toHaveAttribute('data-on', 'true');
  await shot('08-try-lit');
  await axis(page, 0, 0);
  await button(page, 4, false);
}

/** Forward, a brake and a hop, on the controller alone. */
async function ride(page: Page): Promise<{ fast: number; braked: number; hopped: boolean; device: string }> {
  await page.waitForFunction(() => window.game.snapshot().app.acceptsRideInput);
  // The controller sends nothing for a moment after it comes.
  await page.waitForTimeout(600);
  return page.evaluate(async () => {
    const game = window.game;
    const pad = (window as unknown as { pads: { axes: number[]; buttons: { pressed: boolean; value: number }[] }[] }).pads[0];
    const frame = () => new Promise<void>((resolve) => { requestAnimationFrame(() => requestAnimationFrame(() => resolve())); });
    game.loop.setRunning(false);
    game.clearActions();
    pad.axes[1] = 0.9;
    await frame();
    game.advance(480);
    const fast = game.snapshot().euc.speed;
    pad.axes[1] = -0.7;
    await frame();
    game.advance(60);
    const braked = game.snapshot().euc.speed;
    pad.axes[1] = 0.01;
    await frame();
    const before = game.snapshot().euc.hops;
    pad.buttons[4] = { pressed: true, value: 1 };
    await frame();
    game.advance(40);
    pad.buttons[4] = { pressed: false, value: 0 };
    await frame();
    game.advance(60);
    const hopped = game.snapshot().euc.hops > before;
    const device = game.snapshot().touch.promptDevice;
    game.loop.setRunning(true);
    return { fast, braked, hopped, device };
  });
}

test.describe('a made-up remote on a desktop', () => {
  test('controller: set up by keyboard alone, ridden, kept over a reload, and forgotten', async ({ page }) => {
    test.setTimeout(180_000);
    const errors = collectErrors(page);
    const shot = shooter(page, 'desktop');
    await plugRemote(page);
    await bootToTitle(page);

    // The title says nothing of it; Settings does.
    await expect(page.locator('.euc-menu--title')).not.toContainText('not set up');
    await page.locator('.euc-menu--title [data-menu="settings"]').focus();
    await page.keyboard.press('Enter');
    await expect(page.locator('[data-menu="gamepad-status"]')).toHaveText(/not set up yet/);
    const door = page.locator('.euc-menu--settings [data-menu="pad-setup"]');
    await door.focus();
    await shot('00-settings');
    await page.keyboard.press('Enter');

    // On the heading: Enter presses nothing, and Tab stays inside both ways.
    const heading = page.locator('#euc-pad-heading');
    await expect(heading).toBeFocused();
    await page.keyboard.press('Enter');
    expect(await page.evaluate(() => window.game.snapshot().app)).toMatchObject({ state: 'settings', menu: 'padSetup' });
    await page.keyboard.press('Shift+Tab');
    await expect(inPanel(page, 'pad-back')).toBeFocused();
    await heading.focus();
    await page.keyboard.press('Tab');
    await expect(inPanel(page, 'pad-any')).toBeFocused();

    await answerAll(page, shot);
    // The button that had the focus is gone.
    await expect(heading).toBeFocused();
    await page.keyboard.press('Tab');
    await page.keyboard.press('Tab');
    await expect(inPanel(page, 'pad-another')).toBeFocused();
    await page.keyboard.press('Enter');
    await answerRest(page, shot);
    await shot('06-pause');

    // PAUSE is left out, with a key.
    await page.waitForTimeout(800);
    await inPanel(page, 'pad-skip').focus();
    await page.keyboard.press('Enter');
    await tryItOut(page, shot);

    // CHARGE was learned as a switch, and one can say otherwise.
    const charge = page.locator('[data-pad-row="charge"]');
    await expect(charge.locator('[data-pad-latches="true"]')).toHaveAttribute('aria-pressed', 'true');
    await charge.locator('[data-pad-latches="false"]').focus();
    await page.keyboard.press('Enter');
    await expect(charge.locator('[data-pad-latches="false"]')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('[data-pad-row="pause"]')).toContainText('nothing yet');

    expect(await record(page), 'nothing is saved before Keep').toBeNull();
    await heading.focus();
    for (let i = 0; i < 3; i += 1) await page.keyboard.press('Shift+Tab');
    await expect(inPanel(page, 'pad-keep')).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(door).toBeFocused();
    await expect(page.locator('.euc-pads__name')).toHaveText('RC Remote Joystick');
    await expect(page.locator('[data-menu="gamepad-status"]')).toHaveText(/Gamepad connected/);
    await shot('09-kept');

    // Escape in a second set-up leaves the record as it was, at the first page and later.
    const kept = await record(page);
    expect(kept).not.toBeNull();
    await page.locator('[data-menu="pad-again"]').focus();
    await page.keyboard.press('Enter');
    await page.keyboard.press('Escape');
    await expect(door).toBeFocused();
    await page.keyboard.press('Enter');
    await frames(page);
    await button(page, 23, true);
    await expect(question(page)).toHaveText(/Let go|forward/);
    await button(page, 23, false);
    await expect(question(page)).toHaveText(/forward/);
    await page.keyboard.press('Escape');
    expect(await page.evaluate(() => window.game.snapshot().app)).toMatchObject({ state: 'settings', menu: 'settings' });
    expect(await record(page)).toBe(kept);

    await page.keyboard.press('Escape');
    await page.locator('.euc-menu--title [data-menu="start"]').focus();
    await page.keyboard.press('Enter');
    const first = await ride(page);
    expect(first.fast).toBeGreaterThan(3);
    expect(first.braked).toBeLessThan(first.fast - 0.5);
    expect(first.hopped).toBe(true);
    expect(first.device).toBe('taught');

    await page.reload();
    await page.waitForFunction(() => typeof window.game === 'object' && window.game.snapshot().loop.frames > 0);
    await expect(page.locator('#boot')).toBeHidden();
    await page.locator('.euc-menu--title [data-menu="start"]').click();
    const again = await ride(page);
    expect(again.fast).toBeGreaterThan(3);
    expect(again.hopped).toBe(true);

    // The HOP of a taught controller works a menu; then Forget makes it a stranger again.
    await page.keyboard.press('Escape');
    await expect(page.locator('.euc-stranger')).toBeHidden();
    await page.locator('.euc-menu--pause [data-menu="settings"]').focus();
    await page.waitForTimeout(500);
    await button(page, 4, true);
    await frames(page);
    await button(page, 4, false);
    await page.waitForFunction(() => window.game.snapshot().app.state === 'settings');
    await page.locator('[data-menu="pad-forget"]').click();
    await expect(page.locator('.euc-pads__row')).toHaveCount(0);
    await expect(door).toBeFocused();
    await expect(page.locator('[data-menu="gamepad-status"]')).toHaveText(/not set up yet/);
    expect(JSON.parse((await record(page))!).pads).toEqual([]);

    // The pause card's line: gone after one answer.
    await page.keyboard.press('Escape');
    await expect(page.locator('.euc-stranger')).toBeVisible();
    await shot('10-pause-line');
    await page.locator('[data-menu="pad-not-now"]').click();
    await expect(page.locator('.euc-stranger')).toBeHidden();
    await expect(page.locator('.euc-menu--pause [data-menu="resume"]')).toBeFocused();
    expect(errors).toEqual([]);
  });

  test('controller: HOP warns before it is skipped, a held key skips nothing, and another pad keeps B', async ({ page }) => {
    await plugRemote(page, true);
    await bootToTitle(page);
    await page.evaluate(() => window.game.setAppState('settings'));
    // The pad in the player's hands works, and the line says so first.
    const status = page.locator('[data-menu="gamepad-status"]');
    await expect(status).toHaveText(/^Gamepad connected\..*Another controller is not set up yet\.$/);
    await toHop(page);
    await page.waitForTimeout(800);
    await inPanel(page, 'pad-skip').focus();
    // Held down, the browser repeats the key: one warning, and no more.
    await page.keyboard.down('Enter');
    for (let i = 0; i < 12; i += 1) { await page.waitForTimeout(80); await page.keyboard.down('Enter'); }
    await expect(hint(page)).toHaveText(/Without HOP/);
    await expect(question(page)).toHaveText(/for HOP/);
    await page.keyboard.up('Enter');
    await shooter(page, 'desktop')('11-without-hop');
    await page.waitForTimeout(800);
    await page.keyboard.press('Enter');
    await expect(question(page)).toHaveText(/for CHARGE/);

    // B on the standard pad beside it leaves, one panel at a time.
    await button(page, 1, true, 1);
    await expect(page.locator('.euc-menu--pad-setup')).toBeHidden();
    expect(await page.evaluate(() => window.game.snapshot().app.state)).toBe('settings');
    expect(await record(page)).toBeNull();
    await button(page, 1, false, 1);

    // Kept beside the pad that rides: the line says why it does nothing, also the second time.
    for (const time of ['first', 'again']) {
      if (time === 'first') await toHop(page);
      else {
        await page.locator('[data-menu="pad-again"]').click();
        await toHopFromFind(page);
      }
      await answer(page, 4);
      for (const words of [/for CHARGE/, /for PAUSE/]) {
        await expect(question(page)).toHaveText(words);
        await page.waitForTimeout(800);
        await inPanel(page, 'pad-skip').click();
      }
      await expect(question(page)).toHaveText('Try it');
      await inPanel(page, 'pad-keep').click();
      await expect(status).toHaveText(/^Two controllers are connected/);
      await page.waitForTimeout(500);
      await expect(status, time).toHaveText(/^Two controllers are connected/);
    }
  });

  test('controller: the pause card does not call the pad in hand a stranger', async ({ page }) => {
    await plugRemote(page, true);
    await bootToTitle(page);
    await page.evaluate(() => { window.game.setAppState('freeRide'); window.game.setAppState('paused'); });
    await expect(page.locator('.euc-stranger__words')).toHaveText('Another controller is not set up yet.');
    await shooter(page, 'desktop')('14-pause-beside');
    // A on Resume: the ride goes on, and nobody hopped.
    await page.locator('.euc-menu--pause [data-menu="resume"]').focus();
    await button(page, 0, true, 1);
    await page.waitForFunction(() => window.game.snapshot().app.state === 'freeRide');
    await page.waitForTimeout(400);
    expect(await page.evaluate(() => window.game.snapshot().euc.hops)).toBe(0);
    // Its own unplugging leaves only the one nobody set up.
    await page.evaluate(() => { (window as unknown as PadWindow).pads[1]!.connected = false; });
    await page.evaluate(() => window.game.setAppState('paused'));
    await expect(page.locator('.euc-stranger__words')).toHaveText('This controller is not set up yet.');
  });

  test('controller: one press loses no answers, and a lost HOP is told', async ({ page }) => {
    test.setTimeout(120_000);
    const shot = shooter(page, 'desktop');
    await plugRemote(page);
    await bootToTitle(page);
    await page.evaluate(() => window.game.setAppState('settings'));
    await toHop(page);
    await expect(inPanel(page, 'pad-back')).toHaveText('Cancel');
    await answer(page, 4);
    // The same button for CHARGE takes it away from HOP.
    await expect(question(page)).toHaveText(/for CHARGE/);
    await answer(page, 4);
    await expect(hint(page)).toHaveText('That is HOP already');
    await inPanel(page, 'pad-use').click();
    await expect(question(page)).toHaveText(/for PAUSE/);
    await page.waitForTimeout(800);
    await inPanel(page, 'pad-skip').click();
    await expect(question(page)).toHaveText('Try it');
    const box = page.locator('[data-pad="without-hop"]');
    await expect(box).toContainText('Without HOP this controller cannot choose things in menus');
    await shot('15-try-without-hop');

    // Out of a row: Back, Escape held down, and only then out of the set-up.
    const row = (name: string) => page.locator(`[data-pad-row="${name}"]`);
    await row('reset').locator('[data-menu="pad-row"]').click();
    await expect(question(page)).toHaveText(/for RESET/);
    await expect(inPanel(page, 'pad-back')).toHaveText('Back');
    await shot('16-one-row');
    await inPanel(page, 'pad-back').click();
    await expect(question(page)).toHaveText('Try it');
    await expect(row('reset').locator('[data-menu="pad-row"]')).toBeFocused();
    await row('charge').locator('[data-menu="pad-row"]').click();
    await page.keyboard.down('Escape');
    await page.keyboard.down('Escape');
    await page.keyboard.up('Escape');
    await expect(question(page)).toHaveText('Try it');
    await expect(row('charge')).toContainText('Button 5');

    // HOP from the box; the warning goes.
    await box.locator('button').click();
    await expect(question(page)).toHaveText(/for HOP/);
    await answer(page, 5);
    await expect(question(page)).toHaveText('Try it');
    await expect(box).toBeHidden();

    // Clearing everything takes two presses, and a double-click is one.
    await inPanel(page, 'pad-over').dblclick();
    await expect(inPanel(page, 'pad-over')).toHaveText('Clear all?');
    await expect(hint(page)).toHaveText(/clears every answer/);
    await shot('17-clear-all');
    await inPanel(page, 'pad-wrong').click();
    await expect(inPanel(page, 'pad-over')).toHaveText('Start over');
    await expect(question(page)).toHaveText('Try it');
    await page.waitForTimeout(600);
    await inPanel(page, 'pad-wrong').click();
    await expect(question(page)).toHaveText(/Move a stick/);
    await inPanel(page, 'pad-back').click();
    await expect(page.locator('.euc-menu--settings')).toBeVisible();
    expect(await record(page)).toBeNull();
  });

  test('controller: with a seat waiting for a pad, Enter in the set-up presses the button', async ({ page }) => {
    await plugRemote(page);
    await bootToTitle(page);
    await page.evaluate(() => window.game.setAppState('settings'));
    await page.locator('.euc-menu--settings [data-menu="pad-setup"]').click();
    await expect(question(page)).toHaveText(/Move a stick/);
    await page.evaluate(() => window.game.beginClaiming());
    await inPanel(page, 'pad-any').focus();
    await page.keyboard.press('Enter');
    await expect(hint(page)).toHaveText(/Every controller counts now/);
    expect(await page.evaluate(() => window.game.claimedDevices())).toEqual([null]);
    await page.keyboard.press('Escape');
    await expect(page.locator('.euc-menu--pad-setup')).toBeHidden();
    // Outside it, the window is as it was: the press is a seat.
    await page.keyboard.press('Enter');
    expect(await page.evaluate(() => window.game.claimedDevices())).toEqual(['keyboard']);
  });
});

test.describe('Try it on small phones', () => {
  test.use({ viewport: { width: 320, height: 568 }, hasTouch: true, isMobile: true });

  test('controller: what is not seen yet does not cover the picture', async ({ page }) => {
    await plugRemote(page);
    await bootToTitle(page);
    await page.evaluate(() => window.game.setAppState('settings'));
    await toHop(page);
    // HOP takes two presses: the first one warns.
    for (const words of [/for HOP/, /for CHARGE/, /for PAUSE/, 'Try it']) {
      await page.waitForTimeout(800);
      await inPanel(page, 'pad-skip').click();
      await expect(question(page)).toHaveText(words);
    }
    for (const [width, height] of [[320, 568], [360, 640], [375, 667], [390, 844]] as const) {
      await page.setViewportSize({ width, height });
      await page.locator('.euc-menu--pad-setup').evaluate((menu) => { menu.scrollTop = 0; });
      const at = await page.evaluate(() => {
        const box = (selector: string) => document.querySelector(selector)!.getBoundingClientRect();
        const ends = [...document.querySelectorAll<HTMLElement>('.euc-pad__actions button')].filter((node) => node.offsetParent !== null);
        const covered = [...document.querySelectorAll('.euc-pad__row')].filter((row) => {
          const words = document.createRange();
          words.selectNodeContents(row.querySelector('.euc-pad__job')!);
          const name = words.getBoundingClientRect(), source = row.querySelector('.euc-pad__source')!.getBoundingClientRect();
          return name.right > source.left && name.bottom > source.top + 1;
        }).length;
        return {
          covered,
          picture: box('.euc-pad__picture').bottom, end: box('.euc-pad__end').top, rows: box('[data-pad-row="forward"]').bottom,
          tops: new Set(ends.map((node) => Math.round(node.getBoundingClientRect().top))).size,
          wide: ends.every((node) => node.scrollWidth <= node.clientWidth), count: ends.length,
        };
      });
      await shooter(page, `small-${width}`)('try');
      expect(at.end, `${width}x${height}: the notes start below the picture`).toBeGreaterThanOrEqual(at.picture);
      expect(at.picture, `${width}x${height}: and the picture is on the glass`).toBeLessThanOrEqual(height);
      expect(at.covered, `${width}x${height}: names under their controls`).toBe(0);
      expect({ tops: at.tops, wide: at.wide, count: at.count }).toEqual({ tops: 1, wide: true, count: 3 });
      await inPanel(page, 'pad-keep').scrollIntoViewIfNeeded();
      await shooter(page, `small-${width}`)('try-end');
    }
  });
});

test.describe('the same on an upright phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test('controller: set up by touch alone, every button in reach', async ({ page }) => {
    test.setTimeout(180_000);
    const shot = shooter(page, 'phone');
    await plugRemote(page);
    await bootToTitle(page);
    await page.locator('.euc-menu--title [data-menu="settings"]').tap();
    const door = page.locator('.euc-menu--settings [data-menu="pad-setup"]');
    await door.scrollIntoViewIfNeeded();
    await shot('00-settings');
    await door.tap();
    await answerAll(page, shot);
    await inPanel(page, 'pad-another').tap();
    await answerRest(page, shot);
    await shot('06-pause');
    await page.waitForTimeout(800);
    await inPanel(page, 'pad-skip').tap();
    await tryItOut(page, shot);

    const small = await page.locator('.euc-menu--pad-setup').evaluate((menu) => [...menu.querySelectorAll('button')]
      .filter((node) => node.offsetParent !== null)
      .map((node) => ({ words: node.textContent, box: node.getBoundingClientRect() }))
      .filter(({ box }) => box.height < 43.5 || box.left < 0 || box.right > innerWidth)
      .map(({ words, box }) => `${words} ${Math.round(box.width)}x${Math.round(box.height)} at ${Math.round(box.left)}`));
    expect(small, 'finger-sized, and on the screen').toEqual([]);
    // On its side the bar does not stay, and Keep is still a scroll away.
    await page.setViewportSize({ width: 844, height: 390 });
    await shot('12-on-its-side');
    await inPanel(page, 'pad-keep').scrollIntoViewIfNeeded();
    await expect(inPanel(page, 'pad-keep')).toBeInViewport({ ratio: 1 });
    await shot('13-on-its-side-end');
    await page.setViewportSize({ width: 390, height: 844 });
    await inPanel(page, 'pad-keep').scrollIntoViewIfNeeded();
    await shot('09-try-end');
    await inPanel(page, 'pad-keep').tap();
    await expect(page.locator('.euc-pads__name')).toHaveText('RC Remote Joystick');
    await shot('10-kept');

    await page.locator('.euc-menu--settings [data-menu="back"]').tap();
    await page.locator('.euc-menu--title [data-menu="start"]').tap();
    const ridden = await ride(page);
    expect(ridden.fast).toBeGreaterThan(3);
    expect(ridden.braked).toBeLessThan(ridden.fast - 0.5);
    expect(ridden.hopped).toBe(true);
  });
});
