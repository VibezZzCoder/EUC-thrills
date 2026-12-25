/*! EUC Thrills — (c) 2026 VibezZzCoder — MIT — https://github.com/VibezZzCoder/EUC-thrills */
import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { INPUT } from '../data/tuning.ts';
import { LEARN, asLean } from './padLearner.ts';
import { PadSetup, leanOf, type SetupStep } from './padSetup.ts';
import {
  TAUGHT, TAUGHT_ACTIONS, TaughtPad, coerceLesson, controlLevel, hatDirection, sameControl, type Control, type RawPad,
} from './taughtPad.ts';

/**
 * Learning a controller, against made-up ones. None of this was seen from a
 * real radio remote: that is the player's to tell.
 */

class FakePad implements RawPad {
  index: number;
  connected = true;
  readonly id: string;
  readonly mapping: string;
  readonly axes: number[];
  readonly buttons: { pressed: boolean; value: number }[];

  constructor(id: string, mapping: string, axes: readonly number[], buttons: number, index = 0) {
    this.id = id;
    this.mapping = mapping;
    this.axes = [...axes];
    this.buttons = Array.from({ length: buttons }, () => ({ pressed: false, value: 0 }));
    this.index = index;
  }

  set(button: number, on: boolean): void { this.buttons[button] = { pressed: on, value: on ? 1 : 0 }; }
}

/** Axis 2 stays where it is left, axis 4 and button 3 are switches, axis 1 goes from -.7 to .9. */
const remote = (): FakePad => new FakePad('RC Remote Joystick (Vendor: 0000 Product: 0001)', '', [0, 0.01, -1, 0, -1, 0, 0, 0], 24);
/** Odd numbers, and the d-pad packed into axis 9. */
const adapter = (): FakePad => new FakePad('0000-0002-USB Gamepad', '', [0, 0, 0, 0, 0, 0, 0, 0, 0, 9 / 7], 12);
const liar = (): FakePad => new FakePad('Liar', 'standard', [0, 0, 0, 0], 17);
const wheel = (axes = [0, -1, -1]): FakePad => new FakePad('Wheel', '', axes, 4);

/** One player at one controller, at one frame rate. */
class Bench {
  readonly setup = new PadSetup();
  readonly pad: FakePad;
  readonly hz: number;
  readonly said = new Set<string>();
  plugged = true;

  constructor(pad: FakePad, hz = 60) { this.pad = pad; this.hz = hz; }

  run(seconds: number, each?: (frame: number) => void): void {
    for (let i = 0; i < Math.ceil(seconds * this.hz); i += 1) {
      each?.(i);
      const pads: (FakePad | null)[] = Array.from({ length: this.pad.index + 1 }, () => null);
      if (this.plugged) pads[this.pad.index] = this.pad;
      this.setup.feed(pads, 1 / this.hz);
      this.said.add(this.setup.say);
    }
  }

  /** Let go, move, let go. */
  axis(index: number, to: number, back = this.pad.axes[index]): void {
    this.run(0.7);
    this.pad.axes[index] = to;
    this.run(0.4);
    this.pad.axes[index] = back;
    this.run(0.5);
  }

  /** Move and leave. */
  leave(index: number, at: number): void { this.run(0.7); this.pad.axes[index] = at; this.run(2); }

  press(button: number): void {
    this.run(0.7);
    this.pad.set(button, true);
    this.run(0.5);
    this.pad.set(button, false);
    this.run(0.3);
  }

  flip(button: number, on: boolean): void { this.run(0.7); this.pad.set(button, on); this.run(2); }

  skipTo(step: SetupStep): void {
    for (let i = 0; i < 12 && this.setup.step !== step; i += 1) { this.run(0.8); this.setup.skip(); }
    assert.equal(this.setup.step, step);
  }

  /** The first page: the last button is moved, and the set-up picks this controller. */
  begin(): this {
    const last = this.pad.buttons.length - 1;
    this.run(0.1);
    this.pad.set(last, true);
    this.run(0.1);
    this.pad.set(last, false);
    this.run(0.1);
    assert.equal(this.setup.step, 'forward');
    return this;
  }
}

function remoteLeans(hz = 60): Bench {
  const bench = new Bench(remote(), hz).begin();
  bench.axis(1, 0.9);
  assert.equal(bench.setup.step, 'right');
  bench.axis(0, 1);
  assert.equal(bench.setup.step, 'hop');
  return bench;
}

test('the fallback numbers agree with the shipped tuning values', () => {
  assert.deepEqual(TAUGHT, INPUT.taughtPad);
  assert.deepEqual(LEARN, INPUT.padLearner);
});

// ---- section 24, step 1 ----

test('a stick that stays where it is left is refused at first, and "Another one" stores nothing', () => {
  const bench = new Bench(remote()).begin();
  bench.leave(2, 0.8);
  assert.equal(bench.setup.say, 'stays');
  assert.equal(bench.setup.canUseIt, true);
  bench.setup.another();
  bench.run(0.7);
  assert.equal(bench.setup.step, 'forward');
  assert.equal(bench.setup.say, 'do-it');
  assert.equal(bench.setup.throttle, null);
});

test('two axes at once are never taken, however long they are held', () => {
  for (const [x, y, seconds] of [[0.8, 0.7, 0.5], [1, 1, 10]]) {
    const bench = new Bench(remote()).begin();
    bench.run(0.7);
    bench.pad.axes[0] = x;
    bench.pad.axes[1] = y;
    bench.run(seconds);
    assert.equal(bench.setup.say, 'two-at-once');
    assert.equal(bench.setup.step, 'forward');
    assert.equal(bench.setup.throttle, null);
  }
});

test('the axis that is forward already cannot be right as well', () => {
  const bench = new Bench(remote()).begin();
  bench.axis(1, 0.9);
  bench.axis(1, 0.9);
  assert.equal(bench.setup.step, 'right');
  assert.equal(bench.setup.say, 'taken');
  assert.equal(bench.setup.takenBy, 'throttle');
  assert.equal(bench.setup.canUseIt, false);
  bench.setup.useIt();
  assert.equal(bench.setup.steer, null, 'pressing it all the same does nothing');
});

test('a switch for HOP: putting it back is silent, flipping it on again is "taken"', () => {
  const bench = remoteLeans();
  bench.flip(3, true);
  assert.deepEqual(bench.setup.actions.hop, { kind: 'button', index: 3, rest: 0, latches: true });
  assert.equal(bench.setup.step, 'charge');
  bench.said.clear();
  bench.flip(3, false);
  assert.ok(!bench.said.has('taken') && !bench.said.has('stays'), [...bench.said].join());
  assert.equal(bench.setup.step, 'charge');
  assert.equal(bench.setup.actions.charge, undefined);
  bench.flip(3, true);
  assert.equal(bench.setup.say, 'taken');
  assert.equal(bench.setup.takenBy, 'hop');
});

test('a switch that is an axis, for CHARGE', () => {
  const bench = remoteLeans();
  bench.skipTo('charge');
  bench.leave(4, 1);
  assert.deepEqual(bench.setup.actions.charge, { kind: 'axis', index: 4, rest: -1, end: 1, latches: true });
});

test('trying it all the way round puts the ends where they are', () => {
  const bench = remoteLeans();
  bench.skipTo('try');
  for (const value of [0.9, 0.3, -0.7, 0, 0.01]) { bench.pad.axes[1] = value; bench.run(0.1); }
  assert.deepEqual(bench.setup.keep()?.throttle, { kind: 'axis', index: 1, sign: 1, lo: -0.7, mid: 0.01, hi: 0.9, stays: false });
});

test('a stick that stays, used anyway, has its middle half way', () => {
  const bench = new Bench(remote()).begin();
  bench.leave(2, 0.8);
  bench.setup.useIt();
  bench.axis(0, 1);
  bench.skipTo('try');
  for (const value of [0.8, 0, -0.8]) { bench.pad.axes[2] = value; bench.run(0.1); }
  assert.deepEqual(bench.setup.keep()?.throttle, { kind: 'axis', index: 2, sign: 1, lo: -0.8, mid: 0, hi: 0.8, stays: true });
});

test('a d-pad packed into one axis: one push teaches both ways', () => {
  const bench = new Bench(adapter()).begin();
  bench.axis(9, -1);
  assert.equal(bench.setup.step, 'right', 'the way back needs no question');
  bench.axis(9, -3 / 7);
  assert.equal(bench.setup.step, 'hop');
  assert.equal(bench.setup.throttle?.kind, 'pair');
  assert.equal(bench.setup.steer?.kind, 'pair');
  bench.press(2);
  bench.skipTo('try');
  bench.run(0.5);
  const held = (): number[] => [12, 13, 14, 15].filter((button) => bench.setup.tried?.buttons[button].pressed);
  bench.pad.axes[9] = -5 / 7;                 // up and right together
  bench.run(0.1);
  assert.deepEqual(held(), [12, 15]);
  assert.deepEqual(leanOf(bench.setup.tried!, 0.18), { forward: 1, right: 1 });
  bench.pad.axes[9] = 1 / 7;
  bench.run(0.1);
  assert.deepEqual(held(), [13]);
});

test('unplugged at PAUSE and back in another slot: the same question goes on', () => {
  const bench = new Bench(adapter()).begin();
  bench.axis(9, -1);
  bench.axis(9, -3 / 7);
  bench.press(2);
  bench.skipTo('pause');
  bench.run(0.7);
  bench.pad.set(9, true);
  bench.run(0.05);
  bench.plugged = false;
  bench.run(1);
  assert.equal(bench.setup.say, 'unplugged');
  assert.equal(bench.setup.skip(), false);
  bench.plugged = true;
  bench.pad.index = 2;
  bench.pad.set(9, false);
  bench.run(0.1);
  assert.equal(bench.setup.step, 'pause');
  assert.equal(bench.setup.slot, 2);
  bench.press(9);
  assert.equal(bench.setup.step, 'try');
  assert.deepEqual(bench.setup.actions.pause, { kind: 'button', index: 9, rest: 0, latches: false });
});

test('a pedal the browser first called 0 is asked again, and then goes one way only', () => {
  const bench = new Bench(wheel([0, 0, 0])).begin();
  bench.axis(1, 1, -1);
  bench.run(1.5);
  assert.equal(bench.setup.step, 'forward');
  assert.ok(bench.said.has('again'));
  bench.axis(1, 1);
  assert.equal(bench.setup.step, 'brake');
  assert.deepEqual(bench.setup.throttle, { kind: 'pair', plus: { kind: 'axis', index: 1, rest: -1, end: 1, latches: false }, minus: null });
});

test('a controller the browser vouches for is left alone until the player says it is wrong', () => {
  const bench = new Bench(liar());
  bench.run(0.1);
  bench.pad.set(2, true);
  bench.run(0.2);
  assert.equal(bench.setup.step, 'find');
  bench.pad.set(2, false);
  bench.setup.anyPad = true;
  bench.run(0.1);
  bench.pad.set(2, true);
  bench.run(0.2);
  assert.equal(bench.setup.step, 'forward');
});

test('"Use it here instead" takes the control away from HOP', () => {
  const bench = new Bench(wheel()).begin();
  bench.axis(1, 1);
  bench.skipTo('right');
  bench.axis(0, 1);
  bench.press(2);
  assert.ok(bench.setup.actions.hop);
  bench.skipTo('try');
  bench.setup.askAgain('brake');
  bench.press(2);
  assert.equal(bench.setup.say, 'taken');
  assert.equal(bench.setup.takenBy, 'hop');
  bench.setup.useIt();
  assert.equal(bench.setup.step, 'try');
  assert.equal(bench.setup.actions.hop, undefined);
  assert.ok(bench.setup.throttle?.kind === 'pair' && bench.setup.throttle.minus?.kind === 'button');
});

test('a lean is asked about both its sides, also the one nobody pushed', () => {
  const bench = remoteLeans();
  bench.axis(3, 1);
  assert.ok(bench.setup.actions.hop);
  bench.skipTo('try');
  bench.setup.askAgain('forward');
  bench.axis(3, -1);
  assert.equal(bench.setup.say, 'taken');
  assert.equal(bench.setup.takenBy, 'hop');
  bench.setup.useIt();
  assert.equal(bench.setup.actions.hop, undefined);
  assert.equal(bench.setup.step, 'try');
});

// ---- what the plan asks beyond the guide ----

test('the first time through asks only what a ride needs', () => {
  const bench = remoteLeans();
  const asked: SetupStep[] = [];
  for (let i = 0; i < 12 && bench.setup.step !== 'try'; i += 1) {
    asked.push(bench.setup.step);
    bench.run(0.8);
    bench.setup.skip();
  }
  assert.deepEqual(asked, ['hop', 'charge', 'pause']);
  // The other four from their rows, each back to 'try' with the rest as it was.
  for (const [action, button] of [['reset', 10], ['view', 11], ['swing', 12], ['back', 13]] as const) {
    bench.setup.askAgain(action);
    assert.equal(bench.setup.step, action);
    bench.press(button);
    assert.equal(bench.setup.step, 'try');
    assert.deepEqual(bench.setup.actions[action], { kind: 'button', index: button, rest: 0, latches: false });
  }
  assert.deepEqual(Object.keys(bench.setup.keep()!.actions).sort(), ['back', 'reset', 'swing', 'view']);
});

test('a row asked again and then skipped keeps its old answer, a lean too', () => {
  const bench = remoteLeans();
  bench.press(5);
  bench.skipTo('try');
  const before = bench.setup.keep();
  for (const step of ['hop', 'forward', 'right'] as const) {
    bench.setup.askAgain(step);
    bench.run(0.8);
    assert.equal(bench.setup.skip(), true);
    assert.equal(bench.setup.step, 'try');
  }
  assert.deepEqual(bench.setup.keep(), before);
});

test('out of a row asked again: every answer as it was, also half way through a lean', () => {
  const bench = remoteLeans();
  assert.equal(bench.setup.leaveRow(), false, 'the first time through there is nothing to go back to');
  bench.press(5);
  bench.skipTo('try');
  const before = bench.setup.keep();
  bench.setup.askAgain('forward');
  bench.press(7);
  assert.equal(bench.setup.step, 'brake', 'the old forward is overwritten by now');
  assert.equal(bench.setup.leaveRow(), true);
  assert.equal(bench.setup.step, 'try');
  assert.deepEqual(bench.setup.keep(), before);
  assert.equal(bench.setup.leaveRow(), false);
  // A control taken from HOP comes back to it, too.
  bench.setup.askAgain('charge');
  bench.press(5);
  assert.equal(bench.setup.takenBy, 'hop');
  bench.setup.leaveRow();
  assert.deepEqual(bench.setup.keep(), before);
});

test('forward taught anew as a pedal asks for the brake again, not leaving it lost', () => {
  const bench = new Bench(wheel()).begin();
  bench.axis(1, 1);
  bench.axis(2, 1);
  bench.axis(0, 1);
  bench.skipTo('try');
  bench.setup.askAgain('forward');
  bench.press(1);
  assert.equal(bench.setup.step, 'brake');
  bench.axis(2, 1);
  assert.equal(bench.setup.step, 'try');
  assert.ok(bench.setup.throttle?.kind === 'pair' && bench.setup.throttle.minus?.index === 2);
});

test('what was seen of the ends outlives a row that is asked again', () => {
  const bench = remoteLeans();
  bench.skipTo('try');
  for (const value of [0.9, -0.7, 0.01]) { bench.pad.axes[1] = value; bench.run(0.1); }
  assert.equal(bench.setup.unseen('brake'), false);
  bench.setup.askAgain('view');
  bench.press(8);
  bench.run(0.1);
  assert.equal(bench.setup.unseen('brake'), false);
  assert.equal(bench.setup.unseen('left'), true);
  const lean = bench.setup.keep()!.throttle;
  assert.ok(lean.kind === 'axis' && lean.lo === -0.7);
});

test('a key held down on SKIP skips one question, whatever its repeat', () => {
  for (const [firstRepeat, repeat] of [[0.25, 0.03], [0.5, 0.03], [0.5, 0.4], [0.6, 0.09]]) {
    const bench = remoteLeans();
    bench.run(1);
    assert.equal(bench.setup.skip(), true);
    let next = firstRepeat, time = 0, skipped = 0;
    bench.run(8, () => {
      time += 1 / bench.hz;
      if (time < next) return;
      next += repeat;
      if (bench.setup.skip()) skipped += 1;
    });
    assert.equal(skipped, 0, `first repeat after ${firstRepeat} s, then every ${repeat} s`);
    assert.equal(bench.setup.step, 'charge');
    bench.run(0.8);
    assert.equal(bench.setup.skip(), true, 'let go, and a new press counts');
    assert.equal(bench.setup.step, 'pause');
  }
});

test('the same guard serves a first press that only shows a warning', () => {
  const bench = remoteLeans();
  bench.run(1);
  assert.equal(bench.setup.skipPressed(), true);
  bench.run(0.5);
  assert.equal(bench.setup.skip(), false);
  bench.run(0.8);
  assert.equal(bench.setup.skip(), true);
});

test('forward and right cannot be skipped the first time', () => {
  const bench = new Bench(remote()).begin();
  bench.run(1);
  assert.equal(bench.setup.canSkip, false);
  assert.equal(bench.setup.skip(), false);
  assert.equal(bench.setup.step, 'forward');
});

test('a control that never stands still is told, not left out in silence', () => {
  for (const hz of [30, 60, 240]) {
    const bench = new Bench(remote(), hz).begin();
    const tremble = (seconds: number, around: number): void => {
      bench.run(seconds, (i) => { bench.pad.axes[1] = around + (i % 2 ? 0.06 : -0.06); });
    };
    tremble(4, 0);
    assert.equal(bench.setup.say, 'do-it', 'the step is not blocked');
    assert.equal(bench.setup.unsteady, false, 'nor is a player told before there is a need');
    tremble(1, 0.9);
    assert.equal(bench.setup.say, 'unsteady');
    assert.equal(bench.setup.throttle, null);
    tremble(2.5, 0);
    assert.equal(bench.setup.unsteady, true);
    // Another control still answers, and one that has calmed down can be asked again.
    bench.pad.axes[3] = 1;
    tremble(0.4, 0);
    bench.pad.axes[3] = 0;
    tremble(0.4, 0);
    assert.equal(bench.setup.step, 'right');
    assert.equal(bench.setup.unsteady, false);
  }
});

test('one that trembles only once it was pushed does not hold the question for ever', () => {
  const bench = new Bench(remote()).begin();
  bench.run(0.7);
  bench.pad.axes[1] = 0.9;
  bench.run(0.3);
  bench.run(9, (i) => { bench.pad.axes[1] = i % 2 ? 0.06 : -0.06; });
  assert.notEqual(bench.setup.say, 'now-let-go');
  assert.ok(bench.said.has('unsteady'));
});

test('a hidden tab is not an answer', () => {
  const bench = remoteLeans();
  bench.run(0.7);
  bench.pad.set(3, true);
  bench.run(0.2);
  bench.setup.feed([bench.pad], 600);
  assert.equal(bench.setup.step, 'hop');
  assert.equal(bench.setup.say, 'now-let-go');
  bench.pad.set(3, false);
  bench.run(0.1);
  assert.equal(bench.setup.actions.hop?.latches, false);
});

test('a whole set-up gives the same lesson at every frame rate', () => {
  const lessons = [30, 60, 120, 144, 240].map((hz) => {
    const bench = remoteLeans(hz);
    bench.press(5);
    bench.leave(4, 1);
    bench.press(6);
    for (const value of [0.9, -0.7, 0.01]) { bench.pad.axes[1] = value; bench.run(0.1); }
    return bench.setup.keep();
  });
  assert.ok(lessons[0]?.actions.hop && lessons[0].actions.charge?.latches && lessons[0].actions.pause);
  for (const lesson of lessons) assert.deepEqual(lesson, lessons[0]);
});

// ---- what an independent review found ----

const RATES = [30, 60, 144, 240];

/** What the game would get from the finished lesson, reading by reading at 60 Hz. */
function ride(bench: Bench, readings: number, move: (reading: number) => void): ReturnType<TaughtPad['read']>[] {
  const taught = new TaughtPad(bench.setup.keep()!);
  for (let i = 0; i < 40; i += 1) taught.read(bench.pad, 1 / 60);
  return Array.from({ length: readings }, (_v, i) => {
    move(i);
    return structuredClone(taught.read(bench.pad, 1 / 60));
  });
}
const presses = (readings: readonly { buttons: readonly { pressed: boolean }[] }[], button: number): number =>
  readings.filter((r, i) => r.buttons[button].pressed && !readings[i - 1]?.buttons[button].pressed).length;

test('a button already held when its question comes up is not learned upside down', () => {
  for (const hz of RATES) {
    for (const held of [0.5, 0.6, 0.9, 2, 5]) {
      const bench = remoteLeans(hz);
      for (const [action, button] of [['hop', 5], ['charge', 6]] as const) {
        assert.equal(bench.setup.step, action);
        bench.pad.set(button, true);
        bench.run(held);
        bench.pad.set(button, false);
        bench.run(2);
        assert.equal(bench.setup.step, action, `${hz} Hz, held ${held} s: letting go is no answer`);
        bench.press(button);
        assert.deepEqual(bench.setup.actions[action], { kind: 'button', index: button, rest: 0, latches: false });
      }
    }
  }
});

test('while something is held the screen goes on asking to let go', () => {
  const bench = remoteLeans();
  bench.pad.set(5, true);
  bench.said.clear();
  bench.run(2);
  assert.deepEqual([...bench.said], ['let-go-of-all']);
  bench.pad.set(5, false);
  bench.run(0.6);
  assert.equal(bench.setup.say, 'do-it');
});

test('a trigger and a stick already held are not learned upside down either', () => {
  for (const hz of RATES) {
    const bench = remoteLeans(hz);
    bench.pad.axes[4] = 1;
    bench.run(0.9);
    bench.pad.axes[4] = -1;
    bench.run(2);
    assert.equal(bench.setup.step, 'hop');
    bench.axis(4, 1);
    assert.deepEqual(bench.setup.actions.hop, { kind: 'axis', index: 4, rest: -1, end: 1, latches: false });

    // The stick that answered the first page, still held as FORWARD is asked.
    const early = new Bench(remote(), hz);
    early.run(0.5);
    early.pad.axes[1] = 0.9;
    early.run(1);
    early.pad.axes[1] = 0.01;
    early.run(2);
    assert.equal(early.setup.step, 'forward');
    assert.ok(!early.said.has('stays'));
    early.axis(1, 0.9);
    assert.ok(early.setup.throttle?.kind === 'axis' && early.setup.throttle.sign === 1);
  }
});

test('a switch nobody asked about, flipped and left on, holds the questions up for a moment only', () => {
  const bench = remoteLeans();
  bench.pad.set(7, true);
  bench.run(4);
  assert.equal(bench.setup.say, 'do-it');
  bench.press(5);
  assert.deepEqual(bench.setup.actions.hop, { kind: 'button', index: 5, rest: 0, latches: false });
  bench.run(0.6);
  assert.equal(bench.setup.say, 'do-it', 'it stood still all through an answer: no hand holds it');
});

test('a button that rests on is still learned, also when it was held as the controller came', () => {
  const bench = new Bench(remote());
  bench.pad.set(8, true);
  bench.begin();
  bench.axis(1, 0.9);
  bench.axis(0, 1);
  bench.run(0.7);
  bench.pad.set(8, false);
  bench.run(0.5);
  bench.pad.set(8, true);
  bench.run(0.3);
  assert.deepEqual(bench.setup.actions.hop, { kind: 'button', index: 8, rest: 1, latches: false });
});

test('a controller seen for the first time with a button down: that is not where it rests', () => {
  const bench = new Bench(remote());
  bench.pad.set(5, true);
  bench.run(0.2);
  bench.pad.set(5, false);
  bench.run(0.7);
  assert.equal(bench.setup.step, 'forward');
  assert.equal(bench.setup.say, 'do-it');
});

test('a stick held as the controller is first seen, let go, and pushed again too early', () => {
  for (const hz of RATES) {
    for (const [out, wait] of [[0.9, 0.2], [-1, 0.2], [0.9, 0.5], [-1, 0.5]]) {
      const pad = new FakePad('Held', '', [0, 0, 0, 0], 8);
      const bench = new Bench(pad, hz);
      pad.axes[1] = out;
      bench.run(wait);
      pad.axes[1] = 0;
      bench.run(0.2);
      pad.axes[1] = out;
      bench.run(1);
      pad.axes[1] = 0;
      bench.run(2);
      assert.equal(bench.setup.step, 'forward');
      assert.ok(!bench.said.has('stays'), `${hz} Hz, ${out}, ${wait} s`);
      bench.axis(1, out);
      const lean = bench.setup.throttle;
      assert.ok(lean?.kind === 'axis' && lean.mid === 0 && lean.sign === Math.sign(out));
    }
  }
});

test('pushing again and again while told to let go is not standing still', () => {
  for (const hz of RATES) {
    const bench = new Bench(remote(), hz).begin();
    for (let i = 0; i < 4; i += 1) {
      bench.pad.axes[2] = 1;
      bench.run(1.3);
      bench.pad.axes[2] = -1;
      bench.run(0.2);
    }
    bench.run(1);
    assert.equal(bench.setup.step, 'forward');
    bench.axis(2, 1);
    assert.deepEqual(bench.setup.throttle, { kind: 'pair', plus: { kind: 'axis', index: 2, rest: -1, end: 1, latches: false }, minus: null });
  }
});

test('a trigger called 0 before it was touched does not use up the wait for a stick that is held', () => {
  for (const hz of RATES) {
    const pad = wheel([0, 0, 0]), bench = new Bench(pad, hz).begin();
    pad.axes[2] = -1;                       // read at last, and at rest
    bench.run(2.5);
    pad.axes[0] = 1;
    bench.run(1.5);
    pad.axes[0] = 0;
    bench.run(2);
    assert.equal(bench.setup.step, 'forward');
    assert.ok(!bench.said.has('stays') && !bench.said.has('now-let-go'));
    bench.axis(0, 1);
    assert.ok(bench.setup.throttle?.kind === 'axis' && bench.setup.throttle.mid === 0);
  }
});

test('a stick first seen half way out does not rest there', () => {
  const pad = new FakePad('Half', '', [0, 0.46, 0, 0], 8), bench = new Bench(pad);
  bench.run(0.5);
  pad.axes[1] = 0;
  bench.run(0.3);
  bench.begin();
  pad.axes[1] = 0.9;
  bench.run(1);
  pad.axes[1] = 0;
  bench.run(2);
  assert.equal(bench.setup.step, 'forward');
  assert.ok(!bench.said.has('stays'));
});

test('a packed d-pad answers with its four straight directions only', () => {
  const bench = new Bench(adapter()).begin();
  bench.run(0.7);
  bench.pad.axes[9] = -5 / 7;
  bench.run(1);
  assert.equal(bench.setup.say, 'two-at-once');
  bench.pad.axes[9] = -1;
  bench.run(0.4);
  bench.pad.axes[9] = 9 / 7;
  bench.run(0.4);
  assert.equal(bench.setup.step, 'right');
  assert.ok(bench.setup.throttle?.kind === 'pair' && bench.setup.throttle.plus.kind === 'hat' && bench.setup.throttle.plus.at === 0);
  bench.axis(9, -5 / 7);
  assert.equal(bench.setup.step, 'right', 'up and right is no steering');
  bench.axis(9, -3 / 7);
  assert.equal(bench.setup.step, 'hop');
});

test('a saved diagonal, or an axis that ends where no axis goes, is dropped', () => {
  const bench = remoteLeans();
  bench.skipTo('try');
  const saved = bench.setup.keep()!;
  const kept = (hop: unknown): unknown => coerceLesson({ ...saved, actions: { hop } })?.actions.hop;
  assert.equal(kept({ kind: 'hat', index: 6, at: 1, latches: false }), undefined);
  assert.ok(kept({ kind: 'hat', index: 6, at: 2, latches: false }));
  assert.equal(kept({ kind: 'axis', index: 6, rest: 0, end: 9 / 7, latches: true }), undefined);
  assert.equal(kept({ kind: 'axis', index: 6, rest: 9 / 7, end: 0, latches: true }), undefined);
});

test('a button held for long while it is taught is a button, and one tap is one hop', () => {
  for (const hz of RATES) {
    for (const held of [1.2, 1.4, 1.5, 2]) {
      const bench = remoteLeans(hz);
      bench.run(0.7);
      bench.pad.set(5, true);
      bench.run(held);
      bench.pad.set(5, false);
      bench.run(0.8);
      assert.deepEqual(bench.setup.actions.hop, { kind: 'button', index: 5, rest: 0, latches: false }, `${hz} Hz, ${held} s`);
      assert.equal(bench.setup.step, 'charge');
      bench.press(6);
      bench.skipTo('try');
      assert.equal(presses(ride(bench, 60, (i) => { if (i === 5 || i === 23) bench.pad.set(5, i === 5); }), 0), 1);
    }
  }
});

test('a real switch put back during the next question stays a switch', () => {
  const bench = remoteLeans();
  bench.flip(3, true);
  bench.run(0.7);
  bench.pad.set(3, false);
  bench.run(1);
  assert.equal(bench.setup.actions.hop?.latches, true);
});

test('unplugged with its switch on: that it reads off for a moment later does not make it a button', () => {
  const bench = remoteLeans();
  bench.run(0.7);
  bench.pad.set(3, true);
  bench.run(1.5);
  assert.equal(bench.setup.actions.hop?.latches, true);
  bench.plugged = false;
  bench.run(0.5);
  bench.pad.set(3, false);
  bench.plugged = true;
  bench.run(0.5);
  assert.equal(bench.setup.actions.hop?.latches, true);
});

test('a packed d-pad called 0 until it was touched is asked again, then read as a d-pad', () => {
  for (const [towards, at] of [[5 / 7, 6], [-1, 0], [-3 / 7, 2]]) {
    const pad = adapter();
    pad.axes[9] = 0;
    const bench = new Bench(pad).begin();
    bench.axis(0, 1);
    bench.axis(1, 1);
    assert.equal(bench.setup.step, 'hop');
    bench.axis(9, towards, 9 / 7);
    assert.equal(bench.setup.step, 'hop');
    assert.equal(bench.setup.actions.hop, undefined);
    bench.axis(9, towards);
    assert.deepEqual(bench.setup.actions.hop, { kind: 'hat', index: 9, at, latches: false });
  }
});

test('a stick eased back with a pause on the way keeps its own middle', () => {
  for (const hz of RATES) {
    for (const pause of [0.24, 0.18, 0.1]) {
      const bench = new Bench(new FakePad('Slow hands', '', [0, 0, 0, 0], 8), hz).begin();
      for (const axis of [1, 0]) {
        bench.run(0.7);
        for (const [value, seconds] of [[1, 0.4], [pause, 0.2], [0, 0.5]]) { bench.pad.axes[axis] = value; bench.run(seconds); }
      }
      const { throttle, steer } = bench.setup;
      assert.ok(throttle?.kind === 'axis' && throttle.mid === 0, `${hz} Hz, ${pause}`);
      assert.ok(steer?.kind === 'axis' && steer.mid === 0);
    }
  }
});

test('a loose stick that comes to rest beside its old place is believed after a while', () => {
  const bench = new Bench(remote()).begin();
  bench.run(0.7);
  bench.pad.axes[1] = 0.9;
  bench.run(0.4);
  bench.pad.axes[1] = 0.11;
  bench.run(1.4);
  assert.ok(bench.setup.throttle?.kind === 'axis' && bench.setup.throttle.mid === 0.11);
});

test('a row asked again while its own switch is on: turning it off is no answer', () => {
  for (const switched of ['button', 'axis'] as const) {
    const bench = remoteLeans();
    bench.skipTo('charge');
    const put = (on: boolean): void => { if (switched === 'button') bench.pad.set(3, on); else bench.pad.axes[4] = on ? 1 : -1; };
    bench.run(0.7);
    put(true);
    bench.run(2.5);
    put(false);
    bench.run(1);
    bench.skipTo('try');
    const before = bench.setup.actions.charge;
    assert.equal(before?.latches, true);
    put(true);
    bench.run(1);
    bench.setup.askAgain('charge');
    bench.run(0.8);
    put(false);
    bench.run(1.5);
    assert.equal(bench.setup.step, 'charge', 'still waiting for another control');
    assert.deepEqual(bench.setup.actions.charge, before);
    bench.press(6);
    assert.deepEqual(bench.setup.actions.charge, { kind: 'button', index: 6, rest: 0, latches: false });
  }
});

test('nothing holds a question for ever without saying why', () => {
  // Trembles where it was pushed to.
  const shaky = new Bench(remote()).begin();
  shaky.run(0.7);
  shaky.run(8, (i) => { shaky.pad.axes[1] = 0.8 + (i % 2 ? 0.03 : -0.03); });
  assert.ok(shaky.said.has('unsteady'));
  assert.notEqual(shaky.setup.say, 'now-let-go');
  // Is not reported any more once it was pushed.
  for (const pad of [remote(), adapter()]) {
    const gone = new Bench(pad).begin();
    const axis = pad.axes.length === 10 ? 9 : 1;
    gone.run(0.7);
    gone.pad.axes[axis] = axis === 9 ? -1 : 0.9;
    gone.run(0.3);
    assert.equal(gone.setup.say, 'now-let-go');
    gone.pad.axes[axis] = Number.NaN;
    gone.run(1);
    assert.equal(gone.setup.step, 'forward', 'nothing read is not "let go"');
    gone.run(9);
    assert.equal(gone.setup.say, 'unsteady');
    gone.axis(3, 1);
    assert.equal(gone.setup.step, 'right', 'another one still answers');
  }
});

test('one that was moved all through "let go of everything" answers again once it was let go', () => {
  for (const hz of RATES) {
    const axis = new Bench(remote(), hz).begin();
    axis.run(4, (i) => { axis.pad.axes[1] = Math.sin(i / hz * 9) * 0.9; });
    axis.pad.axes[1] = 0.01;
    axis.run(0.6);
    assert.equal(axis.setup.say, 'do-it');
    axis.axis(1, 0.9);
    assert.equal(axis.setup.step, 'right');

    const button = remoteLeans(hz);
    button.run(4, (i) => button.pad.set(5, Math.floor(i / hz * 5) % 2 === 0));
    button.pad.set(5, false);
    button.run(0.6);
    button.press(5);
    assert.deepEqual(button.setup.actions.hop, { kind: 'button', index: 5, rest: 0, latches: false });
  }
});

test('a button that flickers by itself is left out, and told', () => {
  for (const hz of RATES) {
    const bench = remoteLeans(hz);
    const run = (seconds: number): void => bench.run(seconds, (i) => bench.pad.set(5, Math.floor(i / 3) % 2 === 0));
    run(6.5);
    assert.equal(bench.setup.say, 'do-it');
    assert.equal(bench.setup.unsteady, true);
    bench.pad.set(0, true);
    run(0.5);
    bench.pad.set(0, false);
    run(0.3);
    assert.deepEqual(bench.setup.actions.hop, { kind: 'button', index: 0, rest: 0, latches: false });
  }
});

test('of two controllers the one that is moved is found, not the one whose axes were read late', () => {
  for (const hz of RATES) {
    const setup = new PadSetup(), untouched = wheel([0, 0, 0]), mine = new FakePad('Mine', '', [0, 0], 4, 1);
    const run = (seconds: number): void => { for (let i = 0; i < seconds * hz; i += 1) setup.feed([untouched, mine], 1 / hz); };
    run(0.2);
    untouched.axes[1] = untouched.axes[2] = -1;
    run(1);
    assert.equal(setup.step, 'find');
    mine.axes[1] = 1;
    run(0.2);
    assert.equal(setup.step, 'forward');
    assert.equal(setup.slot, 1);
  }
});

test('the wrong controller is no dead end, and starting over needs one', () => {
  const setup = new PadSetup(), a = wheel(), b = new FakePad('Mine', '', [0, 0], 4, 1);
  const run = (seconds: number): void => { for (let i = 0; i < seconds * 60; i += 1) setup.feed([a, b], 1 / 60); };
  run(0.5);
  setup.startOver();
  run(0.1);
  assert.deepEqual([setup.step, setup.say], ['find', 'find']);
  a.set(0, true);
  run(0.1);
  assert.equal(setup.slot, 0);
  setup.findAgain();
  run(1);
  assert.deepEqual([setup.step, setup.say, setup.slot], ['find', 'find', null]);
  b.set(0, true);
  run(0.1);
  assert.deepEqual([setup.step, setup.slot], ['forward', 1]);
});

test('a stick or switch that stays, used for a lean, may be put back during the next question', () => {
  for (const to of [-1, 0]) {
    const bench = new Bench(remote()).begin();
    bench.leave(2, 1);
    bench.setup.useIt();
    assert.equal(bench.setup.step, 'right');
    bench.run(0.7);
    bench.said.clear();
    bench.pad.axes[2] = to;
    bench.run(2);
    assert.ok(!bench.said.has('taken'), `back to ${to}`);
    assert.equal(bench.setup.say, 'do-it');
    bench.leave(2, to === 0 ? 1 : 0.5);
    assert.equal(bench.setup.say, 'taken', 'but it is not free for another job');
  }
  const bench = new Bench(wheel()).begin();
  bench.flip(3, true);
  bench.setup.useIt();
  assert.equal(bench.setup.step, 'brake');
  bench.said.clear();
  bench.flip(3, false);
  assert.ok(!bench.said.has('taken') && bench.setup.step === 'brake');
});

test('a trigger that is an axis and a button at once has one job', () => {
  const pull = (bench: Bench): void => {
    bench.run(0.7);
    bench.pad.axes[2] = 1; bench.pad.set(6, true);
    bench.run(0.5);
    bench.pad.axes[2] = -1; bench.pad.set(6, false);
    bench.run(0.5);
  };
  const bench = new Bench(remote()).begin();
  pull(bench);
  assert.equal(bench.setup.step, 'brake');
  bench.skipTo('right');
  bench.axis(0, 1);
  pull(bench);
  assert.deepEqual([bench.setup.step, bench.setup.say, bench.setup.takenBy], ['hop', 'taken', 'throttle']);
  bench.setup.another();
  bench.press(5);
  assert.equal(bench.setup.actions.hop?.index, 5);

  // And the other way round: HOP has it, and FORWARD is asked again.
  const other = remoteLeans();
  pull(other);
  assert.equal(other.setup.actions.hop?.kind, 'button');
  other.skipTo('try');
  other.setup.askAgain('forward');
  pull(other);
  assert.deepEqual([other.setup.say, other.setup.takenBy], ['taken', 'hop']);
  other.setup.useIt();
  assert.equal(other.setup.actions.hop, undefined);
});

test('a press the browser calls a repeat never skips, however late the first one comes', () => {
  const bench = remoteLeans();
  bench.run(1);
  assert.equal(bench.setup.skip(), true);
  bench.run(1.5);
  assert.equal(bench.setup.skip(true), false);
  assert.equal(bench.setup.skipPressed(true), false);
  assert.equal(bench.setup.step, 'charge');
  bench.run(0.8);
  assert.equal(bench.setup.skip(), true);
});

// ---- single rules ----

test('eight directions out of one axis, and none at rest', () => {
  for (let i = 0; i < 8; i += 1) assert.equal(hatDirection(-1 + (i * 2) / 7), i);
  assert.equal(hatDirection(9 / 7), null);
  assert.equal(hatDirection(null), null);
});

test('an axis the controller no longer reports is nothing, never half throttle', () => {
  const pad = wheel();
  const pedal: Control = { kind: 'axis', index: 7, rest: -1, end: 1, latches: false };
  assert.equal(controlLevel(pad, pedal), 0);
});

test('two controls on one axis, and two directions of one d-pad', () => {
  const side = (rest: number, end: number): Control => ({ kind: 'axis', index: 2, rest, end, latches: false });
  const hat = (at: number): Control => ({ kind: 'hat', index: 2, at, latches: false });
  assert.equal(sameControl(side(0, 1), side(0, -1)), false);
  assert.equal(sameControl(side(-1, 1), side(1, -1)), true);
  assert.equal(sameControl(hat(0), hat(4)), false);
  assert.equal(sameControl(hat(2), hat(2)), true);
  assert.equal(sameControl(hat(2), side(0, 1)), true);
});

test('an axis is taken for a lean, and a button that moves with it is not', () => {
  const lean = asLean({ kind: 'axis', index: 1, rest: 0.01, end: -0.9, stays: false });
  assert.ok(lean.kind === 'axis' && lean.sign === -1 && lean.lo === -0.9);
  const bench = new Bench(wheel()).begin();
  bench.run(0.7);
  bench.pad.set(1, true);
  bench.run(0.2);
  bench.pad.axes[1] = 1;
  bench.run(0.4);
  bench.pad.axes[1] = -1;
  bench.pad.set(1, false);
  bench.run(0.5);
  assert.ok(bench.setup.throttle?.kind === 'pair' && bench.setup.throttle.plus.kind === 'axis');
});

test('400 set-ups with random answers: everything Keep gives can be saved and read back', () => {
  let seed = 7;
  const random = (): number => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
  const under = (most: number): number => Math.floor(random() * most);
  const rests = [0, 0, 0.01, -1, 1, -0.7, 0.7, 9 / 7];
  const rows = ['forward', 'brake', 'right', 'left', ...TAUGHT_ACTIONS] as const;
  let kept = 0;
  for (let n = 0; n < 400; n += 1) {
    const axes = Array.from({ length: 2 + under(8) }, () => rests[under(rests.length)]);
    const bench = new Bench(new FakePad(`random ${n}`, '', axes, 4 + under(12))).begin();
    const { setup, pad } = bench;
    let again = 3;
    for (let k = 0; k < 80; k += 1) {
      if (setup.step === 'try') {
        if (again === 0) break;
        again -= 1;
        setup.askAgain(rows[under(rows.length)]);
      }
      const dice = random();
      if (setup.say === 'stays' || setup.say === 'taken') {
        if (dice < 0.6 && setup.canUseIt) setup.useIt();
        else setup.another();
        continue;
      }
      bench.run(0.8);
      if (dice < 0.15) { setup.skip(); continue; }
      if (dice < 0.6) {
        const i = under(axes.length), was = pad.axes[i], hat = Math.abs(was) > 1.05;
        pad.axes[i] = hat ? -1 + under(8) * (2 / 7)
          : Math.max(-1, Math.min(1, was + (random() < 0.5 ? -1 : 1) * (0.5 + random() * 1.5)));
        bench.run(0.6);
        if (hat || random() < 0.7) pad.axes[i] = was;
      } else {
        const i = under(pad.buttons.length), was = pad.buttons[i].pressed;
        pad.set(i, !was);
        bench.run(0.5);
        if (random() < 0.7) pad.set(i, was);
      }
      bench.run(1.5);
    }
    if (setup.step !== 'try') continue;
    for (let k = 0; k < 10; k += 1) {
      const i = under(axes.length);
      if (Math.abs(pad.axes[i]) <= 1) pad.axes[i] = random() * 2 - 1;
      bench.run(0.05);
    }
    const lesson = setup.keep();
    if (lesson === null) continue;
    kept += 1;
    assert.deepEqual(coerceLesson(JSON.parse(JSON.stringify(lesson))), lesson, `set-up ${n}`);
  }
  assert.ok(kept > 200, `only ${kept} of 400 reached Keep`);
});
