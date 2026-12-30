/*! EUC Thrills — (c) 2026 VibezZzCoder — MIT — https://github.com/VibezZzCoder/EUC-thrills */
import { mkdirSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { bootToTitle, collectErrors } from './harness.ts';
import { bestsKey } from '../src/app/bests.ts';
import { FIRST_RULES_KEY, TRICK_RECORDS_KEY } from '../src/app/trickRecords.ts';
import { STORAGE_PREFIX } from '../src/platform/storage.ts';

/**
 * Trick Run by its second rules, in the game itself (`docs/PLANS.md` §52, step
 * 5). The arithmetic is headless (`simulation/trickPricing.test.ts`,
 * `simulation/trickRun.test.ts`, `app/trickRecords.test.ts`); a browser shows
 * that the 360 and the held pose reach the referee, what the corner and the
 * card say, and that an old best is still there afterwards.
 */

const SCREENS = 'test-results/trickrun-2026-12-25/screens';
const PARK = 'level=switchback';
/** What 2.0.1 stored a best under. */
const FIRST_REVISION = 'm38b/10800/10/25/200/100/2/50/1.25/1/0.5/60/0.5/0/60/1';

test.beforeAll(() => { mkdirSync(SCREENS, { recursive: true }); });

type Trick = '360' | 'noFeet' | 'hop';

/**
 * One charged hop from standing with `trick` in it, off the ledge's zone or on
 * the start straight, or where the rider stands. Stops 0.2 s after the landing.
 */
async function fly(page: Page, trick: Trick, where: 'ledge' | 'straight' | 'here') {
  await page.evaluate(([kind, place]) => {
    const game = window.game;
    const ledge = game.levelPlan.trickZones!.find((zone) => zone.id === 'ledge')!.corners;
    const spot = place === 'ledge'
      ? { x: ledge.reduce((sum, c) => sum + c.x, 0) / ledge.length, z: ledge.reduce((sum, c) => sum + c.z, 0) / ledge.length }
      : game.levelPlan.spawn.position;
    if (place !== 'here') game.placeRider({ x: spot.x, y: game.sampleGround(spot.x, spot.z).height, z: spot.z }, 0);
    game.setActionsFor(0, { throttle: 0, crouch: true });
    game.advance(60);
    const c = game.controller;
    let taps = kind === 'hop' ? 2 : 0;
    let since = 0;
    for (let step = 0; step < 240; step += 1) {
      const up = !c.snapshot().grounded;
      since += 1;
      const first = up && taps === 0 && c.canAcceptSpin;
      const second = taps === 1 && kind === '360' && since > 8 && c.canAcceptFullSpin;
      if (first || second) { taps += 1; since = 0; }
      const foot = game.snapshotFor(0).tricks.pose.oneFoot;
      game.setActionsFor(0, { throttle: 0, steer: first ? -1 : 0, hop: step === 0 || first || second,
        hopHeld: kind !== 'hop' && !first && !second, crouch: up ? kind === 'noFeet' && foot > 0 : step === 0 });
      game.advance(1);
      if (c.touchedDown) break;
    }
    game.setActionsFor(0, { throttle: 0, hop: false, hopHeld: false, crouch: false });
    game.advance(24);
  }, [trick, where] as const);
  const lane = page.locator('.euc-hud__score').first();
  return {
    label: await lane.locator('[data-hud="trick-award-label"]').textContent(),
    points: await lane.locator('[data-hud="trick-award-points"]').textContent(),
    reason: await lane.locator('[data-hud="trick-pending"]').textContent(),
  };
}

const start = (page: Page): Promise<void> => page.evaluate(() => {
  window.game.setAppState('title');
  window.game.startTrickRun();
  window.game.loop.setRunning(false);
  window.game.advance(2);
});

const finish = (page: Page): Promise<void> => page.evaluate(() => {
  window.game.advance(window.game.snapshot().trickRun.remainingSteps);
});

test('the 360 and no feet are paid, and the row under the best says why a landing paid less', async ({ page }) => {
  const errors = collectErrors(page);
  await bootToTitle(page, PARK);
  await start(page);
  // (25 + 300 + 100 + 50) x 1.25 + 10; then half; then nothing.
  expect(await fly(page, '360', 'ledge')).toEqual({ label: 'Charged hop + 360 + One foot', points: '+604', reason: '' });
  expect(await fly(page, 'noFeet', 'ledge')).toEqual({ label: 'Charged hop + 180 + No feet', points: '+302', reason: 'Repeat' });
  await page.screenshot({ path: `${SCREENS}/repeat.png` });
  expect(await fly(page, '360', 'ledge')).toEqual({ label: 'Charged hop + 360 + One foot', points: '+0', reason: 'Third time here' });
  await page.screenshot({ path: `${SCREENS}/third-time.png` });
  expect(await fly(page, '360', 'straight')).toEqual({ label: 'Charged hop + 360 + One foot', points: '+10', reason: 'No ramp' });
  await page.screenshot({ path: `${SCREENS}/no-ramp.png` });
  // Not one word of either line is cut off, at the desktop minimum and on a phone.
  for (const size of [{ width: 1000, height: 700 }, { width: 390, height: 844 }, { width: 844, height: 390 }]) {
    await page.setViewportSize(size);
    await page.evaluate(() => window.game.advance(1));
    for (const row of ['trick-award-label', 'trick-pending']) {
      const cut = await page.locator(`.euc-hud__score [data-hud="${row}"]`)
        .evaluate((node) => node.scrollWidth - node.clientWidth);
      expect(cut, `${row} at ${size.width} x ${size.height}`).toBeLessThanOrEqual(1);
    }
    await page.screenshot({ path: `${SCREENS}/no-ramp-${size.width}.png` });
  }
  await page.setViewportSize({ width: 1000, height: 700 });

  await finish(page);
  const rows = await page.locator('[data-menu="results-rows"] tr').evaluateAll((list) => list.map((row) =>
    [...row.querySelectorAll('th, td')].map((cell) => cell.textContent ?? '')));
  expect(rows.map((row) => row[0])).toEqual(['Clean landings', 'Charged hops', 'Spins landed', 'Air poses',
    'Two-trick airs', 'Landing quality', 'Repeat visits', 'No-ramp tricks', 'Crashes']);
  expect(rows.find((row) => row[0] === 'Air poses')?.[1]).toBe('4');
  expect(rows.map((row) => Number(row[2])).filter(Number.isFinite).reduce((sum, points) => sum + points, 0)).toBe(604 + 302 + 10);
  await page.screenshot({ path: `${SCREENS}/card.png` });
  expect(errors).toEqual([]);
});

test('an old best is kept: the first card says so, the next ones show it small, and its row is untouched', async ({ page }) => {
  const errors = collectErrors(page);
  await bootToTitle(page, PARK);
  const oldKey = `${STORAGE_PREFIX}${FIRST_RULES_KEY}`;
  const newKey = `${STORAGE_PREFIX}${bestsKey(TRICK_RECORDS_KEY, 'natural')}`;
  const kept = await page.evaluate(([key, revision]) => {
    const levelId = window.game.levelPlan.recordWorldId!;
    const text = JSON.stringify({ routes: { [levelId]: { levelId, score: 7420, durationSteps: 10800,
      rulesRevision: revision, setAt: '2026-11-01T00:00:00.000Z' } } });
    localStorage.setItem(key, text);
    return text;
  }, [oldKey, FIRST_REVISION]);

  await bootToTitle(page, PARK);
  await start(page);
  await page.evaluate(() => window.game.advance(5 * 120));
  await expect(page.locator('[data-hud="trick-best"]')).toHaveText('New rules');
  await expect(page.locator('[data-hud="trick-pending"]')).toHaveText('Launch from a ramp to score');
  await page.screenshot({ path: `${SCREENS}/new-rules-tip.png` });
  await fly(page, 'hop', 'here');
  await finish(page);
  const notes = page.locator('[data-menu="results-notes"]');
  await expect(notes).toContainText('New rules: your old Classic best, 7420, is kept');
  await expect(notes).not.toContainText('First completed run');
  await expect(page.locator('[data-menu="results-heading"]')).toHaveText('New personal best');
  await page.screenshot({ path: `${SCREENS}/card-new-rules.png` });

  await bootToTitle(page, PARK);
  await start(page);
  await expect(page.locator('[data-hud="trick-best"]')).toHaveText('Best 10');
  await fly(page, 'hop', 'here');
  await finish(page);
  await expect(notes).toContainText('First rules, Classic steering: 7420');
  await expect(notes).not.toContainText('New rules:');
  await page.screenshot({ path: `${SCREENS}/card-first-rules.png` });
  expect(await page.evaluate((key) => localStorage.getItem(key), oldKey)).toBe(kept);
  expect(await page.evaluate((key) => localStorage.getItem(key), newKey)).toContain('"score":10');
  expect(errors).toEqual([]);
});

test('two players: no tip and no old best, and the card counts air poses', async ({ page }) => {
  const errors = collectErrors(page);
  await bootToTitle(page, PARK);
  await page.evaluate(() => window.game.spawnSecondRider());
  await start(page);
  await page.evaluate(() => window.game.advance(6 * 120));
  expect(await page.evaluate(() => window.game.snapshot().trickRun.seats.length)).toBe(2);
  for (const row of await page.locator('[data-hud="trick-pending"]').all()) await expect(row).toHaveText('');
  await fly(page, 'noFeet', 'ledge');
  await finish(page);
  const card = page.locator('.euc-menu--results');
  await expect(card).toContainText('Air poses');
  await expect(card).not.toContainText('One-foot');
  await expect(card).not.toContainText('First rules');
  await page.screenshot({ path: `${SCREENS}/couch-card.png` });
  expect(errors).toEqual([]);
});

test.describe('an upright phone', () => {
  test.use({ viewport: { width: 360, height: 800 }, hasTouch: true, isMobile: true });
  test('the longest line stays on the glass and clear of the speed', async ({ page }) => {
    const errors = collectErrors(page);
    await bootToTitle(page, PARK);
    await start(page);
    await fly(page, 'noFeet', 'straight');
    const read = await page.evaluate(() => {
      // The words of a full stretch, which no standing hop has the air for.
      document.querySelector('[data-hud="trick-award-label"]')!.textContent = 'Charged hop + 360 + Full stretch';
      const box = (selector: string) => document.querySelector(selector)!.getBoundingClientRect().toJSON() as DOMRect;
      const label = document.querySelector('[data-hud="trick-award-label"]')!;
      return { touch: document.querySelector('.euc-hud')!.getAttribute('data-touch'), cut: label.scrollWidth - label.clientWidth,
        points: box('[data-hud="trick-award-points"]'), row: box('[data-hud="trick-award"]'), best: box('[data-hud="trick-best"]'),
        speed: box('.euc-hud__speed') };
    });
    await page.screenshot({ path: `${SCREENS}/phone-upright.png` });
    expect(read.touch).toBe('true');
    expect(read.cut).toBeLessThanOrEqual(1);
    expect(read.points.right).toBeLessThanOrEqual(360);
    expect(read.row.left).toBeGreaterThanOrEqual(0);
    expect(read.best.top, 'the wide rows begin under the speed').toBeGreaterThanOrEqual(read.speed.bottom);
    expect(errors).toEqual([]);
  });
});
