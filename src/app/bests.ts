/*! EUC Thrills — (c) 2026 VibezZzCoder — MIT — https://github.com/VibezZzCoder/EUC-thrills */
import type { SafeStorage } from '../platform/storage.ts';
import { ChaseRecordsStore, CHASE_RECORDS_KEY } from './chaseRecords.ts';
import { KnockaboutRecordsStore, KNOCKABOUT_RECORDS_KEY } from './knockaboutRecords.ts';
import { STEERINGS, type Steering } from './options.ts';
import { RecordsStore, RECORDS_KEY } from './records.ts';
import { TrickRecordsStore, TRICK_RECORDS_KEY } from './trickRecords.ts';

/**
 * One set of personal bests for each steering (owner, 2026-12-29).
 *
 * NATURAL turns much tighter, so a time, a chase, a Knockabout or a Trick Run
 * ridden with it says nothing beside one ridden with CLASSIC. **Classic's books
 * are the ones every version up to 2.1 wrote, under the same keys**: a save
 * loads with all it had, an older build still reads it, and nothing is moved.
 * NATURAL's live beside them under keys of their own.
 *
 * Which book a run belongs to is the steering it was ridden with, and that
 * cannot change during a scored run (`Game.takeSteering`).
 */
export interface Bests {
  readonly laps: RecordsStore;
  readonly knockabout: KnockaboutRecordsStore;
  readonly chase: ChaseRecordsStore;
  readonly tricks: TrickRecordsStore;
}

/** Where a store's book for one steering lives inside `SafeStorage`'s namespace. */
export function bestsKey(key: string, steering: Steering): string {
  return steering === 'classic' ? key : `${steering}.${key}`;
}

export function createBests(storage: SafeStorage): Readonly<Record<Steering, Bests>> {
  const books = Object.fromEntries(STEERINGS.map((steering) => [steering, {
    laps: new RecordsStore(storage, bestsKey(RECORDS_KEY, steering)),
    knockabout: new KnockaboutRecordsStore(storage, bestsKey(KNOCKABOUT_RECORDS_KEY, steering)),
    chase: new ChaseRecordsStore(storage, bestsKey(CHASE_RECORDS_KEY, steering)),
    tricks: new TrickRecordsStore(storage, bestsKey(TRICK_RECORDS_KEY, steering)),
  }])) as Record<Steering, Bests>;
  books.natural.laps.shareRoomWith(books.classic.laps);
  books.classic.laps.shareRoomWith(books.natural.laps);
  return books;
}

/** The other steering's best, for one small line on a card. Never compared with this run. */
export function otherSteeringNote(ridden: Steering, best: string | null): string | null {
  if (best === null) return null;
  return `${ridden === 'natural' ? 'Classic' : 'Natural'} steering best: ${best}`;
}
