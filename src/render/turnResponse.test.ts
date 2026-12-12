/*! EUC Thrills — (c) 2026 VibezZzCoder — MIT — https://github.com/VibezZzCoder/EUC-thrills */
import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import * as THREE from 'three';
import { GROUND_TURN, RIDER_BLOCKOUT, SIMULATION, WHEEL } from '../data/tuning.ts';
import { machineForCharacter } from '../data/machines.ts';
import { rideStyleFor } from '../data/riders.ts';
import { NEUTRAL_ACTIONS } from '../input/actions.ts';
import { createProvingGround } from '../level/provingGround.ts';
import { EucController, createPose } from '../simulation/EucController.ts';
import { PlanTerrainSampler } from '../simulation/planSampler.ts';
import { machineLook } from './machineLook.ts';
import { RIDER_LOOKS } from './riderLook.ts';
import { createRidingRig } from './ridingRig.ts';

const plan = createProvingGround();
const terrain = new PlanTerrainSampler(plan);
const step = 1 / SIMULATION.hz;

test('a stationary flick leads with the eyes, loads the opposite leg and recovers on every rig', () => {
  for (const look of RIDER_LOOKS) {
    const controller = new EucController(terrain, { spawn: plan.spawn });
    controller.setRideStyle(rideStyleFor(look.id));
    const pose = createPose();
    const rig = createRidingRig(look, machineLook(machineForCharacter(look.id)), { consolidate: false });
    const { pelvis, neck, root } = rig.rider;
    const joint = (part: string) => {
      const j = root.getObjectByName('rider-' + part);
      assert.ok(j, look.id + ' ' + part);
      return j;
    };
    const hand = joint('hand-left');
    const relative = (part: THREE.Object3D) => root.worldToLocal(part.getWorldPosition(new THREE.Vector3()));
    const previous = new THREE.Vector3();
    let peak = 0;
    const ride = (steer: number, ticks: number) => {
      for (let i = 0; i < ticks; i++) {
        controller.step(step, { ...NEUTRAL_ACTIONS, steer });
        controller.writePose(pose);
        rig.apply(pose);
        rig.group.updateMatrixWorld(true);
        const position = relative(hand);
        if (previous.lengthSq()) peak = Math.max(peak, previous.distanceTo(position));
        previous.copy(position);
        for (const side of [1, -1]) {
          const ankle = relative(joint(side === 1 ? 'ankle-left' : 'ankle-right'));
          const expected = new THREE.Vector3(side * RIDER_BLOCKOUT.stanceHalfWidth,
            WHEEL.pedalHeight + RIDER_BLOCKOUT.ankleAbovePedal, 0);
          assert.ok(ankle.distanceTo(expected) < 1e-5, look.id + ' boot drift');
        }
      }
    };
    try {
      ride(0, 1);
      const initialHeight = pelvis.position.y;
      const initialHand = previous.clone();
      ride(1, 9);
      assert.ok(neck.rotation.y < pelvis.rotation.y && pelvis.rotation.y < 0, look.id);
      ride(1, 55);
      assert.ok(pelvis.position.x < -0.025 && pelvis.position.y < initialHeight - 0.03, look.id);
      assert.ok(pelvis.rotation.z > 0.03 && pelvis.rotation.y < -0.19, look.id);
      assert.ok(joint('hip-left').position.y < joint('hip-right').position.y - 0.03, look.id);
      assert.ok(previous.y > initialHand.y + 0.02 && previous.z > initialHand.z + 0.1, look.id + ' balance hand');
      ride(-1, 10);
      assert.ok(pose.riderLookYaw > 0 && pelvis.rotation.y < 0, look.id + ' staggered reversal');
      assert.ok(pelvis.position.y < initialHeight - 0.02, look.id + ' reversal compression');
      for (let i = 0; i < 10; i++) ride(i % 2 ? -1 : 1, 10);
      ride(-1, 54);
      assert.ok(pelvis.position.x > 0.025 && pelvis.rotation.y > 0.19);
      ride(0, 78);
      assert.ok(Math.abs(pelvis.rotation.y) < 0.002 && Math.abs(neck.rotation.y) < 0.002);
      assert.ok(previous.distanceTo(initialHand) < 0.004, look.id + ' return to neutral');
      assert.ok(peak < 0.035, look.id + ' hand jump ' + peak);
      assert.equal(controller.snapshot().distanceTravelled, 0);
      assert.equal(pose.rollAngle, 0);
      assert.ok(Math.abs(pose.riderTurnTwist) < GROUND_TURN.aimTwist * 0.01);
    } finally {
      rig.dispose();
    }
  }
});
