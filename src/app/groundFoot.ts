/*! EUC Thrills — (c) 2026 VibezZzCoder — MIT — https://github.com/VibezZzCoder/EUC-thrills */
import { GROUND_FOOT } from '../data/tuning.ts';

/** What the machine reads after each fixed step. `EucController` answers all of it. */
export interface GroundFootFacts {
  readonly isGrounded: boolean;
  readonly crashed: boolean;
  readonly touchedDown: boolean;
  readonly lastLandingQuality: string;
}

/**
 * One foot off while riding: Hop kept held after a clean or heavy landing. A
 * look only; it is never a one-foot *air*, so the scorer must not read it.
 */
export class GroundFoot {
  /** 0 to 1, smoothed. Draw max(this, the one-foot air's own share). */
  share = 0;
  private kept = false;
  private seconds = 0;
  private air = 0;
  private phase = 0;

  /** `calm`: standing up again after any crash, and not wobbling enough to matter. */
  step(c: GroundFootFacts, hopHeld: boolean, calm: boolean, dt: number): void {
    const T = GROUND_FOOT;
    if (!hopHeld || c.crashed || !calm) this.kept = false;
    else if (c.touchedDown) {
      if (c.lastLandingQuality !== 'clean' && c.lastLandingQuality !== 'heavy') this.kept = false;
      else {
        if (!this.kept || this.air > T.bumpAirSeconds) this.seconds = 0;
        this.kept = true;
      }
    }
    this.air = c.isGrounded ? 0 : this.air + dt;
    if (this.kept && c.isGrounded) this.seconds += dt;
    const out = this.kept
      && (c.isGrounded ? this.seconds >= T.outAfterSeconds : this.air <= T.bumpAirSeconds && this.phase > 0);
    this.phase = out ? Math.min(1, this.phase + dt / T.riseSeconds) : Math.max(0, this.phase - dt / T.dropSeconds);
    this.share = this.phase * this.phase * (3 - 2 * this.phase);
  }

  reset(): void {
    this.kept = false;
    this.seconds = this.air = this.phase = this.share = 0;
  }
}
