/*! EUC Thrills — (c) 2026 VibezZzCoder — MIT — https://github.com/VibezZzCoder/EUC-thrills */
import { strict as assert } from 'node:assert';
import { after, test } from 'node:test';
import type { ActionSnapshot } from '../input/actions.ts';
import { EucController } from '../simulation/EucController.ts';
import { apexStepsBeforeLip, COAST_STEPS, ON_TIME_STEPS } from './jumpBench.ts';
import { lawnPadFixture, levelPadFixture, mesaPadFixture, runPadTrial } from './launchPadBench.ts';
import { INSTALLED_FEATURES, installedFixture } from './installedPark.ts';
import { recordRide, TRICK_BENCH_WHEEL } from './trickRunBench.ts';
import { YARD_LEGS, YARD_RECIPES, yardAttempt } from './yardTrickBench.ts';

/**
 * 360s off the features of both parks and off the city's launch pads (`docs/PLANS.md` §52, step 1): a pinned
 * part of the sweep that set the flight look-ahead. The yard's ledges, manual
 * pads and planters end a flight before `secondsToTouchdown` expects it, which
 * left one 360 in ten unfinished before there was one.
 *
 * The benches' own 360 (`airHands.ts`) taps at one rhythm. This file rides
 * their 180s and adds the third press at the controller's own door, `delay`
 * steps after the 180.
 */

/** `down` is false when the bench ended its ride in the air (past the stairs it does). */
interface FullSpin { down: boolean; finished: boolean; crashed: boolean; cameBack: boolean }

const shipped = EucController.prototype.step;
let delay = 0;
let spun = 0;
let taken: FullSpin[] = [];
const armedFor = new WeakMap<EucController, number>();

EucController.prototype.step = function step(this: EucController, dt: number, actions: ActionSnapshot): void {
  const waited = armedFor.get(this) ?? -1;
  const press = waited >= delay && waited <= delay + 18 && this.canAcceptFullSpin;
  shipped.call(this, dt, press ? { ...actions, hop: true } : actions);
  const now = this.snapshot();
  if (press) {
    taken.push({ down: false, finished: false, crashed: false, cameBack: false });
    armedFor.set(this, 1_000);
  } else if (now.spinning && !now.grounded) {
    if (waited < 0) spun += 1;
    armedFor.set(this, waited + 1);
  }
  const last = taken[taken.length - 1];
  if (waited >= 1_000 || press) {
    if (this.inComeBackAir) last.cameBack = true;
    if (this.touchedDown || this.crashed) {
      last.down = true;
      last.finished = this.spinHalfTurns === 2;
      last.crashed = this.crashed;
    }
  }
  if (this.touchedDown || this.crashed) armedFor.set(this, -1);
};
after(() => { EucController.prototype.step = shipped; });

/** Ride `each` at two tap rhythms; the jumps with a 180 in them, and their 360s. */
function sweep(each: () => void): { jumps: number; full: readonly FullSpin[] } {
  spun = 0;
  taken = [];
  for (const steps of [8, 20]) {
    delay = steps;
    each();
  }
  return { jumps: spun, full: taken };
}

function assertAllFinish(where: string, full: readonly FullSpin[]): void {
  assert.equal(full.filter((spin) => spin.down && !spin.finished && !spin.crashed).length, 0, `${where}: a 360 ran out of air`);
  assert.equal(full.filter((spin) => spin.cameBack).length, 0, `${where}: a 360 became a come-back air`);
}

test('Foundry Yard: every 360 that is taken finishes, and the open jumps keep theirs', () => {
  const recipe = YARD_RECIPES.find((candidate) => candidate.id === 'spin')!;
  const share = new Map<string, number>();
  let total = 0;
  for (const leg of YARD_LEGS) {
    const { jumps, full } = sweep(() => {
      for (const speed of leg.speeds) for (const presses of leg.presses) yardAttempt(leg, speed, recipe, presses);
    });
    assertAllFinish(leg.zone, full);
    share.set(leg.zone, full.length / jumps);
    total += full.length;
  }
  for (const zone of ['kicker-k1', 'kicker-k2', 'hip-pyramid', 'stair-deck', 'euro-gap']) {
    assert.ok(share.get(zone)! >= 0.7, `${zone} gave a 360 to ${share.get(zone)} of its 180s`);
  }
  // The walls' own half turn is no place for one.
  for (const zone of ['qp-east-mid', 'qp-east-north', 'qp-east-south']) assert.equal(share.get(zone), 0);
  assert.ok(total > 100, `${total} 360s over the yard`);
});

test('Switchback Park: every 360 that is taken finishes, and the jumps keep theirs', () => {
  const share = new Map<string, number>();
  for (const feature of INSTALLED_FEATURES) {
    const { jumps, full } = sweep(() => {
      for (const mph of [15, 20, 25, 30]) {
        recordRide(`${feature.id}-${mph}`, feature.label, installedFixture(feature), TRICK_BENCH_WHEEL, {
          targetMph: mph, startMph: mph, lipS: feature.lipS, charge: 'full', holdHop: false, spinTap: 'left',
          hopStepsFromLip: feature.press === 'apex' ? apexStepsBeforeLip('full') : ON_TIME_STEPS,
          maxSteps: 4000, rideThroughCrash: true, coastSteps: COAST_STEPS,
        });
      }
    });
    assertAllFinish(feature.id, full);
    share.set(feature.id, full.length / jumps);
  }
  for (const id of ['kicker', 'gap', 'crest', 'ledge', 'spinShelf']) {
    assert.ok(share.get(id)! >= 0.9, `${id} gave a 360 to ${share.get(id)} of its 180s`);
  }
});

test('launch pads: a 360 is there from 6 m/s up, and finishes', () => {
  // Over the dome the ground under the wheel is high, so the plain air-time
  // fact alone refused every one of these below 12 m/s. At 4 m/s the wheel
  // comes down on the pad itself, which really is too soon.
  for (const [name, fixture] of [['level', levelPadFixture()], ['lawn', lawnPadFixture()], ['mesa', mesaPadFixture()]] as const) {
    for (const speed of [6, 10, 16]) {
      const { jumps, full } = sweep(() => { runPadTrial(fixture, { speed, headingY: 0, spinTap: 'left' }); });
      assertAllFinish(`${name} pad`, full);
      assert.equal(jumps, 2);
      assert.equal(full.filter((spin) => spin.finished).length, 2, `${name} pad at ${speed} m/s`);
    }
  }
});
