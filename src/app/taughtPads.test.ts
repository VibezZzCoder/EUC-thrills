/*! EUC Thrills — (c) 2026 VibezZzCoder — MIT — https://github.com/VibezZzCoder/EUC-thrills */
import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { INPUT } from '../data/tuning.ts';
import { TAUGHT_RECORD, coerceLessons, type PadLesson } from '../input/taughtPad.ts';
import { STORAGE_PREFIX, SafeStorage } from '../platform/storage.ts';
import { TAUGHT_PADS_KEY, TaughtPadStore } from './taughtPads.ts';

const lesson: PadLesson = {
  kind: 'RC Remote||8|24',
  name: 'RC Remote',
  throttle: { kind: 'axis', index: 1, sign: 1, lo: -0.7, mid: 0.01, hi: 0.9, stays: false },
  steer: { kind: 'pair', plus: { kind: 'hat', index: 9, at: 2, latches: false }, minus: { kind: 'hat', index: 9, at: 6, latches: false } },
  actions: {
    hop: { kind: 'button', index: 3, rest: 0, latches: true },
    charge: { kind: 'axis', index: 4, rest: -1, end: 1, latches: true },
  },
};

function memory(): { storage(): SafeStorage; map: Map<string, string> } {
  const map = new Map<string, string>();
  return {
    map,
    storage: () => new SafeStorage({
      getItem: (key) => map.get(key) ?? null,
      setItem: (key, value) => { map.set(key, value); },
      removeItem: (key) => { map.delete(key); },
    }),
  };
}

test('a lesson is the same after a reload, and gone after Forget', () => {
  const disk = memory();
  assert.equal(new TaughtPadStore(disk.storage(), INPUT.taughtPad).keep(lesson), true);
  const again = new TaughtPadStore(disk.storage(), INPUT.taughtPad);
  assert.deepEqual(again.lessons, [lesson]);
  again.forget(lesson.kind);
  assert.deepEqual(new TaughtPadStore(disk.storage()).lessons, []);
});

test('newest first, one a kind, and no more than fit', () => {
  const store = new TaughtPadStore(memory().storage());
  for (let i = 0; i < TAUGHT_RECORD.mostLessons + 3; i += 1) store.keep({ ...lesson, kind: `kind ${i}` });
  assert.equal(store.lessons.length, TAUGHT_RECORD.mostLessons);
  store.keep({ ...lesson, kind: 'kind 8', name: 'again' });
  assert.equal(store.lessons[0].name, 'again');
  assert.equal(store.lessons.filter((other) => other.kind === 'kind 8').length, 1);
});

test('a record that cannot be trusted is no lessons, and no error', () => {
  const pads = (one: unknown): unknown => ({ v: 1, pads: [one] });
  for (const raw of [
    null, 3, [], 'x', { v: 2, pads: [lesson] }, { v: 1, pads: 'x' },
    pads({ ...lesson, throttle: { ...lesson.throttle, mid: 'x' } }),
    pads({ ...lesson, steer: { ...lesson.throttle, sign: -1 } }),
    pads({ ...lesson, throttle: { ...lesson.throttle, hi: 0 } }),
  ]) {
    assert.deepEqual(coerceLessons(raw), []);
    const disk = memory();
    disk.map.set(`${STORAGE_PREFIX}${TAUGHT_PADS_KEY}`, JSON.stringify(raw));
    assert.deepEqual(new TaughtPadStore(disk.storage()).lessons, []);
  }
  assert.deepEqual(coerceLessons(pads(lesson)), [lesson]);
});

test('a broken action loses only itself, and so does a second job for one control', () => {
  const [read] = coerceLessons({
    v: 1,
    pads: [{ ...lesson, actions: { ...lesson.actions, pause: { kind: 'axis', index: -1 }, view: lesson.actions.hop, back: { kind: 'hat', index: 9, at: 2 } } }],
  });
  assert.deepEqual(read, lesson);
});

test('a lesson that is refused is not kept, and one holds for the session when nothing can be saved', () => {
  const store = new TaughtPadStore(new SafeStorage(null));
  assert.equal(store.keep({ ...lesson, kind: '' }), false);
  assert.deepEqual(store.lessons, []);
  assert.equal(store.keep(lesson), true);
  assert.deepEqual(store.lessons, [lesson]);
});
