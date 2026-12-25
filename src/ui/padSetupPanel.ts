/*! EUC Thrills — (c) 2026 VibezZzCoder — MIT — https://github.com/VibezZzCoder/EUC-thrills */
import { leanOf, type PadSetup, type SetupStep } from '../input/padSetup.ts';
import {
  SENT_AS, TAUGHT_ACTIONS, type Control, type Lean, type TaughtAction, type TaughtJob,
} from '../input/taughtPad.ts';

/**
 * SET UP MY CONTROLLER: the words and the page of the set-up. What a press on
 * the controller means is `input/padSetup.ts`; the focus, Escape and the
 * clicks are `Menus`', as for every other panel.
 *
 * Whoever is here has a controller that does nothing yet, so every step can be
 * done with a keyboard, a mouse or a finger.
 */

/** What the screen says is on a taught controller, in the ride and in menus. */
const ACTION_NAMES: Readonly<Record<TaughtAction, string>> = Object.freeze({
  hop: 'HOP', charge: 'CHARGE', pause: 'PAUSE', reset: 'RESET', view: 'CAMERA VIEW', swing: 'SWING', back: 'BACK',
});

/** The rows of "Try it": the leans, the three that are asked for, then the rest. */
const ROWS: readonly ('forward' | 'right' | TaughtAction)[] =
  ['forward', 'right', 'hop', 'charge', 'pause', 'reset', 'view', 'swing', 'back'];

const isAction = (value: string | undefined): value is TaughtAction =>
  value !== undefined && (TAUGHT_ACTIONS as readonly string[]).includes(value);

const QUESTIONS: Readonly<Record<SetupStep, string>> = Object.freeze({
  find: 'Move a stick or press a button on your controller',
  forward: 'Push the stick forward, and hold it a moment',
  brake: 'And to brake? Pull, push or press it, and hold it a moment',
  right: 'Push the stick to the right, and hold it a moment',
  left: 'And to the left? Push or press it, and hold it a moment',
  hop: 'Press or flip what you want for HOP',
  charge: 'Press or flip what you want for CHARGE',
  pause: 'Press or flip what you want for PAUSE',
  reset: 'Press or flip what you want for RESET',
  view: 'Press or flip what you want for CAMERA VIEW',
  swing: 'Press or flip what you want for SWING',
  back: 'Press or flip what you want for BACK',
  try: 'Try it',
});

const HINTS: Readonly<Partial<Record<SetupStep, string>>> = Object.freeze({
  find: 'A radio remote: choose USB joystick on it when you plug it in',
  forward: 'Use the one that springs back to the middle',
  hop: 'It also says yes in menus and takes a seat in split screen',
  charge: 'You hold this one. A button that springs back is best',
  swing: 'The paddle, in Knockabout',
  back: 'One step back in menus',
  try: 'Push the stick all the way round, then use your buttons',
});

/** The questions of a first time through, for "2 of 5". BRAKE and LEFT belong to the lean before them. */
const COUNTED: readonly SetupStep[] = ['forward', 'right', 'hop', 'charge', 'pause'];

/** Two things that keep moving together are a mixed model, not a slip. */
const MIXED_SECONDS = 3;
/** A switch gives one reading for a flip, too short to see. */
const LIT_SECONDS = 0.3;
const LEAN_LIT = 0.3;
/** Before a second press clears the answers: longer than a double-click. */
const SURE_SECONDS = 0.5;

const WITHOUT_HOP = 'Without HOP this controller cannot choose things in menus or take a seat.';

/** What the words are made from. A real `PadSetup` satisfies it. */
export type PadSetupView = Pick<PadSetup, 'step' | 'say' | 'takenBy' | 'anyPad' | 'unsteady'>;

export function padQuestion(setup: PadSetupView): string {
  if (setup.say === 'unplugged') return 'Controller unplugged';
  if (setup.say === 'let-go-of-all') return 'Let go of everything';
  return QUESTIONS[setup.step];
}

/** `sayingSeconds`: how long `say` has been what it is. `hopWarned`: SKIP was pressed once on HOP. */
export function padHint(setup: PadSetupView, sayingSeconds = 0, hopWarned = false): string {
  switch (setup.say) {
    case 'unplugged': return 'Plug it back in to go on. Nothing is lost.';
    case 'now-let-go': return 'Got it. Now let go';
    case 'stays': return 'That one stays where you leave it. Better take one that springs back';
    case 'taken': return takenWords(setup.takenBy);
    default:
  }
  if (hopWarned) return WITHOUT_HOP;
  if (setup.say === 'unsteady') return 'This control does not hold still';
  if (setup.say === 'two-at-once') {
    return sayingSeconds < MIXED_SECONDS ? 'Two things moved at once. Try again, only one'
      : 'Still two at once. On a radio remote, choose a model that does not mix its channels';
  }
  if (setup.say === 'again') return 'Not sure about that one. Once more, please';
  if (setup.unsteady) return 'One control here does not hold still, so it cannot answer. Take another one, or try again';
  if (setup.say === 'let-go-of-all') return '';
  if (setup.step === 'find' && setup.anyPad) return 'Every controller counts now. Move only the one you want to set up';
  return HINTS[setup.step] ?? '';
}

function takenWords(job: TaughtJob | null): string {
  if (job === 'throttle') return 'That is your forward and back already';
  if (job === 'steer') return 'That is your steering already';
  return job === null ? '' : `That is ${ACTION_NAMES[job]} already`;
}

/** Counted from 1: nobody's controller has a button 0 printed on it. */
export function controlName(control: Control): string {
  if (control.kind === 'hat') return 'D-pad';
  return `${control.kind === 'button' ? 'Button' : 'Axis'} ${control.index + 1}`;
}

export function leanName(lean: Lean): string {
  if (lean.kind === 'axis') return `Axis ${lean.index + 1}`;
  const plus = controlName(lean.plus);
  if (lean.minus === null) return `${plus}, one way`;
  const minus = controlName(lean.minus);
  return plus === minus ? plus : `${plus} + ${minus.charAt(0).toLowerCase()}${minus.slice(1)}`;
}

function rowTemplate(row: (typeof ROWS)[number]): string {
  const name = row === 'forward' ? 'Forward, back' : row === 'right' ? 'Steering' : ACTION_NAMES[row];
  const kind = !isAction(row) ? '' : `
        <div class="euc-choice euc-choice--pair euc-pad__kind" role="group" aria-label="${name} is on a" data-pad="kind">
          <button type="button" class="euc-choice__option" data-menu="pad-kind" data-pad-job="${row}"
                  data-pad-latches="false" aria-pressed="false">Button</button>
          <button type="button" class="euc-choice__option" data-menu="pad-kind" data-pad-job="${row}"
                  data-pad-latches="true" aria-pressed="false">Switch</button>
        </div>`;
  return `
      <li class="euc-pad__row" data-pad-row="${row}" data-on="false">
        <span class="euc-pad__job"><span class="euc-pad__lamp" aria-hidden="true"></span>${name}</span>
        <span class="euc-key euc-pad__source" data-pad="source"></span>${kind}
        <button type="button" class="euc-button euc-pad__change" data-menu="pad-row" data-pad-job="${row}"
                aria-label="Change ${name}">Change</button>
      </li>`;
}

export function padSetupTemplate(): string {
  const unseen = (which: 'brake' | 'left'): string => `
    <div class="euc-pad__unseen" data-pad="unseen-${which}" role="status" hidden>
      <p><strong data-pad="unseen-${which}-words"></strong> <span data-pad="unseen-${which}-note"></span></p>
      <button type="button" class="euc-button euc-pad__change" data-menu="pad-row" data-pad-job="${which}"
              aria-label="Use something else for ${which === 'brake' ? 'braking' : 'left'}">Use something else</button>
    </div>`;
  return `
<div class="euc-menu__panel" role="dialog" aria-modal="true" aria-labelledby="euc-pad-heading">
  <h2 class="euc-menu__title" id="euc-pad-heading" data-pad="heading" tabindex="-1">Set up a controller</h2>
  <div class="euc-pad" data-pad="card" data-step="find">
    <div class="euc-pad__device" data-pad="device" hidden>
      <p class="euc-pad__name" data-pad="name"></p>
      <button type="button" class="euc-button euc-button--quiet euc-pad__small" data-menu="pad-wrong">Wrong controller</button>
    </div>

    <div class="euc-pad__ask">
      <p class="euc-pad__count" data-pad="count"></p>
      <p class="euc-pad__question" data-pad="question" aria-live="polite"></p>
      <p class="euc-pad__hint" data-pad="hint" aria-live="polite"></p>
    </div>

    <div class="euc-pad__answers" data-pad="answers">
      <button type="button" class="euc-button" data-menu="pad-use" hidden>Use it anyway</button>
      <button type="button" class="euc-button" data-menu="pad-another" hidden>Another one</button>
      <button type="button" class="euc-button" data-menu="pad-skip" hidden>Skip</button>
      <button type="button" class="euc-button euc-button--quiet euc-pad__small" data-menu="pad-any">My controller works, but wrongly</button>
    </div>

    <div class="euc-pad__try" data-pad="try" hidden>
      <div class="euc-pad__picture" aria-hidden="true"><span class="euc-pad__dot" data-pad="dot"></span></div>
      <ul class="euc-pad__rows">${ROWS.map(rowTemplate).join('')}
      </ul>
    </div>

    <div class="euc-pad__end">${unseen('brake')}${unseen('left')}
      <div class="euc-pad__unseen" data-pad="without-hop" role="status" hidden>
        <p><strong>Nothing hops yet.</strong> ${WITHOUT_HOP}</p>
        <button type="button" class="euc-button euc-pad__change" data-menu="pad-row" data-pad-job="hop"
                aria-label="Choose something for HOP">Choose one</button>
      </div>
      <div class="euc-menu__actions euc-pad__actions">
        <button type="button" class="euc-button euc-button--primary" data-menu="pad-keep" hidden>Keep</button>
        <button type="button" class="euc-button" data-menu="pad-over" hidden>Start over</button>
        <button type="button" class="euc-button" data-menu="pad-back">Back</button>
      </div>
    </div>
  </div>
</div>
`;
}

/** Writes only what changed: a live line that is written again is read out again. */
function write(node: HTMLElement, text: string): void {
  if (node.textContent !== text) node.textContent = text;
}
function show(node: HTMLElement, shown: boolean): void {
  if (node.hidden === shown) node.hidden = !shown;
}

export class PadSetupPanel {
  private readonly root: HTMLElement;
  private readonly nodes = new Map<string, HTMLElement>();
  private setup: PadSetup | null = null;
  /** One row asked again from "Try it", so SKIP leaves things as they were. */
  private again = false;
  private hopWarned = false;
  /** "Wrong controller" or "Start over" was pressed once, and would clear every answer. */
  private asked: { action: string; at: number } | null = null;
  private now = 0;
  private step: SetupStep = 'find';
  private said = '';
  private saidAt = 0;
  private readonly litUntil = new Map<string, number>();

  constructor(root: HTMLElement) { this.root = root; }

  get heading(): HTMLElement { return this.find('[data-pad="heading"]'); }

  open(setup: PadSetup, seconds: number, deadZone: number): void {
    this.setup = setup;
    this.again = this.hopWarned = false;
    this.asked = null;
    this.step = setup.step;
    this.said = '';
    this.litUntil.clear();
    this.draw(seconds, deadZone);
  }

  close(): void { this.setup = null; }

  /** Out of one row asked again, to "Try it". The row's own button, or null when no row is. */
  leaveRow(seconds: number, deadZone: number): HTMLElement | null {
    const step = this.setup?.step;
    if (step === undefined || this.setup?.leaveRow() !== true) return null;
    this.draw(seconds, deadZone);
    const row = step === 'brake' ? 'forward' : step === 'left' ? 'right' : step;
    return this.find(`[data-pad-row="${row}"] [data-menu="pad-row"]`);
  }

  /** One of this panel's own buttons, but for Back and Keep. `repeat`: the key behind the press is only held. */
  press(action: string, job: string | undefined, latches: boolean, repeat: boolean): void {
    const setup = this.setup;
    if (setup === null) return;
    if ((action === 'pad-wrong' || action === 'pad-over') && !this.sure(setup, action)) return;
    this.asked = null;
    if (action === 'pad-skip') this.skip(setup, repeat);
    else if (action === 'pad-use') setup.useIt();
    else if (action === 'pad-another') setup.another();
    else if (action === 'pad-any') setup.anyPad = true;
    else if (action === 'pad-wrong') { this.again = false; setup.findAgain(); }
    else if (action === 'pad-over') { this.again = false; setup.startOver(); }
    else if (action === 'pad-kind') { if (isAction(job)) setup.setSwitch(job, latches); }
    else if (action === 'pad-row' && (isAction(job) || job === 'forward' || job === 'brake' || job === 'right' || job === 'left')) {
      setup.askAgain(job);
      this.again = setup.step !== 'try';
    }
  }

  /** Every answer goes with one press only while there is none yet. */
  private sure(setup: PadSetup, action: string): boolean {
    if (setup.throttle === null) return true;
    if (this.asked?.action === action) return this.now - this.asked.at >= SURE_SECONDS;
    this.asked = { action, at: this.now };
    return false;
  }

  private skip(setup: PadSetup, repeat: boolean): void {
    // One sentence first: without HOP the controller is no use in a menu.
    if (setup.step === 'hop' && setup.actions.hop === undefined && !this.hopWarned) {
      this.hopWarned = setup.canSkip && setup.skipPressed(repeat);
    } else setup.skip(repeat);
  }

  /** Every frame. True when the button that had the focus went away, and the heading has it now. */
  draw(seconds: number, deadZone: number): boolean {
    const setup = this.setup;
    if (setup === null) return false;
    this.now = seconds;
    if (setup.step !== this.step) {
      this.step = setup.step;
      this.hopWarned = false;
      this.asked = null;
    }
    const trying = setup.step === 'try';
    if (trying || setup.step === 'find') this.again = false;
    if (setup.say !== this.said) { this.said = setup.say; this.saidAt = seconds; }

    const focused = document.activeElement;
    this.find('[data-pad="card"]').dataset.step = setup.step;
    show(this.find('[data-pad="device"]'), setup.step !== 'find');
    write(this.find('[data-pad="name"]'), setup.device || 'Controller');

    const counted = COUNTED.indexOf(setup.step === 'brake' ? 'forward' : setup.step === 'left' ? 'right' : setup.step);
    write(this.find('[data-pad="count"]'), counted < 0 || this.again ? '' : `${counted + 1} of ${COUNTED.length}`);
    write(this.find('[data-pad="question"]'), padQuestion(setup));
    const hint = this.find('[data-pad="hint"]');
    write(hint, this.asked !== null ? 'That clears every answer you gave. Press again to do it'
      : padHint(setup, seconds - this.saidAt, this.hopWarned));
    const tone = this.asked !== null || this.hopWarned || ['stays', 'taken', 'two-at-once', 'again', 'unsteady', 'unplugged'].includes(setup.say)
      ? 'warn' : setup.say === 'now-let-go' ? 'good' : 'plain';
    if (hint.dataset.tone !== tone) hint.dataset.tone = tone;

    const held = setup.say === 'stays' || setup.say === 'taken';
    const unsteady = !trying && (setup.say === 'unsteady' || setup.unsteady);
    const use = this.button('pad-use'), another = this.button('pad-another'), skip = this.button('pad-skip');
    show(use, setup.canUseIt);
    write(use, setup.say === 'taken' ? 'Use it here instead' : 'Use it anyway');
    show(another, held || unsteady);
    write(another, held ? 'Another one' : 'Try again');
    show(skip, setup.canSkip);
    write(skip, this.skipWords(setup));
    show(this.button('pad-any'), setup.step === 'find' && !setup.anyPad);
    show(this.button('pad-keep'), trying);
    show(this.button('pad-over'), trying);
    write(this.button('pad-over'), this.asked?.action === 'pad-over' ? 'Clear all?' : 'Start over');
    write(this.button('pad-wrong'), this.asked?.action === 'pad-wrong' ? 'Clear all?' : 'Wrong controller');
    // Beside "4 of 5", Back would read as the question before.
    write(this.button('pad-back'), setup.step === 'find' || this.again ? 'Back' : 'Cancel');
    show(this.find('[data-pad="try"]'), trying);
    this.drawUnseen(setup, 'brake', trying);
    this.drawUnseen(setup, 'left', trying);
    const withoutHop = trying && setup.actions.hop === undefined;
    show(this.find('[data-pad="without-hop"]'), withoutHop);
    this.find('[data-pad="card"]').dataset.withoutHop = String(withoutHop);
    if (trying) this.drawTry(setup, seconds, deadZone);

    const gone = focused instanceof HTMLElement && this.root.contains(focused) && focused.offsetParent === null;
    if (gone) this.heading.focus();
    return gone;
  }

  private skipWords(setup: PadSetup): string {
    if (this.hopWarned) return 'Skip HOP anyway';
    const lean = setup.step === 'brake' ? setup.throttle : setup.step === 'left' ? setup.steer : null;
    const has = isAction(setup.step) ? setup.actions[setup.step] !== undefined
      : lean === null || lean.kind === 'axis' || lean.minus !== null;
    return this.again && has ? 'Leave it as it was' : 'Skip';
  }

  /** The way that was only assumed. Until it was seen, Keep is not the loud button. */
  private drawUnseen(setup: PadSetup, which: 'brake' | 'left', trying: boolean): void {
    const shown = trying && setup.unseen(which);
    show(this.find(`[data-pad="unseen-${which}"]`), shown);
    this.find('[data-pad="card"]').dataset[which === 'brake' ? 'unseenBrake' : 'unseenLeft'] = String(shown);
    if (!shown) return;
    const lean = which === 'brake' ? setup.throttle : setup.steer;
    const missing = lean?.kind === 'pair';
    const braking = which === 'brake';
    write(this.find(`[data-pad="unseen-${which}-words"]`),
      missing ? (braking ? 'Nothing brakes yet.' : 'Nothing steers left yet.')
        : braking ? 'Not seen yet: braking.' : 'Not seen yet: steering left.');
    write(this.find(`[data-pad="unseen-${which}-note"]`),
      missing ? '' : braking ? 'Pull the stick back.' : 'Push the stick to the left.');
  }

  private drawTry(setup: PadSetup, seconds: number, deadZone: number): void {
    const lean = setup.tried === null ? { forward: 0, right: 0 } : leanOf(setup.tried, deadZone);
    const dot = this.find('[data-pad="dot"]');
    dot.style.setProperty('--dot-x', lean.right.toFixed(3));
    dot.style.setProperty('--dot-y', (-lean.forward).toFixed(3));
    for (const row of ROWS) {
      const node = this.find(`[data-pad-row="${row}"]`);
      const control = isAction(row) ? setup.actions[row] : undefined;
      const taught = row === 'forward' ? setup.throttle : row === 'right' ? setup.steer : null;
      const now = isAction(row) ? setup.tried?.buttons[SENT_AS[row]].pressed === true
        : Math.abs(row === 'forward' ? lean.forward : lean.right) >= LEAN_LIT;
      if (now) this.litUntil.set(row, seconds + LIT_SECONDS);
      const on = String((this.litUntil.get(row) ?? 0) > seconds);
      if (node.dataset.on !== on) node.dataset.on = on;

      const source = this.find(`[data-pad-row="${row}"] [data-pad="source"]`);
      write(source, taught !== null ? leanName(taught) : control !== undefined ? controlName(control) : 'nothing yet');
      source.classList.toggle('euc-key--empty', taught === null && control === undefined);
      if (!isAction(row)) continue;
      const kind = this.find(`[data-pad-row="${row}"] [data-pad="kind"]`);
      show(kind, control !== undefined && control.kind !== 'hat');
      for (const latches of ['false', 'true']) {
        const pressed = String(control !== undefined && String(control.latches) === latches);
        const option = this.find(`[data-pad-row="${row}"] [data-pad-latches="${latches}"]`);
        if (option.getAttribute('aria-pressed') !== pressed) option.setAttribute('aria-pressed', pressed);
      }
    }
  }

  private button(action: string): HTMLElement { return this.find(`[data-menu="${action}"]`); }

  /** The template is this file's own and never replaced, so what was found once stays right. */
  private find(selector: string): HTMLElement {
    let node = this.nodes.get(selector);
    if (node === undefined) {
      node = this.root.querySelector<HTMLElement>(selector)!;
      this.nodes.set(selector, node);
    }
    return node;
  }
}
