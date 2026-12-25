/*! EUC Thrills — (c) 2026 VibezZzCoder — MIT — https://github.com/VibezZzCoder/EUC-thrills */
import { expect, test } from '@playwright/test';
import { bootToTitle, collectErrors } from './harness.ts';

/**
 * The 360 through the game's own input path (`docs/PLANS.md` §52, step 1).
 * The rules are headless (`simulation/fullSpin.test.ts`); only a browser can
 * show that the second tap reaches the controller, in a free ride and in Trick
 * Run alike, and that no camera follows it.
 */

const PARK = 'level=switchback';

interface Spun { state: string; spins: number; turn: number; speed: number; crashed: boolean; views: { mode: string; turn: number; swing: number; plainStep: number; fullStep: number }[] }

/**
 * Full charge, then HOP at 0, 0.08 and 0.20 s, once in every camera view asked
 * for. Each is flown first without the third press, for the most the drawn
 * line of sight moves in one step under a plain 180 (`plainStep`, degrees).
 */
function spin([mode, views]: [mode: 'free' | 'trickRun', views: number]): Spun {
  const game = window.game;
  game.loop.setRunning(false);
  if (mode === 'trickRun') game.startTrickRun();
  else game.setAppState('freeRide');
  game.advance(2);
  const line = [...game.levelPlan.checkpoints].sort((a, b) => a.routeIndex - b.routeIndex)[0];
  const out: Spun = { state: game.snapshot().app.state, spins: 0, turn: 0, speed: 0, crashed: false, views: [] };
  const fly = (presses: readonly number[]): Spun['views'][number] => {
    game.placeRider({ ...line.centre }, line.headingY, 0, 6);
    game.advance(30);
    game.setActionsFor(0, { throttle: 0, crouch: true });
    game.advance(60);
    const before = game.snapshotFor(0).euc;
    const yaw = (): number => {
      const camera = game.snapshot().camera;
      return camera.shown === 'chase' || camera.shown === 'orbit' ? camera.yaw : camera.cinematic.yaw;
    };
    const sight = (): number => {
      const { target, position } = game.snapshot().camera.view;
      return Math.atan2(target.x - position.x, target.z - position.z);
    };
    let low = Infinity, high = -Infinity, last = sight(), widest = 0;
    for (let step = 0; step < 110; step += 1) {
      if (presses.includes(step)) game.setActionsFor(0, { hop: true, crouch: step === 0 });
      game.advance(1);
      low = Math.min(low, yaw());
      high = Math.max(high, yaw());
      const now = sight();
      widest = Math.max(widest, Math.abs(Math.atan2(Math.sin(now - last), Math.cos(now - last))));
      last = now;
    }
    const after = game.snapshotFor(0).euc;
    out.spins = after.spins - before.spins;
    out.turn = after.headingY - before.headingY;
    out.speed = after.speed;
    out.crashed ||= after.crashed;
    const degrees = 180 / Math.PI;
    game.setActionsFor(0, { hop: false, crouch: false });
    return { mode: game.snapshot().camera.shown, turn: out.turn, swing: (high - low) * degrees, plainStep: 0, fullStep: widest * degrees };
  };
  for (let view = 0; view < views; view += 1) {
    const plain = fly([0, 10]);
    out.views.push({ ...fly([0, 10, 24]), plainStep: plain.fullStep });
    game.setActionsFor(0, { hop: false, crouch: false, cameraCycle: true });
    game.advance(60);
  }
  return out;
}

test('a free ride turns a 360 on the second tap, and no camera view follows it round', async ({ page }) => {
  const errors = collectErrors(page);
  await bootToTitle(page, PARK);
  const run = await page.evaluate(spin, ['free', 11] as ['free', number]);
  expect(run.state).toBe('freeRide');
  expect(run.crashed).toBe(false);
  expect(run.spins).toBe(1);
  expect(run.turn).toBeCloseTo(2 * Math.PI, 2);
  expect(run.speed).toBeGreaterThan(0);
  expect(new Set(run.views.map((view) => view.mode)).size).toBeGreaterThan(5);
  // The camera has begun on the 180 by the second tap and comes back; a whole
  // turn followed would swing it by most of 360 degrees.
  for (const view of run.views) {
    expect(view.turn, view.mode).toBeCloseTo(2 * Math.PI, 2);
    expect(view.swing, view.mode).toBeLessThan(40);
    // And no jump at the press: the picture never moves faster than under a 180.
    expect(view.fullStep, view.mode).toBeLessThan(view.plainStep + 1);
  }
  expect(errors).toEqual([]);
});

test('Trick Run takes the second tap too', async ({ page }) => {
  const errors = collectErrors(page);
  await bootToTitle(page, PARK);
  const run = await page.evaluate(spin, ['trickRun', 1] as ['trickRun', number]);
  expect(run.state).toBe('trickRun');
  expect(run.spins).toBe(1);
  expect(run.turn).toBeCloseTo(2 * Math.PI, 2);
  expect(errors).toEqual([]);
});
