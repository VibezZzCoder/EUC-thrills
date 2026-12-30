/*! EUC Thrills — (c) 2026 VibezZzCoder — MIT — https://github.com/VibezZzCoder/EUC-thrills */
import { GROUND_TURN } from '../data/tuning.ts';
import { clamp01, lerp } from '../shared/maths.ts';

function ramp(x: number, start: number, end: number): number {
  const u = clamp01((x - start) / (end - start));
  return u * u * (3 - 2 * u);
}

/** The numbers a turn is made of. `GROUND_TURN` is the game's own; a seat may ride on another. */
export type GroundTurnTable = { readonly [K in keyof typeof GROUND_TURN]: number };

export interface YawTuning {
  readonly yawRateLow: number;
  readonly yawRateHigh: number;
  readonly yawFalloffExponent: number;
  readonly carveSpeed: number;
}

/** Shared by the controller and the pursuit brain's stick calibration. */
export function baseYawRate(speed: number, t: YawTuning): number {
  const factor = clamp01(Math.abs(speed) / t.carveSpeed) ** t.yawFalloffExponent;
  return lerp(t.yawRateLow, t.yawRateHigh, factor);
}

/** Absolute forward speed, m/s. Callers exclude flight and the reverse gate. */
export function groundTurnWeight(speed: number, T: GroundTurnTable = GROUND_TURN): number {
  return 1 - ramp(speed, T.fadeStart, T.fadeEnd);
}

/** Additional capacity in g, before surface grip. The old technical bonus
 * falls quickly over 3–6 m/s. Bring this one in under it to avoid a dead band. */
export function groundTurnBonusG(speed: number, T: GroundTurnTable = GROUND_TURN): number {
  return T.extraG * ramp(speed, T.gripStart, T.gripFull) * groundTurnWeight(speed, T);
}

/** rad/s at full lock, pre-grip. Keep the whole axis proportional. The short
 * ramp on a planted wheel spends only the last delivered yaw in this direction:
 * a reversal bites on this tick and neutral can never coast through the exit. */
export function groundYawAuthority(speed: number, base: number, steer: number, lastYaw: number,
  T: GroundTurnTable = GROUND_TURN): number {
  if (speed >= T.fadeEnd) return base;
  const rolling = base + groundTurnWeight(speed, T) * lerp(T.walkGain, T.cruiseGain,
    ramp(speed, T.gripStart, T.yawFull));
  if (speed >= T.rollingSpeed) return rolling;
  const aligned = Math.max(0, -Math.sign(steer) * lastYaw);
  const planted = Math.min(T.aimRate, T.aimBite + (steer === 0 ? 0 : aligned / Math.abs(steer)));
  return lerp(planted, rolling, ramp(speed, 0, T.rollingSpeed));
}
