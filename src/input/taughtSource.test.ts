/*! EUC Thrills — (c) 2026 VibezZzCoder — MIT — https://github.com/VibezZzCoder/EUC-thrills */
import { strict as assert } from 'node:assert';
import { registerHooks } from 'node:module';
import { test } from 'node:test';
import { INPUT } from '../data/tuning.ts';
import { ActionState, type ActionSnapshot } from './actions.ts';
import { GamepadInput, type MenuAction } from './gamepad.ts';
import { InputRouter, padDeviceId } from './inputRouter.ts';
import { TaughtPadSource } from './taughtSource.ts';
import { SENT_AS, padKind, type Lean, type PadLesson, type RawPad } from './taughtPad.ts';

/** Taught controllers, in front of the pad layer exactly as it was. */

interface FakePad extends RawPad { index: number; axes: number[]; buttons: { pressed: boolean; value: number }[] }

function fake(id: string, mapping: string, axes: readonly number[], buttons: number, index = 0): FakePad {
  return {
    id, mapping, index, connected: true, axes: [...axes],
    buttons: Array.from({ length: buttons }, () => ({ pressed: false, value: 0 })),
  };
}
const remote = (index = 0): FakePad => fake('RC Remote', '', [0, 0.01, -1, 0, -1, 0, 0, 0], 24, index);
const standard = (index = 0): FakePad => fake('Pad', 'standard', [0, 0, 0, 0], 17, index);
const set = (pad: FakePad, button: number, on: boolean): void => { pad.buttons[button] = { pressed: on, value: on ? 1 : 0 }; };

const lesson: PadLesson = {
  kind: padKind(remote()),
  name: 'RC Remote',
  throttle: { kind: 'axis', index: 1, sign: 1, lo: -0.7, mid: 0.01, hi: 0.9, stays: false },
  steer: { kind: 'axis', index: 0, sign: 1, lo: -1, mid: 0, hi: 1, stays: false },
  actions: {
    hop: { kind: 'button', index: 3, rest: 0, latches: true },
    charge: { kind: 'axis', index: 4, rest: -1, end: 1, latches: true },
    pause: { kind: 'button', index: 6, rest: 0, latches: false },
  },
};
const staying: Lean = { kind: 'axis', index: 2, sign: 1, lo: -0.8, mid: 0, hi: 0.8, stays: true };
const stayingLesson: PadLesson = { ...lesson, throttle: staying };

const target = { addEventListener() {}, removeEventListener() {} } as unknown as Window;

class Rig {
  pads: (FakePad | null)[];
  time = 100;                                 // the browser's clock does not begin at 0 either
  readonly hz: number;
  readonly state = new ActionState();
  readonly menu: MenuAction[] = [];
  readonly source: TaughtPadSource;
  readonly input: GamepadInput;

  constructor(pads: (FakePad | null)[], lessons: readonly PadLesson[], hz = 60) {
    this.pads = pads;
    this.hz = hz;
    this.source = new TaughtPadSource({ getGamepads: () => this.pads }, { now: () => this.time, numbers: INPUT.taughtPad });
    this.source.setLessons(lessons);
    this.input = new GamepadInput(this.state, { now: () => this.time, onMenuAction: (action) => this.menu.push(action) },
      target, this.source);
  }

  poll(): void { this.time += 1 / this.hz; this.input.poll(this.time); }
  run(seconds: number, each?: () => void): void {
    for (let i = 0; i < Math.ceil(seconds * this.hz); i += 1) { this.poll(); each?.(); }
  }
  get now(): ActionSnapshot { return this.state.sample(this.time); }
  hops(readings: number, before?: (reading: number) => void): number {
    let hops = 0;
    for (let i = 0; i < readings; i += 1) {
      before?.(i);
      this.poll();
      if (!this.now.hop) continue;
      hops += 1;
      this.state.consume('hop', this.time);
    }
    return hops;
  }
}

// ---- section 24, step 2 ----

test('no lesson: the very same array, and the remote is ignored as today', () => {
  const rig = new Rig([remote()], []);
  assert.equal(rig.source.getGamepads(), rig.pads);
  rig.poll();
  assert.equal(rig.input.connected, false);
  assert.equal(rig.input.unusablePadSeen, true);
  assert.equal(rig.source.strangers, 1);
  assert.equal(rig.source.isStranger(0), true);
  assert.equal(rig.source.isTaught(0), false);
});

test('a stick held forward while it is plugged in sends nothing until its middle was seen', () => {
  const pad = remote();
  pad.axes[1] = 0.9;
  const rig = new Rig([pad], [lesson]);
  rig.run(5, () => assert.equal(rig.now.throttle, 0));
  pad.axes[1] = 0.01;
  rig.poll();
  pad.axes[1] = 0.9;
  rig.poll();
  assert.equal(rig.now.throttle, 1);
  pad.axes[1] = -0.7;
  rig.poll();
  assert.ok(Math.abs(rig.now.throttle + 1) < 0.02, 'each side is scaled by itself');
});

test('HOP on a switch: one hop each flip, either way, and never a hold', () => {
  const pad = remote();
  const rig = new Rig([pad], [lesson]);
  rig.run(0.6);
  assert.equal(rig.hops(10, (i) => { if (i === 0) set(pad, 3, true); }), 1);
  assert.equal(rig.now.hopHeld, false);
  assert.equal(rig.hops(10, (i) => { if (i === 0) set(pad, 3, false); }), 1);
  assert.equal(rig.now.hopHeld, false);
  assert.equal(rig.hops(10, (i) => { if (i < 2) set(pad, 3, i === 0); }), 2, 'on in one reading, off in the very next');
});

test('CHARGE on a switch: a crouch for as long as it is on, and anew after a menu', () => {
  const pad = remote();
  const rig = new Rig([pad], [lesson]);
  rig.run(0.6);
  pad.axes[4] = 1;
  rig.poll();
  rig.run(5, () => assert.equal(rig.now.crouch, true));
  rig.source.rearm();
  rig.run(1, () => assert.equal(rig.now.crouch, false));
  pad.axes[4] = -1;
  rig.poll();
  assert.equal(rig.now.crouch, false);
  pad.axes[4] = 1;
  rig.poll();
  assert.equal(rig.now.crouch, true);
});

test('a stick that stays counts once it crossed its middle, and again after a menu', () => {
  const pad = remote();
  pad.axes[2] = -0.8;
  const rig = new Rig([pad], [stayingLesson]);
  rig.run(1, () => assert.equal(rig.now.throttle, 0));
  pad.axes[2] = -0.3;
  rig.poll();
  assert.equal(rig.now.throttle, 0);
  pad.axes[2] = 0.4;
  rig.poll();
  assert.ok(rig.now.throttle > 0.2, 'it crossed between two readings');
  rig.source.rearm();
  rig.run(1, () => assert.equal(rig.now.throttle, 0));
});

test('unplugged at full lean, and plugged in again still pushed', () => {
  const pad = remote();
  const rig = new Rig([pad], [lesson]);
  rig.run(0.6);
  pad.axes[1] = 0.9;
  rig.poll();
  assert.equal(rig.now.throttle, 1);
  rig.pads = [null];
  rig.poll();
  assert.equal(rig.now.throttle, 0);
  rig.pads = [pad];
  rig.run(2, () => assert.equal(rig.now.throttle, 0));
  pad.axes[1] = 0;
  rig.poll();
  pad.axes[1] = 0.9;
  rig.poll();
  assert.equal(rig.now.throttle, 1);
});

test('a standard pad beside a taught remote is the same object, comes first and drives', () => {
  const taught = remote(0), other = standard(1);
  const rig = new Rig([taught, other], [lesson]);
  assert.equal(rig.source.getGamepads()[0], other);
  assert.equal(rig.source.firstIsTaught, false);
  rig.run(0.6);
  other.axes[1] = -1;
  rig.poll();
  assert.equal(rig.now.throttle, 1);
  other.axes[1] = 0;
  taught.axes[1] = 0.9;
  rig.poll();
  assert.equal(rig.now.throttle, 0);
  rig.pads = [taught, null];
  rig.poll();
  assert.equal(rig.source.firstIsTaught, true);
});

test('two remotes of one kind in two seats: neither writes the other', () => {
  const pads = [remote(0), remote(1)];
  const first = new ActionState();
  const router = new InputRouter(first, {});
  router.addSeat();
  const second = router.stateFor(1);
  router.openClaims();
  router.claimPress(padDeviceId(0));
  router.claimPress(padDeviceId(1));
  let time = 0;
  const source = new TaughtPadSource({ getGamepads: () => pads }, { now: () => time });
  source.setLessons([lesson]);
  const input = new GamepadInput(first, { now: () => time, routing: router }, target, source);
  const run = (readings: number): void => { for (let i = 0; i < readings; i += 1) { time += 1 / 60; input.poll(time); } };
  run(40);
  pads[0].axes[1] = 0.9;
  pads[1].axes[0] = 1;
  run(1);
  const a = first.sample(time), b = second.sample(time);
  assert.deepEqual([a.throttle, a.steer, b.throttle, b.steer], [1, 0, 0, 1]);
});

test('a pad that says it is standard and is not: its lesson wins', () => {
  const pad = fake('Liar', 'standard', [0, 0, 0, 0], 17);
  const rig = new Rig([pad], [{
    ...lesson, kind: padKind(pad), actions: {},
    throttle: { kind: 'axis', index: 1, sign: -1, lo: -1, mid: 0, hi: 1, stays: false },
    steer: { kind: 'axis', index: 3, sign: 1, lo: -1, mid: 0, hi: 1, stays: false },
  }]);
  rig.run(0.6);
  pad.axes[3] = 1;
  rig.poll();
  assert.equal(rig.now.steer, 1);
  pad.axes[3] = 0;
  pad.axes[1] = -1;
  rig.poll();
  assert.equal(rig.now.throttle, 1);
});

// ---- settling is time, not a count ----

const RATES = [30, 60, 120, 144, 240];

test('a stick that stays, called 0 for 150 ms and then -0.8, sends nothing at any frame rate', () => {
  for (const hz of RATES) {
    const pad = remote();
    pad.axes[2] = 0;
    const rig = new Rig([pad], [stayingLesson], hz);
    const from = rig.time;
    rig.run(3, () => {
      assert.equal(rig.now.throttle, 0, `${hz} Hz, ${rig.time - from} s`);
      if (rig.time - from >= 0.15) pad.axes[2] = -0.8;
    });
  }
});

test('a new controller settles for a third of a second at any frame rate, and not much longer', () => {
  for (const hz of RATES) {
    const pad = remote();
    const rig = new Rig([pad], [lesson], hz);
    // In its middle from the first: what is seen here is the settling alone.
    let first = Number.NaN;
    const from = rig.time;
    pad.axes[1] = 0.01 + 0.89 * 0.2;          // inside `restLevel`, so it counts as the middle the moment it may
    const raw = (): number => rig.source.getGamepads()[0]!.axes[1];
    while (Number.isNaN(first) && rig.time - from < 2) { rig.time += 1 / hz; if (raw() !== 0) first = rig.time - from; }
    assert.ok(first >= 1 / 3 && first < 0.45, `${hz} Hz: ${first} s`);
  }
});

test('a tab hidden while a controller settles was not watching it', () => {
  for (const hz of RATES) {
    const pad = remote();
    pad.axes[2] = 0;
    const rig = new Rig([pad], [stayingLesson], hz);
    rig.run(0.1);
    rig.time += 600;
    rig.run(0.15, () => assert.equal(rig.now.throttle, 0));
    pad.axes[2] = -0.8;
    rig.run(1, () => assert.equal(rig.now.throttle, 0, `${hz} Hz`));
  }
});

test('back from a hidden tab: a moved switch fires nothing, a stick that springs back works at once', () => {
  const pad = remote();
  const rig = new Rig([pad], [lesson]);
  rig.run(0.6);
  rig.time += 600;
  set(pad, 3, true);
  pad.axes[4] = 1;
  pad.axes[1] = 0.9;
  rig.poll();
  assert.equal(rig.now.throttle, 1);
  assert.equal(rig.hops(60), 0);
  assert.equal(rig.now.crouch, false);
  assert.equal(rig.hops(10, (i) => { if (i === 0) set(pad, 3, false); }), 1, 'the next flip counts');
});

test('a slow frame is not a hidden tab: nothing is dropped', () => {
  const pad = remote();
  const rig = new Rig([pad], [stayingLesson]);
  rig.run(0.6);
  pad.axes[2] = 0;
  rig.poll();
  pad.axes[2] = 0.8;
  rig.poll();
  rig.time += 0.5;
  rig.poll();
  assert.equal(rig.now.throttle, 1);
});

// ---- readings that are missing or late do not act for the player ----

test('a switch that is not reported for two readings hops nobody, and its next flip counts', () => {
  const pad = remote();
  pad.axes[4] = 1;
  const rig = new Rig([pad], [{ ...lesson, actions: { hop: { kind: 'axis', index: 4, rest: -1, end: 1, latches: true } } }]);
  rig.run(1);
  assert.equal(rig.hops(20, (i) => { pad.axes[4] = i === 3 || i === 4 ? Number.NaN : 1; }), 0);
  assert.equal(rig.hops(20, (i) => { if (i === 0) pad.axes[4] = -1; }), 1);
});

test('CHARGE on a trigger is held over a missing reading or two, but not for ever', () => {
  for (const hz of RATES) {
    const pad = remote();
    const rig = new Rig([pad], [{ ...lesson, actions: { charge: { kind: 'axis', index: 4, rest: -1, end: 1, latches: false } } }], hz);
    rig.run(0.6);
    pad.axes[4] = 1;
    rig.poll();
    pad.axes[4] = Number.NaN;
    rig.run(0.05, () => assert.equal(rig.now.crouch, true));
    rig.run(0.2);
    assert.equal(rig.now.crouch, false);
    pad.axes[4] = 1;
    rig.run(0.2, () => assert.equal(rig.now.crouch, false));
    pad.axes[4] = -1;
    rig.poll();
    pad.axes[4] = 1;
    rig.poll();
    assert.equal(rig.now.crouch, true);
  }
});

test('a pedal held as the controller comes: a missing reading is not "let go"', () => {
  const pad = remote();
  pad.axes[4] = 1;
  const rig = new Rig([pad], [{ ...lesson, throttle: { kind: 'pair', plus: { kind: 'axis', index: 4, rest: -1, end: 1, latches: false }, minus: null } }]);
  rig.run(0.6);
  pad.axes[4] = Number.NaN;
  rig.poll();
  pad.axes[4] = 1;
  rig.run(1, () => assert.equal(rig.now.throttle, 0));
});

test('what stays, called 0 for however long before its first true reading, does nothing by itself', () => {
  for (const hz of RATES) {
    const pad = remote();
    pad.axes[2] = pad.axes[4] = pad.axes[5] = 0;
    const rig = new Rig([pad], [{
      ...stayingLesson,
      actions: {
        hop: { kind: 'axis', index: 4, rest: -1, end: 1, latches: true },
        charge: { kind: 'axis', index: 5, rest: 0, end: 1, latches: true },       // from the middle of a three-way switch
      },
    }], hz);
    rig.run(1);
    assert.equal(rig.hops(hz, (i) => {
      if (i === 0) { pad.axes[2] = -0.8; pad.axes[4] = pad.axes[5] = 1; }
      assert.equal(rig.now.throttle, 0);
      assert.equal(rig.now.crouch, false);
    }), 0, `${hz} Hz`);
    // From here on they work.
    assert.equal(rig.hops(10, (i) => { if (i === 0) { pad.axes[4] = -1; pad.axes[5] = 0; pad.axes[2] = 0; } }), 1);
    pad.axes[2] = 0.8;
    pad.axes[5] = 1;
    rig.poll();
    assert.equal(rig.now.throttle, 1);
    assert.equal(rig.now.crouch, true);
  }
});

// ---- BACK and the other actions nobody taught ----

test('a controller without BACK walks and chooses in menus, and sends nothing it was not taught', () => {
  const pad = remote();
  const rig = new Rig([pad], [lesson]);
  rig.input.setMenuMode(true);
  rig.run(0.6);
  // Everything on it at once, and one after the other.
  for (let button = 0; button < pad.buttons.length; button += 1) {
    set(pad, button, true);
    rig.run(0.1, () => {
      const sent = rig.source.getGamepads()[0]!.buttons;
      for (const action of ['back', 'reset', 'view', 'swing'] as const) assert.equal(sent[SENT_AS[action]].pressed, false);
    });
  }
  assert.ok(!rig.menu.includes('back'));
  assert.equal(rig.menu.filter((action) => action === 'confirm').length, 1, 'HOP says yes');
  pad.axes[1] = -0.7;
  rig.run(0.1);
  assert.equal(rig.menu.at(-1), 'down', 'so the Back button on the screen can be reached');
});

test('BACK once it is taught goes back', () => {
  const pad = remote();
  const rig = new Rig([pad], [{ ...lesson, actions: { ...lesson.actions, back: { kind: 'button', index: 9, rest: 0, latches: false } } }]);
  rig.input.setMenuMode(true);
  rig.run(0.6);
  set(pad, 9, true);
  rig.run(0.5);
  assert.deepEqual(rig.menu, ['back']);
});

// ---- the pad layer's own tests, unchanged, with the source in front ----

const TAUGHT_GAMEPAD = `
  export * from './gamepad.ts';
  import { GamepadInput as Plain } from './gamepad.ts';
  import { TaughtPadSource } from './taughtSource.ts';
  export let wrapped = 0;
  export class GamepadInput extends Plain {
    constructor(state, options, target, source) {
      super(state, options, target, new TaughtPadSource(source));
      wrapped += 1;
    }
  }`;

const hooks = registerHooks({
  resolve(specifier, context, next) {
    const url = specifier === './gamepad.ts' && context.parentURL?.endsWith('gamepad.test.ts?taught')
      ? new URL('./gamepad.ts?taught', import.meta.url).href : null;
    return url === null ? next(specifier, context) : { url, format: 'module', shortCircuit: true };
  },
  load(url, context, next) {
    return url.endsWith('/gamepad.ts?taught')
      ? { format: 'module', source: TAUGHT_GAMEPAD, shortCircuit: true } : next(url, context);
  },
});
const inFront = new URL('./gamepad.ts?taught', import.meta.url).href;
const unchanged = new URL('./gamepad.test.ts?taught', import.meta.url).href;
await import(unchanged);                      // registers every test of that file here
const { wrapped } = await import(inFront) as { wrapped: number };
hooks.deregister();
assert.equal(wrapped, 0, 'nothing is built before its test runs');

test('those tests did run with the source in front', async () => {
  const seen = await import(inFront) as { wrapped: number };
  assert.ok(seen.wrapped >= 30, `${seen.wrapped} pad layers were built behind the source`);
});
