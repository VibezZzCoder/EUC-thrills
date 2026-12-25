/*! EUC Thrills — (c) 2026 VibezZzCoder — MIT — https://github.com/VibezZzCoder/EUC-thrills */
import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { machineForCharacter } from '../data/machines.ts';
import type { CharacterId } from '../data/riders.ts';
import { NEAR_SOLID, TRICK_POSES } from '../data/tuning.ts';
import { createPose, type EucPose } from '../simulation/EucController.ts';
import { machineLook } from './machineLook.ts';
import { PLAYABLE_RIDER_LOOKS, riderLook } from './riderLook.ts';
import { createRidingRig, type RidingRig } from './ridingRig.ts';
import type { TrickShares } from './trickPoseTargets.ts';

/** The rig's side of sitting and the air poses (`setAirPoses`), on the real riders and wheels. */

const NONE: TrickShares = { sit: 0, tuck: 0, grab: 0, noFeet: 0, stretch: 0 };
const POSES: Readonly<Record<keyof TrickShares, TrickShares>> = {
  sit: { ...NONE, sit: 1 },
  tuck: { ...NONE, tuck: 1 },
  grab: { ...NONE, tuck: 1, grab: 1 },
  noFeet: { ...NONE, noFeet: 1 },
  stretch: { ...NONE, noFeet: 1, stretch: 1 },
};
const NAMES = Object.keys(POSES) as (keyof TrickShares)[];

const build = (id: CharacterId): RidingRig =>
  createRidingRig(riderLook(id), machineLook(machineForCharacter(id)), { consolidate: false });

function draw(rig: RidingRig, shares: TrickShares, over: Partial<EucPose> = {}): RidingRig {
  rig.setAirPoses(shares, 0.3);
  rig.apply(Object.assign(createPose(), { speed: 8, recoverBlend: 1, ...over }));
  rig.group.updateMatrixWorld(true);
  return rig;
}

/** Every placed part and every vertex the rig rewrites, exactly. */
function snapshot(rig: RidingRig): number[] {
  const out: number[] = [];
  rig.group.traverse((part) => {
    out.push(...part.matrixWorld.elements);
    const mesh = part as THREE.Mesh;
    if (!mesh.isMesh) return;
    const positions = mesh.geometry.getAttribute('position') as THREE.BufferAttribute;
    if (positions.usage === THREE.DynamicDrawUsage) out.push(...positions.array);
  });
  return out;
}

const at = (rig: RidingRig, name: string): THREE.Vector3 => {
  const part = rig.group.getObjectByName(name);
  assert.ok(part, `${name} is missing`);
  return part.getWorldPosition(new THREE.Vector3());
};

test('a let-go pose leaves nothing behind, on every rider', () => {
  for (const look of PLAYABLE_RIDER_LOOKS) {
    const never = build(look.id);
    const posed = build(look.id);
    try {
      const rides: Partial<EucPose>[] = [{}, { rollAngle: 0.5, riderRoll: 0.2 }, { airBlend: 1, airHeight: 0.8 }, { restFactor: 1, speed: 0 }];
      rides.forEach((ride, i) => {
        draw(posed, POSES[NAMES[i]!], ride);
        draw(posed, POSES.stretch, ride);
        assert.deepEqual(snapshot(draw(posed, NONE, ride)), snapshot(draw(never, NONE, ride)), `${look.id}, ride ${i}`);
      });
    } finally {
      never.dispose();
      posed.dispose();
    }
  }
});

test('every pose is finite, distinct and keeps its hands out of the shell, on every rider', () => {
  const ray = new THREE.Raycaster();
  const point = new THREE.Vector3();
  for (const look of PLAYABLE_RIDER_LOOKS) {
    const rig = build(look.id);
    try {
      const shell = rig.group.getObjectByName('euc-body') ?? rig.euc.body;
      const seen = new Set<string>();
      for (const name of NAMES) {
        const air = name === 'sit' ? {} : { airBlend: 1, airHeight: 0.8 };
        draw(rig, POSES[name], air);
        assert.ok(snapshot(rig).every(Number.isFinite), `${look.id} ${name}`);
        seen.add([...at(rig, 'rider-hand-left').toArray(), ...at(rig, 'rider-ankle-left').toArray()].map((v) => v.toFixed(2)).join());
        for (const side of ['left', 'right']) {
          const hand = rig.group.getObjectByName(`rider-hand-${side}`) as THREE.Mesh;
          const vertices = hand.geometry.getAttribute('position');
          let deepest = 0;
          for (let i = 0; i < vertices.count; i += Math.ceil(vertices.count / 60)) {
            hand.localToWorld(point.fromBufferAttribute(vertices, i));
            // Under the top as seen from above, and inside the flank: in it.
            ray.set(new THREE.Vector3(point.x, 3, point.z), new THREE.Vector3(0, -1, 0));
            const top = ray.intersectObject(shell, true)[0]?.point.y ?? 0;
            ray.set(new THREE.Vector3(Math.sign(point.x) * 2, point.y, point.z), new THREE.Vector3(-Math.sign(point.x), 0, 0));
            const flank = Math.abs(ray.intersectObject(shell, true)[0]?.point.x ?? 0);
            if (point.y > 0.3) deepest = Math.max(deepest, Math.min(top - point.y, flank - Math.abs(point.x)));
          }
          // Read straight down and straight across, which overstates it where
          // the shell slopes: Maribel's grab reads 12 mm here and is 2 mm.
          assert.ok(deepest <= 0.014, `${look.id} ${name}: ${side} hand ${(deepest * 1000).toFixed(0)} mm in the shell`);
        }
      }
      assert.equal(seen.size, NAMES.length, look.id);
    } finally {
      rig.dispose();
    }
  }
});

test('sitting is upright on the wheel, hands on the thighs; a tuck is lower and folded', () => {
  for (const look of PLAYABLE_RIDER_LOOKS) {
    const rig = build(look.id);
    try {
      const head = (): number => at(rig, 'rider-neck').y;
      const standing = (draw(rig, NONE), head());
      draw(rig, POSES.sit);
      const seated = head();
      const knees = (['left', 'right'] as const).map((side) => ({
        hand: at(rig, `rider-hand-${side}`), hip: at(rig, `rider-hip-${side}`), knee: at(rig, `rider-knee-${side}`),
      }));
      for (const { hand, hip, knee } of knees) {
        const near = new THREE.Line3(hip, knee).closestPointToPoint(hand, true, new THREE.Vector3());
        assert.ok(near.distanceTo(hand) < 0.2, `${look.id}: hand ${near.distanceTo(hand).toFixed(2)} m from the thigh`);
      }
      draw(rig, POSES.tuck, { airBlend: 1, airHeight: 0.8 });
      assert.ok(seated < standing - 0.08, `${look.id}: seated ${seated}, standing ${standing}`);
      assert.ok(head() < seated - 0.08, `${look.id}: tucked ${head()}, seated ${seated}`);
    } finally {
      rig.dispose();
    }
  }
});

test('with a paddle in the hand, grab, no feet and stretch are held back and the paddle arm keeps its carry', () => {
  const rig = build('cool-rider');
  try {
    rig.applySwing(new THREE.Vector3(-0.3, 1, 1), 0, 0);
    const air = { airBlend: 1, airHeight: 0.8 };
    const neutral = snapshot(draw(rig, NONE, air));
    assert.deepEqual(snapshot(draw(rig, POSES.noFeet, air)), neutral);
    assert.deepEqual(snapshot(draw(rig, POSES.stretch, air)), neutral);
    const tuck = snapshot(draw(rig, POSES.tuck, air));
    assert.notDeepEqual(tuck, neutral);
    assert.deepEqual(snapshot(draw(rig, POSES.grab, air)), tuck);
  } finally {
    rig.dispose();
  }
});

test('a wall behind a full stretch shortens it and does not shove the wheel', () => {
  const rig = build('cool-rider');
  const { directions, bandHeights, probeDistance, maxPush } = NEAR_SOLID;
  const wall = (distance: number): number[] => bandHeights.flatMap(() =>
    Array.from({ length: directions }, (_, index) => {
      const facing = -Math.cos((2 * Math.PI * index) / directions);
      return facing > 1e-6 && distance / facing <= probeDistance ? distance / facing : Infinity;
    }));
  try {
    const behind = (): number => at(rig, 'rider-ankle-left').z;
    const free = (draw(rig, POSES.stretch), behind());
    let last = free;
    for (const distance of [0.9, 0.7, 0.5]) {
      for (let frame = 0; frame < 30; frame += 1) {
        rig.setNearSolids(0, wall(distance), 0, 1 / 60);
        draw(rig, POSES.stretch);
      }
      assert.ok(behind() > last + 0.02, `${distance} m: ${behind()} after ${last}`);
      const push = Math.hypot(...rig.nearPush);
      assert.ok(push <= TRICK_POSES.maxPush + 1e-9, `${distance} m: ${push}`);
      last = behind();
    }
    // Too close for even no feet: riding, not half of a trick.
    for (let frame = 0; frame < 30; frame += 1) {
      rig.setNearSolids(0, wall(0.4), 0, 1 / 60);
      draw(rig, POSES.stretch);
    }
    const held = snapshot(rig);
    const off = snapshot(draw(rig, NONE)).reduce((most, value, i) => Math.max(most, Math.abs(value - held[i]!)), 0);
    assert.ok(off < 1e-3, `0.4 m: ${off} from plain riding`);
    assert.ok(TRICK_POSES.maxPush < maxPush);
  } finally {
    rig.dispose();
  }
});

test('one foot off in a corner on its own side is back on the pedal before its knee meets the road', () => {
  const rig = build('cool-rider');
  try {
    const lowest = (rollAngle: number, share: number): number => {
      rig.setTrickPose(share, -1);
      draw(rig, NONE, { rollAngle, riderRoll: rollAngle * 0.27, tuck: 1, crouch: 0.55 });
      return Math.min(at(rig, 'rider-knee-right').y, at(rig, 'rider-ankle-right').y);
    };
    assert.equal(lowest(-0.64, 1), lowest(-0.64, 0));
    assert.ok(lowest(0, 1) > lowest(0, 0) + 0.02, 'straight on, the foot never left');
  } finally {
    rig.dispose();
  }
});

test('riding on one foot, the free foot is out to the side of the wheel, and a bump does not move it', () => {
  for (const look of PLAYABLE_RIDER_LOOKS) {
    const rig = build(look.id);
    try {
      const planted = (draw(rig, NONE), at(rig, 'rider-ankle-right'));
      rig.setTrickPose(1, -1);
      const riding = (draw(rig, NONE), at(rig, 'rider-ankle-right'));
      assert.ok(planted.x - riding.x > 0.2 && riding.y - planted.y > 0.2, look.id);
      draw(rig, NONE, { airHeight: 0.1, airBlend: 0.6 });
      assert.ok(at(rig, 'rider-ankle-right').distanceTo(riding) < 1e-6, `${look.id}: a bump moved the foot`);
      // The air pose keeps its own, narrower place.
      rig.setTrickPose(0, -1);
      draw(rig, NONE);
      rig.setTrickPose(1, -1);
      draw(rig, NONE, { airHeight: 0.8, airBlend: 1 });
      assert.ok(planted.x - at(rig, 'rider-ankle-right').x < 0.1, look.id);
    } finally {
      rig.dispose();
    }
  }
});

test('in no feet and a stretch both hands press on the wheel, on every rider', () => {
  const ray = new THREE.Raycaster();
  const point = new THREE.Vector3();
  for (const look of PLAYABLE_RIDER_LOOKS) {
    const rig = build(look.id);
    try {
      const shell = rig.group.getObjectByName('euc-body') ?? rig.euc.body;
      for (const name of ['noFeet', 'stretch'] as const) {
        draw(rig, POSES[name], { airBlend: 1, airHeight: 0.8 });
        for (const side of ['left', 'right']) {
          const hand = rig.group.getObjectByName(`rider-hand-${side}`) as THREE.Mesh;
          const vertices = hand.geometry.getAttribute('position');
          let gap = Infinity;
          for (let i = 0; i < vertices.count; i += 2) {
            hand.localToWorld(point.fromBufferAttribute(vertices, i));
            ray.set(new THREE.Vector3(point.x, 3, point.z), new THREE.Vector3(0, -1, 0));
            const top = ray.intersectObject(shell, true)[0]?.point.y;
            if (top !== undefined) gap = Math.min(gap, point.y - top);
          }
          assert.ok(gap < 0.02, `${look.id} ${name}: ${side} hand ${(gap * 1000).toFixed(0)} mm over the wheel`);
        }
      }
    } finally {
      rig.dispose();
    }
  }
});

test('a trick in a hop from a standstill stands on both pedals while the rest stance lets go', () => {
  const rig = build('cool-rider');
  try {
    const air = { airBlend: 1, airHeight: 0.4, speed: 0 };
    // Against the wheel, which leans over in the rest stance.
    const boot = (): THREE.Vector3 => rig.euc.body.worldToLocal(at(rig, 'rider-ankle-left'));
    const onPedal = (draw(rig, POSES.tuck, air), boot());
    draw(rig, POSES.tuck, { ...air, restFactor: 0.43 });
    assert.ok(boot().distanceTo(onPedal) < 0.01, `${boot().distanceTo(onPedal)} m off the pedal`);
  } finally {
    rig.dispose();
  }
});
