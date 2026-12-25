/*! EUC Thrills — (c) 2026 VibezZzCoder — MIT — https://github.com/VibezZzCoder/EUC-thrills */
import { AIR_POSES } from '../data/tuning.ts';

/** The best pose a flight reached whole. The numbers are an order: higher is better. */
export const POSE = { none: 0, tuck: 1, grab: 2, noFeet: 3, stretch: 4 } as const;
export type PoseId = 0 | 1 | 2 | 3 | 4;

/** What the poser reads after each fixed step. `EucController` answers all of it. */
export interface PoserFacts {
  readonly isGrounded: boolean;
  readonly crashed: boolean;
  readonly flightIndex: number;
  readonly secondsToTouchdown: number;
}

/** Shares 0 to 1, already smoothed: what `RidingRig.setAirPoses` draws. */
export interface PoseShares { sit: number; tuck: number; grab: number; noFeet: number; stretch: number }

export const createPoseShares = (): PoseShares => ({ sit: 0, tuck: 0, grab: 0, noFeet: 0, stretch: 0 });

/** `from` toward `to` by `alpha`, written into `out`; at 1, a copy of `to`. */
export function mixPoseShares(from: PoseShares, to: PoseShares, alpha: number, out: PoseShares): PoseShares {
  out.sit = from.sit + (to.sit - from.sit) * alpha;
  out.tuck = from.tuck + (to.tuck - from.tuck) * alpha;
  out.grab = from.grab + (to.grab - from.grab) * alpha;
  out.noFeet = from.noFeet + (to.noFeet - from.noFeet) * alpha;
  out.stretch = from.stretch + (to.stretch - from.stretch) * alpha;
  return out;
}

const smooth = (v: number): number => v * v * (3 - 2 * v);
const toward = (v: number, on: boolean, up: number, down: number, dt: number): number =>
  (on ? Math.min(1, v + dt / up) : Math.max(0, v - dt / down));

/**
 * What Charge (the crouch action) held means for the rider's body: sitting on
 * the ground at any speed; tuck, grab, no feet and full stretch in the air. A
 * look only: it reads the controller and never writes to it.
 */
export class AirPoser {
  /** True while the rider is really riding, in any mode. Set it before each step. */
  maySit = false;
  /** True with a paddle in hand: the poses that need both hands stay out, as on the rig. Set it before each step. */
  handFull = false;
  readonly shares: PoseShares = createPoseShares();

  private sat = 0;          // seconds Charge has been down on the ground
  private settled = false;  // this hold of Charge has already reached the seat
  private seat = 0;         // linear phases, before smoothing
  private tuck = 0;
  private off = 0;
  private big = 0;
  private air = 0;
  private wasHeld = false;
  private fresh = false;    // this hold of Charge began in the air
  private held = 0;
  private flight = -1;
  private best: PoseId = POSE.none;
  private kind: PoseId = POSE.none;
  private late = false;     // this flight's air is used up: no pose any more
  private bigLate = false;

  /** `charge`, `hop`: held now. `footOff`: the one-foot air's state is 'posing'. `calm`: up and not wobbling. */
  step(c: PoserFacts, charge: boolean, hop: boolean, footOff: boolean, calm: boolean, dt: number): void {
    const T = AIR_POSES;
    const up = !c.isGrounded;
    const bad = c.crashed || !calm;
    this.air = up ? this.air + dt : 0;

    // The seat. A bump's short air leaves them in it. Somebody who rides
    // seated and drops off a kerb sits down again without a second long hold.
    const seated = charge && !hop && !bad && this.maySit
      && (up ? this.air <= T.bumpSeconds && this.sat > 0 : true);
    if (!charge || bad || !this.maySit) this.settled = false;
    this.sat = seated ? this.sat + dt : 0;
    const wait = this.settled ? T.resitAfterSeconds : T.sitAfterSeconds;
    this.seat = bad
      ? Math.max(0, this.seat - dt / T.abortSeconds)
      : toward(this.seat, this.sat >= wait, T.sitInSeconds, T.sitOutSeconds, dt);
    if (this.seat === 1) this.settled = true;

    // The air.
    if (c.flightIndex !== this.flight) {
      this.flight = c.flightIndex;
      this.best = POSE.none;
      this.late = false;
      this.bigLate = false;
    }
    const flying = up && !bad;
    const left = flying ? c.secondsToTouchdown : 0;
    // Charge kept down from the ground poses nothing: only a new press counts.
    if (!flying || !charge) { this.fresh = false; this.held = 0; }
    else if (!this.wasHeld) { this.fresh = true; this.held = 0; }
    else if (this.fresh) this.held += dt;
    this.wasHeld = charge;

    const posing = this.tuck > 0 || this.off > 0;
    const ready = this.fresh && this.held >= T.holdSeconds && (posing || left >= T.needSeconds);
    if (flying && posing
      && left <= Math.max(this.tuck, this.off) * T.outSeconds + this.big * T.bigOutSeconds + T.marginSeconds) this.late = true;
    if (flying && this.big > 0
      && left <= this.big * T.bigOutSeconds + T.outSeconds + T.marginSeconds + dt) this.bigLate = true;
    const wantOff = ready && footOff && !this.late && !this.handFull;
    const wantTuck = ready && !footOff && !this.late;

    // The big one goes back first, then the pose it grew from; one of the two
    // goes in before the other comes out.
    const grows = !this.handFull && ((this.off === 1 && wantOff) || (this.tuck === 1 && wantTuck));
    this.big = !flying
      ? Math.max(0, this.big - dt / T.abortSeconds)
      : toward(this.big, grows && !this.bigLate && (this.big > 0 || left > T.bigLeftSeconds), T.bigInSeconds, T.bigOutSeconds, dt);
    if (this.off > 0) this.kind = POSE.noFeet;
    else if (this.tuck > 0) this.kind = POSE.tuck;
    const out = flying ? T.outSeconds : T.abortSeconds;
    this.off = toward(this.off, (wantOff && this.tuck === 0) || (flying && this.kind === POSE.noFeet && this.big > 0), T.inSeconds, out, dt);
    this.tuck = toward(this.tuck, (wantTuck && this.off === 0) || (flying && this.kind === POSE.tuck && this.big > 0), T.inSeconds, out, dt);
    if (this.off === 1) this.best = Math.max(this.best, this.big === 1 ? POSE.stretch : POSE.noFeet) as PoseId;
    else if (this.tuck === 1) this.best = Math.max(this.best, this.big === 1 ? POSE.grab : POSE.tuck) as PoseId;

    const s = this.shares;
    s.sit = smooth(this.seat);
    s.noFeet = smooth(this.off);
    s.tuck = smooth(this.tuck);
    const b = smooth(this.big);
    s.grab = this.kind === POSE.tuck ? b : 0;
    s.stretch = this.kind === POSE.noFeet ? b : 0;
  }

  /** That flight's best pose, for the scorer and for the name on the glass. */
  flown(flightIndex: number): PoseId {
    return flightIndex === this.flight ? this.best : POSE.none;
  }

  reset(): void {
    this.sat = this.seat = this.air = this.held = this.tuck = this.off = this.big = 0;
    this.settled = this.wasHeld = this.fresh = this.late = this.bigLate = false;
    this.best = this.kind = POSE.none;
    this.flight = -1;
    const s = this.shares;
    s.sit = s.tuck = s.grab = s.noFeet = s.stretch = 0;
  }
}
