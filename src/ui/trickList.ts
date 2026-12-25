/*! EUC Thrills — (c) 2026 VibezZzCoder — MIT — https://github.com/VibezZzCoder/EUC-thrills */
import { copBearingLine } from './hudModel.ts';
import type { PromptDevice } from './onboarding.ts';
import type { LandedTrick } from './trickLine.ts';

/**
 * The short list that teaches the tricks: what it says and when it is there.
 *
 * Pure logic, no DOM and no clock of its own; `onboarding.ts`'s sibling. The
 * caller owns storage and hands in the button names, the way to the first ramp
 * and whether the glass is free. One list a game, for the seat that owns the
 * keyboard or the touch glass.
 */

export type ListedTrickId = 'spin180' | 'spin360' | 'oneFoot' | 'tuck' | 'noFeet';

/** Each trick's bit in the saved field. Never renumber: these are in players' saves. */
export const TRICK_TICKS: Readonly<Record<ListedTrickId, number>> = Object.freeze({
  spin180: 1,
  spin360: 2,
  oneFoot: 4,
  tuck: 8,
  noFeet: 16,
});

/** In the order they are taught, which is the order of the rows. */
export const LISTED_TRICKS: readonly ListedTrickId[] =
  Object.freeze(['spin180', 'spin360', 'oneFoot', 'tuck', 'noFeet'] as const);

export const ALL_TRICKS = 31;

export const TRICK_LIST = Object.freeze({
  /** Hops without the lit trick before the next one is lit, so nobody is stuck on a hard one. */
  hopsBeforeNext: 6,
  /** An open list folds by itself after this long without a hop. */
  idleSeconds: 60,
  doneSeconds: 5,
  /** Upright phone: under this speed they stand, once they have for this long. */
  standMetresPerSecond: 2,
  standSeconds: 1,
  /** Upright phone: how long a tap keeps it open while they ride. */
  tappedSeconds: 14,
});

/** What the tick field may hold, from anything a save hands back. */
export function trickTicks(value: unknown): number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 ? value & ALL_TRICKS : 0;
}

/**
 * What one landed flight ticks. A 360 is a 180 too, both feet off is one foot
 * off too, and a grab grew from a tuck. A wobble that was ridden out counts;
 * a crash does not.
 */
export function ticksOf(trick: LandedTrick): number {
  if (trick.landing === 'crash' || trick.landing === 'none') return 0;
  let ticks = 0;
  if (trick.halfTurns >= 1) ticks |= TRICK_TICKS.spin180;
  if (trick.halfTurns >= 2) ticks |= TRICK_TICKS.spin360;
  if (trick.oneFoot || trick.held >= 3) ticks |= TRICK_TICKS.oneFoot;
  if (trick.held === 1 || trick.held === 2) ticks |= TRICK_TICKS.tuck;
  if (trick.held >= 3) ticks |= TRICK_TICKS.noFeet;
  return ticks;
}

/** `taught`: a controller the player set up; its buttons have no names of their own. */
export type TrickListDevice = PromptDevice | 'taught';

/** The two buttons as the player knows them, with their own remapping. */
export interface TrickButtons {
  readonly hop: string;
  readonly charge: string;
}

/**
 * The names to print. On the touch glass and on a taught controller they are
 * the actions' own; elsewhere the caller's, falling back to the action's name
 * for one that is bound to nothing.
 */
export function trickButtons(device: TrickListDevice, named: TrickButtons): TrickButtons {
  if (device === 'touch' || device === 'taught') return { hop: 'HOP', charge: 'CHARGE' };
  return { hop: named.hop || 'HOP', charge: named.charge || 'CHARGE' };
}

/** Shown after the HOP button, on the line above the rows: where the air comes from. */
export const RAMP_WORDS = 'as you start up a ramp, then:';

const NAMES: Readonly<Record<ListedTrickId, string>> = Object.freeze({
  spin180: '180',
  spin360: '360',
  oneFoot: 'One foot',
  tuck: 'Tuck',
  noFeet: 'No feet',
});

const ACTION_WORDS: Readonly<Record<ListedTrickId, string>> = Object.freeze({
  spin180: 'tap',
  spin360: 'tap twice',
  oneFoot: 'hold',
  tuck: 'hold',
  noFeet: 'hold both',
});

function buttonsFor(trick: ListedTrickId, { hop, charge }: TrickButtons): readonly string[] {
  if (trick === 'spin360') return [hop, hop];
  if (trick === 'tuck') return [charge];
  if (trick === 'noFeet') return [hop, charge];
  return [hop];
}

/**
 * When to press, for the lit row only.
 *
 * CHARGE has to go down anew in the air: many riders keep it held through a
 * charged hop, and that hold poses nothing. So both lines say it.
 */
function timingFor(trick: ListedTrickId, { hop, charge }: TrickButtons, curvedWalls: boolean): string {
  switch (trick) {
    case 'spin180': return 'Tap again while still going up';
    // A curved wall turns the rider back itself, so there is one spin there and no more.
    case 'spin360': return curvedWalls ? 'Two quick taps, not off a curved wall' : 'Two quick taps while going up';
    case 'oneFoot': return 'After the hop, do not let go';
    case 'tuck': return `Press and hold ${charge} in the air`;
    case 'noFeet': return `Keep ${hop} held, then press and hold ${charge} in the air`;
  }
}

/** The lit trick in one line, for an upright phone while they ride. */
function lineFor(trick: ListedTrickId, { hop, charge }: TrickButtons): string {
  switch (trick) {
    case 'spin180': return `180: ${hop}, ${hop} again going up`;
    case 'spin360': return `360: ${hop}, then tap ${hop} twice`;
    case 'oneFoot': return `One foot: ${hop}, do not let go`;
    case 'tuck': return `Tuck: press and hold ${charge} in the air`;
    case 'noFeet': return `No feet: hold ${hop}, add ${charge} in the air`;
  }
}

export interface TrickListRow {
  readonly id: ListedTrickId;
  readonly name: string;
  readonly buttons: readonly string[];
  /** What to do with them: tap or hold. */
  readonly action: string;
  /** When to do it. Empty on every row but the lit one. */
  readonly timing: string;
  readonly ticked: boolean;
  /** The trick to try next. */
  readonly lit: boolean;
}

/**
 * `folded` is the small count, `line` one line with the next trick where there
 * is no room for the rows, `done` the five seconds after the last tick.
 */
export type TrickListMode = 'hidden' | 'open' | 'folded' | 'line' | 'done';

export interface TrickListView {
  readonly mode: TrickListMode;
  /** `TRICKS 2/5`, or the words of the finished list. */
  readonly title: string;
  /** `line` only; empty in every other mode. */
  readonly line: string;
  /** The line above the rows: this button, then `RAMP_WORDS`. */
  readonly rampButton: string;
  /** `↗ 25 m` to the first ramp, or empty. Never after the first tick. */
  readonly rampWay: string;
  readonly rows: readonly TrickListRow[];
}

export interface TrickListInput {
  /** Free ride with nothing else up (`glassBusy`). */
  readonly free: boolean;
  readonly device: TrickListDevice;
  readonly buttons: TrickButtons;
  /** The place has curved walls (Foundry Yard). */
  readonly curvedWalls: boolean;
  /**
   * The ramp to start on, or null for none. `bearing` as the checkpoint arrow
   * takes it: 0 ahead, positive to the rider's left, radians.
   */
  readonly ramp: { readonly bearing: number; readonly metres: number } | null;
  /** A phone held upright, where an open list would stand over the rider. */
  readonly uprightPhone: boolean;
  /** No room for the rows at all: a phone on its side, a pane of three or four. */
  readonly oneLine?: boolean;
  /** m/s, signed. */
  readonly speed: number;
}

const NO_ROWS: readonly TrickListRow[] = Object.freeze([]);
const HIDDEN: TrickListView = Object.freeze({
  mode: 'hidden', title: '', line: '', rampButton: '', rampWay: '', rows: NO_ROWS,
});
const DONE: TrickListView = Object.freeze({ ...HIDDEN, mode: 'done', title: 'ALL 5 TRICKS LANDED' });

export class TrickList {
  private got: number;
  private gotChanged = false;
  /** The place has ramps, so the list belongs here. */
  private here = false;
  private litIndex = 0;
  private hops = 0;
  private foldedByPlayer = false;
  private foldedByItself = false;
  private idle = 0;
  /** Seconds the finished list still shows. */
  private doneLeft = 0;
  private standing = true;
  /** How long they have been doing the other of standing and riding. */
  private turning = 0;
  private tappedLeft = 0;
  private oneLine = false;
  private view: TrickListView = HIDDEN;
  /** What `view` was made from, so an unchanged list hands back the same object. */
  private madeFrom: readonly unknown[] = [];

  /** `ticks`: the saved field. */
  constructor(ticks: unknown = 0) {
    this.got = trickTicks(ticks);
    this.litIndex = this.unticked(0);
  }

  /** The bit field to save. */
  get ticks(): number {
    return this.got;
  }

  get lit(): ListedTrickId {
    return LISTED_TRICKS[this.litIndex];
  }

  /** Whether the way to a ramp would be shown, so nobody looks for one in vain. */
  get wantsRamp(): boolean {
    return this.here && this.got === 0 && !this.foldedByPlayer;
  }

  /** Whether the ticks need saving, cleared by asking. As `Onboarding.takeSeenChanged`. */
  takeTicksChanged(): boolean {
    const changed = this.gotChanged;
    this.gotChanged = false;
    return changed;
  }

  /** Settings were reset, or another save was loaded. */
  restart(ticks: unknown = 0): void {
    this.got = trickTicks(ticks);
    this.gotChanged = false;
    this.foldedByPlayer = false;
    this.arrive(this.here);
  }

  /**
   * They came to a place. It opens on every visit until all are ticked, unless
   * the player folded it: that holds until they open it again.
   */
  arrive(hasRamps: boolean): void {
    this.here = hasRamps;
    this.litIndex = this.unticked(0);
    this.hops = 0;
    this.foldedByItself = false;
    this.idle = 0;
    this.doneLeft = 0;
    this.standing = true;
    this.turning = 0;
    this.tappedLeft = 0;
  }

  /** A hop left the ground: the list is of use, and this is one more try. */
  hopped(): void {
    this.idle = 0;
    this.hops += 1;
  }

  /**
   * A flight came down, in any mode. Returns the bits that are new.
   *
   * The next trick is lit here and not on the sixth hop itself, so the words
   * never change under somebody who is in the air trying them.
   */
  landed(trick: LandedTrick): number {
    const fresh = ticksOf(trick) & ~this.got;
    if (fresh !== 0) {
      const litDone = (fresh & TRICK_TICKS[this.lit]) !== 0;
      this.got |= fresh;
      this.gotChanged = true;
      this.idle = 0;
      this.hops = 0;
      if (litDone) this.litIndex = this.unticked(0);
      if (this.got === ALL_TRICKS && this.here) this.doneLeft = TRICK_LIST.doneSeconds;
    } else if (this.hops >= TRICK_LIST.hopsBeforeNext) {
      this.hops = 0;
      this.litIndex = this.unticked(this.litIndex + 1);
    }
    return fresh;
  }

  /** The player pressed the list or its button. Nothing while it is not there. */
  toggle(): void {
    const mode = this.view.mode;
    if (mode === 'hidden' || mode === 'done') return;
    // The rows cannot open where there is one line only, so there it folds the line.
    this.foldedByPlayer = mode === 'open' || (mode === 'line' && this.oneLine);
    this.foldedByItself = false;
    this.idle = 0;
    this.tappedLeft = this.foldedByPlayer ? 0 : TRICK_LIST.tappedSeconds;
  }

  /** Once a drawn frame. The same object comes back while nothing changed. */
  update(dt: number, input: TrickListInput): TrickListView {
    // Under a card or in a mode every clock here stands still.
    if (!input.free || !this.here) return this.show(HIDDEN);
    if (this.got === ALL_TRICKS) {
      if (this.doneLeft <= 0) return this.show(HIDDEN);
      this.doneLeft -= dt;
      return this.show(DONE);
    }

    this.oneLine = input.oneLine === true;
    this.stepStanding(dt, input.speed);
    let mode = this.modeFor(input.uprightPhone);
    if (mode === 'open') {
      this.idle += dt;
      if (!this.standing) this.tappedLeft = Math.max(0, this.tappedLeft - dt);
      if (this.idle >= TRICK_LIST.idleSeconds) this.foldedByItself = true;
      mode = this.modeFor(input.uprightPhone);
    }

    const buttons = trickButtons(input.device, input.buttons);
    const way = this.got === 0 && mode !== 'folded' && input.ramp !== null
      ? copBearingLine(input.ramp.bearing, input.ramp.metres) : '';
    const from = [mode, this.got, this.litIndex, buttons.hop, buttons.charge, input.curvedWalls, way];
    if (this.view.mode === mode && from.every((value, index) => value === this.madeFrom[index])) return this.view;
    this.madeFrom = from;
    return this.show(this.compose(mode, buttons, input.curvedWalls, way));
  }

  private show(view: TrickListView): TrickListView {
    this.view = view;
    return view;
  }

  private modeFor(uprightPhone: boolean): 'open' | 'folded' | 'line' {
    if (this.foldedByPlayer) return 'folded';
    if (this.oneLine) return 'line';
    if (!uprightPhone) return this.foldedByItself ? 'folded' : 'open';
    return !this.foldedByItself && (this.standing || this.tappedLeft > 0) ? 'open' : 'line';
  }

  /** Both ways take a moment, so a short stop or a creep does not flick the list. */
  private stepStanding(dt: number, speed: number): void {
    const stands = Math.abs(speed) <= TRICK_LIST.standMetresPerSecond;
    if (stands === this.standing) {
      this.turning = 0;
      return;
    }
    this.turning += dt;
    if (this.turning < TRICK_LIST.standSeconds) return;
    this.standing = stands;
    this.turning = 0;
  }

  /** The first trick without a tick from `from` on, going round. */
  private unticked(from: number): number {
    for (let step = 0; step < LISTED_TRICKS.length; step += 1) {
      const index = (from + step) % LISTED_TRICKS.length;
      if ((this.got & TRICK_TICKS[LISTED_TRICKS[index]]) === 0) return index;
    }
    return 0;
  }

  private compose(
    mode: 'open' | 'folded' | 'line',
    buttons: TrickButtons,
    curvedWalls: boolean,
    rampWay: string,
  ): TrickListView {
    const count = LISTED_TRICKS.filter((id) => (this.got & TRICK_TICKS[id]) !== 0).length;
    const open = mode === 'open';
    return {
      mode,
      title: `TRICKS ${count}/${LISTED_TRICKS.length}`,
      line: mode === 'line' ? lineFor(this.lit, buttons) : '',
      rampButton: open ? buttons.hop : '',
      rampWay,
      rows: open ? LISTED_TRICKS.map((id) => ({
        id,
        name: NAMES[id],
        buttons: buttonsFor(id, buttons),
        action: ACTION_WORDS[id],
        timing: id === this.lit ? timingFor(id, buttons, curvedWalls) : '',
        ticked: (this.got & TRICK_TICKS[id]) !== 0,
        lit: id === this.lit,
      })) : NO_ROWS,
    };
  }
}
