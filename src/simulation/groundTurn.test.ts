/*! EUC Thrills — (c) 2026 VibezZzCoder — MIT — https://github.com/VibezZzCoder/EUC-thrills */
import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { EUC, PHYSICS, SIMULATION } from '../data/tuning.ts';
import { NEUTRAL_ACTIONS } from '../input/actions.ts';
import { buildLevelPlan } from '../level/buildPlan.ts';
import { EucController } from './EucController.ts';
import { groundTurnBonusG, groundTurnWeight, groundYawAuthority } from './groundTurn.ts';
import { PlanTerrainSampler } from './planSampler.ts';

const dt = 1 / SIMULATION.hz;
function run(speed: number, post = 0) {
  const plan = buildLevelPlan([{
    id: 'turn', length: 80, halfWidth: 30, surface: 'pavement', shoulder: 2,
    blocks: post ? [{ s: post, t: 0, halfAlong: 0.2, halfLateral: 0.8, height: 1.6, surface: 'pavement' }] : [],
  }], { id: 'turn', spawn: { position: { x: 0, y: 0, z: 0 }, headingY: 0 },
    surround: { height: 0, surface: 'pavement' }, spacing: 4 });
  const euc = new EucController(new PlanTerrainSampler(plan), { spawn: plan.spawn });
  euc.reset(undefined, speed);
  return (steer: number, steps = 1, throttle = 0) => {
    for (let i = 0; i < steps; i++) euc.step(dt, { ...NEUTRAL_ACTIONS, steer, throttle });
    return euc.snapshot();
  };
}

test('standing aim is proportional, continuous, immediately reversible and disabled during reverse confirmation', () => {
  for (const steer of [-1, -0.5, 0.25, 1]) {
    const next = run(0);
    next(0, 240);
    assert.ok(next(steer).yawRate * steer < 0);
    const held = next(steer, 59);
    assert.ok(Math.abs(held.headingY / steer + 1.2383) < 0.001);
    assert.equal(held.distanceTravelled, 0);
    assert.ok(next(-steer).yawRate * steer > 0);
    assert.equal(next(0).yawRate, 0);
    assert.equal(next(steer, 10, -1).yawRate, 0);
    const reverse = next(steer, 120, -1);
    assert.ok(reverse.speed < 0 && reverse.yawRate * steer > 0);
  }
});

test('turn authority reaches ordinary gameplay speeds, fades continuously and leaves the top end exact', () => {
  // Full-lock pavement radii at entry. At 6, 10 and 15 m/s the 1.6.1
  // controller needed 4.88, 13.17 and 25.84 m respectively.
  for (const [speed, radius] of [[2, 0.54], [6, 3.18], [10, 8.68], [15, 19.97], [18, 31.64], [26, 65.37]]) {
    const state = run(speed)(1);
    assert.ok(Math.abs(state.speed / state.yawRate + radius) < 0.01);
    assert.equal(state.lateralAccel, state.speed * state.yawRate);
  }
  for (let v = 11; v <= 21; v += 0.01) {
    assert.ok(groundTurnWeight(v) >= groundTurnWeight(v + 0.01));
    assert.ok(groundTurnWeight(v) - groundTurnWeight(v + 0.01) < 0.00151);
  }
  for (const speed of [21, 22.25, 26, 28]) {
    assert.equal(groundTurnWeight(speed), 0);
    assert.equal(groundTurnBonusG(speed), 0);
    assert.equal(groundYawAuthority(speed, EUC.yawRateHigh, 1, 0), EUC.yawRateHigh);
    const state = run(speed + 0.10)(0.25); // Stay above the boundary after the coast step.
    assert.equal(state.yawRate, -0.25 * (EUC.yawRateLow + (EUC.yawRateHigh - EUC.yawRateLow)));
    assert.ok(Math.abs(state.lateralAccel) < EUC.maxLateralG * PHYSICS.gravity);
  }
});

test('slalom gates clear on both sides with no stale yaw, and bank reversal is eased', () => {
  const next = run(10);
  let x = 0;
  for (const sign of [1, -1, 1, -1, 1]) {
    const entry = next(sign, 20);
    const flick = next(-sign);
    assert.ok(flick.yawRate * sign > 1);
    assert.ok(Math.abs(flick.rollAngle - entry.rollAngle) < 0.04);
    const exit = next(-sign, 19);
    assert.ok((x - exit.position.x) * sign > 0.3);
    x = exit.position.x;
  }
  assert.equal(Math.abs(next(0).yawRate), 0);
});

test('a 10 m/s lane change clears the centred obstacle at 5 m only with steering', () => {
  for (const sign of [0, -1, 1]) {
    const next = run(10, 5);
    let hit = false;
    let z = 0;
    for (let i = 0; i < 96; i++) {
      const s = next(i < 48 ? sign : -sign);
      hit ||= s.blocked || s.crashes > 0 || s.collisionImpact > 0;
      z = s.position.z;
    }
    assert.equal(hit, sign === 0);
    if (sign) assert.ok(z > 7);
  }
});

test('a diagonal launch accelerates through the technical band and full lock still pivots tightly', () => {
  for (const sign of [-1, 1]) {
    const diagonal = run(0)(sign * 0.85, 240, 1);
    assert.ok(diagonal.speed > 9 && diagonal.headingY * sign < -3);
    const tight = run(0)(sign, 150, 1);
    assert.ok(tight.speed > 3 && tight.speed < 4 && Math.abs(tight.rollAngle) > 0.75);
  }
});
