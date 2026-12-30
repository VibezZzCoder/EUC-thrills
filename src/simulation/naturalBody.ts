/*! EUC Thrills — (c) 2026 VibezZzCoder — MIT — https://github.com/VibezZzCoder/EUC-thrills */
/**
 * One human seat under NATURAL steering: its steering, its body, and where the body goes on
 * the pose the seat draws. The pose is drawn, recorded for the ghost and read by the camera;
 * the controller never reads it back, so nothing here can move a ride.
 */
import { defaultEucTuning, type EucController, type EucPose } from './EucController.ts';
import { NATURAL_TUNING, NATURAL_TURN_TABLE, NO_HAND, NaturalSeat, roundHand, type NaturalHand } from './naturalSteering.ts';
import { RiderWeight } from './riderWeight.ts';

/** Radians the drawn wheel tips before a pedal throws sparks: a fast, full carve. They cost no speed. */
const SCRAPES = 0.535;
/** How much of the rig's own crouch the give of the legs is. */
const KNEES = 0.25;
/**
 * How much of the held CHARGE's fold goes in a hard lean, how much of the lean goes in a full
 * fold, and the leans (radians) between which the fold goes. Folded and leaned over both, the
 * inside knee went 8 cm into the road; with these it stays 4 cm above it (`render/naturalPose.test.ts`).
 */
const CORNER = { unfold: 0.6, upright: 0.25, from: 0.2, over: 0.3 };
/**
 * Folded and rolling backward, how much of the trunk's lean goes, and how soon as they fold. A back
 * leaned over with the wheel put the hand into loose trousers (`render/riderClearanceRidden.test.ts`).
 */
const FOLDED_BACK = { straight: 0.9, soon: 3 };
/** A living body is never quite still: breath, a sway, the eyes, the arms (radians, and a share of a swing). */
const ALIVE = { breath: 0.014, sway: 0.012, turn: 0.016, look: 0.045, arms: 0.045 };
/** Seconds in which the drawn lean goes over to the controller's own in a crash. */
const FALLS = 0.12;

/** The two of NATURAL's numbers that the game's own tuning replay does not write back. */
const OWN = defaultEucTuning();
const CLASSIC_TUNING = Object.freeze({ pedalStrikeGraceAngle: OWN.pedalStrikeGraceAngle, landingMisalignReference: OWN.landingMisalignReference });

export class NaturalRider {
  /**
   * False rides exactly as before NATURAL: steering, body, camera and landings. After changing
   * it, replay the game's tuning on every seat (which calls `dress`) and call `reset`.
   */
  on = true;
  /** The player asked their device for less motion: nothing moves of itself, only with the ride. */
  still = false;
  readonly seat = new NaturalSeat();
  readonly weight = new RiderWeight();
  readonly hand: NaturalHand = { ...NO_HAND };
  private fell = 0;
  /** The lean last drawn while riding: where a fall starts from. */
  private drawn = 0;
  private swung = 0;
  private raised = 0;
  private wasDown = false;

  /** On every new controller, and again after every other `setTuning`. */
  dress(controller: EucController): void {
    controller.setTuning(this.on ? NATURAL_TUNING : CLASSIC_TUNING);
    controller.setTurnTable(this.on ? NATURAL_TURN_TABLE : null);
  }

  reset(controller: EucController): void {
    this.seat.reset(controller); this.weight.reset();
    this.fell = this.drawn = this.swung = this.raised = 0; this.wasDown = false;
  }

  /** The hand of this step, `live` false while nobody rides (a menu, a count). Null: ride the snapshot as it is. */
  before(hand: { x: number; y: number; gas: number; brake: number }, live: boolean, near: boolean, hop: boolean, dt: number): { throttle: number; steer: number } | null {
    if (!this.on) return null;
    if (live) roundHand(this.hand, hand, this.seat.ride.speed); else Object.assign(this.hand, NO_HAND);
    this.hand.near = near;
    return this.seat.before(this.hand, hop, dt);
  }

  /** After the controller's step and its `writePose`: the body, laid on that pose. */
  after(controller: EucController, pose: EucPose, crouch: boolean, landed: number, dt: number): void {
    if (!this.on) return;
    const { seat, weight, hand } = this, s = seat.steering;
    seat.after(controller, hand, dt);
    pose.eyeTurn = s.eyeYaw - (pose.headingY - pose.calmTurn); // (both unwrapped; wrapped, the chase would whip round on a turn about)
    if (seat.ride.down) {
      if (!this.wasDown) this.fell = this.drawn - pose.rollAngle;
      const left = Math.exp(-dt / FALLS);
      this.fell *= left;
      pose.armSwing = this.swung *= left;
      pose.armsUp = this.raised *= left;
      pose.rollAngle += this.fell;
      weight.reset();
    } else {
      const keen = Math.hypot(hand.x, hand.y);
      weight.step(dt, seat.ride, s, pose, keen, crouch, s.back ? Math.max(hand.brake, keen) : 0);
      if (landed > 0) weight.land(landed);
      lay(pose, weight, this.still);
      this.drawn = pose.rollAngle; this.swung = pose.armSwing; this.raised = pose.armsUp;
    }
    this.wasDown = seat.ride.down;
  }

  /**
   * A paddle knocked them down after this step was drawn, and the controller wrote its pose over
   * it. The eyes, the lean and the arms go back to where they were; the next `after` lets them go.
   */
  knockedDown(pose: EucPose): void {
    if (!this.on) return;
    pose.eyeTurn = this.seat.steering.eyeYaw - (pose.headingY - pose.calmTurn);
    pose.rollAngle = this.drawn; pose.armSwing = this.swung; pose.armsUp = this.raised;
  }
}

/** The body on the pose fields the rig already draws. */
function lay(pose: EucPose, weight: RiderWeight, still: boolean): void {
  const w = weight.now, ahead = 1 - pose.reverseBlend, riding = 1 - pose.restFactor;
  const lean = Math.abs(w.tip), tip = w.tip * (1 - CORNER.upright * pose.tuck);
  pose.rollAngle = tip;
  pose.tuck *= 1 - CORNER.unfold * ahead * Math.max(0, Math.min(1, (lean - CORNER.from) / CORNER.over));
  pose.riderRoll = w.trunk * (1 - FOLDED_BACK.straight * pose.reverseBlend * Math.min(1, pose.tuck * FOLDED_BACK.soon));
  // Riding backward the rig has a look of its own over the shoulder.
  pose.riderLookYaw = Math.max(-1, Math.min(1, w.look)) * ahead;
  pose.riderTurnTwist = w.open * ahead;
  // The hands come last, and rise in the air.
  pose.armSwing = w.arms;
  pose.armsUp = w.up;
  // Slow, the wheel hunts for its balance under them.
  pose.wobbleYaw += weight.weave;
  if (!still) {
    const t = weight.time;
    pose.riderPitch += ALIVE.breath * Math.sin(t * 1.9 + 2);
    pose.riderRoll += ALIVE.sway * Math.sin(t * 0.9 + 3);
    pose.riderTurnTwist += ALIVE.turn * Math.sin(t * 0.7 + 1) * ahead;
    pose.riderLookYaw += ALIVE.look * Math.sin(t * 0.47 + 2) * (1 - Math.min(1, Math.abs(w.look) * 2)) * ahead;
    pose.armSwing += ALIVE.arms * Math.sin(t * 1.1 + 4);
  }
  // The low, folded corner stance belongs to the old turn: they stand.
  pose.technicalTurn = 0;
  // The legs give a little with the load of a turn, a hard stop and a landing. (This rig's
  // crouch folds far deeper than `low` means: a quarter of it, or slow turns sit him down.)
  pose.crouch = Math.max(pose.crouch, Math.min(1, w.low) * KNEES * riding);
  const over = Math.abs(tip) - SCRAPES;
  pose.pedalStrike = over > 0 && pose.airBlend === 0 && Math.abs(pose.speed) > 5 ? Math.sign(tip) * over : 0;
}
