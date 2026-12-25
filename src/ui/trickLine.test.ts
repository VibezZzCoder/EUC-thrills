/*! EUC Thrills — (c) 2026 VibezZzCoder — MIT — https://github.com/VibezZzCoder/EUC-thrills */
import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { TRICK_HINT, TRICK_LINE, TrickLine, trickName, type LandedTrick } from './trickLine.ts';

const landed = (trick: Partial<LandedTrick>): LandedTrick =>
  ({ halfTurns: 0, oneFoot: false, held: 0, landing: 'clean', ...trick });

test('a 180 teaches the 360 once, then is not repeated within eight seconds', () => {
  const line = new TrickLine();
  assert.equal(line.words(landed({ halfTurns: 1 }), 0), '180 · tap twice: 360');
  assert.equal(line.words(landed({ halfTurns: 1 }), 5), '');
  assert.equal(line.words(landed({ halfTurns: 1 }), 10), '180');
});

test('the guide\'s names and first hints', () => {
  const line = new TrickLine();
  assert.equal(line.words(landed({ halfTurns: 2, oneFoot: true }), 0), '360 + one foot');
  assert.equal(line.words(landed({ oneFoot: true }), 1), 'One foot · keep holding');
  assert.equal(line.words(landed({ held: 4 }), 2), 'Full stretch');
  assert.equal(line.words(landed({ held: 1 }), 3), 'Tuck · fly longer: grab');
  assert.equal(line.words(landed({ halfTurns: 1, oneFoot: true, held: 3 }), 4), '180 + no feet');
});

test('no hint for what they have already landed', () => {
  const line = new TrickLine();
  line.words(landed({ halfTurns: 2 }), 0);
  assert.equal(line.words(landed({ halfTurns: 1 }), 1), '180');
  line.words(landed({ held: 2 }), 2);
  assert.equal(line.words(landed({ held: 1 }), 3), 'Tuck');
});

test('a plain hop, a wobble and a crash say nothing and are not remembered', () => {
  const line = new TrickLine();
  assert.equal(line.words(landed({}), 0), '');
  for (const landing of ['wobble', 'crash', 'none'] as const) {
    assert.equal(line.words(landed({ halfTurns: 1, landing }), 1), '', landing);
  }
  assert.equal(line.words(landed({ halfTurns: 1, landing: 'heavy' }), 2), TRICK_HINT.spin);
});

test('a new visit says everything again', () => {
  const line = new TrickLine();
  line.words(landed({ halfTurns: 1 }), 0);
  line.reset();
  assert.equal(line.words(landed({ halfTurns: 1 }), 1), TRICK_HINT.spin);
});

test('every name and hint fits the pill', () => {
  const all: string[] = Object.values(TRICK_HINT);
  for (const spin of [0, 1, 2]) for (const foot of [false, true]) for (const held of [0, 1, 2, 3, 4]) {
    all.push(trickName(spin, foot, held));
  }
  for (const words of all) assert.ok(words.length <= TRICK_LINE.mostLetters, words);
});
