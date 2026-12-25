/*! EUC Thrills — (c) 2026 VibezZzCoder — MIT — https://github.com/VibezZzCoder/EUC-thrills */
import type { LandingQuality } from '../simulation/EucController.ts';

/**
 * The small line that names a landed trick in free ride.
 *
 * Pure words, no DOM. The owner does not want large words over the rider, so a
 * plain or charged hop, a wobble and a crash say nothing, and the same name is
 * not said again at once. Ask `words` only when the line can really be shown:
 * a name that was asked for counts as said.
 */

export const TRICK_LINE = Object.freeze({
  /** What the pill is laid out for. Every name and hint fits. */
  mostLetters: 24,
  /** Without this, somebody hopping on the spot is talked at. */
  againSeconds: 8,
  showSeconds: 2.2,
});

/** Said once a visit in place of the plain name: the next step from here. */
export const TRICK_HINT = Object.freeze({
  spin: '180 · tap twice: 360',
  foot: 'One foot · keep holding',
  tuck: 'Tuck · fly longer: grab',
});

/** By the air poser's best: 0 none, 1 tuck, 2 grab, 3 no feet, 4 full stretch. */
const POSE_NAMES: readonly string[] = ['', 'Tuck', 'Grab', 'No feet', 'Full stretch'];

/** One landed flight, as the HUD needs it. */
export interface LandedTrick {
  /** Half turns completed: 0, 1 (a 180) or 2 (a 360). */
  readonly halfTurns: number;
  readonly oneFoot: boolean;
  /** The air poser's best this flight, 0 to 4. */
  readonly held: number;
  readonly landing: LandingQuality;
}

/** One spin and one pose, the best of each: `360`, `180 + one foot`, or empty for a plain hop. */
export function trickName(halfTurns: number, oneFoot: boolean, held = 0): string {
  const spin = halfTurns === 2 ? '360' : halfTurns === 1 ? '180' : '';
  const best = POSE_NAMES[held] ?? '';
  const pose = held < 3 && oneFoot ? 'One foot' : best;
  return spin !== '' && pose !== '' ? `${spin} + ${pose.toLowerCase()}` : spin || pose;
}

/** One a seat: what was said lately, and which hints this visit has given. */
export class TrickLine {
  private readonly saidAt = new Map<string, number>();
  private spinTold = false;
  private footTold = false;
  private tuckTold = false;

  /** The words to show, or empty for silence. `now` in seconds. */
  words(trick: LandedTrick, now: number): string {
    if (trick.landing !== 'clean' && trick.landing !== 'heavy') return '';
    const name = trickName(trick.halfTurns, trick.oneFoot, trick.held);
    if (name === '') return '';

    // Somebody who has landed the next step does not need to hear of it.
    if (trick.halfTurns === 2) this.spinTold = true;
    if (trick.held === 2) this.tuckTold = true;

    if (now - (this.saidAt.get(name) ?? Number.NEGATIVE_INFINITY) < TRICK_LINE.againSeconds) return '';
    this.saidAt.set(name, now);

    if (name === '180' && !this.spinTold) {
      this.spinTold = true;
      return TRICK_HINT.spin;
    }
    if (name === 'One foot' && !this.footTold) {
      this.footTold = true;
      return TRICK_HINT.foot;
    }
    if (name === 'Tuck' && !this.tuckTold) {
      this.tuckTold = true;
      return TRICK_HINT.tuck;
    }
    return name;
  }

  /** A new visit. */
  reset(): void {
    this.saidAt.clear();
    this.spinTold = false;
    this.footTold = false;
    this.tuckTold = false;
  }
}
