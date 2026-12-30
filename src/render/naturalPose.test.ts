/*! EUC Thrills — (c) 2026 VibezZzCoder — MIT — https://github.com/VibezZzCoder/EUC-thrills */
import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import * as THREE from 'three';
import { machineForCharacter } from '../data/machines.ts';
import { rideStyleFor } from '../data/riders.ts';
import { SIMULATION } from '../data/tuning.ts';
import { NEUTRAL_ACTIONS } from '../input/actions.ts';
import { createProvingGround } from '../level/provingGround.ts';
import { EucController, createPose } from '../simulation/EucController.ts';
import { NaturalRider } from '../simulation/naturalBody.ts';
import { PlanTerrainSampler } from '../simulation/planSampler.ts';
import { machineLook } from './machineLook.ts';
import { RIDER_LOOKS } from './riderLook.ts';
import { createRidingRig } from './ridingRig.ts';

/**
 * The owner's rule for the natural steering's body (2026-12-29): nobody sinks
 * or kneels. Every rider rides the turns a hand can ask for, and the lowest
 * skin of a knee or a shin is measured over the road, and the hips above it.
 */

/** Metres of skin and trouser round the knee joint. */
const SKIN = 0.055;
type Ride = readonly [name: string, seconds: number, hand: (t: number) => readonly [x: number, y: number, crouch: boolean]];
const RIDES: readonly Ride[] = [
  ['full right', 3.5, (t) => [t < 2 ? 0 : 1, t < 2 ? 1 : 0.2, false]],
  ['full left', 3.5, (t) => [t < 2 ? 0 : -1, t < 2 ? 1 : 0.2, false]],
  ['slow turn', 4, (t) => [t < 1 ? 0 : 0.5, t < 1 ? 0.4 : 0, false]],
  ['CHARGE in a full turn', 3, (t) => [t < 2 ? 0 : 1, t < 2 ? 1 : 0.3, t > 2]],
  ['CHARGE in a full turn with gas', 3, (t) => [t < 2 ? 0 : -1, 1, t > 2]],
  ['CHARGE rolling backward in a turn', 4, (t) => [t < 2 ? 0 : 0.6, -1, t > 2.5]],
];

test('natural steering: no knee touches the road and nobody sits down in a turn, on any rider', () => {
  const plan = createProvingGround();
  const terrain = new PlanTerrainSampler(plan);
  const dt = 1 / SIMULATION.hz;
  const knee = new THREE.Vector3();
  const ankle = new THREE.Vector3();
  for (const look of RIDER_LOOKS) {
    const rig = createRidingRig(look, machineLook(machineForCharacter(look.id)), { consolidate: false });
    const joint = (name: string): THREE.Object3D => {
      const found = rig.rider.root.getObjectByName(`rider-${name}`);
      assert.ok(found !== undefined, `${look.id} has no ${name}`);
      return found;
    };
    for (const [name, seconds, hand] of RIDES) {
      const controller = new EucController(terrain, { spawn: plan.spawn });
      const pose = createPose();
      const natural = new NaturalRider();
      controller.setRideStyle(rideStyleFor(look.id));
      natural.dress(controller);
      natural.reset(controller);
      controller.writePose(pose);
      let clearance = Infinity;
      let hips = Infinity;
      for (let step = 0; step < seconds / dt; step += 1) {
        const [x, y, crouch] = hand(step * dt);
        const go = natural.before({ x, y, gas: 0, brake: 0 }, true, false, false, dt);
        controller.step(dt, { ...NEUTRAL_ACTIONS, ...go, crouch });
        controller.writePose(pose);
        natural.after(controller, pose, crouch, controller.touchedDown ? controller.lastLandingImpact : 0, dt);
        if (step % 6 !== 0 || step * dt < 1) continue;
        rig.apply(pose);
        rig.group.updateMatrixWorld(true);
        for (const side of ['left', 'right']) {
          joint(`knee-${side}`).getWorldPosition(knee);
          joint(`ankle-${side}`).getWorldPosition(ankle);
          for (let part = 0; part <= 0.7; part += 0.1) {
            clearance = Math.min(clearance, knee.y + (ankle.y - knee.y) * part - SKIN - pose.groundY);
          }
        }
        if (!crouch) hips = Math.min(hips, rig.rider.pelvis.getWorldPosition(knee).y - pose.groundY);
      }
      assert.equal(pose.crashBlend, 0, `${look.id} fell in: ${name}`);
      assert.ok(clearance > 0.02, `${look.id}, ${name}: a knee is ${(clearance * 100).toFixed(1)} cm over the road`);
      assert.ok(hips > 0.6, `${look.id}, ${name}: the hips came down to ${(hips * 100).toFixed(0)} cm`);
    }
    rig.dispose();
  }
});

/** Where the hands are over the hips after a ride, metres: up, and out to their own side. */
function handsAfter(seconds: number, hand: (t: number) => readonly [x: number, y: number, hop: boolean], classic = false) {
  const plan = createProvingGround();
  const look = RIDER_LOOKS[0]!;
  const rig = createRidingRig(look, machineLook(machineForCharacter(look.id)), { consolidate: false });
  const controller = new EucController(new PlanTerrainSampler(plan), { spawn: plan.spawn });
  const pose = createPose();
  const natural = new NaturalRider();
  natural.on = !classic;
  natural.dress(controller);
  natural.reset(controller);
  const dt = 1 / SIMULATION.hz;
  for (let step = 0; step < seconds / dt; step += 1) {
    const [x, y, hop] = hand(step * dt);
    const go = natural.before({ x, y, gas: 0, brake: 0 }, true, false, hop, dt);
    controller.step(dt, { ...NEUTRAL_ACTIONS, ...(go ?? { throttle: y, steer: x }), hop });
    controller.writePose(pose);
    natural.after(controller, pose, false, controller.touchedDown ? controller.lastLandingImpact : 0, dt);
  }
  rig.apply(pose);
  rig.group.updateMatrixWorld(true);
  const pelvis = rig.rider.pelvis;
  const at = (side: 'left' | 'right'): THREE.Vector3 =>
    pelvis.worldToLocal(rig.rider.root.getObjectByName(`rider-hand-${side}`)!.getWorldPosition(new THREE.Vector3()));
  const left = at('left');
  const right = at('right');
  rig.dispose();
  return { pose, leftUp: left.y, leftOut: left.x, rightUp: right.y, rightOut: -right.x };
}

test('natural steering: the outside hand swings out and up in a turn, both rise in the air, and Classic writes neither', () => {
  const straight = handsAfter(2.5, () => [0, 0.6, false]);
  const right = handsAfter(3, (t) => [t < 2 ? 0 : 1, t < 2 ? 0.8 : 0.3, false]);
  const left = handsAfter(3, (t) => [t < 2 ? 0 : -1, t < 2 ? 0.8 : 0.3, false]);
  assert.ok(right.leftUp > straight.leftUp + 0.12 && right.leftOut > straight.leftOut + 0.08, 'turning right the left hand is the outside one');
  assert.ok(left.rightUp > straight.rightUp + 0.12 && left.rightOut > straight.rightOut + 0.08, 'turning left the right hand is the outside one');
  const air = handsAfter(2.3, (t) => [0, 0.6, t >= 2 && t < 2.03]);
  assert.ok(air.pose.airBlend > 0.5, 'the hop is in the air');
  assert.ok(air.leftUp > straight.leftUp + 0.08 && air.rightUp > straight.rightUp + 0.08, 'both hands rise in the air');
  const classic = handsAfter(3, (t) => [t < 2 ? 0 : 1, t < 2 ? 0.8 : 0.3, false], true).pose;
  assert.deepEqual([classic.armSwing, classic.armsUp, classic.wobbleYaw], [0, 0, 0]);
});

test('natural steering: a paddle that knocks them down in a turn moves neither the picture nor the lean at once', () => {
  const plan = createProvingGround();
  const controller = new EucController(new PlanTerrainSampler(plan), { spawn: plan.spawn });
  const pose = createPose();
  const natural = new NaturalRider();
  natural.dress(controller);
  natural.reset(controller);
  const dt = 1 / SIMULATION.hz;
  const step = (x: number, y: number): void => {
    controller.step(dt, { ...NEUTRAL_ACTIONS, ...natural.before({ x, y, gas: 0, brake: 0 }, true, false, false, dt) });
    controller.writePose(pose);
    natural.after(controller, pose, false, 0, dt);
  };
  for (let i = 0; i < 2.6 / dt; i += 1) step(i * dt < 2 ? 0 : 1, 0.8);
  const view = (): number => pose.headingY - pose.calmTurn + pose.eyeTurn;
  const before = { view: view(), roll: pose.rollAngle };
  assert.ok(Math.abs(before.roll) > 0.3 && Math.abs(pose.eyeTurn) > 0.05, 'they are deep in a turn');

  assert.ok(controller.hardKnock(3, 0));
  controller.writePose(pose);
  natural.knockedDown(pose);
  for (let i = 0; i < 4; i += 1) {
    assert.ok(Math.abs(view() - before.view) < 0.03 * (i + 1), `step ${i}: the picture jumped by ${view() - before.view}`);
    assert.ok(Math.abs(pose.rollAngle - before.roll) < 0.05 * (i + 1), `step ${i}: the lean jumped by ${pose.rollAngle - before.roll}`);
    step(1, 0.8);
  }
});

test('natural steering leaves the Drunkard his weave, and less motion holds a resting body still', () => {
  const plan = createProvingGround();
  const dt = 1 / SIMULATION.hz;
  /** Straight ahead at full push: how wide the line is, and the most the steering answered. */
  const weave = (on: boolean): { wide: number; steer: number } => {
    const controller = new EucController(new PlanTerrainSampler(plan), { spawn: plan.spawn });
    const pose = createPose();
    const natural = new NaturalRider();
    natural.on = on;
    controller.setRideStyle(rideStyleFor('drunkard'));
    natural.dress(controller);
    natural.reset(controller);
    let low = Infinity, high = -Infinity, steer = 0;
    for (let i = 0; i < 20 / dt; i += 1) {
      const go = natural.before({ x: 0, y: 1, gas: 0, brake: 0 }, true, false, false, dt) ?? { throttle: 1, steer: 0 };
      controller.step(dt, { ...NEUTRAL_ACTIONS, ...go });
      controller.writePose(pose);
      natural.after(controller, pose, false, 0, dt);
      low = Math.min(low, pose.x); high = Math.max(high, pose.x); steer = Math.max(steer, Math.abs(go.steer));
    }
    return { wide: high - low, steer };
  };
  const natural = weave(true);
  assert.equal(natural.steer, 0, 'the steering does not hold him straight');
  assert.ok(Math.abs(natural.wide - weave(false).wide) < 1e-9 && natural.wide > 0.25, `he weaves as ever: ${natural.wide}`);

  /** How far the drawn body moves in four seconds of standing. */
  const moves = (still: boolean): number => {
    const controller = new EucController(new PlanTerrainSampler(plan), { spawn: plan.spawn });
    const pose = createPose();
    const rider = new NaturalRider();
    rider.still = still;
    rider.dress(controller);
    rider.reset(controller);
    let low = Infinity, high = -Infinity;
    for (let i = 0; i < 6 / dt; i += 1) {
      controller.step(dt, { ...NEUTRAL_ACTIONS, ...rider.before({ x: 0, y: 0, gas: 0, brake: 0 }, true, false, false, dt) });
      controller.writePose(pose);
      rider.after(controller, pose, false, 0, dt);
      if (i * dt < 2) continue;
      const all = pose.riderPitch + pose.riderRoll + pose.riderTurnTwist + pose.riderLookYaw + pose.armSwing;
      low = Math.min(low, all); high = Math.max(high, all);
    }
    return high - low;
  };
  assert.ok(moves(false) > 0.01, 'a standing rider breathes');
  assert.ok(moves(true) < 1e-6, 'and does not when less motion is asked for');
});
