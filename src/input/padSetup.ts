/*! EUC Thrills — (c) 2026 VibezZzCoder — MIT — https://github.com/VibezZzCoder/EUC-thrills */
import {
  EndsSeen, Homes, MoveLearner, PAD_NUMBERS, asControl, asLean, forwardHalf, type LearnTrouble, type Moved, type PadNumbers,
} from './padLearner.ts';
import {
  HALF_PRESSED, TAUGHT_ACTIONS, TaughtPad, controlLevel, jobOf, leanSides, padKind, rawAxis, rawButton,
  type Control, type Lean, type PadLesson, type RawPad, type TaughtAction, type TaughtJob,
} from './taughtPad.ts';
import { STANDARD_BUTTON, radialDeadZoneScale, type GamepadReading } from './gamepad.ts';

/** The order of the questions, and everything the set-up screen has to know. No DOM. */

export type SetupStep = 'find' | 'forward' | 'brake' | 'right' | 'left' | TaughtAction | 'try';
/** Which words to show. The words themselves belong to `ui/`. */
export type SetupSay = 'find' | 'let-go-of-all' | 'do-it' | 'now-let-go' | LearnTrouble | 'stays' | 'taken' | 'unplugged' | 'try';

/**
 * The first time through. RESET, VIEW, SWING and BACK wait as rows in 'try'
 * (owner, 2026-12-25): a ride needs none of them, and every menu has a Back
 * button that HOP can press.
 */
const ORDER: readonly SetupStep[] = ['forward', 'brake', 'right', 'left', 'hop', 'charge', 'pause', 'try'];
const half = (lean: Lean | null): Lean | null => (lean === null ? null : { kind: 'pair', plus: forwardHalf(lean), minus: null });
const oneWay = (lean: Lean | null): boolean => lean?.kind === 'pair' && lean.minus === null;
const isAction = (step: SetupStep): step is TaughtAction => (TAUGHT_ACTIONS as readonly string[]).includes(step);

export class PadSetup {
  step: SetupStep = 'find';
  say: SetupSay = 'find';
  /** With 'taken': who has that control already. */
  takenBy: TaughtJob | null = null;
  /** Set by the player: also take a controller the browser calls standard, because its buttons are wrong. */
  anyPad = false;
  /** The slot being taught, or null while we look for it. */
  slot: number | null = null;
  throttle: Lean | null = null;
  steer: Lean | null = null;
  actions: Partial<Record<TaughtAction, Control>> = {};
  /** In 'try': the reading the game would get, for the picture. */
  tried: GamepadReading | null = null;

  private kind = '';
  private name = '';
  private readonly numbers: PadNumbers;
  private learner: MoveLearner;
  /** Since the question was asked, or SKIP was last pressed. */
  private skipQuiet = 0;
  private waiting: Moved | null = null;       // held back by 'stays' or 'taken' until the player answers
  /** One step asked again from 'try': the answers as they were, for the way back. */
  private before: Pick<PadSetup, 'throttle' | 'steer' | 'actions'> | null = null;
  private ends: EndsSeen;
  private trial: TaughtPad | null = null;
  private homes: Homes;
  /** The last answer that was taken for a switch, and how long ago. */
  private late: { action: TaughtAction; seconds: number } | null = null;
  private readonly first = new Map<number, { kind: string; seconds: number; axes: number[]; buttons: number[] }>();

  /** The game passes `{ taught: INPUT.taughtPad, learn: INPUT.padLearner }`. */
  constructor(numbers: PadNumbers = PAD_NUMBERS) {
    this.numbers = numbers;
    this.homes = new Homes(numbers);
    this.learner = new MoveLearner(true, numbers, this.homes);
    this.ends = new EndsSeen(numbers);
  }

  /** Every frame while the screen is open, with what the browser itself reports. `dt` in seconds of real time. */
  feed(pads: readonly (RawPad | null)[], dt: number): void {
    const seconds = Math.min(this.numbers.learn.longestStepSeconds, Math.max(0, dt));
    this.skipQuiet += seconds;
    if (this.step === 'find') { this.find(pads, seconds); return; }
    const pad = this.mine(pads);
    if (pad === null) {
      if (this.say !== 'unplugged') this.ask(this.step);      // what was half done starts over when it is back
      this.say = 'unplugged';
      this.late = null;
      return;
    }
    this.letGoLate(pad, seconds);
    if (this.step === 'try') {
      this.say = 'try';
      this.ends.see(pad);
      this.trial ??= new TaughtPad(this.draft()!, this.numbers.taught);
      this.tried = this.trial.read(pad, dt);
      return;
    }
    if (this.waiting !== null) return;
    this.learner.step(pad, dt);
    const moved = this.learner.moved;
    if (moved !== null) this.take(moved);
    else {
      this.say = this.learner.phase === 'let-go' ? 'now-let-go'
        : this.learner.trouble ?? (this.learner.phase === 'rest' ? 'let-go-of-all' : 'do-it');
    }
  }

  /** Forward and right cannot be left out, unless they were only asked again: then the old answer holds. */
  get canSkip(): boolean {
    return this.say !== 'unplugged'
      && (isAction(this.step) || this.step === 'brake' || this.step === 'left' || (this.before !== null && this.step !== 'try'));
  }

  /**
   * False when nothing was skipped. `repeat`: the browser says this press is a
   * held key repeating (`KeyboardEvent.repeat`). Pass it on where it is known:
   * a computer may be set to wait longer before the first repeat than
   * `skipQuietSeconds`, and then the time alone lets that one through.
   */
  skip(repeat = false): boolean {
    if (!this.skipPressed(repeat) || !this.canSkip) return false;
    this.next();
    return true;
  }

  /**
   * Whether this press of SKIP is a fresh one. `skip` asks by itself; the
   * screen asks when a first press only shows a warning. Every press starts
   * the quiet time anew, so a repeating key never gets through.
   */
  skipPressed(repeat = false): boolean {
    const fresh = !repeat && this.skipQuiet >= this.numbers.learn.skipQuietSeconds;
    this.skipQuiet = 0;
    return fresh;
  }

  /** The controller being taught, as the browser calls it, shortened. Empty while there is none, or no name. */
  get device(): string { return this.name; }

  /** Something on the controller never stands still, and no answer has come for a few seconds. */
  get unsteady(): boolean { return this.slot !== null && this.waiting === null && this.learner.unsteady; }

  /** After 'stays' or 'taken': do it all the same. A control taken from an action leaves that action without one. */
  useIt(): void {
    const moved = this.waiting;
    if (moved === null || !this.canUseIt) return;
    this.waiting = null;
    if (this.say !== 'taken') { this.store(moved); return; }
    delete this.actions[this.takenBy as TaughtAction];
    this.take(moved);                         // its other side may have a job too, or it stays where it is left
  }

  /** A control that has a lean cannot be taken away here: that lean would be left with nothing. */
  get canUseIt(): boolean {
    return this.say === 'stays' || (this.say === 'taken' && this.takenBy !== 'throttle' && this.takenBy !== 'steer');
  }

  /** After 'stays' or 'taken': ask the same question again. */
  another(): void { this.ask(this.step); }

  /** From 'try': one row again. */
  askAgain(step: Exclude<SetupStep, 'find' | 'try'>): void {
    if (this.step !== 'try') return;
    this.before = { throttle: this.throttle, steer: this.steer, actions: { ...this.actions } };
    this.ask(step);
  }

  /** Out of a row asked again: 'try', with every answer as it was. False when no row is being asked again. */
  leaveRow(): boolean {
    if (this.before === null) return false;
    ({ throttle: this.throttle, steer: this.steer, actions: this.actions } = this.before);
    this.before = null;
    this.ask('try');
    return true;
  }

  /** From 'try': the player knows better than we do whether it is a switch or a button. */
  setSwitch(action: TaughtAction, latches: boolean): void {
    const control = this.actions[action];
    if (control === undefined || control.kind === 'hat') return;
    if (this.late?.action === action) this.late = null;         // the player's word is the last one
    this.actions[action] = { ...control, latches };
    // Found out late, while another row is asked again: true of the old answers as well.
    const old = this.before?.actions[action];
    if (old !== undefined && old.kind !== 'hat') this.before!.actions[action] = { ...old, latches };
    this.trial = null;
  }

  /** The same controller from the first question. While none was found yet there is nothing to start over. */
  startOver(): void {
    if (this.step === 'find') return;
    this.throttle = this.steer = null;
    this.actions = {};
    this.before = null;
    this.late = null;
    this.ends = new EndsSeen(this.numbers);
    this.ask('forward');
  }

  /** "This is not my controller": back to the first page, to look for another one. */
  findAgain(): void {
    this.startOver();
    this.slot = null;
    this.first.clear();
    this.homes = new Homes(this.numbers);
    this.ask('find');
  }

  /** BRAKE or LEFT were only assumed, and nothing was seen of them in 'try' yet. */
  unseen(which: 'brake' | 'left'): boolean {
    const lean = which === 'brake' ? this.throttle : this.steer;
    return lean !== null && !this.ends.otherWaySeen(lean);
  }

  /** The lesson to save, or null while there is none. */
  keep(): PadLesson | null {
    const lesson = this.draft();
    return this.step === 'try' && lesson !== null ? this.ends.fitted(lesson) : null;
  }

  private draft(): PadLesson | null {
    if (this.throttle === null || this.steer === null) return null;
    return { kind: this.kind, name: this.name, throttle: this.throttle, steer: this.steer, actions: { ...this.actions } };
  }

  /** The first controller on which something is moved. */
  private find(pads: readonly (RawPad | null)[], seconds: number): void {
    this.say = 'find';
    for (const index of this.first.keys()) {
      if (!pads.some((pad) => pad?.connected && pad.index === index)) this.first.delete(index);
    }
    for (const pad of pads) {
      if (pad === null || !pad.connected || (pad.mapping === 'standard' && !this.anyPad)) continue;
      const kind = padKind(pad), axes = pad.axes.map((_v, i) => rawAxis(pad, i) ?? 0);
      let was = this.first.get(pad.index);
      if (was?.kind !== kind) {
        was = { kind, seconds: 0, axes, buttons: pad.buttons.map((_b, i) => rawButton(pad, i)) };
        this.first.set(pad.index, was);
        continue;
      }
      // A browser may first call an axis 0 and then say where it rests. Nobody has moved it.
      was.seconds += seconds;
      if (was.seconds < this.numbers.taught.settleSeconds) was.axes = axes;
      const axisMoved = was.axes.map((v, i) => Math.abs(axes[i] - v) >= this.numbers.learn.moveAtLeast);
      const buttonMoved = was.buttons.map((v, i) => Math.abs(rawButton(pad, i) - v) >= HALF_PRESSED);
      if (!axisMoved.includes(true) && !buttonMoved.includes(true)) continue;
      // A browser shows a controller once it is touched, so what moved now may have been held before and let go.
      const { restLevel, endRest, hatNeutral } = this.numbers.taught;
      const believable = (v: number): boolean => Math.abs(v) <= restLevel || v <= -endRest || v > hatNeutral;
      was.axes.forEach((v, i) => {
        const home = axisMoved[i] ? (believable(v) ? v : 0) : Math.abs(axes[i]) <= restLevel ? axes[i] : v;
        this.homes.guess('axis', i, home);
      });
      was.buttons.forEach((v, i) => this.homes.guess('button', i, !buttonMoved[i] && v >= HALF_PRESSED ? 1 : 0));
      this.slot = pad.index;
      this.kind = kind;
      this.name = (pad.id ?? '').replace(/\s*\(.*$/, '').replace(/^[0-9a-f]{1,4}-[0-9a-f]{1,4}-/i, '').trim().slice(0, 60);
      this.ask('forward');
      return;
    }
  }

  /** Our controller, also when it came back in another slot. */
  private mine(pads: readonly (RawPad | null)[]): RawPad | null {
    let other: RawPad | null = null;
    for (const pad of pads) {
      if (pad === null || !pad.connected || padKind(pad) !== this.kind) continue;
      if (pad.index === this.slot) return pad;
      other ??= pad;
    }
    if (other !== null && this.say === 'unplugged') { this.slot = other.index; return other; }
    return null;
  }

  /** Taken for a switch, and let go right after: a button that was held for long. As a switch it would act twice. */
  private letGoLate(pad: RawPad, seconds: number): void {
    if (this.late === null) return;
    const { action } = this.late, control = this.actions[action];
    this.late.seconds += seconds;
    if (this.late.seconds > this.numbers.learn.lateSeconds || control === undefined || control.kind === 'hat') { this.late = null; return; }
    if (controlLevel(pad, control, this.numbers.taught) > this.numbers.taught.restLevel) return;
    this.late = null;
    this.setSwitch(action, false);
    this.homes.confirm(control.kind, control.index, control.rest, false);
  }

  private ask(step: SetupStep): void {
    this.step = step;
    this.waiting = null;
    this.takenBy = null;
    this.skipQuiet = 0;
    this.learner = new MoveLearner(!isAction(step), this.numbers, this.homes);
    this.say = step === 'try' ? 'try' : 'let-go-of-all';
    if (step === 'try') { this.trial = null; this.tried = null; }
  }

  private next(): void {
    if (this.before !== null) { this.before = null; this.ask('try'); return; }
    let at = ORDER.indexOf(this.step) + 1;
    // The other way is only asked for when one control cannot do both.
    if (ORDER[at] === 'brake' && !oneWay(this.throttle)) at += 1;
    if (ORDER[at] === 'left' && !oneWay(this.steer)) at += 1;
    this.ask(ORDER[at]);
  }

  private take(moved: Moved): void {
    const control = asControl(moved);
    const but: TaughtJob | null = isAction(this.step) ? this.step : this.step === 'forward' ? 'throttle' : this.step === 'right' ? 'steer' : null;
    // Asked for one way of a lean, only its other way is in use already.
    const throttle = this.step === 'brake' ? half(this.throttle) : this.throttle;
    const steer = this.step === 'left' ? half(this.steer) : this.steer;
    const sides = this.step === 'forward' || this.step === 'right' ? leanSides(asLean(moved, this.numbers.taught)) : [control];
    let job: TaughtJob | null = null;
    const twins = moved.kind === 'hat' ? [] : moved.twins ?? [];
    for (const side of [...sides, ...twins]) job ??= jobOf({ throttle, steer, actions: this.actions }, side, but, this.numbers.taught);
    if (job !== null) {
      this.waiting = moved;
      this.takenBy = job;
      this.say = 'taken';
      return;
    }
    if (moved.stays && !isAction(this.step)) { this.waiting = moved; this.say = 'stays'; return; }
    this.store(moved);
  }

  private store(moved: Moved): void {
    const step = this.step;
    if (step === 'forward' || step === 'right') {
      const lean = asLean(moved, this.numbers.taught);
      if (lean.kind === 'axis') this.ends.forget(lean.index);
      if (step === 'forward') this.throttle = lean;
      else this.steer = lean;
      // Asked again, and the new one goes one way only: its other way went with the old one.
      if (this.before !== null && oneWay(lean)) { this.ask(step === 'forward' ? 'brake' : 'left'); return; }
    }
    else if (step === 'brake') this.throttle = { kind: 'pair', plus: forwardHalf(this.throttle!), minus: asControl(moved) };
    else if (step === 'left') this.steer = { kind: 'pair', plus: forwardHalf(this.steer!), minus: asControl(moved) };
    else if (isAction(step)) {
      this.actions[step] = asControl(moved);
      this.late = moved.stays ? { action: step, seconds: 0 } : null;
    }
    this.next();
  }
}

/** Where the dot goes in 'try', -1..1: out of the stick, the triggers and the d-pad alike, as `gamepad.ts` weighs them. */
export function leanOf(reading: GamepadReading, deadZone: number): { forward: number; right: number } {
  const stronger = (a: number, b: number): number => (Math.abs(a) >= Math.abs(b) ? a : b);
  const pulled = (button: number): number => reading.buttons[button].value;
  const [x, y] = reading.axes;
  const scale = radialDeadZoneScale(Math.hypot(x, y), deadZone);
  const { leftTrigger, rightTrigger, dpadUp, dpadDown, dpadLeft, dpadRight } = STANDARD_BUTTON;
  return {
    forward: stronger(stronger(-y * scale, pulled(rightTrigger) - pulled(leftTrigger)), pulled(dpadUp) - pulled(dpadDown)),
    right: stronger(x * scale, pulled(dpadRight) - pulled(dpadLeft)),
  };
}
