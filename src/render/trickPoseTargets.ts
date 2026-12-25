/*! EUC Thrills — (c) 2026 VibezZzCoder — MIT — https://github.com/VibezZzCoder/EUC-thrills */
import * as THREE from 'three';
import { RIDER_BLOCKOUT, TRICK_POSES, WHEEL } from '../data/tuning.ts';
import type { LoftProfile } from './blockoutKit.ts';

/** Trick poses, 0..1 each, already smoothed (`app/airPoses.ts`). */
export interface TrickShares { sit: number; tuck: number; grab: number; noFeet: number; stretch: number }
export type TrickPoseId = keyof TrickShares;

/**
 * Laid one over the other in this order, each by its own share: a grab lies
 * over the tuck it grew from, a stretch over no feet.
 */
export const TRICK_POSE_ORDER = ['sit', 'tuck', 'grab', 'noFeet', 'stretch'] as const;

/** The poses that need both hands. With a paddle in one they are held back. */
export const needsBothHands = (id: TrickPoseId): boolean => id === 'grab' || id === 'noFeet' || id === 'stretch';

/** What one rider on one machine measures, taken once at build. */
export interface TrickFit {
  /** The highest thing under the seat, and the highest thing the hands can rest on. */
  readonly seatTop: number;
  readonly handTop: number;
  /** Each palm's distance from the middle: clear of a carry handle, if there is one. */
  readonly handOut: number;
  /** Half the shell's width where a grabbing hand lies on its flank. */
  readonly flank: number;
  /** The shell's front at the same height. */
  readonly nose: number;
  /** A skirt hangs over the shell (`TRICK_POSES.skirt`). */
  readonly skirt: boolean;
  /** The lowest point of the rider's seat, below the hip joints (negative). */
  readonly seatBottom: number;
  /** Wrist to the far end of the hand, or of what it holds: left, right. */
  readonly handLength: readonly [left: number, right: number];
  /** The side that grabs: +1 left. A hand that holds something stays free. */
  readonly grabSide: 1 | -1;
}

/** Heights and widths of the machine, by looking down and across at it. */
export function measureWheel(body: THREE.Object3D | undefined): Pick<TrickFit, 'seatTop' | 'handTop' | 'handOut' | 'flank' | 'nose'> {
  if (body === undefined) {
    return { seatTop: WHEEL.shellHeight, handTop: WHEEL.shellHeight, handOut: TRICK_POSES.handleHalfWidth, flank: WHEEL.shellWidth / 2, nose: WHEEL.shellLength / 2 };
  }
  body.updateMatrixWorld(true);
  const ray = new THREE.Raycaster();
  const toWorld = body.matrixWorld;
  const from = new THREE.Vector3();
  const aim = new THREE.Vector3();
  const inverse = toWorld.clone().invert();
  const hit = (x: number, y: number, z: number, dx: number, dy: number, dz = 0): THREE.Vector3 | null => {
    ray.set(from.set(x, y, z).applyMatrix4(toWorld), aim.set(dx, dy, dz).transformDirection(toWorld));
    const first = ray.intersectObject(body, true)[0];
    return first === undefined ? null : first.point.applyMatrix4(inverse);
  };
  const highest = (zs: readonly number[], xs: readonly number[] = [0, 0.05]): number => {
    let top = 0;
    for (const z of zs) for (const x of xs) top = Math.max(top, hit(x, 2, z, 0, -1)?.y ?? 0);
    return top > 0 ? top : WHEEL.shellHeight;
  };
  const { gripHeight, gripBack } = TRICK_POSES.grab;
  // Under the palm itself: beside a carry handle the deck is up to 50 mm lower.
  const { handleHalfWidth, handleRise, besideHandle } = TRICK_POSES;
  const handTop = highest([0, 0.05, 0.09], [handleHalfWidth, handleHalfWidth + 0.03]);
  return {
    seatTop: highest([-0.10, -0.05]),
    handTop,
    handOut: highest([0, 0.05], [0]) > handTop + handleRise ? besideHandle : handleHalfWidth,
    flank: hit(1, gripHeight, -gripBack, -1, 0)?.x ?? WHEEL.shellWidth / 2,
    nose: hit(0.04, gripHeight, 1, 0, 0, -1)?.z ?? WHEEL.shellLength / 2,
  };
}

/** A limb's half thickness `down` metres along its bone, between its rings. */
export function limbRadius(profile: LoftProfile, down: number): number {
  let below = profile[0]!;
  let above = profile[profile.length - 1]!;
  for (const ring of profile) {
    if (ring.y <= -down && ring.y >= below.y) below = ring;
    if (ring.y >= -down && ring.y <= above.y) above = ring;
  }
  const size = (ring: typeof below): number => (ring.halfWidth + ring.halfDepth) / 2;
  const span = above.y - below.y;
  return span > 1e-9 ? size(below) + (size(above) - size(below)) * ((-down - below.y) / span) : size(below);
}

/** The posed body a hand is placed against, all in the rider root's frame. */
export interface PosedBody {
  /** The hips' own up. */
  readonly up: THREE.Vector3;
  readonly shoulder: THREE.Vector3;
  readonly hip: THREE.Vector3;
  /** Down the thigh, from hip to knee, length one. */
  readonly thigh: THREE.Vector3;
  readonly thighProfile: LoftProfile;
  /** The machine's own yaw and roll under the rider; what is bolted to it turns with it. */
  readonly wheel: THREE.Quaternion;
}

/** Where a wrist goes, which way its elbow falls, and how the open hand lies. */
export interface HandPlace {
  readonly wrist: THREE.Vector3;
  /** Rider root's frame. */
  readonly elbow: THREE.Vector3;
  /** The way the fingers point. */
  readonly along: THREE.Vector3;
  /** Out of the back of the hand, away from what it rests on. */
  readonly back: THREE.Vector3;
}

export const createHandPlace = (): HandPlace => ({
  wrist: new THREE.Vector3(), elbow: new THREE.Vector3(), along: new THREE.Vector3(), back: new THREE.Vector3(),
});

const ARM = RIDER_BLOCKOUT.upperArmLength + RIDER_BLOCKOUT.forearmLength;

/** The palm on the thigh, sliding toward the hip until the arm reaches it. */
function onThigh(
  body: PosedBody, side: number, fit: TrickFit, along: number, least: number, out: HandPlace,
): void {
  const { thigh, hip, shoulder } = body;
  out.back.addScaledVector(thigh, -out.back.dot(thigh)).normalize();
  const length = fit.handLength[side > 0 ? 0 : 1];
  // A hand that holds something keeps it off the leg instead of lying on it.
  const depth = length > TRICK_POSES.heldLength ? TRICK_POSES.heldClearance + TRICK_POSES.palmDepth : TRICK_POSES.palmDepth;
  for (let step = 0; step <= 8; step += 1) {
    const down = RIDER_BLOCKOUT.thighLength * (along + (least - along) * (step / 8));
    out.wrist.copy(hip).addScaledVector(thigh, down)
      .addScaledVector(out.back, depth + Math.max(
        limbRadius(body.thighProfile, down),
        limbRadius(body.thighProfile, down + TRICK_POSES.palmReach),
      ));
    if (out.wrist.distanceTo(shoulder) <= ARM * TRICK_POSES.armReach) break;
  }
  out.along.copy(thigh);
}

/**
 * One hand's place in one pose. Taken from the posed leg and the measured
 * machine, so a palm lies on a surface instead of in it whatever the wheel's
 * height, the rider's trousers or the lean of the moment.
 */
export function placeHand(id: TrickPoseId, side: 1 | -1, body: PosedBody, fit: TrickFit, out: HandPlace): void {
  if (id === 'sit') {
    out.back.set(side * 0.30, 1, 0.15);
    onThigh(body, side, fit, TRICK_POSES.sit.alongThigh, TRICK_POSES.sit.alongThighLeast, out);
    if (fit.skirt) {
      // In a corner the inside thigh drops away under the cloth; the hand
      // stays on top of it.
      const { thighDrop, handOverCloth } = TRICK_POSES.skirt;
      const drop = (-body.thigh.dot(body.up) - thighDrop) / 0.2;
      out.wrist.addScaledVector(out.back, handOverCloth * Math.min(1, Math.max(0, drop)));
    }
    out.elbow.set(side, 0, -0.75);
    return;
  }
  if (id === 'tuck') {
    // Round the outside of the knees, elbows in: small and tight.
    out.back.set(side, 0.35, 0);
    onThigh(body, side, fit, TRICK_POSES.tuck.alongThigh, TRICK_POSES.tuck.alongThighLeast, out);
    out.elbow.set(side * 0.7, 0.2, -1);
    return;
  }
  if (id === 'grab') {
    const { gripHeight, gripBack } = TRICK_POSES.grab;
    if (side === fit.grabSide && fit.skirt) {
      out.along.set(0, -1, 0.05).normalize();
      out.back.set(0, 0.05, 1);
      out.wrist.set(side * 0.04, gripHeight, fit.nose + TRICK_POSES.palmDepth)
        .addScaledVector(out.along, -TRICK_POSES.palmReach);
      out.elbow.set(side, 0.1, -0.2);
      turnWithWheel(body, out);
    } else if (side === fit.grabSide) {
      // Flat on the flank behind the thigh, where the chase view sees it too.
      out.along.set(-side * 0.12, -1, -0.12).normalize();
      out.back.set(side, 0.05, 0);
      out.wrist.set(side * (fit.flank + TRICK_POSES.palmDepth), gripHeight, -gripBack)
        .addScaledVector(out.along, -TRICK_POSES.palmReach);
      out.elbow.set(side, 0.1, -0.15);
      turnWithWheel(body, out);
    } else {
      out.along.set(side * 0.62, 0.78, 0.10).normalize();
      out.back.set(0, 0, -1);
      out.wrist.copy(body.shoulder).addScaledVector(out.along, ARM * 0.95);
      out.elbow.set(side * 0.3, -1, -0.3);
    }
    return;
  }
  // No feet and full stretch: the weight on both hands, on top of the wheel.
  const length = fit.handLength[side > 0 ? 0 : 1];
  const { handleBack, heldLength, palmDepth } = TRICK_POSES;
  if (length > heldLength) {
    // What it holds stands upright on the wheel under the fist.
    out.along.set(0, -1, 0);
    out.back.set(0, 0, 1);
    out.wrist.set(side * fit.handOut, fit.handTop + length, 0);
  } else {
    out.along.set(side * 0.14, -0.06, 1).normalize();
    out.back.set(0, 1, 0);
    out.wrist.set(side * fit.handOut, fit.handTop + palmDepth,
      id === 'noFeet' && fit.skirt ? TRICK_POSES.skirt.handForward - handleBack : -handleBack);
  }
  out.elbow.set(side, 0, -0.15);
  turnWithWheel(body, out);
}

function turnWithWheel(body: PosedBody, out: HandPlace): void {
  out.wrist.applyQuaternion(body.wheel);
  out.along.applyQuaternion(body.wheel);
  out.back.applyQuaternion(body.wheel);
}

/** The free feet of the two poses that take them off; false leaves them on the pedals. */
export function placeFoot(id: TrickPoseId, side: 1 | -1, seconds: number, out: THREE.Vector3): boolean {
  if (id === 'noFeet') {
    const pose = TRICK_POSES.noFeet;
    const kick = -side * Math.sin((2 * Math.PI * seconds) / pose.kickSeconds);
    out.set(side * pose.footOut, pose.footHeight + pose.kickRise * kick, -pose.footBack - pose.kickSwing * kick);
    return true;
  }
  if (id === 'stretch') {
    const pose = TRICK_POSES.stretch;
    out.set(side * pose.footOut, pose.footHeight, -pose.footBack);
    return true;
  }
  return false;
}

/** Which way a knee points. `inside` is how far this is a corner's inside leg, 0..1. */
export function placeKnee(id: TrickPoseId, side: 1 | -1, inside: number, out: THREE.Vector3): void {
  if (id === 'noFeet') out.set(side * 0.3, 0.1, 1);
  else if (id === 'stretch') out.set(side * 0.1, -1, 0);
  else if (id === 'sit') out.set(side * (TRICK_POSES.sit.kneeOut + TRICK_POSES.sit.kneeOutInside * inside), 0, 1);
  else out.set(side * TRICK_POSES[id].kneeOut, 0, 1);
  out.normalize();
}

/** Toes down, radians, over the boot the leg solve keeps level. */
export function toeDown(id: TrickPoseId, side: 1 | -1, seconds: number): number {
  if (id === 'stretch') return TRICK_POSES.stretch.toe;
  if (id !== 'noFeet') return 0;
  return -0.1 - 0.15 * side * Math.sin((2 * Math.PI * seconds) / TRICK_POSES.noFeet.kickSeconds);
}

type Reach = readonly [x: number, height: number, z: number];

/**
 * How far each big pose reaches from the wheel, for the walls: the body's
 * furthest points in the rig's own frame, from the pose it grows out of to
 * the whole pose. A wall inside one of them holds the pose short of it.
 */
export const TRICK_REACH: Readonly<Partial<Record<TrickPoseId, readonly (readonly [from: Reach, to: Reach])[]>>> = {
  grab: [[[0.35, 1.1, 0], [0.72, 1.45, 0.1]], [[-0.35, 1.1, 0], [-0.72, 1.45, 0.1]]],
  noFeet: [
    [[0.25, 0.4, -0.15], [0.76, 0.5, -0.5]], [[-0.25, 0.4, -0.15], [-0.76, 0.5, -0.5]],
    [[0, 0.95, -0.15], [0, 0.95, -0.52]],
  ],
  stretch: [[[0.5, 0.75, -0.5], [0.22, 1.0, -1.5]], [[-0.5, 0.75, -0.5], [-0.22, 1.0, -1.5]]],
};
