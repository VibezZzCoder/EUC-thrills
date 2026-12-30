/*! EUC Thrills — (c) 2026 VibezZzCoder — MIT — https://github.com/VibezZzCoder/EUC-thrills */
/**
 * NATURAL steering: the stick, the keys or the thumb say WHERE TO GO, seen from
 * behind the rider. The rider leans into it, and the turn builds, holds and lets
 * go. Straight down brakes and, held, rides backward. A hand off the stick turns
 * nothing: this never steers for the rider.
 *
 * It sits in front of `EucController.step` and hands it the same two numbers the
 * controller has always had, `throttle` and `steer`. Speeding up, braking and top
 * speed stay the controller's own. One per human seat; pure state and arithmetic.
 *
 * Angles are the controller's: radians, + to the rider's LEFT. `hand.x` is + to
 * the rider's RIGHT, as `ActionSnapshot.steer` is.
 */
import type { GroundTurnTable } from './groundTurn.ts';
import type { EucTuning } from './EucController.ts';

const clamp = (v: number, a: number, b: number): number => (v < a ? a : v > b ? b : v);
const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
const smooth = (t: number): number => { const u = clamp(t, 0, 1); return u * u * (3 - 2 * u); };
/** An angle brought into (-PI, PI]. */
export const wrap = (a: number): number => {
  const w = (a + Math.PI) % (Math.PI * 2);
  return (w <= 0 ? w + Math.PI * 2 : w) - Math.PI;
};

/** What the hand does this step. `x`, `y`: the stick itself, ROUND, right and up. */
export interface NaturalHand {
  x: number;
  y: number;
  /** The triggers, 0 to 1. Zero on keys and touch. */
  gas: number;
  brake: number;
  /** The view is First-Person: the eye turns with the wheel. */
  near: boolean;
}
export interface NaturalRide { speed: number; heading: number; grounded: boolean }

/** How fast the controller turns the wheel at full lock: the same at every speed. */
const RATE = 6;
/** The controller's riding numbers for this steering: `setTuning(NATURAL_TUNING)`. */
export const NATURAL_TUNING: Partial<EucTuning> = Object.freeze({
  pedalStrikeGraceAngle: 3, landingMisalignReference: 9,
  yawRateLow: RATE, yawRateHigh: RATE, yawFalloffExponent: 1,
  maxLateralG: 1.05, carveGripTopG: 1.05, technicalTurnBonusG: 0,
  rollResponseSeconds: 0.05, turnTechniqueResponseSeconds: 0.02,
});
/** The turning table for this steering: `setTurnTable(NATURAL_TURN_TABLE)`. */
export const NATURAL_TURN_TABLE: Partial<GroundTurnTable> = Object.freeze({
  walkGain: 0, cruiseGain: 0, gripStart: 0, gripFull: 0.5,
  fadeStart: 80, fadeEnd: 90, aimRate: RATE, aimBite: RATE, extraG: 12,
  loadSeconds: 0.004, bankSeconds: 0.05,
});

export const NATURAL = Object.freeze({
  /** Radians a second at most, when slow. */
  most: 4.2,
  /** How many g a hard turn may pull (it is what limits a fast one). */
  pull: 2.2,
  /** Seconds until a turn is at its full, slow and fast. */
  gatherSlow: 0.15, gatherFast: 0.30,
  /** First-Person reads a small push this much nearer to straight on. */
  near: 0.4,
  /** A stick pushed less than this is let go. */
  rest: 0.02,
  /** Radians to a side of straight up or down that still are straight. */
  straight: 0.14,
  /** Rolling back: radians a second at most that their back comes round. */
  backMost: 2.3,
  /** The share of a turn's pull they straighten up with. */
  settle: 0.2,
  /** Seconds: the frame gathering way once the hand lets go. */
  freed: 0.2,
  /** Seconds, slow and fast: the eye catching up with a jump of the frame. */
  lateSlow: 0.42, lateFast: 0.14,
});

/** Part of the way up the stick holds a speed: more below it, a soft brake well over it. */
function heldThrottle(stick: number, speed: number): number {
  const missing = 19 * stick ** 1.4 - speed;
  return missing > 0 ? Math.min(1, missing * 0.5) : Math.max(-0.32, Math.min(0, missing + 1.5) * 0.13);
}
/** First-Person: nearer to straight on in front, less and less so behind. */
const nearer = (a: number): number => a * mix(NATURAL.near, 1, clamp(Math.abs(a) / (Math.PI / 2) - 1, 0, 1));

export class NaturalSteering {
  /** What the controller is handed. */
  throttle = 0;
  steer = 0;
  /** The frame the hand is read in: the way "up the stick" goes, unwrapped. */
  frame: number;
  /** Where the hand points, or null. For the rider's body and eyes. */
  aim: number | null = null;
  /** The turn there is and the turn wished for, radians a second. */
  swing = 0;
  wish = 0;
  /** They pull back (to stop, or riding backward), and to which side of straight back. */
  back = false;
  side = 0;

  private late = 0;
  private meant: number | null = null;
  private swingRate = 0;
  private was = 0;
  private free = 0;
  private near = false;

  constructor(heading = 0) { this.frame = heading; }

  /** Put somewhere new: a start, a reset, a respawn. */
  reset(heading: number): void {
    this.throttle = this.steer = this.swing = this.swingRate = this.wish = 0;
    this.was = this.free = this.side = this.late = 0;
    this.aim = this.meant = null;
    this.back = false;
    this.frame = heading;
  }

  /** Where the chase camera hangs behind: the frame, softly after any jump of it. */
  get eyeYaw(): number { return this.frame - this.late; }

  /**
   * Something other than their hand turned the wheel (a spin, a wall rolled back
   * down, a bump, getting up after a crash): the frame goes with it at once, so up
   * stays ahead, and the eye comes after.
   */
  turned(by: number): void {
    if (by === 0) return;
    this.frame += by; this.late += by;
    if (this.aim !== null) this.aim += by;
    if (this.meant !== null) this.meant += by;
  }

  /** Before the controller's step: the hand becomes `throttle` and `steer`. */
  point(hand: NaturalHand, ride: NaturalRide, dt: number): void {
    const { gas, brake } = hand;
    const v = Math.abs(ride.speed), stick = Math.hypot(hand.x, hand.y);
    this.steer = this.throttle = 0;
    // a: the stick's angle, 0 up, + to the left. off: how far their way is from it.
    // over: the same by the hand itself. down: how far the stick is from up.
    let a = 0, aimed: number | null = null, off = 0, over = 0, down = 0;
    if (stick > NATURAL.rest) {
      a = Math.atan2(-hand.x, hand.y);
      const from = Math.abs(a) > Math.PI / 2 ? Math.sign(a) * Math.PI : 0, o = a - from;
      a = from + Math.sign(o) * Math.max(0, Math.abs(o) - NATURAL.straight) * (Math.PI / 2) / (Math.PI / 2 - NATURAL.straight);
      // The view changed to or from First-Person under a pushed stick: the frame goes
      // to where the hand still means what it did.
      if (hand.near !== this.near && this.aim !== null) {
        const by = hand.near ? a - nearer(a) : nearer(a) - a;
        this.frame += by; this.late += by;
      }
      this.near = hand.near;
      aimed = this.frame + (hand.near ? nearer(a) : a);
      off = over = Math.abs(wrap(aimed - ride.heading));
      down = Math.abs(wrap(a));
      if (hand.near) over = Math.abs(wrap(this.frame + mix(nearer(a), a, clamp(Math.abs(a) * 5 / Math.PI - 2.5, 0, 1)) - ride.heading));
    } else if (ride.speed > 0.5 && ride.grounded) this.throttle = -0.3; // let go: it slows down

    // Back: straight down, or behind the way they are going; the brake trigger too,
    // once they stand. (k: it is held on to a little longer than it is taken up.)
    const k = this.back ? 0.8 : 1;
    this.back = (aimed !== null && (over > 2.2 * k || (down > 2.6 * k && over > 1.1 * k)))
      || (brake > 0 && (ride.speed < 0.5 || this.back));
    this.side = 0;
    if (brake > 0) this.throttle = ride.speed > 0.3 || brake < 0.9 ? -brake : 0;
    else if (gas > 0) {
      const byStick = aimed === null ? 0
        : (stick > 0.93 ? 1 : heldThrottle(stick, ride.speed)) * (off < 0.5 ? 1 : Math.max(0.12, Math.cos(off)));
      this.throttle = Math.max(gas, byStick);
    }
    if (this.throttle < 0 && ride.speed < 0.3) this.throttle = 0;

    const most = Math.min(NATURAL.most, NATURAL.pull * 9.81 / Math.max(v, 0.5));
    const gather = most / mix(NATURAL.gatherSlow, NATURAL.gatherFast, clamp(v / 18, 0, 1));
    // A thumb is never still: near the middle of the stick its way swings about, so it
    // is followed slower there.
    if (aimed === null || this.meant === null) this.meant = aimed;
    else this.meant += wrap(aimed - this.meant) * (1 - Math.exp(-dt / mix(0.45, 0.012, clamp((stick - 0.08) / 0.35, 0, 1))));
    this.aim = this.meant;

    if (this.back) {
      this.throttle = brake > 0 ? -brake : -Math.min(1, stick);
      const straight = down > 1.6 ? wrap(a - Math.PI) : hand.x * 0.9; // how far to a side of straight back
      this.side = -clamp(straight / 0.8, -1, 1) * Math.min(1, stick * 1.3);
      this.aim = this.meant = null;
      // Braking, the stick's side still bends the way they roll. Going back, their
      // back goes where the stick points.
      const rolls = clamp((v - 0.3) / 1.4, 0, 1), round = wrap(this.frame + straight - ride.heading);
      const to = ride.speed > 0 ? this.side * 1.5 * rolls
        : Math.sign(round) * Math.min(NATURAL.backMost, Math.abs(round) * 3, most) * rolls;
      this.turnToward(to, 0.06, most / 0.3, dt);
      this.steer = clamp((ride.speed < 0 ? 1 : -1) * this.swing / RATE, -1, 1);
      return;
    }

    let err = this.aim === null ? 0 : wrap(this.aim - ride.heading);
    if (this.aim !== null && !(brake > 0) && !(gas > 0)) {
      // Full gas while it points about right, less the further round there is to go,
      // the brake for a turn about.
      const o = Math.abs(err), full = stick > 0.93 ? 1 : heldThrottle(stick, ride.speed);
      this.throttle = o > 2 && ride.speed > 2.5 ? -0.7
        : full > 0 ? full * (1 - 0.9 * clamp(o - 0.6, 0, 1)) : full;
      if (this.throttle < 0 && ride.speed < 0.3) this.throttle = 0;
      if (ride.speed < -0.3) this.throttle = Math.max(this.throttle, Math.min(1, stick));
    }
    if (stick <= NATURAL.rest && ride.speed < -0.5 && !(gas > 0)) this.throttle = 0.3; // let go while rolling back
    // Once begun, a turn about goes on the same way round.
    if (Math.abs(err) > 2.4 && this.swing * err < 0 && Math.abs(this.swing) > 0.3) err += Math.sign(this.swing) * Math.PI * 2;
    // Straightening up out of a turn is standing up out of a lean, not a throw to the
    // other side. `up`: how far this is only that. A stick over to the other side asks
    // for the whole turn, as ever.
    const now = clamp(this.swing / most, -1, 1);
    const up = this.aim !== null && err * this.was < 0
      ? smooth((v - 3) / 6) * smooth(1 - (-wrap(a) * Math.sign(this.was) - 0.1) / 0.5) * Math.min(1, Math.abs(this.was) * 1.4)
      : 0;
    const soft = 1 - (1 - NATURAL.settle) * up;
    this.was += (now - this.was) * (1 - Math.exp(-dt / (Math.abs(now) > Math.abs(this.was) ? 0.15 : 1.4)));
    // As much turn as there is, but no more than can be let go of by the time it points there.
    this.turnToward(Math.sign(err) * Math.min(most * soft, Math.abs(err) * 7 * soft,
      Math.sqrt(2 * gather * soft * 0.55 * Math.abs(err))), 0.045, gather, dt);
    if (Math.abs(this.wish) < 1e-3 && Math.abs(this.swing) < 2e-3) this.swing = this.swingRate = 0;
    // (the controller turns the other way about while it rolls back)
    this.steer = clamp((ride.speed < 0 ? 1 : -1) * this.swing / RATE, -1, 1);
  }

  /** After the controller's step: the frame comes round behind them, slowly. */
  follow(hand: NaturalHand, ride: NaturalRide, dt: number): void {
    const off = wrap(ride.heading - this.frame), v = Math.abs(ride.speed);
    const letGo = Math.hypot(hand.x, hand.y) <= NATURAL.rest ? 1 : 0;
    this.free += (letGo - this.free) * (1 - Math.exp(-dt / NATURAL.freed));
    if (this.free < 1e-3) this.free = 0;
    const held = Math.sin(off) * (hand.near ? 1.55 / Math.sin(NATURAL.near * Math.PI / 2) : 1.55) * clamp(v / 3, 0.15, 1);
    this.frame += mix(held, clamp(off * 2.6, -2, 2), this.free) * dt;
    if (this.late !== 0) {
      this.late *= Math.exp(-dt / mix(NATURAL.lateSlow, NATURAL.lateFast, clamp(v / 20, 0, 1)));
      if (Math.abs(this.late) < 1e-4) this.late = 0;
    }
  }

  private turnToward(to: number, soft: number, most: number, dt: number): void {
    this.swingRate += (clamp((to - this.swing) / soft, -most, most) - this.swingRate) * (1 - Math.exp(-dt / 0.03));
    this.swing += this.swingRate * dt;
    this.wish = to;
  }
}

/** What the controller tells a seat's steering: `EucController.writeSteeringFacts`. */
export interface SteeringFacts extends NaturalRide { down: boolean; itself: boolean }
interface SteeredController { writeSteeringFacts(out: SteeringFacts): void }
/** Nobody's hand: a menu, a count, a crash beat. */
export const NO_HAND: NaturalHand = Object.freeze({ x: 0, y: 0, gas: 0, brake: 0, near: false });

/**
 * The hand as NATURAL reads it. A trigger is gas, and a small push of the stick beside it is a
 * slant ahead, not a turn to a side: with a trigger held most players only nudge the stick.
 */
export function roundHand(out: NaturalHand, hand: { x: number; y: number; gas: number; brake: number }, speed: number): void {
  const { x, y, gas, brake } = hand, push = Math.min(1, Math.hypot(x, y));
  out.x = x; out.y = y; out.gas = gas; out.brake = brake;
  const drive = speed > 0.5 ? Math.max(gas, brake) : brake > 0 ? 0 : gas;
  const ahead = Math.min(1, 3 * drive) * 0.75 * (1 - push);
  if (push > 0 && ahead > 0 && y > -push / 2) {
    const k = push / Math.hypot(x, y + ahead);
    out.x = x * k; out.y = (y + ahead) * k;
  }
}

/** One seat's steering round its controller's step: `before`, the step, `after`. */
export class NaturalSeat {
  readonly steering = new NaturalSteering();
  /** The ride as the last step left it. */
  readonly ride: SteeringFacts = { speed: 0, heading: 0, grounded: true, down: false, itself: false };

  /** At a start, a reset, a respawn, a new character: every place that calls `controller.reset`. */
  reset(controller: SteeredController): void {
    controller.writeSteeringFacts(this.ride);
    this.steering.reset(this.ride.heading);
  }

  /** `hop`: a hop press goes to the controller this step. In the air a turn goes the way the stick points. */
  before(hand: NaturalHand, hop: boolean, dt: number): { throttle: number; steer: number } {
    this.steering.point(hand, this.ride, dt);
    const spin = hop && !this.ride.grounded && Math.abs(hand.x) > 0.35;
    return { throttle: this.steering.throttle, steer: spin ? hand.x : this.steering.steer };
  }

  after(controller: SteeredController, hand: NaturalHand, dt: number): void {
    const { heading, down, itself } = this.ride, s = this.steering;
    controller.writeSteeringFacts(this.ride);
    const now = this.ride;
    if (now.down || down) s.turned(wrap(now.heading - s.frame));
    else if (itself || now.itself || Math.abs(now.heading - heading) > 1) s.turned(now.heading - heading);
    s.follow(hand, now, dt);
  }
}
