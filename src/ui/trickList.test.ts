/*! EUC Thrills — (c) 2026 VibezZzCoder — MIT — https://github.com/VibezZzCoder/EUC-thrills */
import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import {
  ALL_TRICKS,
  LISTED_TRICKS,
  TRICK_LIST,
  TRICK_TICKS,
  TrickList,
  ticksOf,
  trickButtons,
  trickTicks,
  type TrickListInput,
  type TrickListView,
} from './trickList.ts';
import type { LandedTrick } from './trickLine.ts';

const T = TRICK_TICKS;
const landed = (trick: Partial<LandedTrick>): LandedTrick =>
  ({ halfTurns: 0, oneFoot: false, held: 0, landing: 'clean', ...trick });

const FREE: TrickListInput = Object.freeze({
  free: true,
  device: 'keyboard' as const,
  buttons: { hop: 'Space', charge: 'Left shift' },
  curvedWalls: false,
  ramp: null,
  uprightPhone: false,
  speed: 0,
});

function inPark(ticks = 0): TrickList {
  const list = new TrickList(ticks);
  list.arrive(true);
  return list;
}

/** `seconds` of frames at 10 Hz; the last view. */
function run(list: TrickList, seconds: number, input: Partial<TrickListInput> = {}): TrickListView {
  let view = list.update(0, { ...FREE, ...input });
  for (let i = 0; i < Math.round(seconds * 10); i += 1) view = list.update(0.1, { ...FREE, ...input });
  return view;
}

test('the bits: a 360 ticks the 180, no feet one foot, a grab the tuck', () => {
  assert.equal(ticksOf(landed({ halfTurns: 1 })), T.spin180);
  assert.equal(ticksOf(landed({ halfTurns: 2 })), T.spin180 | T.spin360);
  assert.equal(ticksOf(landed({ oneFoot: true })), T.oneFoot);
  assert.equal(ticksOf(landed({ held: 1 })), T.tuck);
  assert.equal(ticksOf(landed({ held: 2 })), T.tuck);
  assert.equal(ticksOf(landed({ held: 3 })), T.noFeet | T.oneFoot);
  assert.equal(ticksOf(landed({ held: 4 })), T.noFeet | T.oneFoot);
  assert.equal(ticksOf(landed({ halfTurns: 1, landing: 'wobble' })), T.spin180, 'ridden out');
  assert.equal(ticksOf(landed({ halfTurns: 2, held: 4, landing: 'crash' })), 0);
  assert.equal(LISTED_TRICKS.reduce((bits, id) => bits | T[id], 0), ALL_TRICKS);
});

test('a save is read safely', () => {
  assert.equal(trickTicks(5), 5);
  assert.equal(trickTicks(255), ALL_TRICKS);
  for (const bad of [undefined, null, '5', -1, 1.5, Number.NaN, Infinity]) assert.equal(trickTicks(bad), 0);
});

test('ticks count anywhere, are reported once for saving, and are there on a page anew', () => {
  const list = new TrickList();
  list.arrive(false);
  assert.equal(list.landed(landed({ halfTurns: 2 })), T.spin180 | T.spin360);
  assert.equal(list.landed(landed({ halfTurns: 2 })), 0);
  assert.equal(list.takeTicksChanged(), true);
  assert.equal(list.takeTicksChanged(), false);
  assert.equal(run(list, 1).mode, 'hidden', 'no ramps here');

  const again = inPark(list.ticks);
  const view = run(again, 0);
  assert.equal(view.title, 'TRICKS 2/5');
  assert.deepEqual(view.rows.map((row) => row.ticked), [true, true, false, false, false]);
  assert.equal(again.lit, 'oneFoot');
});

test('after six hops without the lit trick the next one is lit, on the landing', () => {
  const list = inPark();
  for (let hop = 1; hop <= TRICK_LIST.hopsBeforeNext; hop += 1) {
    list.hopped();
    assert.equal(list.lit, 'spin180', `in the air of hop ${hop}`);
    list.landed(landed({}));
  }
  assert.equal(list.lit, 'spin360');
  assert.equal(run(list, 0).rows.filter((row) => row.timing !== '').length, 1);
});

test('a new tick starts the six hops anew, and the lit trick stays unless it was the one', () => {
  const list = inPark();
  for (let hop = 0; hop < 5; hop += 1) { list.hopped(); list.landed(landed({})); }
  list.hopped();
  list.landed(landed({ held: 1 }));
  assert.equal(list.lit, 'spin180');
  for (let hop = 0; hop < 5; hop += 1) { list.hopped(); list.landed(landed({})); }
  assert.equal(list.lit, 'spin180');
  list.landed(landed({ halfTurns: 1 }));
  assert.equal(list.lit, 'spin360');
});

test('the lit trick goes round past the ticked ones, and stays when it is the only one left', () => {
  const list = inPark(T.spin180 | T.spin360 | T.oneFoot);
  const sixHops = (): void => {
    for (let hop = 0; hop < 6; hop += 1) { list.hopped(); list.landed(landed({})); }
  };
  assert.equal(list.lit, 'tuck');
  sixHops();
  assert.equal(list.lit, 'noFeet');
  sixHops();
  assert.equal(list.lit, 'tuck');
  list.landed(landed({ held: 1 }));
  sixHops();
  assert.equal(list.lit, 'noFeet');
});

test('it folds by itself after a minute without a hop, and a new visit opens it', () => {
  const list = inPark();
  assert.equal(run(list, 50).mode, 'open');
  list.hopped();
  assert.equal(run(list, 59).mode, 'open', 'a hop starts the minute anew');
  const folded = run(list, 2);
  assert.equal(folded.mode, 'folded');
  assert.equal(folded.title, 'TRICKS 0/5');
  assert.equal(folded.rows.length, 0);
  list.hopped();
  assert.equal(run(list, 1).mode, 'folded', 'it does not spring open on a hop');
  list.arrive(true);
  assert.equal(run(list, 1).mode, 'open');
});

test('one press folds or opens it, and folded by the player it stays so on the next visit', () => {
  const list = inPark();
  run(list, 1);
  list.toggle();
  assert.equal(run(list, 1).mode, 'folded');
  list.arrive(true);
  assert.equal(run(list, 1).mode, 'folded');
  list.toggle();
  assert.equal(run(list, 1).mode, 'open');
  run(list, 61);
  list.toggle();
  assert.equal(run(list, 1).mode, 'open', 'folded by itself, one press opens it');
});

test('under a card or in a mode it is hidden, its minute stands still and a press does nothing', () => {
  const list = inPark();
  run(list, 30);
  assert.equal(run(list, 300, { free: false }).mode, 'hidden');
  list.toggle();
  assert.equal(run(list, 20).mode, 'open');
});

test('all five: said for five seconds of free glass, then gone for good', () => {
  const list = inPark(ALL_TRICKS & ~T.tuck);
  run(list, 1);
  list.landed(landed({ held: 2 }));
  assert.equal(run(list, 60, { free: false }).mode, 'hidden');
  const done = run(list, 4.5);
  assert.equal(done.mode, 'done');
  assert.equal(done.title, 'ALL 5 TRICKS LANDED');
  assert.equal(run(list, 1).mode, 'hidden');
  list.arrive(true);
  assert.equal(run(list, 1).mode, 'hidden');
});

test('the way to the first ramp shows until the first tick, and not when folded', () => {
  const list = inPark();
  const ramp = { bearing: -Math.PI / 4, metres: 26 };
  assert.equal(run(list, 0, { ramp }).rampWay, '↗ 25 m');
  assert.equal(list.wantsRamp, true);
  list.toggle();
  assert.equal(run(list, 0, { ramp }).rampWay, '');
  assert.equal(list.wantsRamp, false);
  list.toggle();
  list.landed(landed({ oneFoot: true }));
  assert.equal(run(list, 0, { ramp }).rampWay, '');
  assert.equal(list.wantsRamp, false);
});

test('an upright phone: open while they stand, one line while they ride', () => {
  const list = inPark();
  const phone = { uprightPhone: true, device: 'touch' as const };
  assert.equal(run(list, 3, phone).mode, 'open');
  assert.equal(run(list, 0.5, { ...phone, speed: 6 }).mode, 'open', 'not on the first push');
  const riding = run(list, 1, { ...phone, speed: -6 });
  assert.equal(riding.mode, 'line');
  assert.equal(riding.line, '180: HOP, HOP again going up');
  list.toggle();
  assert.equal(run(list, 10, { ...phone, speed: 6 }).mode, 'open', 'a tap opens it while riding');
  assert.equal(run(list, 5, { ...phone, speed: 6 }).mode, 'line', 'for a while');
  assert.equal(run(list, 2, phone).mode, 'open');
  list.toggle();
  assert.equal(run(list, 2, { ...phone, speed: 6 }).mode, 'folded', 'folded by the player, no line either');
});

test('the words, for every device', () => {
  const words = (device: TrickListInput['device'], buttons = FREE.buttons): readonly string[] =>
    run(inPark(), 0, { device, buttons }).rows.map((row) => `${row.name} [${row.buttons.join('] [')}] ${row.action}`);
  assert.deepEqual(words('keyboard'), [
    '180 [Space] tap', '360 [Space] [Space] tap twice', 'One foot [Space] hold',
    'Tuck [Left shift] hold', 'No feet [Space] [Left shift] hold both',
  ]);
  assert.equal(words('gamepad', { hop: 'A', charge: 'LB' })[4], 'No feet [A] [LB] hold both');
  for (const device of ['touch', 'taught'] as const) {
    assert.equal(words(device, { hop: 'A', charge: 'LB' })[4], 'No feet [HOP] [CHARGE] hold both');
  }
  assert.deepEqual(trickButtons('keyboard', { hop: '', charge: 'C' }), { hop: 'HOP', charge: 'C' });
});

test('the timing under the lit row asks for a fresh press of CHARGE in the air', () => {
  const timing = (ticks: number, input: Partial<TrickListInput> = {}): string =>
    run(inPark(ticks), 0, { device: 'touch', ...input }).rows.find((row) => row.lit)!.timing;
  assert.equal(timing(0), 'Tap again while still going up');
  assert.equal(timing(1), 'Two quick taps while going up');
  assert.equal(timing(1, { curvedWalls: true }), 'Two quick taps, not off a curved wall');
  assert.equal(timing(3), 'After the hop, do not let go');
  assert.equal(timing(7), 'Press and hold CHARGE in the air');
  assert.equal(timing(15), 'Keep HOP held, then press and hold CHARGE in the air');
});

test('an unchanged list hands back the same object, and a new button name does not', () => {
  const list = inPark();
  const first = run(list, 1);
  assert.equal(run(list, 1), first);
  assert.notEqual(run(list, 0, { buttons: { hop: 'J', charge: 'K' } }), first);
});

test('reset to defaults brings the list back', () => {
  const list = inPark(ALL_TRICKS);
  assert.equal(run(list, 1).mode, 'hidden');
  list.restart();
  assert.equal(run(list, 1).title, 'TRICKS 0/5');
  assert.equal(list.takeTicksChanged(), false);
});

test('where the rows do not fit there is one line, and the button folds that', () => {
  const list = inPark();
  assert.equal(run(list, 5, { oneLine: true }).mode, 'line');
  list.toggle();
  assert.equal(run(list, 1, { oneLine: true }).mode, 'folded');
  list.toggle();
  const line = run(list, 1, { oneLine: true, uprightPhone: true });
  assert.equal(line.mode, 'line');
  assert.equal(line.rows.length, 0);
  assert.equal(run(list, 1).mode, 'open', 'the rows are back where there is room');
});
