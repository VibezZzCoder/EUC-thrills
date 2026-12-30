/*! EUC Thrills — (c) 2026 VibezZzCoder — MIT — https://github.com/VibezZzCoder/EUC-thrills */
import { expect, test, type Page } from '@playwright/test';
import { bootToTitle, collectErrors } from './harness.ts';
import { bestsKey } from '../src/app/bests.ts';
import { TRICK_RECORDS_KEY } from '../src/app/trickRecords.ts';
import { STORAGE_PREFIX } from '../src/platform/storage.ts';

/**
 * The natural steering in the game itself (`docs/PLANS.md` §53). How it rides
 * is headless (`simulation/naturalSteering.test.ts`), and so are the separate
 * bests (`app/bests.test.ts`) and the pose (`render/naturalPose.test.ts`). A
 * browser shows who rides with it, when the setting is taken, and what a card
 * says of the best the other steering holds.
 */

/** Who steers how: every human seat, and the CPU cops' own turning table. */
const riding = (page: Page) => page.evaluate(() => {
  const game = window.game as unknown as {
    seats: { natural: { on: boolean }; controller: { turnTable: object } }[];
    copController: { turnTable: object } | null;
  };
  return {
    seats: game.seats.map((seat) => seat.natural.on),
    copSharesTheTable: game.copController === null ? null
      : game.seats.map((seat) => seat.controller.turnTable === game.copController!.turnTable),
  };
});

const choice = (page: Page, value: string) => page.locator(`[data-choice="steering"][data-value="${value}"]`);

test('everybody starts on Natural, and Settings changes it at once in free ride and for good', async ({ page }) => {
  const errors = collectErrors(page);
  await bootToTitle(page);
  expect((await riding(page)).seats).toEqual([true]);
  await page.evaluate(() => { window.game.setAppState('freeRide'); });
  await page.keyboard.press('Escape');
  await page.locator('.euc-menu--pause [data-menu="settings"]').click();
  await expect(choice(page, 'natural')).toHaveAttribute('aria-pressed', 'true');
  await choice(page, 'classic').click();
  await expect(choice(page, 'classic')).toHaveAttribute('aria-pressed', 'true');
  expect((await riding(page)).seats).toEqual([false]);

  await bootToTitle(page);
  expect((await riding(page)).seats, 'kept across a reload').toEqual([false]);
  await page.evaluate(() => { window.game.spawnSecondRider(); });
  expect((await riding(page)).seats, 'one choice for the whole screen').toEqual([false, false]);
  await page.evaluate(() => { window.game.setOptions({ steering: 'natural' }); });
  expect((await riding(page)).seats).toEqual([true, true]);
  expect(errors).toEqual([]);
});

test('a run is ridden with one steering from start to end', async ({ page }) => {
  const errors = collectErrors(page);
  await bootToTitle(page);
  await page.evaluate(() => {
    window.game.startTimeTrial();
    window.game.loop.setRunning(false);
    window.game.advance(60);
    window.game.setOptions({ steering: 'classic' });
    window.game.advance(60);
  });
  expect((await riding(page)).seats, 'a change waits while a run is on').toEqual([true]);
  await page.keyboard.press('KeyR');
  await page.evaluate(() => { window.game.advance(2); });
  expect((await riding(page)).seats, 'R starts the next run, which takes it').toEqual([false]);
  await page.evaluate(() => {
    window.game.setOptions({ steering: 'natural' });
    window.game.startTimeTrial();
  });
  expect((await riding(page)).seats, 'and so does a new start').toEqual([true]);
  expect(errors).toEqual([]);
});

test('in a chase the computer cops keep their own turning, and a person as the cop has the players\' one', async ({ page }) => {
  const errors = collectErrors(page);
  await bootToTitle(page, 'level=generated&seed=route-41');
  await page.evaluate(() => { window.game.startChase(); window.game.advance(30); });
  expect(await riding(page)).toEqual({ seats: [true], copSharesTheTable: [false] });
  await page.evaluate(() => {
    const game = window.game;
    game.setAppState('title');
    game.loop.setRunning(false);
    game.setCouchRide('chase');
    game.spawnSecondRider();
    game.spawnRider('cop');
    game.startChase();
    game.loop.setRunning(false);
    game.advance(30);
  });
  const couch = await page.evaluate(() => window.game.snapshot().chase.room.copSeat);
  expect(couch, 'the third seat is the cop').toBe(2);
  expect((await riding(page)).seats).toEqual([true, true, true]);
  expect(errors).toEqual([]);
});

test('a best ridden with Classic is kept, shown small, and never beaten by a Natural run', async ({ page }) => {
  const errors = collectErrors(page);
  const PARK = 'level=switchback';
  const classicKey = `${STORAGE_PREFIX}${bestsKey(TRICK_RECORDS_KEY, 'classic')}`;
  const naturalKey = `${STORAGE_PREFIX}${bestsKey(TRICK_RECORDS_KEY, 'natural')}`;
  await bootToTitle(page, PARK);
  // An empty classic run writes its own row, so the shape is the game's own.
  const run = () => page.evaluate(() => {
    const game = window.game;
    game.setAppState('title');
    game.startTrickRun();
    game.loop.setRunning(false);
    game.advance(2);
    game.setActions({ hop: true });
    game.advance(120);
    game.advance(game.snapshot().trickRun.remainingSteps);
    return game.snapshot().app.state;
  });
  await page.evaluate(() => { window.game.setOptions({ steering: 'classic' }); });
  expect(await run()).toBe('results');
  const kept = await page.evaluate((key) => localStorage.getItem(key), classicKey);
  expect(kept, 'the classic run was filed').toContain('"score":');

  await page.evaluate(() => { window.game.setOptions({ steering: 'natural' }); });
  expect(await run()).toBe('results');
  await expect(page.locator('[data-menu="results-heading"]')).toHaveText('New personal best');
  await expect(page.locator('[data-menu="results-notes"]')).toContainText(/Classic steering best: \d+/);
  expect(await page.evaluate((key) => localStorage.getItem(key), classicKey), 'byte for byte').toBe(kept);
  expect(await page.evaluate((key) => localStorage.getItem(key), naturalKey)).toContain('"score":');
  expect(errors).toEqual([]);
});
