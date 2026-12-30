/*! EUC Thrills — (c) 2026 VibezZzCoder — MIT — https://github.com/VibezZzCoder/EUC-thrills */
import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { SIMULATION } from '../data/tuning.ts';
import { NEUTRAL_ACTIONS } from '../input/actions.ts';
import { createProvingGround } from '../level/provingGround.ts';
import { EucController, createPose, type EucPose } from './EucController.ts';
import { NaturalRider } from './naturalBody.ts';
import { wrap } from './naturalSteering.ts';
import { PlanTerrainSampler } from './planSampler.ts';

const dt = 1 / SIMULATION.hz, plan = createProvingGround(), terrain = new PlanTerrainSampler(plan);
type Hand = { x: number; y: number; gas?: number; brake?: number; hop?: boolean; crouch?: boolean };

/** One rider on the proving ground, stepped the way `Game.stepSeat` steps a seat. */
function rider(natural = true) {
  const controller = new EucController(terrain, { spawn: plan.spawn }), seat = new NaturalRider(), pose: EucPose = createPose();
  seat.on = natural; seat.dress(controller); seat.reset(controller); controller.writePose(pose);
  const ride = (seconds: number, hand: (t: number) => Hand, each: () => void = () => {}): void => {
    for (let i = 0; i < Math.round(seconds / dt); i += 1) {
      const { x, y, gas = 0, brake = 0, hop = false, crouch = false } = hand(i * dt);
      const go = seat.before({ x, y, gas, brake }, true, false, hop, dt) ?? { steer: x, throttle: y };
      controller.step(dt, { ...NEUTRAL_ACTIONS, ...go, hop, crouch });
      controller.writePose(pose);
      seat.after(controller, pose, crouch, controller.touchedDown ? controller.lastLandingImpact : 0, dt);
      each();
    }
  };
  return { controller, seat, pose, ride };
}
const degrees = (radians: number): number => radians * 180 / Math.PI;

test('straight down brakes and then rides backward, and never turns about', () => {
  const r = rider();
  r.ride(4, () => ({ x: 0, y: 1 }));
  const heading = r.pose.headingY;
  assert.ok(r.pose.speed > 10);
  let most = 0;
  r.ride(8, () => ({ x: 0, y: -1 }), () => { most = Math.max(most, Math.abs(r.pose.headingY - heading)); });
  assert.ok(r.pose.speed < -3, `rides backward, ${r.pose.speed.toFixed(1)} m/s`);
  assert.ok(degrees(most) < 2, `turned ${degrees(most).toFixed(1)} degrees`);
});

test('a hand off the stick turns nothing', () => {
  const r = rider();
  r.ride(4, () => ({ x: 0, y: 1 }));
  r.ride(0.6, () => ({ x: 0.8, y: 0.6 }));
  r.ride(0.8, () => ({ x: 0, y: 0 }));
  const heading = r.pose.headingY;
  r.ride(1.5, () => ({ x: 0, y: 0 }));
  assert.ok(Math.abs(degrees(r.pose.headingY - heading)) < 3);
  assert.ok(Math.abs(r.seat.seat.steering.steer) < 1e-9);
});

test('the stick to a side goes to that side, and the weight leans there with it', () => {
  for (const side of [1, -1]) {
    const r = rider();
    r.ride(4, () => ({ x: 0, y: 1 }));
    const from = r.pose.headingY;
    r.ride(0.8, () => ({ x: side, y: 0.2 }));
    assert.ok(Math.sign(r.pose.headingY - from) === -side, 'a right turn is a negative yaw');
    assert.ok(-side * r.pose.rollAngle > 0.2, 'the wheel leans in');
    assert.ok(-side * r.pose.riderRoll > 0.1, 'the body leans in');
    assert.equal(r.pose.technicalTurn, 0, 'they stand: no low, folded corner stance');
    assert.ok(r.pose.crouch < 0.3, `they stand: crouch ${r.pose.crouch.toFixed(2)}`);
  }
});

test('the wheel never snaps over: the lean builds and lets go', () => {
  const r = rider();
  r.ride(4, () => ({ x: 0, y: 1 }));
  let last = r.pose.rollAngle, most = 0;
  r.ride(6, (t) => ({ x: Math.floor(t) % 2 === 0 ? 1 : -1, y: 0.3 }), () => {
    most = Math.max(most, Math.abs(r.pose.rollAngle - last) / dt); last = r.pose.rollAngle;
  });
  assert.ok(most < 9, `the wheel tips at most ${most.toFixed(1)} rad/s`);
});

test('the eye comes round softly, in a turn about and in a 360', () => {
  const r = rider();
  const eye = (): number => r.pose.headingY - r.pose.calmTurn + r.pose.eyeTurn;
  r.ride(4, () => ({ x: 0, y: 1 }));
  let last = eye(), most = 0;
  const watch = (): void => { most = Math.max(most, Math.abs(eye() - last) / dt); last = eye(); };
  r.ride(3, () => ({ x: 1, y: 0 }), watch);
  assert.ok(most < 6, `the eye turns at most ${most.toFixed(1)} rad/s`);
  r.ride(3, () => ({ x: 0, y: 1 }), watch);
  most = 0;
  let halves = 0;
  // a charged hop, and two more presses on the way up
  r.ride(0.6, () => ({ x: 0, y: 1, crouch: true }), watch);
  r.ride(2.5, (t) => ({ x: 0, y: 1, hop: [0, 12, 24].includes(Math.round(t / dt)) }), () => { watch(); halves = Math.max(halves, r.controller.spinHalfTurns); });
  assert.equal(halves, 2, 'it was a 360');
  assert.ok(most < 6, `the eye turns at most ${most.toFixed(1)} rad/s round a 360`);
  assert.ok(Math.abs(wrap(r.pose.headingY - eye())) < 0.3, 'and is behind them again');
});

test('each controller has a turning table of its own', () => {
  const plain = (): EucController => new EucController(terrain, { spawn: plan.spawn });
  const alone = plain(), beside = plain(), r = rider(), a = createPose(), b = createPose();
  for (let i = 0; i < 900; i += 1) {
    const go = { ...NEUTRAL_ACTIONS, throttle: 1, steer: Math.sin(i / 60) };
    alone.step(dt, go);
    r.ride(dt, () => ({ x: 1, y: 0.5 }));
    beside.step(dt, go);
  }
  alone.writePose(a); beside.writePose(b);
  assert.deepEqual(a, b);
});

test('a prepared step rides on the same table as a plain one', () => {
  const plain = rider(), prepared = rider(), a = createPose(), b = createPose();
  for (const r of [plain, prepared]) r.ride(3, (t) => ({ x: Math.sin(t), y: 1 }));
  for (let i = 0; i < 240; i += 1) {
    const go = { ...NEUTRAL_ACTIONS, throttle: 0.5, steer: 0.4 };
    plain.controller.step(dt, go);
    const token = prepared.controller.prepareStep(dt, go);
    prepared.controller.resolvePreparedStep(token);
    prepared.controller.commitPreparedStep(token);
  }
  plain.controller.writePose(a); prepared.controller.writePose(b);
  assert.deepEqual(a, b);
});

test('switched off, a ride is the one it always was', () => {
  const r = rider(false), own = new EucController(terrain, { spawn: plan.spawn }), pose = createPose();
  let i = 0;
  r.ride(8, (t) => ({ x: Math.sin(t * 2), y: 0.9 }), () => {
    const t = (i++) * dt;
    own.step(dt, { ...NEUTRAL_ACTIONS, throttle: 0.9, steer: Math.sin(t * 2) });
    own.writePose(pose);
  });
  assert.deepEqual(r.pose, pose);
  // and after it was on
  r.seat.on = true; r.seat.dress(r.controller); r.seat.on = false; r.seat.dress(r.controller);
  assert.equal(r.controller.scoredLandingQuality, r.controller.lastLandingQuality);
});
