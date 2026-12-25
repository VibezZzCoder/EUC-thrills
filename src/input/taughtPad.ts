/*! EUC Thrills — (c) 2026 VibezZzCoder — MIT — https://github.com/VibezZzCoder/EUC-thrills */
import type { GamepadReading } from './gamepad.ts';

/**
 * What a player taught us about a controller, and a raw reading turned into a
 * standard one.
 *
 * `gamepad.ts` reads only pads whose mapping the browser vouches for, and that
 * stays. A taught controller is handed to it looking like one of those, so the
 * ride, the menus and the seats need no second path.
 */

/** The browser's reading, with the name it gives the device. A real `Gamepad` satisfies it. */
export interface RawPad extends GamepadReading { readonly id: string }

/** The saved record's own form. Not tuning: a change here is a change of format. */
export const TAUGHT_RECORD = Object.freeze({ version: 1, mostLessons: 12 });

export interface TaughtNumbers {
  /** A control counts as pressed from `onAt` of its way, and as let go from `offAt`. */
  readonly onAt: number;
  readonly offAt: number;
  /** A lean this near its middle, or a control this near its rest, is "let go". */
  readonly restLevel: number;
  /** For this long a new pad only shows where things stand. Seconds, not readings: a fast screen polls faster. */
  readonly settleSeconds: number;
  /** The most one reading may add to that, so that a hidden tab does not count as watching. */
  readonly longestStepSeconds: number;
  /** Not read for longer than this: nobody was watching, so what stays where it is left must be seen anew. */
  readonly awaySeconds: number;
  /** An axis that rests past this goes one way only: a trigger or a pedal. */
  readonly endRest: number;
  /** The least way from rest to end that is worth anything. */
  readonly leastTravel: number;
  /** An axis that rests outside -1..1 by this much is a d-pad packed into one axis. */
  readonly hatNeutral: number;
  /** Two controls on one axis have one resting place when these are no further apart. */
  readonly sameRest: number;
}

/**
 * Fallbacks, as `GAMEPAD_DEFAULTS` is one. The shipped values are
 * `INPUT.taughtPad` in `src/data/tuning.ts`; a test asserts the two agree.
 */
export const TAUGHT: TaughtNumbers = Object.freeze({
  onAt: 0.6,
  offAt: 0.4,
  restLevel: 0.2,
  settleSeconds: 0.35,
  longestStepSeconds: 0.1,
  awaySeconds: 1,
  endRest: 0.75,
  leastTravel: 0.3,
  hatNeutral: 1.05,
  sameRest: 0.25,
});

/** Where the Gamepad API itself puts the line for an on/off button. */
export const HALF_PRESSED = 0.5;

/** Something that is on or off, or pulled part of the way. */
export type Control =
  | { readonly kind: 'button'; readonly index: number; readonly rest: 0 | 1; readonly latches: boolean }
  | { readonly kind: 'axis'; readonly index: number; readonly rest: number; readonly end: number; readonly latches: boolean }
  | { readonly kind: 'hat'; readonly index: number; readonly at: number; readonly latches: false };

/** A lean both ways: one axis with a middle, or two separate controls (pedals, a d-pad). `plus` is forward or right. */
export type Lean =
  | { readonly kind: 'axis'; readonly index: number; readonly sign: 1 | -1;
      readonly lo: number; readonly mid: number; readonly hi: number; readonly stays: boolean }
  | { readonly kind: 'pair'; readonly plus: Control; readonly minus: Control | null };

export const TAUGHT_ACTIONS = ['hop', 'charge', 'reset', 'view', 'pause', 'swing', 'back'] as const;
export type TaughtAction = (typeof TAUGHT_ACTIONS)[number];

/** The standard button each action is sent as. `gamepad.ts` already knows what those mean, in the ride and in menus. */
export const SENT_AS: Readonly<Record<TaughtAction, number>> = Object.freeze({
  hop: 0, back: 1, reset: 2, view: 3, charge: 4, swing: 5, pause: 9,
});
const LEFT_TRIGGER = 6, RIGHT_TRIGGER = 7, DPAD_UP = 12, DPAD_DOWN = 13, DPAD_LEFT = 14, DPAD_RIGHT = 15;

export interface PadLesson {
  /** `padKind()` of the controller it was taught on. */
  readonly kind: string;
  /** What to call it on the glass. */
  readonly name: string;
  readonly throttle: Lean;
  readonly steer: Lean;
  readonly actions: Readonly<Partial<Record<TaughtAction, Control>>>;
}

/** Name, mapping and size. The same device reported another way (another mapping, fewer axes) needs a lesson of its own. */
export function padKind(pad: RawPad): string {
  return `${(pad.id ?? '').slice(0, 160)}|${pad.mapping}|${pad.axes.length}|${pad.buttons.length}`;
}

// ---- reading one control ----

function clamp(value: number, min: number, max: number): number {
  return value < min ? min : value > max ? max : value;
}

/** The axis, or null when the pad does not report it. Null must never be read as 0: 0 may be half throttle. */
export function rawAxis(pad: GamepadReading, index: number): number | null {
  const value: number | undefined = pad.axes[index];
  return value !== undefined && Number.isFinite(value) ? value : null;
}

export function rawButton(pad: GamepadReading, index: number): number {
  const button: { pressed: boolean; value: number } | undefined = pad.buttons[index];
  if (button === undefined) return 0;
  return Number.isFinite(button.value) && button.value > 0 ? Math.min(1, button.value) : button.pressed ? 1 : 0;
}

/** Eight directions in one axis: -1 is up, then clockwise in steps of 2/7. Null while nothing is pressed. */
export function hatDirection(value: number | null, numbers: TaughtNumbers = TAUGHT): number | null {
  if (value === null || Math.abs(value) > numbers.hatNeutral) return null;
  return clamp(Math.round((value + 1) * 3.5), 0, 7);
}

/** 0 at rest, 1 fully pressed, pulled or flipped. */
export function controlLevel(pad: GamepadReading, control: Control, numbers: TaughtNumbers = TAUGHT): number {
  if (control.kind === 'button') {
    if (pad.buttons[control.index] === undefined) return 0;
    const level = rawButton(pad, control.index);
    return control.rest === 1 ? 1 - level : level;
  }
  const value = rawAxis(pad, control.index);
  if (control.kind === 'axis') {
    return value === null ? 0 : clamp((value - control.rest) / (control.end - control.rest), 0, 1);
  }
  const at = hatDirection(value, numbers);
  if (at === null) return 0;
  const apart = Math.abs(at - control.at);
  return Math.min(apart, 8 - apart) <= 1 ? 1 : 0;      // a diagonal counts for both its neighbours
}

/** -1..1 for a two-way axis. No dead zone here: `gamepad.ts` has the one the player can set. */
export function leanLevel(pad: GamepadReading, lean: Lean & { kind: 'axis' }): number | null {
  const value = rawAxis(pad, lean.index);
  if (value === null) return null;
  const from = value - lean.mid;
  return lean.sign * clamp(from > 0 ? from / (lean.hi - lean.mid) : from / (lean.mid - lean.lo), -1, 1);
}

// ---- turning a reading into a standard one ----

/** `gap`: seconds it was not reported. `placed`: where a switch on an axis stands has been seen. */
interface ControlState { on: boolean; free: boolean; owed: number; down: boolean; gap: number; placed: boolean }
interface MutableButton { pressed: boolean; value: number }

/** One plugged-in, taught controller. Holds what must be remembered between readings, and one reading it reuses. */
export class TaughtPad {
  private readonly lesson: PadLesson;
  private readonly numbers: TaughtNumbers;
  private readonly states = new Map<Control, ControlState>();
  private readonly buttons: MutableButton[] = [];
  private readonly axes = [0, 0, 0, 0];
  private readonly out: { index: number; connected: boolean; mapping: string; axes: number[]; buttons: MutableButton[] };
  /** Seconds this controller has been watched. See `settleSeconds`. */
  private watched = 0;
  /** Throttle, steer: whether the lean was seen in its middle, and where it stood last. */
  private readonly centred = [false, false];
  private readonly last = [Number.NaN, Number.NaN];
  /** Axes that were ever anything but exactly 0, which is also what a browser says of one it has not read yet. */
  private readonly reported = new Set<number>();
  private dt = 0;

  constructor(lesson: PadLesson, numbers: TaughtNumbers = TAUGHT) {
    this.lesson = lesson;
    this.numbers = numbers;
    for (let i = 0; i < 17; i += 1) this.buttons.push({ pressed: false, value: 0 });
    this.out = { index: 0, connected: true, mapping: 'standard', axes: this.axes, buttons: this.buttons };
  }

  /** Call when a menu opens or closes. What stays where it is left must be seen at rest again before it counts. */
  rearm(): void {
    const leans = [this.lesson.throttle, this.lesson.steer];
    for (let i = 0; i < 2; i += 1) {
      const lean = leans[i];
      if (lean.kind !== 'axis' || !lean.stays) continue;
      this.centred[i] = false;
      this.last[i] = Number.NaN;
    }
    for (const [control, state] of this.states) if (control.latches) state.free = false;
  }

  /**
   * `dt`: seconds of real time since this controller was last read, 0 the first
   * time. The same object comes back each call: use it within the frame.
   */
  read(raw: GamepadReading, dt: number): GamepadReading {
    if (dt > this.numbers.awaySeconds) {
      this.watched = 0;
      this.rearm();
    } else if (dt > 0) this.watched += Math.min(dt, this.numbers.longestStepSeconds);
    this.dt = Math.max(0, dt);
    this.out.index = raw.index;
    this.out.connected = raw.connected;
    this.axes.fill(0);
    for (const button of this.buttons) { button.pressed = false; button.value = 0; }

    const { throttle, steer, actions } = this.lesson;
    if (throttle.kind === 'axis') this.axes[1] = 0 - this.lean(raw, throttle, 0);    // the API's forward is minus
    else {
      this.half(raw, throttle.plus, RIGHT_TRIGGER, DPAD_UP);
      if (throttle.minus !== null) this.half(raw, throttle.minus, LEFT_TRIGGER, DPAD_DOWN);
    }
    if (steer.kind === 'axis') this.axes[0] = this.lean(raw, steer, 1);
    else {
      this.axes[0] = this.half(raw, steer.plus, null, DPAD_RIGHT)
        - (steer.minus === null ? 0 : this.half(raw, steer.minus, null, DPAD_LEFT));
    }
    for (const action of TAUGHT_ACTIONS) {
      const control = actions[action];
      if (control !== undefined && this.pressed(raw, control, action === 'charge')) this.send(SENT_AS[action], 1);
    }
    return this.out;
  }

  private send(index: number, value: number): void {
    this.buttons[index].value = value;
    this.buttons[index].pressed = value >= HALF_PRESSED;
  }

  /** Nothing until the lean was seen in the middle, or crossed it, since the pad came or since `rearm`. */
  private lean(raw: GamepadReading, lean: Lean & { kind: 'axis' }, which: 0 | 1): number {
    const level = leanLevel(raw, lean);
    if (level === null || (lean.stays && this.unread(raw, lean.index))) return 0;
    if (!this.centred[which] && this.settled) {
      this.centred[which] = Math.abs(level) <= this.numbers.restLevel || level * this.last[which] < 0;
      this.last[which] = level;
    }
    return this.centred[which] ? level : 0;
  }

  /** One half of a pair. An axis goes out as an amount, a button or a d-pad as the d-pad, which also walks menus. */
  private half(raw: GamepadReading, control: Control, trigger: number | null, dpad: number): number {
    const state = this.stateOf(control);
    if (control.kind !== 'button' && rawAxis(raw, control.index) === null) return 0;    // not reported is not "let go"
    if (control.latches && control.kind === 'axis' && this.unread(raw, control.index)) return 0;
    const level = controlLevel(raw, control, this.numbers);
    this.free(state, level);
    if (!state.free) return 0;
    if (control.kind !== 'axis') {
      if (level >= HALF_PRESSED) this.send(dpad, 1);
      return 0;
    }
    if (trigger !== null) this.send(trigger, level);
    return trigger === null ? level : 0;
  }

  /** `level`: the action follows the control. Else a switch gives one press for each flip, whichever way. */
  private pressed(raw: GamepadReading, control: Control, level: boolean): boolean {
    const state = this.stateOf(control);
    const flips = control.latches && !level;
    if (control.kind !== 'button' && rawAxis(raw, control.index) === null) {
      if (flips) return this.owe(state);
      // A reading or two that never came is no letting go. Longer, and it must be seen let go first.
      state.gap += this.dt;
      if (state.gap > this.numbers.longestStepSeconds) state.on = state.free = false;
      return state.free && state.on;
    }
    state.gap = 0;
    if (control.latches && control.kind === 'axis') {
      if (this.unread(raw, control.index)) return false;
      if (!state.placed) state.on = controlLevel(raw, control, this.numbers) >= this.numbers.onAt;    // where it stands, not a flip
      state.placed = true;
    }
    const now = controlLevel(raw, control, this.numbers);
    const was = state.on;
    state.on = was ? now > this.numbers.offAt : now >= this.numbers.onAt;
    if (!flips) {
      this.free(state, now);
      return state.free && state.on;
    }
    if (state.on !== was && this.settled) state.owed = Math.min(2, state.owed + 1);
    return this.owe(state);
  }

  private owe(state: ControlState): boolean {
    state.down = state.owed > 0 && !state.down;       // one reading down, one up, so that each flip is an edge
    if (state.down) state.owed -= 1;
    return state.down;
  }

  /** What stays where it is left cannot be trusted at 0 until it was seen anywhere else. */
  private unread(raw: GamepadReading, index: number): boolean {
    if ((rawAxis(raw, index) ?? 0) !== 0) this.reported.add(index);
    return !this.reported.has(index);
  }

  private get settled(): boolean { return this.watched >= this.numbers.settleSeconds; }

  private free(state: ControlState, level: number): void {
    if (level <= this.numbers.restLevel && this.settled) state.free = true;
  }

  private stateOf(control: Control): ControlState {
    let state = this.states.get(control);
    if (state === undefined) {
      state = { on: false, free: false, owed: 0, down: false, gap: 0, placed: false };
      this.states.set(control, state);
    }
    return state;
  }
}

// ---- one control, one job ----

/** Whether two controls are the same piece of hardware. Two ends of one axis with one resting place are two controls. */
export function sameControl(a: Control, b: Control, numbers: TaughtNumbers = TAUGHT): boolean {
  if (a.index !== b.index) return false;
  if (a.kind === 'button' || b.kind === 'button') return a.kind === b.kind;
  if (a.kind === 'hat' || b.kind === 'hat') return a.kind !== 'hat' || b.kind !== 'hat' || a.at === b.at;
  const apart = Math.abs(a.rest - b.rest) <= numbers.sameRest && Math.sign(a.end - a.rest) !== Math.sign(b.end - b.rest);
  return !apart;
}

export type TaughtJob = 'throttle' | 'steer' | TaughtAction;

/** Who has this control already, apart from `but`. */
export function jobOf(lesson: Pick<PadLesson, 'actions'> & { throttle: Lean | null; steer: Lean | null },
  control: Control, but: TaughtJob | null = null, numbers: TaughtNumbers = TAUGHT): TaughtJob | null {
  for (const job of ['throttle', 'steer'] as const) {
    const lean = lesson[job];
    if (lean === null || job === but) continue;
    if (lean.kind === 'axis') { if (control.kind !== 'button' && control.index === lean.index) return job; }
    else if (sameControl(lean.plus, control, numbers)
      || (lean.minus !== null && sameControl(lean.minus, control, numbers))) return job;
  }
  for (const action of TAUGHT_ACTIONS) {
    const other = lesson.actions[action];
    if (action !== but && other !== undefined && sameControl(other, control, numbers)) return action;
  }
  return null;
}

/** Every control a lean takes up. An axis that goes both ways takes both its sides, also the one nobody pushed yet. */
export function leanSides(lean: Lean): Control[] {
  if (lean.kind === 'pair') return lean.minus === null ? [lean.plus] : [lean.plus, lean.minus];
  const side = (end: number): Control => ({ kind: 'axis', index: lean.index, rest: lean.mid, end, latches: false });
  return [side(lean.hi), side(lean.lo)];
}

// ---- reading a saved lesson back ----

const record = (raw: unknown): Record<string, unknown> | null =>
  (typeof raw === 'object' && raw !== null ? raw as Record<string, unknown> : null);
const whole = (raw: unknown, most: number): number | null =>
  (typeof raw === 'number' && Number.isInteger(raw) && raw >= 0 && raw <= most ? raw : null);
const place = (raw: unknown): number | null =>
  (typeof raw === 'number' && Number.isFinite(raw) ? clamp(raw, -1.5, 1.5) : null);

function coerceControl(raw: unknown, numbers: TaughtNumbers): Control | null {
  const r = record(raw);
  const index = whole(r?.index, 127);
  if (r === null || index === null) return null;
  const latches = r.latches === true;
  if (r.kind === 'button') return { kind: 'button', index, rest: r.rest === 1 ? 1 : 0, latches };
  if (r.kind === 'hat') {
    const at = whole(r.at, 7);
    return at === null || at % 2 === 1 ? null : { kind: 'hat', index, at, latches: false };    // a diagonal is two jobs
  }
  const rest = place(r.rest), end = place(r.end);
  if (r.kind !== 'axis' || rest === null || end === null || Math.abs(end - rest) < numbers.leastTravel) return null;
  if (Math.max(Math.abs(rest), Math.abs(end)) > numbers.hatNeutral) return null;       // a packed d-pad, not an axis
  return { kind: 'axis', index, rest, end, latches };
}

function coerceLean(raw: unknown, numbers: TaughtNumbers): Lean | null {
  const r = record(raw);
  if (r === null) return null;
  if (r.kind === 'pair') {
    const plus = coerceControl(r.plus, numbers), minus = r.minus === null ? null : coerceControl(r.minus, numbers);
    if (plus === null || (minus === null && r.minus !== null)) return null;
    return minus !== null && sameControl(plus, minus, numbers) ? null : { kind: 'pair', plus, minus };
  }
  const index = whole(r.index, 127), lo = place(r.lo), mid = place(r.mid), hi = place(r.hi);
  if (r.kind !== 'axis' || index === null || lo === null || mid === null || hi === null) return null;
  if (hi - mid < numbers.leastTravel / 2 || mid - lo < numbers.leastTravel / 2) return null;
  return { kind: 'axis', index, sign: r.sign === -1 ? -1 : 1, lo, mid, hi, stays: r.stays === true };
}

/** A lesson that can be trusted, or null. A lean that is broken loses the lesson; a broken action only itself. */
export function coerceLesson(raw: unknown, numbers: TaughtNumbers = TAUGHT): PadLesson | null {
  const r = record(raw);
  if (r === null || typeof r.kind !== 'string' || r.kind.length === 0 || r.kind.length > 220) return null;
  const throttle = coerceLean(r.throttle, numbers), steer = coerceLean(r.steer, numbers);
  if (throttle === null || steer === null) return null;
  if (leanSides(steer).some((side) => jobOf({ throttle, steer: null, actions: {} }, side, null, numbers) !== null)) return null;
  const saved = record(r.actions) ?? {};
  const actions: Partial<Record<TaughtAction, Control>> = {};
  for (const action of TAUGHT_ACTIONS) {
    const control = coerceControl(saved[action], numbers);
    if (control !== null && jobOf({ throttle, steer, actions }, control, null, numbers) === null) actions[action] = control;
  }
  return { kind: r.kind, name: typeof r.name === 'string' ? r.name.slice(0, 60) : '', throttle, steer, actions };
}

/** The whole saved record. Never null: a record we cannot read is no lessons, not an error. */
export function coerceLessons(raw: unknown, numbers: TaughtNumbers = TAUGHT): readonly PadLesson[] {
  const r = record(raw);
  if (r === null || r.v !== TAUGHT_RECORD.version || !Array.isArray(r.pads)) return [];
  const out: PadLesson[] = [];
  for (const row of r.pads) {
    const lesson = coerceLesson(row, numbers);
    if (lesson !== null && !out.some((other) => other.kind === lesson.kind)) out.push(lesson);
  }
  return out.slice(0, TAUGHT_RECORD.mostLessons);
}
