/*! EUC Thrills — (c) 2026 VibezZzCoder — MIT — https://github.com/VibezZzCoder/EUC-thrills */
import assert from 'node:assert/strict';
import test from 'node:test';
import { GROUND_FOOT } from '../data/tuning.ts';
import { GroundFoot } from './groundFoot.ts';
import { ride, STEP } from './trickRide.fixture.ts';

const HOP = 0.2;
const tap: [number, number] = [HOP, HOP + 0.07];

test('a tapped hop leaves both feet on the pedals', () => {
  const log = ride({ speed: 8, hop: [tap], length: 2.5 });
  assert.ok(log.some((row) => row.down), 'the hop never landed');
  assert.equal(Math.max(...log.map((row) => row.foot)), 0);
});

test('Hop held through a landing takes one foot off, and letting go puts it back', () => {
  const log = ride({ speed: 8, hop: [[HOP, 2]], length: 2.6 });
  const landed = log.find((row) => row.down)!;
  assert.equal(landed.quality, 'clean');
  const out = log.find((row) => row.foot >= 1)!;
  assert.ok(Math.abs(out.t - landed.t - (GROUND_FOOT.outAfterSeconds + GROUND_FOOT.riseSeconds)) < 0.03, `${out.t - landed.t}`);
  const back = log.find((row) => row.t >= 2 && row.foot === 0)!;
  assert.ok(back.t - 2 <= GROUND_FOOT.dropSeconds + 2 * STEP, `${back.t - 2}`);
  assert.ok(log.every((row) => row.oneFootAir === false || row.t < landed.t), 'riding with a foot off counted as a one-foot air');
});

test('Hop pressed again after a one-foot ride hops at once', () => {
  const log = ride({ speed: 8, hop: [[HOP, 2], [2.05, 2.1]], length: 2.6 });
  assert.ok(log.some((row) => row.up && row.t >= 2.05 && row.t < 2.05 + 0.12));
});

test('reset, a crash, a wobble and a bad landing all put the foot back', () => {
  const ground = { isGrounded: true, crashed: false, touchedDown: false, lastLandingQuality: 'clean' };
  const out = (): GroundFoot => {
    const foot = new GroundFoot();
    foot.step({ ...ground, touchedDown: true }, true, true, STEP);
    for (let i = 0; i < 90; i += 1) foot.step(ground, true, true, STEP);
    assert.equal(foot.share, 1);
    return foot;
  };
  const after = (foot: GroundFoot, facts: Partial<typeof ground>, calm: boolean): number => {
    for (let i = 0; i < 13; i += 1) foot.step({ ...ground, ...facts }, true, calm, STEP);
    return foot.share;
  };
  assert.equal(after(out(), { crashed: true }, true), 0);
  assert.equal(after(out(), {}, false), 0);
  assert.equal(after(out(), { touchedDown: true, lastLandingQuality: 'wobble' }, true), 0);
  const foot = out();
  foot.reset();
  assert.equal(foot.share, 0);
});

test('a bump leaves the foot out; a flight takes it in and it comes out again', () => {
  const ground = { isGrounded: true, crashed: false, touchedDown: false, lastLandingQuality: 'clean' };
  const foot = new GroundFoot();
  const hold = (facts: Partial<typeof ground>, seconds: number): number => {
    let least = 1;
    for (let i = 0; i < Math.round(seconds / STEP); i += 1) {
      foot.step({ ...ground, ...facts }, true, true, STEP);
      least = Math.min(least, foot.share);
    }
    return least;
  };
  hold({ touchedDown: true }, STEP);
  hold({}, 0.7);
  assert.equal(hold({ isGrounded: false }, 0.2), 1, 'a bump took the foot in');
  hold({ touchedDown: true }, STEP);
  assert.equal(hold({}, 0.2), 1);
  assert.equal(hold({ isGrounded: false }, 0.5), 0, 'a flight left the foot out');
  hold({ touchedDown: true }, STEP);
  assert.equal(hold({}, 0.35), 0);
  hold({}, 0.3);
  assert.equal(foot.share, 1);
});
