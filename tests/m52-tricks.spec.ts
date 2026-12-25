/*! EUC Thrills — (c) 2026 VibezZzCoder — MIT — https://github.com/VibezZzCoder/EUC-thrills */
import { mkdirSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { bootToTitle, collectErrors } from './harness.ts';
import { OPTIONS_KEY } from '../src/app/options.ts';
import { CINEMATIC_CAMERA } from '../src/data/tuning.ts';
import { STORAGE_PREFIX } from '../src/platform/storage.ts';

/**
 * Riding one-footed, sitting, the held air poses, the small name line and the
 * tricks list, in the game itself (`docs/PLANS.md` §52, steps 2 to 4). Their
 * rules are headless (`app/airPoses.test.ts`, `app/groundFoot.test.ts`,
 * `ui/trickLine.test.ts`, `ui/trickList.test.ts`); a browser shows that the
 * buttons reach them, where they stand on the glass, and what is saved.
 */

const SCREENS = 'test-results/tricks-2026-12-25/screens';

/** Foundry Yard with the first-ride prompts behind them, unless `fresh`. */
async function yard(page: Page, fresh = false): Promise<void> {
  await page.addInitScript(([key, seen]) => {
    if (localStorage.getItem(key) === null) localStorage.setItem(key, seen);
  }, [`${STORAGE_PREFIX}${OPTIONS_KEY}`, JSON.stringify(fresh ? {} : { seenPrompts: ['ride', 'brake', 'hop'] })]);
  await bootToTitle(page, 'level=skatepark');
  await page.evaluate(() => window.game.loop.setRunning(false));
}

const ride = (page: Page, seconds = 2.5): Promise<void> => page.evaluate((time) => {
  window.game.setAppState('freeRide');
  for (let t = 0; t < time; t += 0.1) window.game.advance(12);
}, seconds);

/** Hop at the opener's foot with HOP kept, and stop the clock `after` seconds from the press. */
function keepHop([seat, after]: [number, number]) {
  const game = window.game;
  const { x, y, z } = game.levelPlan.spawn.position;
  game.placeRider({ x: x + 15, y, z }, Math.PI / 2, seat, 6);
  game.setActionsFor(seat, { hop: true, hopHeld: true });
  const landing: string[] = [];
  let highest = 0;
  for (let step = 0; step < after * 120; step += 6) {
    game.advance(6);
    const shot = game.snapshotFor(seat);
    highest = Math.max(highest, shot.tricks.pose.oneFoot);
    landing.push(shot.tricks.glass.name);
  }
  const shot = game.snapshotFor(seat);
  return { highest, ground: shot.tricks.pose.ground, name: landing.find((name) => name !== '') ?? '', now: shot.tricks.glass.name, ticks: shot.tricks.glass.ticks, crashed: shot.euc.crashed };
}

async function box(page: Page, selector: string) {
  const found = await page.locator(selector).boundingBox();
  if (found === null) throw new Error(`${selector} is not on screen`);
  return found;
}

const apart = (a: { x: number; y: number; width: number; height: number }, b: typeof a): boolean =>
  a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y;

test.beforeAll(() => { mkdirSync(SCREENS, { recursive: true }); });

test('desktop: the list opens, points at the opener, folds by key and button, and its ticks survive', async ({ page }) => {
  const errors = collectErrors(page);
  await yard(page);
  await ride(page);
  const list = page.locator('[data-hud="tricks"]');
  await expect(list).toHaveAttribute('data-mode', 'open');
  await expect(list).toContainText('TRICKS 0/5');
  await expect(page.locator('.euc-hud__tricks-way'), 'the opener, dead ahead').toHaveText('Ramp ↑ 25 m');
  await page.screenshot({ path: `${SCREENS}/desktop-list.png` });

  await page.keyboard.press('KeyT');
  await page.evaluate(() => window.game.advance(4));
  await expect(list).toHaveAttribute('data-mode', 'folded');
  await page.screenshot({ path: `${SCREENS}/desktop-folded.png` });
  await page.locator('[data-hud="tricks-fold"]').click();
  await page.evaluate(() => window.game.advance(4));
  await expect(list).toHaveAttribute('data-mode', 'open');
  // Nothing but the button takes a click, and the button never keeps the focus: Space is HOP.
  const under = await page.evaluate(() => {
    const row = document.querySelector('[data-trick="tuck"]')!.getBoundingClientRect();
    return {
      row: document.elementFromPoint(row.x + row.width / 2, row.y + row.height / 2)?.closest('.euc-hud') === null,
      focus: document.activeElement === document.body,
    };
  });
  expect(under).toEqual({ row: true, focus: true });

  const kept = await page.evaluate(keepHop, [0, 1.6] as [number, number]);
  expect(kept.crashed).toBe(false);
  expect(kept.highest).toBeGreaterThan(0.9);
  expect(kept.ground, 'the foot stays off on the ground').toBeGreaterThan(0.9);
  expect(kept.name).toBe('One foot · keep holding');
  expect(kept.ticks).toBe(4);
  await expect(page.locator('[data-hud="named"]')).toBeVisible();
  await page.screenshot({ path: `${SCREENS}/desktop-one-foot-name.png` });
  await expect(page.locator('.euc-hud__tricks-way')).toHaveCount(0);

  await bootToTitle(page, 'level=skatepark');
  await page.evaluate(() => window.game.loop.setRunning(false));
  await ride(page);
  await expect(list).toContainText('TRICKS 1/5');
  expect(errors).toEqual([]);
});

/** Hold CHARGE at 9 m/s from the start: how far down after .5 s, after 2.2 s, and let go again. */
function sitDown(game: typeof window.game): number[] {
  const { position, headingY } = game.levelPlan.spawn;
  game.placeRider({ ...position }, headingY, 0, 9);
  game.setActionsFor(0, { crouch: true, throttle: 0.2 });
  const out: number[] = [];
  for (const steps of [60, 200]) {
    game.advance(steps);
    out.push(game.snapshot().tricks.pose.shares.sit);
  }
  game.setActionsFor(0, { crouch: false, throttle: 0 });
  game.advance(60);
  return [...out, game.snapshot().tricks.pose.shares.sit];
}

test('a rider sits at speed in every kind of ride, and never while a count runs', async ({ page }) => {
  const errors = collectErrors(page);
  await page.addInitScript(`window.sitDown = ${sitDown.toString()}`);
  const sit = (start: 'freeRide' | 'startTrickRun' | 'startKnockabout' | 'startTimeTrial') => page.evaluate((mode) => {
    const game = window.game;
    game.setAppState('title');
    if (mode === 'freeRide') game.setAppState('freeRide'); else game[mode]();
    game.advance(2);
    const shares = (window as unknown as { sitDown(game: typeof window.game): number[] }).sitDown(game);
    return { state: game.snapshot().app.state, shares };
  }, start);
  await yard(page);
  expect(await sit('freeRide')).toEqual({ state: 'freeRide', shares: [0, 1, 0] });
  expect(await sit('startTrickRun')).toEqual({ state: 'trickRun', shares: [0, 1, 0] });
  await page.evaluate(() => {
    const game = window.game;
    game.setAppState('title');
    game.setAppState('freeRide');
    game.setActionsFor(0, { crouch: true, throttle: 0.2 });
    game.advance(290);
  });
  await page.screenshot({ path: `${SCREENS}/desktop-sitting.png` });

  await bootToTitle(page, 'level=generated&seed=amber-arch');
  await page.evaluate(() => window.game.loop.setRunning(false));
  expect(await sit('startKnockabout')).toEqual({ state: 'knockabout', shares: [0, 1, 0] });
  expect(await sit('startTimeTrial')).toEqual({ state: 'challenge', shares: [0, 1, 0] });

  // A bout of three (two have no count): held through the whole count, and only the ride counts toward the seat.
  await bootToTitle(page, 'level=generated&seed=amber-arch');
  await page.evaluate(() => {
    window.game.loop.setRunning(false);
    window.game.spawnSecondRider();
    window.game.spawnSecondRider();
    window.game.startKnockabout();
  });
  await page.waitForFunction(() => window.game.snapshot().app.state === 'knockabout');
  const bout = await page.evaluate(() => {
    const game = window.game;
    game.loop.setRunning(false);
    game.setActionsFor(0, { crouch: true });
    let counted = 0;
    let most = 0;
    const counting = (): boolean => document.querySelector<HTMLElement>('[data-hud="count"]')?.hidden === false;
    const state = game.snapshot().app.state;
    game.advance(6);
    while (counting() && counted < 200) {
      counted += 1;
      most = Math.max(most, game.snapshotFor(0).tricks.pose.shares.sit);
      game.advance(6);
    }
    const atGo = game.snapshotFor(0).tricks.pose.shares.sit;
    game.advance(120);
    const soon = game.snapshotFor(0).tricks.pose.shares.sit;
    game.advance(150);
    return { state, phase: game.snapshot().match?.phase, counted, most, atGo, soon, later: game.snapshotFor(0).tricks.pose.shares.sit };
  });
  expect(bout.counted, JSON.stringify(bout)).toBeGreaterThan(20);
  await page.screenshot({ path: `${SCREENS}/three-players-bout-sitting.png` });
  expect(bout).toMatchObject({ most: 0, atGo: 0, soon: 0, later: 1 });
  expect(errors).toEqual([]);
});

test('a first ride has its prompts and no list beside them, and a hop from the seat is a full one', async ({ page }) => {
  await yard(page, true);
  await ride(page, 6);
  await expect(page.locator('[data-hud="prompt"]')).toBeVisible();
  await expect(page.locator('[data-hud="tricks"]')).toBeHidden();
  await page.screenshot({ path: `${SCREENS}/desktop-first-prompt.png` });
  const hops = await page.evaluate(() => {
    const game = window.game;
    const { x, y, z } = game.levelPlan.spawn.position;
    return [0.6, 3].map((held) => {
      game.setActionsFor(0, { crouch: false, hop: false });
      game.placeRider({ x, y, z }, Math.PI / 2, 0, 2);
      game.advance(30);
      game.setActionsFor(0, { crouch: true });
      game.advance(held * 120);
      const sit = game.snapshot().tricks.pose.shares.sit;
      game.setActionsFor(0, { crouch: true, hop: true });
      let top = 0;
      for (let step = 0; step < 80; step += 1) {
        game.advance(1);
        top = Math.max(top, game.snapshot().euc.airHeight);
      }
      return { sit, top };
    });
  });
  expect(hops[0].sit).toBe(0);
  expect(hops[1].sit).toBe(1);
  expect(hops[1].top).toBeCloseTo(hops[0].top, 2);
});

test('three players: one line for the keyboard seat, no names, and the riders still pose', async ({ page }) => {
  const errors = collectErrors(page);
  await yard(page);
  await page.evaluate(() => { window.game.spawnSecondRider(); window.game.spawnSecondRider(); });
  await ride(page, 3);
  const lists = page.locator('[data-hud="tricks"]:not([hidden])');
  await expect(lists).toHaveCount(1);
  await expect(lists).toHaveAttribute('data-mode', 'line');
  const kept = await page.evaluate(keepHop, [0, 1.3] as [number, number]);
  expect(kept.highest).toBeGreaterThan(0.9);
  expect(kept.name).toBe('');
  expect(kept.ticks).toBe(4);
  await page.screenshot({ path: `${SCREENS}/three-players.png` });
  expect(errors).toEqual([]);
});

test('two players: one list, for the keyboard seat, and each their own name line', async ({ page }) => {
  const errors = collectErrors(page);
  await yard(page);
  await page.evaluate(() => { window.game.spawnSecondRider(); });
  await ride(page, 3);
  const lists = page.locator('[data-hud="tricks"]:not([hidden])');
  await expect(lists).toHaveCount(1);
  await expect(lists).toHaveAttribute('data-mode', 'open');
  const kept = await page.evaluate(keepHop, [0, 1.3] as [number, number]);
  expect(kept.name).toBe('One foot · keep holding');
  await page.screenshot({ path: `${SCREENS}/two-players.png` });
  expect(apart(await box(page, '[data-seat="0"] [data-hud="named"]'), await box(page, '[data-seat="0"] [data-hud="tricks"]'))).toBe(true);
  expect(errors).toEqual([]);
});

for (const [name, width, height, standing, riding] of [
  ['phone-upright', 390, 844, 'open', 'line'],
  ['phone-sideways', 844, 390, 'line', 'line'],
] as const) {
  test.describe(name, () => {
    test.use({ viewport: { width, height }, hasTouch: true, isMobile: true });
    test(`${name}: the list keeps clear of the speed, the name and the thumbs`, async ({ page }) => {
      const errors = collectErrors(page);
      await yard(page);
      await ride(page);
      const list = page.locator('[data-hud="tricks"]');
      await expect(list).toHaveAttribute('data-mode', standing);
      await page.screenshot({ path: `${SCREENS}/${name}-standing.png` });
      const fold = await box(page, '[data-hud="tricks-fold"]');
      expect(Math.min(fold.width, fold.height)).toBeGreaterThanOrEqual(44);
      expect(apart(await box(page, '[data-hud="tricks"]'), await box(page, '.euc-hud__speed'))).toBe(true);

      const kept = await page.evaluate(keepHop, [0, 1.5] as [number, number]);
      expect(kept.name).toBe('One foot · keep holding');
      await expect(list).toHaveAttribute('data-mode', riding);
      await page.screenshot({ path: `${SCREENS}/${name}-riding.png` });
      const named = await box(page, '[data-hud="named"]');
      for (const other of ['[data-hud="tricks"]', '.euc-hud__speed', '.euc-touch__stick', '.euc-touch__actions', '.euc-touch__system']) {
        expect(apart(named, await box(page, other)), other).toBe(true);
      }
      expect(named.y + named.height, 'high on the glass').toBeLessThan(height * 0.33);

      // The longest of the lines, for the last trick, still keeps to its corner.
      const longest = await page.evaluate(() => {
        const node = document.querySelector<HTMLElement>('[data-hud="tricks-line"]')!;
        const words = node.textContent;
        node.textContent = '180: HOP, HOP again going up · ramp ↗ 125 m';
        const height = node.parentElement!.getBoundingClientRect().height;
        node.textContent = words;
        return height;
      });
      expect(longest).toBeLessThanOrEqual(56);

      await page.locator('[data-hud="tricks-fold"]').tap();
      await page.evaluate(() => window.game.advance(4));
      await expect(list).toHaveAttribute('data-mode', name === 'phone-upright' ? 'open' : 'folded');
      expect(errors).toEqual([]);
    });
  });
}

/** A long no-feet flight in the mode now on: how far each pose came, and what was ticked. */
const noFeetFlight = (page: Page) => page.evaluate(() => {
  const game = window.game;
  const before = game.snapshot().tricks.glass.ticks;
  game.placeRider({ ...game.levelPlan.spawn.position }, game.levelPlan.spawn.headingY, 0, 6);
  game.setActionsFor(0, { crouch: true });
  game.advance(100);
  game.setActionsFor(0, { crouch: true, hop: true, hopHeld: true });
  game.advance(2);
  game.setActionsFor(0, { crouch: false, hopHeld: true });
  game.advance(12);
  game.setActionsFor(0, { crouch: true, hopHeld: true });
  let noFeet = 0;
  let foot = 0;
  let landed = false;
  for (let step = 0; step < 200 && !landed; step += 1) {
    game.advance(1);
    const { pose } = game.snapshot().tricks;
    noFeet = Math.max(noFeet, pose.shares.noFeet);
    foot = Math.max(foot, pose.oneFoot);
    landed = step > 10 && game.snapshot().euc.grounded;
  }
  game.advance(4);
  const crashed = game.snapshot().euc.crashed;
  return { equipped: game.snapshot().paddle.equipped, landed, crashed, noFeet, foot, before, ticks: game.snapshot().tricks.glass.ticks };
});

test('with a paddle in hand a no-feet flight is, and ticks, one foot only', async ({ page }) => {
  await yard(page);
  await bootToTitle(page, 'level=generated&seed=amber-arch');
  await page.evaluate(() => { window.game.loop.setRunning(false); window.game.startKnockabout(); window.game.advance(2); });
  expect(await noFeetFlight(page)).toEqual({
    equipped: true, landed: true, crashed: false, noFeet: 0, foot: 1, before: 0, ticks: 4,
  });
  // The same thumbs without the paddle: the flight is long enough, so it was the paddle.
  await page.evaluate(() => { window.game.setAppState('title'); window.game.setAppState('freeRide'); window.game.advance(2); });
  expect(await noFeetFlight(page)).toMatchObject({ equipped: false, landed: true, crashed: false, noFeet: 1, ticks: 20 });
});

test('First-Person sits down with the rider, and stands up again', async ({ page }) => {
  await yard(page);
  await ride(page, 0.2);
  const eye = await page.evaluate(() => {
    const game = window.game;
    const { position, headingY } = game.levelPlan.spawn;
    game.setCameraMode('firstPerson', 0);
    game.placeRider({ ...position }, headingY, 0, 5);
    game.advance(30);
    const height = (): number => {
      const { camera, euc } = game.snapshot();
      return camera.view.position.y - euc.position.y;
    };
    const standing = height();
    game.setActionsFor(0, { crouch: true });
    let quickest = 0;
    let last = standing;
    for (let step = 0; step < 330; step += 1) {
      game.advance(1);
      quickest = Math.max(quickest, Math.abs(height() - last));
      last = height();
    }
    return { standing, quickest, seated: last };
  });
  await page.screenshot({ path: `${SCREENS}/first-person-sitting.png` });
  expect(eye.standing - eye.seated).toBeCloseTo(CINEMATIC_CAMERA.eyeSitDrop, 2);
  expect(eye.quickest, 'no jolt').toBeLessThan(0.01);
  await page.evaluate(() => { window.game.setActionsFor(0, { crouch: false }); window.game.advance(150); });
  await page.screenshot({ path: `${SCREENS}/first-person-standing.png` });
  const after = await page.evaluate(() => {
    const { camera, euc } = window.game.snapshot();
    return camera.view.position.y - euc.position.y;
  });
  expect(after).toBeCloseTo(eye.standing, 2);
});

test('settings say how each trick is done', async ({ page }) => {
  await yard(page);
  await page.evaluate(() => window.game.setAppState('settings'));
  const help = page.locator('[data-menu="tricks-help"]');
  await help.scrollIntoViewIfNeeded();
  await expect(help).toContainText('Press and hold CHARGE in the air');
  await expect(help).toContainText('Keep CHARGE held while riding');
  const note = help.locator('p');
  await expect(note).toHaveText(/below; with a keyboard, sit with the\s+left Shift\.$/, { useInnerText: true });
  await page.screenshot({ path: `${SCREENS}/settings-tricks.png` });

  // CHARGE moved to Q: the note no longer names a key that does nothing.
  await page.locator('[data-binding-set="crouch"]').click();
  await page.keyboard.press('KeyQ');
  await expect(page.locator('[data-binding-keys="crouch"]')).toHaveText('Q');
  await expect(note).toHaveText(/CHARGE are\s+below\.$/, { useInnerText: true });
});
