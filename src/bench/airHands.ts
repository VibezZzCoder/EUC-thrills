/*! EUC Thrills — (c) 2026 VibezZzCoder — MIT — https://github.com/VibezZzCoder/EUC-thrills */
import { AirPoser, type PoseId } from '../app/airPoses.ts';
import type { OneFootPoseState } from '../app/oneFootPose.ts';
import type { EucController } from '../simulation/EucController.ts';
import { STEP_SECONDS } from './jumpBench.ts';

/** What a bench rider does with a flight beyond the 180 and the held foot. */
export interface AirPlan {
  /** Tap HOP once more after the 180, whenever the wheel would take a 360. */
  readonly fullSpin?: boolean;
  /** Press Charge fresh in the air once a foot is off, for no feet. */
  readonly airCharge?: boolean;
}

/** A thumb's pause between the two taps, in steps: 67 ms. */
const SECOND_TAP_STEPS = 8;

/**
 * The bench riders' hands for the 360 and the held air poses. The poses come
 * from the game's own `AirPoser`, stepped in `Game`'s order: after the wheel
 * and after the one-foot pose.
 */
export class AirHands {
  private readonly plan: AirPlan;
  private readonly poser = new AirPoser();
  private sinceSpin = -1;

  constructor(plan: AirPlan) {
    this.plan = plan;
  }

  /** Asked before the step: is this the press that makes the running 180 a 360? */
  secondTap(controller: EucController, spinNow: boolean): boolean {
    if (spinNow) {
      this.sinceSpin = 0;
      return false;
    }
    if (this.sinceSpin < 0) return false;
    if (controller.snapshot().grounded) {
      this.sinceSpin = -1;
      return false;
    }
    this.sinceSpin += 1;
    if (this.plan.fullSpin !== true || this.sinceSpin < SECOND_TAP_STEPS || !controller.canAcceptFullSpin) return false;
    this.sinceSpin = -1;
    return true;
  }

  /** Charge's level for this step: let go at the takeoff and pressed again with the foot off. */
  charge(grounded: boolean, ground: boolean, foot: OneFootPoseState): boolean {
    return this.plan.airCharge === true && !grounded ? foot.state === 'posing' : ground;
  }

  /** After the step: the best whole pose of this flight, for the facts. */
  step(controller: EucController, charge: boolean, hopHeld: boolean, foot: OneFootPoseState): PoseId {
    this.poser.step(controller, charge, hopHeld, foot.state === 'posing', controller.steady, STEP_SECONDS);
    return this.poser.flown(controller.flightIndex);
  }
}
