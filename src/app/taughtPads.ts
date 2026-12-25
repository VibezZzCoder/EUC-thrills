/*! EUC Thrills — (c) 2026 VibezZzCoder — MIT — https://github.com/VibezZzCoder/EUC-thrills */
import {
  TAUGHT, TAUGHT_RECORD, coerceLesson, coerceLessons, type PadLesson, type TaughtNumbers,
} from '../input/taughtPad.ts';
import type { SafeStorage } from '../platform/storage.ts';

/**
 * The controllers a player taught us, kept on this device.
 *
 * A record of its own and not a field of the options: "Reset everything to
 * defaults" must not take away the only controller somebody can play with.
 */

export const TAUGHT_PADS_KEY = 'controllers';

export class TaughtPadStore {
  private readonly storage: SafeStorage;
  private readonly numbers: TaughtNumbers;
  private list: readonly PadLesson[];

  /** `numbers`: the game passes `INPUT.taughtPad`. */
  constructor(storage: SafeStorage, numbers: TaughtNumbers = TAUGHT) {
    this.storage = storage;
    this.numbers = numbers;
    this.list = storage.readJson(TAUGHT_PADS_KEY, (raw) => coerceLessons(raw, numbers)) ?? [];
  }

  /** Newest first. One a kind of controller. */
  get lessons(): readonly PadLesson[] { return this.list; }

  /** False when the lesson itself was refused. Whether it outlives the tab is `SafeStorage.persistent`'s answer. */
  keep(lesson: PadLesson): boolean {
    const sound = coerceLesson(lesson, this.numbers);
    if (sound === null) return false;
    this.write([sound, ...this.list.filter((other) => other.kind !== sound.kind)].slice(0, TAUGHT_RECORD.mostLessons));
    return true;
  }

  forget(kind: string): void { this.write(this.list.filter((lesson) => lesson.kind !== kind)); }

  private write(list: readonly PadLesson[]): void {
    this.list = list;
    this.storage.writeJson(TAUGHT_PADS_KEY, { v: TAUGHT_RECORD.version, pads: list });
  }
}
