/*! EUC Thrills — (c) 2026 VibezZzCoder — MIT — https://github.com/VibezZzCoder/EUC-thrills */
import { SIMULATION, TRICK_RULES_2 } from '../data/tuning.ts';

/**
 * What one landed flight pays by the Trick Run's second rules, and how often a
 * feature has been visited lately. Pure arithmetic: the only clock is the run
 * step handed in. The numbers are `TRICK_RULES_2` in `data/tuning.ts`.
 */

/** The rules as a value, so a bench can price a flight by other numbers through the same code. */
export interface TrickRules2 {
  readonly durationSteps: number;
  readonly cleanLanding: number;
  readonly chargedHop: number;
  /** By half turns: none, a 180, a 360. */
  readonly spin: readonly number[];
  readonly oneFoot: number;
  readonly tuckOrGrab: number;
  readonly noFeetOrStretch: number;
  readonly twoKindsBonus: number;
  readonly clean: number;
  readonly heavy: number;
  readonly wobble: number;
  /** First, second, third visit inside the window; the last one holds for every later visit. */
  readonly visitPays: readonly number[];
  readonly visitWindowSeconds: number;
}

/**
 * The rules' identity for the record store: every number, in a fixed order.
 * The literal 2 is "two kinds or more" and the last 1 is "off features only",
 * both of which are code here and not numbers in the table.
 */
export function trickRules2Revision(rules: TrickRules2 = TRICK_RULES_2): string {
  return [
    'tr2',
    rules.durationSteps,
    rules.cleanLanding,
    rules.chargedHop,
    rules.spin[1],
    rules.spin[2],
    rules.oneFoot,
    rules.tuckOrGrab,
    rules.noFeetOrStretch,
    2,
    rules.twoKindsBonus,
    rules.clean,
    rules.heavy,
    rules.wobble,
    rules.visitWindowSeconds,
    rules.visitPays.join('-'),
    1,
  ].join('/');
}

/** A crash has no price: the referee drops the flight instead of asking. */
export type Landing2 = 'clean' | 'heavy' | 'wobble';

export type TrickKind2 =
  | 'charged-hop'
  | 'spin-landed'
  | 'spin-360'
  | 'one-foot-air'
  | 'tuck'
  | 'grab'
  | 'no-feet'
  | 'stretch';

const SPIN_KIND: readonly (TrickKind2 | null)[] = [null, 'spin-landed', 'spin-360'];
const POSE_KIND: readonly (TrickKind2 | null)[] = [null, 'one-foot-air', 'tuck', 'grab', 'no-feet', 'stretch'];

/**
 * The one pose a flight counts, as an index into `POSE_KIND`; 0 for none.
 *
 * `held` is the air poser's best: 0 none, 1 tuck, 2 grab, 3 no feet, 4 full
 * stretch. Both feet off beats one foot, and one foot beats a tuck or a grab.
 */
export function bestPose(oneFoot: boolean, held: number): number {
  if (held >= 3) return held + 1;
  if (oneFoot) return 1;
  return held > 0 ? held + 1 : 0;
}

export interface FlightToPrice {
  /** Launched by a full-charge hop (`TRICKS.chargedHopMinCharge`). */
  readonly charged: boolean;
  /** Half turns completed, as they stand on the landing step. */
  readonly halfTurns: 0 | 1 | 2;
  readonly oneFoot: boolean;
  readonly held: number;
  readonly landing: Landing2;
  /** The flight **launched** from a trick zone. */
  readonly onFeature: boolean;
  /** Landings from this zone inside the window, before this one. */
  readonly visitsInWindow: number;
}

export interface FlightPrice {
  readonly kinds: readonly TrickKind2[];
  /** These three add up to `base`. */
  readonly chargedPoints: number;
  readonly spinPoints: number;
  readonly posePoints: number;
  readonly base: number;
  readonly bonus: number;
  readonly multiplier: number;
  /** Before the visit share, like `whole`. */
  readonly cleanPoints: number;
  readonly whole: number;
  /** What is banked. */
  readonly points: number;
}

export function priceFlight(flight: FlightToPrice, rules: TrickRules2 = TRICK_RULES_2): FlightPrice {
  const pose = bestPose(flight.oneFoot, flight.held);
  const spinKind = SPIN_KIND[flight.halfTurns];
  const poseKind = POSE_KIND[pose];
  const kinds: TrickKind2[] = [];
  if (flight.charged) kinds.push('charged-hop');
  if (spinKind) kinds.push(spinKind);
  if (poseKind) kinds.push(poseKind);

  // Off the features the kinds are still named, so the corner can say why they paid nothing.
  let chargedPoints = 0;
  let spinPoints = 0;
  let posePoints = 0;
  let bonus = 0;
  if (flight.onFeature) {
    if (flight.charged) chargedPoints = rules.chargedHop;
    spinPoints = rules.spin[flight.halfTurns];
    if (pose === 1) posePoints = rules.oneFoot;
    else if (pose > 3) posePoints = rules.noFeetOrStretch;
    else if (pose > 0) posePoints = rules.tuckOrGrab;
    if (kinds.length >= 2) bonus = rules.twoKindsBonus;
  }

  const base = chargedPoints + spinPoints + posePoints;
  const multiplier = rules[flight.landing];
  const cleanPoints = flight.landing === 'clean' ? rules.cleanLanding : 0;
  const whole = Math.round((base + bonus) * multiplier) + cleanPoints;
  const share = rules.visitPays[Math.min(flight.visitsInWindow, rules.visitPays.length - 1)];
  return {
    kinds,
    chargedPoints,
    spinPoints,
    posePoints,
    base,
    bonus,
    multiplier,
    cleanPoints,
    whole,
    points: Math.round(whole * share),
  };
}

/** Landings off any feature share this key; no feature has an empty name. */
const OFF_FEATURE = '';

/** When the last two landings from each feature were, in run steps. One a seat. */
export class VisitClock {
  private readonly seen = new Map<string, readonly [number, number]>();
  private readonly windowSteps: number;

  constructor(hz: number = SIMULATION.hz, windowSeconds: number = TRICK_RULES_2.visitWindowSeconds) {
    this.windowSteps = Math.round(windowSeconds * hz);
  }

  /** How many of the last two landings from this feature are inside the window: 0, 1 or 2. */
  visits(zone: string | null, nowStep: number): number {
    const last = this.seen.get(zone ?? OFF_FEATURE);
    if (last === undefined) return 0;
    const since = nowStep - this.windowSteps;
    return (last[0] >= since ? 1 : 0) + (last[1] >= since ? 1 : 0);
  }

  /**
   * Call for every landing whose `whole` is over 0, also when it paid nothing
   * for being the third: staying at one ramp must go on paying nothing.
   */
  mark(zone: string | null, nowStep: number): void {
    const key = zone ?? OFF_FEATURE;
    this.seen.set(key, [nowStep, this.seen.get(key)?.[0] ?? Number.NEGATIVE_INFINITY]);
  }

  clear(): void {
    this.seen.clear();
  }
}
