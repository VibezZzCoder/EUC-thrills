/*! EUC Thrills — (c) 2026 VibezZzCoder — MIT — https://github.com/VibezZzCoder/EUC-thrills */
import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { SafeStorage, STORAGE_PREFIX, type StorageLike } from '../platform/storage.ts';
import { GhostRecorder, encodeGhost, type EncodedGhost } from '../simulation/ghost.ts';
import { bestsKey, createBests, otherSteeringNote } from './bests.ts';
import { CHASE_RECORDS_KEY } from './chaseRecords.ts';
import { KNOCKABOUT_RECORDS_KEY } from './knockaboutRecords.ts';
import { RECORDS_KEY, type RouteRecord } from './records.ts';
import { TRICK_RECORDS_KEY } from './trickRecords.ts';

/**
 * One set of bests per steering. What matters: a best from before the new
 * steering is still there, still read, and never touched by a run on the new
 * one; and a full browser store costs old ghosts, never a time.
 */

const KEYS = [RECORDS_KEY, KNOCKABOUT_RECORDS_KEY, CHASE_RECORDS_KEY, TRICK_RECORDS_KEY];

class Store implements StorageLike {
  readonly values = new Map<string, string>();
  /** The whole store's room in characters, as a browser counts it. */
  limit = Infinity;
  refuses: (key: string) => boolean = () => false;

  getItem(key: string): string | null {
    return this.values.get(key) ?? null;
  }

  setItem(key: string, value: string): void {
    let used = value.length;
    for (const [other, text] of this.values) if (other !== key) used += text.length;
    if (used > this.limit || this.refuses(key)) throw new Error('QuotaExceededError');
    this.values.set(key, value);
  }

  removeItem(key: string): void {
    this.values.delete(key);
  }

  used(): number {
    return [...this.values.values()].reduce((sum, text) => sum + text.length, 0);
  }
}

function ghost(levelId: string, seconds: number): EncodedGhost {
  const recorder = new GhostRecorder();
  for (let i = 0; i <= seconds * 120; i += 1) {
    const t = i / 120;
    recorder.record(t, {
      x: t * 8, y: 0.35, z: Math.sin(t * 0.4) * 12, groundY: 0,
      headingY: t * 0.05, rollAngle: Math.sin(t) * 0.2, speed: 8, crouch: 0.1,
    });
  }
  const track = recorder.finish(levelId, seconds);
  assert.ok(track !== null);
  return encodeGhost(track);
}

function lap(patch: Partial<RouteRecord> = {}): RouteRecord {
  return {
    levelId: 'slice', totalSeconds: 60, splits: [0, 20, 60],
    setAt: '2026-12-01T10:00:00.000Z', ghost: null, ...patch,
  };
}

test('the classic books keep the keys every earlier version wrote', () => {
  for (const key of KEYS) {
    assert.equal(bestsKey(key, 'classic'), key);
    assert.notEqual(bestsKey(key, 'natural'), key);
  }
  assert.equal(new Set(KEYS.flatMap((key) => [bestsKey(key, 'classic'), bestsKey(key, 'natural')])).size, 8);
});

test('a best from before the new steering loads as a classic one, and a natural run leaves it alone', () => {
  const store = new Store();
  const before = JSON.stringify({ routes: { slice: lap() } });
  store.values.set(`${STORAGE_PREFIX}${RECORDS_KEY}`, before);

  const books = createBests(new SafeStorage(store));
  assert.equal(books.classic.laps.best('slice')?.totalSeconds, 60);
  assert.equal(books.natural.laps.best('slice'), null, 'the new book starts empty');

  // Slower than the old best, and still a first best in its own book.
  assert.equal(books.natural.laps.submit(lap({ totalSeconds: 75, splits: [0, 30, 75] })), true);
  assert.equal(books.natural.knockabout.submit({
    levelId: 'slice', struck: 3, total: 18, seconds: 90, setAt: '2026-12-29T10:00:00.000Z',
  }), true);

  const again = createBests(new SafeStorage(store));
  assert.equal(again.natural.laps.best('slice')?.totalSeconds, 75);
  assert.equal(again.natural.knockabout.best('slice')?.struck, 3);
  assert.equal(again.classic.laps.best('slice')?.totalSeconds, 60);
  assert.equal(again.classic.knockabout.best('slice'), null);
  assert.equal(store.values.get(`${STORAGE_PREFIX}${RECORDS_KEY}`), before, 'the old book, byte for byte');
});

test('a full store gives up the other book\'s oldest ghost for a new time, and never a time', () => {
  const store = new Store();
  const books = createBests(new SafeStorage(store));
  books.classic.laps.submit(lap({ levelId: 'old', setAt: '2026-10-01T00:00:00.000Z', ghost: ghost('old', 30) }));
  books.classic.laps.submit(lap({ levelId: 'newer', setAt: '2026-11-01T00:00:00.000Z', ghost: ghost('newer', 30) }));
  store.limit = store.used() + 20;

  books.natural.laps.submit(lap({ levelId: 'slice', ghost: ghost('slice', 60) }));

  const again = createBests(new SafeStorage(store));
  assert.equal(again.natural.laps.best('slice')?.totalSeconds, 60, 'the new time is kept');
  assert.equal(again.classic.laps.best('old')?.totalSeconds, 60);
  assert.equal(again.classic.laps.best('old')?.ghost, null, 'the oldest ghost made the room');
  assert.equal(again.classic.laps.best('newer')?.totalSeconds, 60);
  assert.notEqual(again.classic.laps.best('newer')?.ghost, null, 'and no more went than was needed');
});

test('a store that will not save costs the other book nothing', () => {
  const store = new Store();
  const books = createBests(new SafeStorage(store));
  for (const levelId of ['old', 'newer']) books.classic.laps.submit(lap({ levelId, ghost: ghost(levelId, 30) }));
  const before = store.values.get(`${STORAGE_PREFIX}${RECORDS_KEY}`);
  const kept = (): boolean[] => ['old', 'newer'].map((id) => books.classic.laps.best(id)?.ghost != null);

  // The new book alone is refused, however much room the old one makes; then every write is.
  const refusals = [(key: string) => key.includes(bestsKey(RECORDS_KEY, 'natural')), () => true];
  for (const [i, refuses] of refusals.entries()) {
    store.refuses = refuses;
    books.natural.laps.submit(lap({ totalSeconds: 60 - i }));
    assert.deepEqual(kept(), [true, true], 'both old ghosts are still raced this session');
    assert.equal(books.natural.laps.persistent, false, 'and the card says the time was not saved');
  }
  assert.equal(store.values.get(`${STORAGE_PREFIX}${RECORDS_KEY}`), before, 'the old book is on disk as it was');
});

test('a card names the other steering\'s best, and says nothing when there is none', () => {
  assert.equal(otherSteeringNote('natural', '1:02.50'), 'Classic steering best: 1:02.50');
  assert.equal(otherSteeringNote('classic', '7 of 18'), 'Natural steering best: 7 of 18');
  assert.equal(otherSteeringNote('natural', null), null);
});
