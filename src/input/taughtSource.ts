/*! EUC Thrills — (c) 2026 VibezZzCoder — MIT — https://github.com/VibezZzCoder/EUC-thrills */
import type { GamepadReading, GamepadSource } from './gamepad.ts';
import { TAUGHT, TaughtPad, padKind, type PadLesson, type RawPad, type TaughtNumbers } from './taughtPad.ts';

/**
 * Sits between the browser and `GamepadInput`, and turns taught controllers
 * into standard ones.
 *
 * While no connected controller has a lesson it returns the browser's own
 * array, untouched: a pad that worked before takes exactly the path it took.
 */

/** `navigator` satisfies it. */
export interface RawPadSource { getGamepads(): readonly (RawPad | null)[] }

export interface TaughtPadSourceOptions {
  /** Seconds of real time. Not the simulation clock: that one stands still in menus. */
  now?(): number;
  /** The game passes `INPUT.taughtPad`. */
  numbers?: TaughtNumbers;
}

interface Known {
  id: string; mapping: string; axes: number; buttons: number;
  pad: TaughtPad | null;
  seen: number;
  /** When it was read last, on `now`. Null before the first time. */
  readAt: number | null;
}

export class TaughtPadSource implements GamepadSource {
  /** Connected controllers the game cannot read and nobody has taught. */
  strangers = 0;
  /** Whether the pad that comes first, and so drives a player who has claimed nothing, is a taught one. */
  firstIsTaught = false;
  private readonly raw: RawPadSource;
  private readonly now: () => number;
  private readonly numbers: TaughtNumbers;
  private readonly lessons = new Map<string, PadLesson>();
  private readonly known = new Map<number, Known>();
  private readonly list: GamepadReading[] = [];
  private scan = 0;

  constructor(raw: RawPadSource, options: TaughtPadSourceOptions = {}) {
    this.raw = raw;
    this.now = options.now?.bind(options) ?? (() => performance.now() / 1000);
    this.numbers = options.numbers ?? TAUGHT;
  }

  setLessons(lessons: readonly PadLesson[]): void {
    this.lessons.clear();
    for (const lesson of lessons) this.lessons.set(lesson.kind, lesson);
    this.known.clear();
  }

  isTaught(slot: number): boolean { return (this.known.get(slot)?.pad ?? null) !== null; }

  /** Whether a slot is one we cannot read. The set-up screen and the settings line ask. */
  isStranger(slot: number): boolean {
    const known = this.known.get(slot);
    return known !== undefined && known.pad === null && known.mapping !== 'standard';
  }

  /** `TaughtPad.rearm` for every taught controller. */
  rearm(): void { for (const known of this.known.values()) known.pad?.rearm(); }

  getGamepads(): readonly (GamepadReading | null)[] {
    const readings = this.raw.getGamepads();
    this.scan += 1;
    this.strangers = 0;
    let changed = false, vouched = false;
    for (const reading of readings) {
      if (!reading?.connected) continue;
      const known = this.know(reading);
      if (known.pad !== null) changed = true;
      else if (reading.mapping !== 'standard') this.strangers += 1;
      else vouched = true;
    }
    this.firstIsTaught = changed && !vouched;
    for (const [slot, known] of this.known) if (known.seen !== this.scan) this.known.delete(slot);
    if (!changed) return readings;                 // nobody taught anything here: the browser's own array, untouched

    // Pads the browser vouches for come first, so that a taught remote left plugged in never takes the first seat
    // from them. `GamepadInput` names a pad by its `index`, not by its place in this list.
    const now = this.now();
    this.list.length = 0;
    for (const reading of readings) if (reading?.connected && !this.isTaught(reading.index)) this.list.push(reading);
    for (const reading of readings) {
      if (!reading?.connected) continue;
      const known = this.known.get(reading.index);
      if (!known?.pad) continue;
      this.list.push(known.pad.read(reading, known.readAt === null ? 0 : now - known.readAt));
      known.readAt = now;
    }
    return this.list;
  }

  private know(reading: RawPad): Known {
    let known = this.known.get(reading.index);
    if (known === undefined || known.id !== reading.id || known.mapping !== reading.mapping
      || known.axes !== reading.axes.length || known.buttons !== reading.buttons.length) {
      const lesson = this.lessons.get(padKind(reading));
      known = {
        id: reading.id, mapping: reading.mapping, axes: reading.axes.length, buttons: reading.buttons.length,
        pad: lesson === undefined ? null : new TaughtPad(lesson, this.numbers), seen: 0, readAt: null,
      };
      this.known.set(reading.index, known);
    }
    known.seen = this.scan;
    return known;
  }
}
