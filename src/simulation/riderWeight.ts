/*! EUC Thrills — (c) 2026 VibezZzCoder — MIT — https://github.com/VibezZzCoder/EUC-thrills */
/**
 * The rider's weight under NATURAL steering: how a body of 80 kg goes round a turn
 * on one wheel. It never steers. It looks at what the wheel does and at where the
 * hand points, and says how the body stands:
 *
 *   - they STAND, legs long; low and folded is for CHARGE, and a hard landing for a moment;
 *   - the weight goes first, and goes where the stick points: to that side, forward to
 *     go, back to stop or to ride backward;
 *   - the wheel tips under them nearly as far; the chest stays more upright than the legs;
 *   - the arms come last.
 *
 * Every part is a mass on a spring, so it starts soft and settles. Stepped beside the
 * controller, 120 times a second; pure state and arithmetic, no allocation in `step`.
 *
 * Angles in radians, + to the rider's LEFT and forward, in the frame that stands on the
 * ground under the wheel and looks the way the wheel does.
 */
import { wrap, type NaturalSteering, type NaturalRide } from './naturalSteering.ts';

const clamp = (v: number, a: number, b: number): number => (v < a ? a : v > b ? b : v);
const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
const ease = (t: number): number => { const u = clamp(t, 0, 1); return u * u * (3 - 2 * u); };
const G = 9.81;
const leanFor = (g: number, soft: number): number => soft * Math.tanh(Math.atan(g / G * WEIGHT_BODY.leanBy) / soft);

/** [swings a second, how much it is held back: 1 is no swing past] */
export const WEIGHT_SPRING = Object.freeze({
  tip: [1.55, 0.82], lean: [1.55, 0.82], trunk: [1.9, 0.72], look: [2.9, 0.95],
  open: [1.8, 0.8], hips: [1.3, 0.85], pitch: [1.35, 0.8], low: [1.7, 0.7],
  hand: [1.55, 0.62], up: [2, 0.74],
} as const);
export const WEIGHT_BODY = Object.freeze({
  /** How the pull of a turn becomes a lean, radians, and radians a second at most. */
  leanBy: 0.46, leanMost: 0.68, leanSoftSlow: 0.62, leanSoftFast: 0.82, leanRate: 3.4,
  tipShare: 0.8, trunkShare: 0.42, trunkFirst: 0.4,
  /** How far the stick alone takes their weight: to a side, forward and back. */
  overLean: 0.13, overTrunk: 0.15, overTip: 0.07, fore: 0.15, back: 0.2,
  lookMost: 1.1, openMost: 0.34, hipsMost: 0.26, lookRate: 4.6,
  /** How low they stand: at rest, with the load of a turn, braking, at most, and in the air. */
  lowRest: 0.03, lowLoad: 0.09, lowBrake: 0.16, lowMost: 0.24, lowRising: 0.34, lowFalling: 0.1,
  landing: 3.6, tuck: 0.007,
});

const PARTS = ['tip', 'lean', 'trunk', 'look', 'open', 'hips', 'pitch', 'low', 'arms', 'brace', 'up'] as const;
type Part = (typeof PARTS)[number];

/** The pose fields it reads: the controller's own, as `writePose` left them. */
export interface WeightPose {
  airBlend: number; airHeight: number; reverseBlend: number; tuck: number; attack: number;
}

export class RiderWeight {
  /** Where each part is now: `tip` the wheel's lean, `lean` the hips' over the feet, `trunk` the
   * chest's, `look`, `open` (chest) and `hips` turned from the wheel, `pitch` forward, `low` 0 to 1,
   * `arms` how far the hands swung by a lean, `brace` back to go and ahead to stop, `up` in the air. */
  readonly now: Record<Part, number>;
  private readonly rate: Record<Part, number>;
  /** The small hunt for balance when slow. */
  weave = 0;

  private speedWas = 0;
  private headingWas = 0;
  private along = 0;
  private across = 0;
  private turnWas = 0;
  /** Seconds ridden, for what never stops moving in a body. */
  time = 0;
  private wish = 0;
  private highWas = 0;
  private fresh = true;

  constructor() {
    this.now = Object.fromEntries(PARTS.map((p) => [p, 0])) as Record<Part, number>;
    this.rate = Object.fromEntries(PARTS.map((p) => [p, 0])) as Record<Part, number>;
    this.reset();
  }

  reset(): void {
    for (const p of PARTS) { this.now[p] = 0; this.rate[p] = 0; }
    this.now.low = WEIGHT_BODY.lowRest;
    this.along = this.across = this.turnWas = this.wish = this.highWas = 0;
    this.fresh = true;
  }

  /** A landing presses them down, and the legs push back up. `impact`: m/s into the ground. */
  land(impact: number): void { this.rate.low += clamp(impact, 0, 8) * WEIGHT_BODY.landing; }

  /** `keen`: how far the stick is pushed. `held`: CHARGE is held. `pull`: how hard they pull back, 0 to 1. */
  step(dt: number, ride: NaturalRide, steering: NaturalSteering, pose: WeightPose, keen: number, held: boolean, pull: number): void {
    const B = WEIGHT_BODY, S = WEIGHT_SPRING, x = this.now, aim = steering.aim, side = steering.side;
    if (this.fresh) { this.speedWas = ride.speed; this.headingWas = ride.heading; this.fresh = false; }
    this.time += dt;
    const turn = wrap(ride.heading - this.headingWas) / dt, on = ride.grounded ? 1 : 0, v = Math.abs(ride.speed);
    this.along += ((ride.speed - this.speedWas) / dt - this.along) * (1 - Math.exp(-dt / 0.08));
    this.across += (turn * ride.speed * on - this.across) * (1 - Math.exp(-dt / (on ? 0.03 : 0.5)));
    this.speedWas = ride.speed; this.headingWas = ride.heading;
    const along = this.along, across = this.across;
    const spun = on * clamp((turn - this.turnWas) / dt, -60, 60);
    this.turnWas = turn;

    // A thumb is never still: near the middle of the stick its way swings about, so the
    // eyes follow it slower there.
    const off = aim === null ? 0 : wrap(aim - ride.heading);
    const meant = Math.sign(off) * Math.max(0, Math.abs(off) - 0.05);
    const quick = 1 - Math.exp(-dt / (aim === null ? 0.11 : mix(0.5, 0.06, ease((keen - 0.1) / 0.4))));
    this.wish += Math.abs(meant - this.wish) > 4 ? meant - this.wish : (meant - this.wish) * quick;
    const err = this.wish, there = aim === null ? 0 : ease(keen / 0.7), rolls = clamp(pose.reverseBlend, 0, 1);
    // over, fore: where the stick wants their weight, to their left and ahead
    const over = pull > 0 ? side * 0.7 : clamp(err / 1.1, -1, 1) * there;
    const fore = pull > 0 ? -pull * mix(1, 0.7, rolls) : Math.cos(clamp(err * 1.1, -Math.PI, Math.PI)) * there;
    const slow = 1 - ease((v - 1) / 5), fast = ease((v - 4) / 14);
    const coast = aim === null && !(pull > 0) ? 1.9 : 0.5, slows = Math.min(0, along + coast);
    const brake = clamp(-slows / 6, 0, 1) * (ride.speed > 0.3 ? 1 : 0), push = clamp(along / 6, 0, 1);
    const air = clamp(pose.airBlend, 0, 1), rises = pose.airHeight >= this.highWas;
    this.highWas = pose.airHeight;

    // The lean that belongs to a pull across: what is there now, and what they are going
    // for. They go for it before it is there.
    const soft = mix(B.leanSoftSlow, B.leanSoftFast, fast);
    const here = leanFor(across, soft), next = on ? leanFor(steering.wish * ride.speed, soft) : here;
    const into = mix(here, next, 0.72) + clamp(turn, -4, 4) * 0.03 * slow, first = next - x.lean;
    const footing = mix(0.7, 1, on);
    this.go('lean', clamp(into + over * B.overLean, -B.leanMost, B.leanMost) * footing, S.lean, dt, 0, B.leanRate);
    this.go('tip', clamp(into + over * B.overTip, -B.leanMost, B.leanMost) * mix(B.tipShare, 1, x.low) * footing, S.tip, dt, 0, B.leanRate);
    this.go('trunk', x.lean * B.trunkShare + (first * B.trunkFirst + over * B.overTrunk) * on - this.weave * 1.6, S.trunk, dt, 0, B.leanRate);
    // The eyes, then the shoulders, then the hips. Riding backward they open the chest to the
    // left and look back over that shoulder.
    const aside = pull > 0 && ride.speed > 0 ? side * 0.75 : 0;
    this.go('look', mix(clamp(err * 0.95 + turn * 0.1 + aside, -B.lookMost, B.lookMost), 1.7 + clamp(turn, -1, 1) * 0.16, rolls), S.look, dt, 0, B.lookRate);
    this.go('open', mix(clamp(err * 0.4 + turn * 0.05, -B.openMost, B.openMost), 0.62, rolls), S.open, dt, -spun * 0.12);
    this.go('hips', mix(clamp(err * 0.22 + turn * 0.03, -B.hipsMost, B.hipsMost), 0.16, rolls), S.hips, dt, -spun * 0.08);
    // Forward to go and at speed, back to stop.
    this.go('pitch', clamp(clamp((along > 0 ? along : slows) / G * 0.5, -0.3, 0.26) + (fore > 0 ? fore * B.fore : fore * B.back)
      + clamp(ride.speed * B.tuck, -0.09, 0.12) + 0.12 * Math.max(pose.tuck, pose.attack) + 0.02, -0.34, 0.42), S.pitch, dt);
    // In the air the legs draw the wheel up after them, and reach for the ground as they fall.
    const load = Math.min(2.2, Math.abs(across) / G);
    this.go('low', held ? 1 : on ? Math.min(B.lowMost, B.lowRest + B.lowLoad * load + B.lowBrake * brake + 0.05 * push)
      : air * (rises ? B.lowRising : B.lowFalling), held || !on ? QUICK_LEGS : S.low, dt);
    if (x.low < 0) { x.low = 0; this.rate.low = Math.max(0, this.rate.low); } else if (x.low > 1.02) x.low = 1.02;
    this.go('up', air, S.up, dt);
    // The hands go by the lean itself, so they come last.
    this.go('arms', clamp(x.lean / 0.8 + turn * 0.1 * slow, -1, 1), S.hand, dt, across * 0.33);
    this.go('brace', push - brake, S.hand, dt, along * 1.6);
    this.weave = (Math.sin(this.time * 2.4) * 0.022 + Math.sin(this.time * 4.1 + 1) * 0.01) * slow * ease(v / 0.6) * on;
  }

  private go(part: Part, to: number, spring: readonly [number, number], dt: number, push = 0, most = 99): void {
    const w = spring[0] * Math.PI * 2, x = this.now[part], v = this.rate[part];
    const next = clamp(v + ((to - x) * w * w - 2 * spring[1] * w * v + push) * dt, -most, most);
    this.rate[part] = next;
    this.now[part] = x + next * dt;
  }
}
const QUICK_LEGS = [3, 0.82] as const;
