/*! EUC Thrills — (c) 2026 VibezZzCoder — MIT — https://github.com/VibezZzCoder/EUC-thrills */
import {
  HALF_PRESSED, TAUGHT, hatDirection, rawAxis, rawButton,
  type Control, type Lean, type PadLesson, type RawPad, type TaughtNumbers,
} from './taughtPad.ts';

/** Watch a controller until the player moved one thing, and say what it was. */

export interface LearnNumbers {
  /** An axis this quiet is standing still. */
  readonly stillWithin: number;
  /** Everything still this long: that is the resting reading. */
  readonly stillSeconds: number;
  /** What still trembles after this is left out of the step. */
  readonly giveUpSeconds: number;
  /** With something left out and no answer for this long, `unsteady` says so. */
  readonly unsteadySeconds: number;
  /** Of the axis' 2 of travel, or it was not meant. */
  readonly moveAtLeast: number;
  /** The axis moved must beat the next one by this. */
  readonly clearBy: number;
  readonly holdSeconds: number;
  /** Some triggers are a button and an axis at once: for a lean, give the axis time. */
  readonly buttonForLeanSeconds: number;
  /** Still out there this long after "let go": it stays by itself. */
  readonly staysSeconds: number;
  /** Taken for a switch, but back this soon after: it was a button, held for long. */
  readonly lateSeconds: number;
  /** After "let go", trembling or not reported for this long: ask again, and say why. */
  readonly letGoSeconds: number;
  /** Of the travel: near enough to be back, or not to have left. */
  readonly near: number;
  /** A stick that stays shows its real ends once it was seen over this much of the 2. */
  readonly staysSpan: number;
  /** The most one frame may count: a hidden tab is not "held for long". */
  readonly longestStepSeconds: number;
  /** SKIP answers only after this long without a press of it, longer than a held key waits to repeat. */
  readonly skipQuietSeconds: number;
}

/** Fallbacks. The shipped values are `INPUT.padLearner`; a test asserts the two agree. */

export const LEARN: LearnNumbers = Object.freeze({
  stillWithin: 0.04,
  stillSeconds: 0.5,
  giveUpSeconds: 3,
  unsteadySeconds: 3,
  moveAtLeast: 0.5,
  clearBy: 1.5,
  holdSeconds: 0.15,
  buttonForLeanSeconds: 0.4,
  staysSeconds: 1.2,
  lateSeconds: 0.8,
  letGoSeconds: 5,
  near: 0.25,
  staysSpan: 1,
  longestStepSeconds: 0.1,
  skipQuietSeconds: 0.7,
});

/** The numbers of both halves, as the set-up is given them. */
export interface PadNumbers { readonly taught: TaughtNumbers; readonly learn: LearnNumbers }
export const PAD_NUMBERS: PadNumbers = Object.freeze({ taught: TAUGHT, learn: LEARN });

/**
 * What was moved. `stays`: it did not come back by itself. `twins`: what moved
 * with it, since some triggers are a button and an axis at once.
 */
export type Moved =
  | { readonly kind: 'button'; readonly index: number; readonly rest: 0 | 1; readonly stays: boolean; readonly twins?: readonly Control[] }
  | { readonly kind: 'axis'; readonly index: number; readonly rest: number; readonly end: number; readonly stays: boolean;
      readonly twins?: readonly Control[] }
  | { readonly kind: 'hat'; readonly index: number; readonly at: number; readonly stays: false };

type Candidate = { kind: Moved['kind']; index: number; at: number };

/** `unsteady`: what they moved never stood still before the question, so it cannot answer. */
export type LearnTrouble = 'two-at-once' | 'again' | 'unsteady';

interface Home { at: number; sure: boolean; stays: boolean; doubted: boolean }

/**
 * Where each control stands when nobody touches it, from one question to the
 * next. Without it a button already held when its question comes up is learned
 * upside down: held is its rest, and letting go is the press.
 */
export class Homes {
  private readonly axes = new Map<number, Home>();
  private readonly buttons = new Map<number, Home>();
  private readonly numbers: PadNumbers;

  constructor(numbers: PadNumbers = PAD_NUMBERS) { this.numbers = numbers; }

  /** Nothing seen for certain yet: it may have been held when the controller came. */
  guess(kind: 'axis' | 'button', index: number, at: number): void {
    this.of(kind).set(index, { at, sure: false, stays: false, doubted: false });
  }

  get(kind: 'axis' | 'button', index: number): Home | undefined { return this.of(kind).get(index); }

  /** Seen standing here through a whole question, or come back here by itself. */
  confirm(kind: 'axis' | 'button', index: number, at: number, stays: boolean): void {
    const old = this.get(kind, index);
    // Of what stays where it is left, the first place is home: its later ones are only where it was left.
    this.of(kind).set(index, { at: stays && old?.stays ? old.at : at, sure: true, stays, doubted: false });
  }

  /**
   * How a control stands as its question begins. 'known': away from home, and
   * one that stays there. 'held': away from home with nothing to explain it,
   * so there is probably a hand on it.
   */
  judge(kind: 'axis' | 'button', index: number, now: number): 'home' | 'known' | 'held' {
    const home = this.get(kind, index), { taught, learn } = this.numbers;
    if (home === undefined) return 'home';
    if (kind === 'button' ? now === home.at : Math.abs(now) > taught.hatNeutral
      || (Math.abs(home.at) <= taught.hatNeutral && Math.abs(now - home.at) < learn.moveAtLeast)) return 'home';
    if (home.stays) return 'known';
    return !home.sure && this.loose(kind, now) ? 'home' : 'held';
  }

  /**
   * It went from an odd place to where most things rest, and stayed. With
   * nothing certain about it yet, that was a hand letting go, not an answer.
   */
  upsideDown(kind: 'axis' | 'button', index: number, rest: number, end: number): boolean {
    return this.get(kind, index)?.sure !== true && this.loose(kind, end) && !this.loose(kind, rest);
  }

  /** Where most things rest. */
  private loose(kind: 'axis' | 'button', at: number): boolean {
    return kind === 'button' ? at === 0 : Math.abs(at) <= this.numbers.taught.restLevel;
  }

  private of(kind: 'axis' | 'button'): Map<number, Home> { return kind === 'axis' ? this.axes : this.buttons; }
}

/** One question to the player: 'rest' (let go), 'wait' (do it), 'let-go', 'done'. Feed it every frame. */
export class MoveLearner {
  phase: 'rest' | 'wait' | 'let-go' | 'done' = 'rest';
  /** Why nothing has been taken yet, for the words on the glass. */
  trouble: LearnTrouble | null = null;
  moved: Moved | null = null;

  private readonly wantsLean: boolean;
  private readonly taught: TaughtNumbers;
  private readonly learn: LearnNumbers;
  private time = 0;                         // in this phase
  private rest: number[] = [];              // NaN for an axis that is not reported
  private still: number[] = [];
  private buttonRest: number[] = [];
  private buttonStill: number[] = [];
  private left: boolean[] = [];             // left out: they did not stand still, until they do
  private buttonLeft: boolean[] = [];
  private spot: number[] = [];              // where one that was left out was seen last
  private buttonSpot: number[] = [];
  private away: boolean[] = [];             // not at home when the question began: going there is no answer
  private buttonAway: boolean[] = [];
  private homeward = 0;
  private lost = 0;                         // the control picked is not reported any more
  private pick: Candidate | null = null;
  private held = 0;
  private peak = 0;
  private place = 0;
  private quiet = 0;
  private restless = 0;                     // back near its rest, but never still
  private strayed = 0;                      // how long an axis that was left out has been pushed

  private readonly homes: Homes;
  private readonly twins = new Map<number, Control>();

  constructor(wantsLean: boolean, numbers: PadNumbers = PAD_NUMBERS, homes: Homes = new Homes(numbers)) {
    this.wantsLean = wantsLean;
    this.homes = homes;
    this.taught = numbers.taught;
    this.learn = numbers.learn;
  }

  /** Waiting for a while, with something on this controller that never stood still. */
  get unsteady(): boolean {
    return this.phase === 'wait' && this.time >= this.learn.unsteadySeconds
      && (this.left.includes(true) || this.buttonLeft.includes(true));
  }

  /** Ask the same thing again, from a new resting reading. */
  restart(trouble: LearnTrouble | null = null): void {
    this.phase = 'rest';
    this.trouble = trouble;
    this.moved = null;
    this.time = 0;
    this.rest = [];
    this.buttonRest = [];
    this.pick = null;
    this.held = this.quiet = this.restless = this.strayed = this.homeward = 0;
  }

  step(pad: RawPad, dt: number): void {
    const seconds = Math.min(this.learn.longestStepSeconds, Math.max(0, dt));
    if (this.phase === 'rest') this.readRest(pad, seconds);
    else if (this.phase === 'wait') this.watch(pad, seconds);
    else if (this.phase === 'let-go') this.follow(pad, seconds);
  }

  private readRest(pad: RawPad, dt: number): void {
    if (this.rest.length !== pad.axes.length || this.buttonRest.length !== pad.buttons.length) {
      this.rest = pad.axes.map((_v, i) => rawAxis(pad, i) ?? Number.NaN);     // copies: a browser may reuse its arrays
      this.still = pad.axes.map(() => 0);
      this.buttonRest = pad.buttons.map((_b, i) => (rawButton(pad, i) >= HALF_PRESSED ? 1 : 0));
      this.buttonStill = pad.buttons.map(() => 0);
      this.time = 0;
    }
    this.time += dt;
    for (let i = 0; i < this.rest.length; i += 1) {
      const value = rawAxis(pad, i) ?? Number.NaN;
      if (Math.abs(value - this.rest[i]) <= this.learn.stillWithin || Number.isNaN(value)) this.still[i] += dt;
      else this.still[i] = 0;
      if (this.still[i] === 0 || Number.isNaN(value)) this.rest[i] = value;
    }
    for (let i = 0; i < this.buttonRest.length; i += 1) {
      const value = rawButton(pad, i) >= HALF_PRESSED ? 1 : 0;
      this.buttonStill[i] = value === this.buttonRest[i] ? this.buttonStill[i] + dt : 0;
      this.buttonRest[i] = value;
    }
    const moves = (still: number): boolean => still < this.learn.stillSeconds;
    if (this.time < this.learn.giveUpSeconds && (this.still.some(moves) || this.buttonStill.some(moves))) return;
    this.left = this.still.map(moves);
    this.buttonLeft = this.buttonStill.map(moves);
    if (this.stillHeld()) return;
    this.spot = [...this.rest];
    this.buttonSpot = [...this.buttonRest];
    this.phase = 'wait';
    this.time = this.held = this.strayed = this.homeward = 0;
    this.pick = null;
  }

  /** Something is not where it belongs. Wait for it to be let go, but not for ever: we may be wrong about its home. */
  private stillHeld(): boolean {
    const reads = (kind: 'axis' | 'button', i: number): number => (kind === 'axis' ? this.rest[i] : this.buttonRest[i]);
    /** Null: left out, or not reported. It says nothing. */
    const stands = (kind: 'axis' | 'button', i: number): 'home' | 'known' | 'held' | null =>
      ((kind === 'axis' ? this.left : this.buttonLeft)[i] || Number.isNaN(reads(kind, i)) ? null : this.homes.judge(kind, i, reads(kind, i)));
    // Each by its own time in one place: one long hold is evidence, several short ones are not.
    const long = this.learn.stillSeconds + this.learn.giveUpSeconds;
    if (this.still.some((s, i) => s < long && stands('axis', i) === 'held')
      || this.buttonStill.some((s, i) => s < long && stands('button', i) === 'held')) return true;

    const awayNow = (kind: 'axis' | 'button', i: number): boolean => {
      const how = stands(kind, i), home = this.homes.get(kind, i);
      if (how === 'known') return true;
      if (how === null || home === undefined) return false;
      if (how === 'held' && !home.doubted) { home.doubted = true; return true; }
      // Held through the wait a second time: that is no hand, it lives here.
      if (how === 'held' || !home.sure) home.at = reads(kind, i);
      home.doubted = false;
      return false;
    };
    this.away = this.rest.map((_v, i) => awayNow('axis', i));
    this.buttonAway = this.buttonRest.map((_v, i) => awayNow('button', i));
    return false;
  }

  /** One that was left out has come to rest after all: it may have been a hand that did not let go in time. */
  private takeBack(pad: RawPad, dt: number): void {
    const { stillWithin, stillSeconds, giveUpSeconds } = this.learn;
    const calm = (kind: 'axis' | 'button', i: number, value: number, spot: number[], still: number[],
      rest: number[], left: boolean[], away: boolean[]): void => {
      if (Math.abs(value - spot[i]) <= stillWithin) still[i] += dt;
      else { spot[i] = value; still[i] = 0; }
      const how = this.homes.judge(kind, i, value);
      if (still[i] < (how === 'held' ? giveUpSeconds : stillSeconds)) return;
      rest[i] = value;
      left[i] = false;
      away[i] = how !== 'home';
      if (this.trouble === 'unsteady') this.trouble = null;
    };
    for (let i = 0; i < this.rest.length; i += 1) {
      const value = rawAxis(pad, i);
      if (this.left[i] && value !== null) calm('axis', i, value, this.spot, this.still, this.rest, this.left, this.away);
    }
    for (let i = 0; i < this.buttonRest.length; i += 1) {
      if (this.buttonLeft[i]) {
        calm('button', i, rawButton(pad, i) >= HALF_PRESSED ? 1 : 0, this.buttonSpot,
          this.buttonStill, this.buttonRest, this.buttonLeft, this.buttonAway);
      }
    }
  }

  /** What stood away from home is going back there. That is tidying up, or a hand let go, not an answer. */
  private goesHome(pad: RawPad): boolean {
    for (let i = 0; i < this.buttonRest.length; i += 1) {
      if (this.buttonAway[i] && !this.buttonLeft[i] && (rawButton(pad, i) >= HALF_PRESSED ? 1 : 0) !== this.buttonRest[i]) return true;
    }
    for (let i = 0; i < this.rest.length; i += 1) {
      const value = rawAxis(pad, i), home = this.homes.get('axis', i);
      if (!this.away[i] || this.left[i] || value === null || home === undefined) continue;
      const way = Math.abs(home.at - this.rest[i]), near = this.learn.near * way;
      if (Math.abs(value - home.at) <= near) return true;
      // One that stays may be put back only part of the way.
      if (home.stays && Math.abs(value - this.rest[i]) >= this.learn.moveAtLeast && Math.abs(value - home.at) < way) return true;
    }
    return false;
  }

  private watch(pad: RawPad, dt: number): void {
    this.time += dt;
    this.takeBack(pad, dt);
    if (this.goesHome(pad)) {
      this.homeward += dt;
      if (this.homeward >= this.learn.holdSeconds) this.restart();
      return;
    }
    this.homeward = 0;
    let best = -1, bestBy = 0, nextBy = 0, hat = -1, strayed = false;
    for (let i = 0; i < this.rest.length; i += 1) {
      const value = rawAxis(pad, i);
      if (value === null) continue;
      // Not reported before, or a packed d-pad called 0 until it was touched: only now we see where it rests.
      if (Number.isNaN(this.rest[i]) || (Math.abs(value) > this.taught.hatNeutral && Math.abs(this.rest[i]) <= this.taught.hatNeutral)) {
        this.rest[i] = value;
        this.homes.guess('axis', i, value);
      }
      if (this.left[i]) { strayed ||= Math.abs(value - this.rest[i]) >= this.learn.moveAtLeast; continue; }
      if (Math.abs(this.rest[i]) > this.taught.hatNeutral) {
        if (hatDirection(value, this.taught) !== null) hat = i;
        continue;
      }
      const by = Math.abs(value - this.rest[i]);
      if (by > bestBy) { nextBy = bestBy; bestBy = by; best = i; }
      else if (by > nextBy) nextBy = by;
    }
    let button = -1, buttons = 0;
    for (let i = 0; i < this.buttonRest.length; i += 1) {
      if (!this.buttonLeft[i] && (rawButton(pad, i) >= HALF_PRESSED ? 1 : 0) !== this.buttonRest[i]) { button = i; buttons += 1; }
    }
    const axis = bestBy >= this.learn.moveAtLeast ? best : -1;

    let pick: Candidate | null = null;
    let muddle = false;
    const at = hat < 0 ? 0 : hatDirection(rawAxis(pad, hat), this.taught) ?? 0;
    // A diagonal is two directions at once, and each of them may get a job of its own.
    if (hat >= 0 && at % 2 === 1) muddle = true;
    else if (hat >= 0) pick = { kind: 'hat', index: hat, at };
    else if (axis >= 0 && (this.wantsLean || button < 0)) {
      if (bestBy < nextBy * this.learn.clearBy) muddle = true;
      else pick = { kind: 'axis', index: axis, at: 0 };
    } else if (buttons > 1) muddle = true;
    else if (button >= 0) pick = { kind: 'button', index: button, at: 0 };

    const same = pick !== null && this.pick !== null
      && pick.kind === this.pick.kind && pick.index === this.pick.index && pick.at === this.pick.at;
    this.held = muddle || same ? this.held + dt : 0;
    this.pick = pick;
    if (muddle) { if (this.held >= this.learn.holdSeconds) this.trouble = 'two-at-once'; return; }
    this.strayed = strayed && pick === null ? this.strayed + dt : 0;
    if (this.strayed >= this.learn.holdSeconds) this.trouble = 'unsteady';
    if (pick === null) return;
    const need = pick.kind === 'button' && this.wantsLean ? this.learn.buttonForLeanSeconds : this.learn.holdSeconds;
    if (this.held < need) return;

    this.trouble = null;
    this.phase = 'let-go';
    this.held = this.quiet = this.restless = this.lost = 0;
    this.place = this.peak = rawAxis(pad, pick.index) ?? 0;
    this.twins.clear();
    this.seeTwins(pad, pick);
  }

  /** What moves together with the control picked, on the other kind of input only: two axes at once is a crooked push. */
  private seeTwins(pad: RawPad, pick: Candidate): void {
    if (pick.kind === 'axis') {
      for (let i = 0; i < this.buttonRest.length; i += 1) {
        const rest = this.buttonRest[i] === 1 ? 1 : 0;
        if (!this.buttonLeft[i] && !this.buttonAway[i] && (rawButton(pad, i) >= HALF_PRESSED ? 1 : 0) !== rest) {
          this.twins.set(i, { kind: 'button', index: i, rest, latches: false });
        }
      }
    } else if (pick.kind === 'button') {
      for (let i = 0; i < this.rest.length; i += 1) {
        const value = rawAxis(pad, i), rest = this.rest[i];
        if (value === null || this.left[i] || this.away[i] || Math.abs(rest) > this.taught.hatNeutral) continue;
        if (Math.abs(value - rest) >= this.learn.moveAtLeast) this.twins.set(i, { kind: 'axis', index: i, rest, end: value, latches: false });
      }
    }
  }

  private follow(pad: RawPad, dt: number): void {
    const pick = this.pick!;
    this.held += dt;
    const value = rawAxis(pad, pick.index);
    if (pick.kind !== 'button') {
      this.lost = value === null ? this.lost + dt : 0;
      if (this.lost >= this.learn.letGoSeconds) this.restart('unsteady');
      if (value === null) return;
    }
    if (pick.kind === 'hat') {
      if (hatDirection(value, this.taught) === null) this.finish(pad, { kind: 'hat', index: pick.index, at: pick.at, stays: false });
      return;
    }
    if (pick.kind === 'button') {
      const rest = this.buttonRest[pick.index] === 1 ? 1 : 0;
      const back = (rawButton(pad, pick.index) >= HALF_PRESSED ? 1 : 0) === rest;
      if (back || this.held >= this.learn.staysSeconds) {
        this.finish(pad, { kind: 'button', index: pick.index, rest, stays: !back, twins: [...this.twins.values()] });
      } else this.seeTwins(pad, pick);
      return;
    }
    if (value === null) return;
    if (Math.abs(value) > this.taught.hatNeutral) {        // a packed d-pad, called 0 until it was touched
      this.homes.guess('axis', pick.index, value);
      this.restart('again');
      return;
    }
    const rest = this.rest[pick.index];
    if (Math.abs(value - rest) > Math.abs(this.peak - rest) && (value - rest) * (this.peak - rest) > 0) this.peak = value;
    if (Math.abs(value - this.place) <= this.learn.stillWithin) this.quiet += dt;
    else { this.place = value; this.quiet = 0; }
    const near = this.learn.near * Math.abs(this.peak - rest);
    const back = Math.abs(value - rest) <= near;
    if (!back) this.seeTwins(pad, pick);
    this.restless = back && this.quiet === 0 ? this.restless + dt : back ? this.restless : 0;
    // Near its rest but not on it may be a hand easing it back: that place must last longer to be believed.
    const need = Math.abs(value - rest) <= this.learn.stillWithin ? this.learn.holdSeconds : this.learn.staysSeconds;
    const answer = { kind: 'axis', index: pick.index, end: this.peak, twins: [...this.twins.values()] } as const;
    if (this.quiet >= need && back) this.finish(pad, { ...answer, rest: value, stays: false });
    else if (this.quiet >= this.learn.staysSeconds) {
      if (Math.abs(value - this.peak) <= near) this.finish(pad, { ...answer, rest, stays: true });
      else {                                // neither back nor still out: the resting reading was wrong. Ask again
        this.homes.guess('axis', pick.index, value);
        this.restart('again');
      }
    } else if (this.restless >= this.learn.giveUpSeconds
      || (this.held >= this.learn.letGoSeconds && this.quiet < this.learn.holdSeconds)) this.restart('unsteady');   // trembling ever since
  }

  private finish(pad: RawPad, moved: Moved): void {
    if (moved.stays) {
      const end = moved.kind === 'axis' ? moved.end : 1 - moved.rest;
      if (this.homes.upsideDown(moved.kind, moved.index, moved.rest, end)) {
        this.homes.guess(moved.kind, moved.index, end);
        this.restart('again');
        return;
      }
    }
    this.moved = moved;
    this.phase = 'done';
    const picked = moved.kind === 'button' ? 'button' : 'axis';
    // What stood still all through somebody's answer stands where it belongs, unless we know better.
    for (let i = 0; i < this.rest.length; i += 1) {
      const stood = Math.abs((rawAxis(pad, i) ?? Number.NaN) - this.rest[i]) <= this.learn.stillWithin;
      if (stood && !this.left[i] && !(picked === 'axis' && i === moved.index) && !this.homes.get('axis', i)?.stays) {
        this.homes.confirm('axis', i, this.rest[i], false);
      }
    }
    for (let i = 0; i < this.buttonRest.length; i += 1) {
      const stood = (rawButton(pad, i) >= HALF_PRESSED ? 1 : 0) === this.buttonRest[i];
      if (stood && !this.buttonLeft[i] && !(picked === 'button' && i === moved.index) && !this.homes.get('button', i)?.stays) {
        this.homes.confirm('button', i, this.buttonRest[i], false);
      }
    }
    const rest = moved.kind === 'hat' ? this.rest[moved.index] : moved.rest;
    this.homes.confirm(picked, moved.index, rest, moved.stays);
  }
}

/** What was moved, as a control for an action or for one half of a pair. */
export function asControl(moved: Moved): Control {
  if (moved.kind === 'hat') return { kind: 'hat', index: moved.index, at: moved.at, latches: false };
  if (moved.kind === 'button') return { kind: 'button', index: moved.index, rest: moved.rest, latches: moved.stays };
  return { kind: 'axis', index: moved.index, rest: moved.rest, end: moved.end, latches: moved.stays };
}

/** What was moved for FORWARD or RIGHT, as a lean. `minus: null` in a pair means: now ask for the other way. */
export function asLean(moved: Moved, numbers: TaughtNumbers = TAUGHT): Lean {
  if (moved.kind === 'hat') {
    return { kind: 'pair', plus: asControl(moved), minus: { kind: 'hat', index: moved.index, at: (moved.at + 4) % 8, latches: false } };
  }
  if (moved.kind === 'button') return { kind: 'pair', plus: asControl(moved), minus: null };
  const sign = moved.end > moved.rest ? 1 : -1;
  // It stays where it is left: where it stood says nothing about its middle. Take the whole range; TRY IT corrects it.
  if (moved.stays) return { kind: 'axis', index: moved.index, sign, lo: -1, mid: 0, hi: 1, stays: true };
  if (Math.abs(moved.rest) >= numbers.endRest) return { kind: 'pair', plus: asControl(moved), minus: null };
  const mirror = Math.min(1, Math.max(-1, 2 * moved.rest - moved.end));
  return {
    kind: 'axis', index: moved.index, sign, mid: moved.rest, stays: false,
    lo: Math.min(mirror, moved.end), hi: Math.max(mirror, moved.end),
  };
}

/** One way of a lean as a control, for a player who wants something else for the other way. */
export function forwardHalf(lean: Lean): Control {
  return lean.kind === 'pair' ? lean.plus
    : { kind: 'axis', index: lean.index, rest: lean.mid, end: lean.sign > 0 ? lean.hi : lean.lo, latches: lean.stays };
}

/** Watches the two leans while the player tries them, and puts their ends where they really are. */
export class EndsSeen {
  private readonly numbers: PadNumbers;
  private readonly low: number[] = [];
  private readonly high: number[] = [];

  constructor(numbers: PadNumbers = PAD_NUMBERS) { this.numbers = numbers; }

  /** This axis was taught anew: what was seen of it before says nothing now. */
  forget(index: number): void {
    delete this.low[index];
    delete this.high[index];
  }

  see(pad: RawPad): void {
    for (let i = 0; i < pad.axes.length; i += 1) {
      const value = rawAxis(pad, i);
      if (value === null) continue;
      this.low[i] = Math.min(this.low[i] ?? value, value);
      this.high[i] = Math.max(this.high[i] ?? value, value);
    }
  }

  /** Whether the way that was only assumed (back, or left) has been seen. */
  otherWaySeen(lean: Lean): boolean {
    if (lean.kind === 'pair') return lean.minus !== null;
    const low = this.low[lean.index] ?? lean.mid, high = this.high[lean.index] ?? lean.mid;
    return lean.sign > 0 ? lean.mid - low >= (lean.mid - lean.lo) / 2 : high - lean.mid >= (lean.hi - lean.mid) / 2;
  }

  fit(lean: Lean): Lean {
    if (lean.kind === 'pair') return lean;
    const least = this.numbers.taught.leastTravel / 2;
    const low = this.low[lean.index] ?? lean.mid, high = this.high[lean.index] ?? lean.mid;
    if (lean.stays) {
      if (high - low < this.numbers.learn.staysSpan) return lean;
      return { ...lean, lo: low, hi: high, mid: (low + high) / 2 };
    }
    const other = this.otherWaySeen(lean);
    return lean.sign > 0
      ? { ...lean, hi: Math.max(lean.hi, high), lo: other ? Math.min(low, lean.mid - least) : lean.lo }
      : { ...lean, lo: Math.min(lean.lo, low), hi: other ? Math.max(high, lean.mid + least) : lean.hi };
  }

  fitted(lesson: PadLesson): PadLesson {
    return { ...lesson, throttle: this.fit(lesson.throttle), steer: this.fit(lesson.steer) };
  }
}
