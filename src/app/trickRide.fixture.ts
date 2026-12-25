/*! EUC Thrills — (c) 2026 VibezZzCoder — MIT — https://github.com/VibezZzCoder/EUC-thrills */
import { INPUT, EUC } from '../data/tuning.ts';
import { NEUTRAL_ACTIONS } from '../input/actions.ts';
import { buildLevelPlan } from '../level/buildPlan.ts';
import { createPose, EucController } from '../simulation/EucController.ts';
import type { LevelPlan } from '../level/plan.ts';
import { PlanTerrainSampler } from '../simulation/planSampler.ts';
import { AirPoser, type PoseShares } from './airPoses.ts';
import { GroundFoot } from './groundFoot.ts';
import { createOneFootPose, oneFootQualifiedThisFlight, stepOneFootFromController } from './oneFootPose.ts';

/** The real controller on flat ground with the pose machines beside it, for their tests. */

export const STEP = 1 / 120;
const FLAT = buildLevelPlan(
  [{ id: 'flat', length: 900, halfWidth: 12, surface: 'pavement', shoulder: 2 }],
  {
    id: 'trick-ride', spawn: { position: { x: 0, y: 0, z: 0 }, headingY: 0 },
    surround: { height: 0, surface: 'pavement' }, spacing: 8,
  },
);

type Held = [from: number, to: number];

export interface RideScript {
  readonly speed: number;
  readonly length: number;
  readonly hop?: readonly Held[];
  readonly charge?: readonly Held[];
  readonly maySit?: (t: number) => boolean;
  /** Rides with a paddle in hand. */
  readonly handFull?: boolean;
  /** Crashes the first time this pose is whole. */
  readonly crashIn?: keyof PoseShares;
  /** Another place than flat ground, and where the ride begins there. */
  readonly plan?: LevelPlan;
  readonly spawn?: LevelPlan['spawn'];
  /** Leaves the pose machines out, for the comparison that they change no ride. */
  readonly bare?: boolean;
}

export interface RideRow extends PoseShares {
  readonly t: number;
  readonly foot: number;
  readonly flown: number;
  readonly up: boolean;
  readonly down: boolean;
  readonly grounded: boolean;
  readonly quality: string;
  readonly oneFootAir: boolean;
  readonly crashed: boolean;
  readonly body: readonly number[];
}

export function ride(script: RideScript): RideRow[] {
  const plan = script.plan ?? FLAT;
  const controller = new EucController(new PlanTerrainSampler(plan), { spawn: script.spawn ?? plan.spawn });
  if (script.speed > 0) controller.reset(undefined, script.speed);
  const pose = createPose();
  const oneFoot = createOneFootPose();
  const foot = new GroundFoot();
  const poser = new AirPoser();
  const held = (spans: readonly Held[] | undefined, t: number): boolean =>
    spans?.some(([from, to]) => t >= from - 1e-9 && t < to - 1e-9) ?? false;
  const rows: RideRow[] = [];
  let buffer = 0;
  let wasHop = false;
  for (let i = 0; i < Math.round(script.length / STEP); i += 1) {
    const t = i * STEP;
    const hopHeld = held(script.hop, t);
    const crouch = held(script.charge, t);
    if (hopHeld && !wasHop) buffer = INPUT.actionBufferSeconds;
    wasHop = hopHeld;
    const hop = buffer > 0 && (controller.canAcceptHop || controller.canAcceptSpin);
    buffer = hop ? 0 : Math.max(0, buffer - STEP);
    const inside = controller as unknown as {
      beginCrash(cause: string, severity: number, side: number): void; wobbleEnergy: number;
    };
    if (script.crashIn !== undefined && !controller.crashed && poser.shares[script.crashIn] >= 1) {
      inside.beginCrash('landing', script.speed, 0);
    }
    controller.step(STEP, {
      ...NEUTRAL_ACTIONS, throttle: pose.speed < script.speed ? 0.5 : 0, hop, crouch, hopHeld,
    });
    controller.writePose(pose);
    stepOneFootFromController(oneFoot, controller, pose.recoverBlend, STEP, hopHeld, false);
    const calm = pose.recoverBlend >= 1 && !controller.crashed && inside.wobbleEnergy < EUC.crashSafeWobbleCeiling;
    if (script.bare !== true) {
      foot.step(controller, hopHeld, calm, STEP);
      poser.maySit = script.maySit?.(t) ?? true;
      poser.handFull = script.handFull ?? false;
      poser.step(controller, crouch, hopHeld, oneFoot.state === 'posing', calm, STEP);
    }
    rows.push({
      t, ...poser.shares, foot: foot.share, flown: poser.flown(controller.flightIndex),
      up: controller.tookOff, down: controller.touchedDown, grounded: controller.isGrounded,
      quality: controller.lastLandingQuality,
      oneFootAir: oneFootQualifiedThisFlight(oneFoot, controller.flightIndex) && !controller.isGrounded,
      crashed: controller.crashed,
      body: [pose.x, pose.y, pose.z, pose.headingY, pose.speed, pose.rollAngle],
    });
  }
  return rows;
}
