/*! EUC Thrills — (c) 2026 VibezZzCoder — MIT — https://github.com/VibezZzCoder/EUC-thrills */
import type { ActionState, PressedAction } from './actions.ts';

/**
 * Touch device layer: finger positions in, semantic actions out.
 *
 * There is no DOM here. `ui/touchControls.ts` owns the elements and pointer
 * events; this file owns what a gesture means, so the complete control mapping
 * remains headlessly testable.
 *
 * The floating stick carries the same two signed axes as desktop:
 *
 *   - up/down is forward lean and brake/reverse;
 *   - left/right is carve;
 *   - diagonal movement asks for both at once.
 *
 * The two riding buttons are deliberately literal desktop actions. CHARGE is
 * Shift (crouch while held) and HOP is Space (a one-shot on press). Pointer
 * identity still matters: a second finger must not steal a stick or release a
 * button that the first finger owns.
 *
 * **One thumb works both of them** (2.2.1), because the other one steers. So a
 * thumb may slide from one to the other: onto HOP it hops with the charge it
 * built, onto CHARGE it keeps HOP too, which is the no-feet air. And a charge
 * let go outlives the thumb for a moment, for the thumb that lifts and taps.
 */

/** Every distinct held or analog control the overlay offers. */
export type TouchControl = 'stick' | 'crouch' | 'hop' | 'swing';

/**
 * Shipped values live in `INPUT` in `src/data/tuning.ts`; these fallbacks keep
 * standalone tests honest. Lengths are CSS pixels, not device pixels.
 */
export const TOUCH_DEFAULTS = Object.freeze({
  /** Thumb travel from the floating origin to full intent on either axis. */
  stickTravelPx: 84,
  /** Slack around the floating origin before either axis responds. */
  stickDeadZonePx: 5,
  /** Shaping exponent, above 1 for fine control near the origin. */
  stickCurve: 1.35,
  /** How long a charge still counts for a hop after the thumb leaves CHARGE, seconds. */
  chargeKeepSeconds: 0.25,
});

export interface TouchInputOptions {
  /** Seconds, shared with the simulation clock. Injected so it is testable. */
  now(): number;
  /**
   * Current client width. Injected to keep this layer DOM-free while allowing
   * a floating origin near a phone edge to reach full sideways intent.
   */
  viewportWidth?(): number;
  /** Fired when either stick axis changes, so the overlay can move its knob. */
  onStickChange?(throttle: number, steer: number): void;
  /** Fired when a button goes down or comes up, so the overlay can light its ring. */
  onButtonsChange?(): void;
  /** See `TOUCH_DEFAULTS`. All optional; all destined for `INPUT`. */
  stickTravelPx?: number;
  stickDeadZonePx?: number;
  stickCurve?: number;
  chargeKeepSeconds?: number;
}

function pixels(value: number | undefined, fallback: number): number {
  if (value === undefined || !Number.isFinite(value) || value <= 0) return fallback;
  return value;
}

/** Normalise one signed thumb displacement into a signed -1..1 intent. */
export function axisFromDisplacement(
  displacementPx: number,
  travelPx: number,
  deadZonePx: number,
  curve: number,
): number {
  if (!Number.isFinite(displacementPx)) return 0;
  const magnitude = Math.abs(displacementPx);
  if (!(magnitude > deadZonePx)) return 0;
  const span = Math.max(1, travelPx - deadZonePx);
  const normalised = Math.min(1, (magnitude - deadZonePx) / span);
  const shaped = curve === 1 ? normalised : Math.pow(normalised, curve);
  return displacementPx < 0 ? -shaped : shaped;
}

export class TouchInput {
  private readonly state: ActionState;
  private readonly options: TouchInputOptions;

  private stickTravelPx: number;
  private readonly stickDeadZonePx: number;
  private readonly stickCurve: number;
  private readonly chargeKeepSeconds: number;
  private enabled = false;

  private stickPointer: number | null = null;
  private stickOriginX = 0;
  private stickOriginY = 0;
  private throttleValue = 0;
  private steerValue = 0;

  /** First pointer down owns each button until it comes up. One pointer can own two. */
  private readonly buttonPointers = new Map<TouchControl, number>();
  /** The button each of those pointers touched last: where a slide starts from. */
  private readonly lastTouched = new Map<number, TouchControl>();

  constructor(state: ActionState, options: TouchInputOptions) {
    this.state = state;
    this.options = options;
    this.stickTravelPx = pixels(options.stickTravelPx, TOUCH_DEFAULTS.stickTravelPx);
    this.stickDeadZonePx = pixels(options.stickDeadZonePx, TOUCH_DEFAULTS.stickDeadZonePx);
    this.stickCurve = options.stickCurve !== undefined && Number.isFinite(options.stickCurve)
      && options.stickCurve > 0
      ? options.stickCurve
      : TOUCH_DEFAULTS.stickCurve;
    this.chargeKeepSeconds = options.chargeKeepSeconds ?? TOUCH_DEFAULTS.chargeKeepSeconds;
  }

  get throttle(): number {
    return this.throttleValue;
  }

  get steer(): number {
    return this.steerValue;
  }

  get active(): boolean {
    return this.enabled;
  }

  setEnabled(enabled: boolean): void {
    if (this.enabled === enabled) return;
    this.enabled = enabled;
    if (!enabled) this.reset();
  }

  /** Scale the drawn stick and its two-axis throw together. */
  setScale(scale: number): void {
    const usable = Number.isFinite(scale) && scale > 0 ? scale : 1;
    this.stickTravelPx = pixels(this.options.stickTravelPx, TOUCH_DEFAULTS.stickTravelPx) * usable;
  }

  // -- Floating two-axis stick ---------------------------------------------

  /**
   * A finger landed in the stick zone. Its position becomes the origin.
   * Returns false when disabled or another pointer already owns the stick.
   */
  stickStart(pointerId: number, clientX: number, clientY: number): boolean {
    if (!this.enabled || this.stickPointer !== null) return false;
    this.stickPointer = pointerId;
    this.stickOriginX = clientX;
    this.stickOriginY = clientY;
    this.writeStick(0, 0);
    return true;
  }

  stickMove(pointerId: number, clientX: number, clientY: number): void {
    if (!this.enabled || this.stickPointer !== pointerId) return;
    const steerDisplacement = clientX - this.stickOriginX;
    const steer = axisFromDisplacement(
      steerDisplacement,
      this.steerTravel(steerDisplacement),
      this.stickDeadZonePx,
      this.stickCurve,
    );
    // Client Y grows down the screen; throttle grows forward, so the sign is
    // reversed. Pulling down therefore brakes and reverses from a standstill.
    const throttle = axisFromDisplacement(
      this.stickOriginY - clientY,
      this.stickTravelPx,
      this.stickDeadZonePx,
      this.stickCurve,
    );
    // The same thumb as one round push (NATURAL steering): one dead zone and one length, so a
    // slant is not bent toward the axes.
    const x = steerDisplacement / Math.max(1, this.steerTravel(steerDisplacement));
    const y = (this.stickOriginY - clientY) / Math.max(1, this.stickTravelPx);
    const far = Math.hypot(x, y), dead = this.stickDeadZonePx / Math.max(1, this.stickTravelPx);
    const push = far > dead ? Math.min(1, (far - dead) / Math.max(1e-6, 1 - dead)) / far : 0;
    this.writeStick(throttle, steer);
    this.state.setHand('touch', x * push, y * push);
  }

  stickEnd(pointerId: number): boolean {
    if (this.stickPointer !== pointerId) return false;
    this.stickPointer = null;
    this.writeStick(0, 0);
    return true;
  }

  // -- Desktop-equivalent action buttons ----------------------------------

  /**
   * A finger landed on a button.
   *
   * **Exhaustive rather than defaulted, and that is a bug fix.** Until M14 the
   * tail of this method was `else this.state.press('hop', …)`, which was correct
   * for two buttons and a trap for the third: a SWING button wired up through it
   * would light up, feel perfectly responsive, and jump the rider — with nothing
   * to type-check and nothing to see in a screenshot. The `never` arm below
   * turns "a control the overlay offers and this file forgot" from a silent
   * wrong action into a compile error.
   */
  buttonDown(control: TouchControl, pointerId: number): boolean {
    if (!this.enabled || control === 'stick' || this.buttonPointers.has(control)) return false;
    this.buttonPointers.set(control, pointerId);
    this.lastTouched.set(pointerId, control);
    switch (control) {
      case 'crouch':
        this.state.setHeld('crouch', true, 'touch');
        break;
      case 'hop':
        this.state.press('hop', this.options.now());
        // The same button read as a level, for M36's one-foot air (§36.5).
        // The press above is unchanged and still fires on the way down; this
        // is a second reading of the same finger, released by `buttonUp` —
        // which is where pointerup, pointercancel, lost capture and an element
        // removed from under a finger all arrive.
        this.state.setHeld('hopHeld', true, 'touch');
        break;
      case 'swing':
        this.state.press('swing', this.options.now());
        break;
      default: {
        const unhandled: never = control;
        throw new Error(`touch control ${String(unhandled)} has no action`);
      }
    }
    this.options.onButtonsChange?.();
    return true;
  }

  /** Whether a finger is holding this button now, wherever that finger is. */
  isDown(control: TouchControl): boolean {
    return this.buttonPointers.has(control);
  }

  /**
   * A finger that is holding a button is over this one now. Call it for every
   * move: only the first one onto the other button does anything, and the
   * ground between the two belongs to neither, so an unsteady thumb stays put.
   *
   * SWING takes no part, and a button another finger holds stays that finger's.
   */
  slideOnto(control: TouchControl, pointerId: number): boolean {
    if (!this.enabled || (control !== 'hop' && control !== 'crouch')) return false;
    const from = this.lastTouched.get(pointerId);
    if (from === undefined || from === control || from === 'swing') return false;
    const owner = this.buttonPointers.get(control);
    if (owner !== undefined && owner !== pointerId) return false;
    // Back onto a HOP it never let go of is a new press, as a tap would be.
    this.buttonPointers.delete(control);
    this.buttonDown(control, pointerId);
    if (control === 'hop') this.buttonUp('crouch', pointerId);
    return true;
  }

  /**
   * The wheel is on the ground with no hop under way. A thumb that slid from
   * HOP to CHARGE is on CHARGE alone from here: to charge the next hop, or to
   * sit. Cheap enough for every step.
   */
  settled(): void {
    const pointerId = this.buttonPointers.get('hop');
    if (pointerId !== undefined && this.lastTouched.get(pointerId) === 'crouch') this.buttonUp('hop', pointerId);
  }

  buttonUp(control: TouchControl, pointerId: number): void {
    if (this.buttonPointers.get(control) !== pointerId) return;
    this.buttonPointers.delete(control);
    if (this.lastTouched.get(pointerId) === control) this.lastTouched.delete(pointerId);
    if (control === 'crouch') {
      this.state.setHeld('crouch', false, 'touch');
      this.state.keepCharge(this.options.now() + this.chargeKeepSeconds);
    } else if (control === 'hop') this.state.setHeld('hopHeld', false, 'touch');
    this.options.onButtonsChange?.();
  }

  /** Let go of a button that is leaving the screen, whoever holds it. */
  releaseButton(control: TouchControl): void {
    const pointerId = this.buttonPointers.get(control);
    if (pointerId !== undefined) this.buttonUp(control, pointerId);
  }

  /** Release whatever this pointer owns, wherever it ended up. */
  releasePointer(pointerId: number): TouchControl | null {
    const last = this.lastTouched.get(pointerId);
    if (last === undefined) return this.stickEnd(pointerId) ? 'stick' : null;
    for (const [control, owner] of [...this.buttonPointers]) {
      if (owner === pointerId) this.buttonUp(control, pointerId);
    }
    return last;
  }

  /** Pause, quick reset, and camera view. */
  tap(action: PressedAction): void {
    if (!this.enabled) return;
    this.state.press(action, this.options.now());
  }

  /** Drop all private touch ownership and clear only this device's actions. */
  reset(): void {
    this.stickPointer = null;
    this.buttonPointers.clear();
    this.lastTouched.clear();
    this.writeStick(0, 0);
    this.state.clearDevice('touch');
    this.options.onButtonsChange?.();
  }

  dispose(): void {
    this.reset();
  }

  private writeStick(throttle: number, steer: number): void {
    if (throttle === 0 && steer === 0) this.state.setHand('touch', 0, 0);
    this.state.setAxes('touch', throttle, steer);
    if (throttle === this.throttleValue && steer === this.steerValue) return;
    this.throttleValue = throttle;
    this.steerValue = steer;
    this.options.onStickChange?.(throttle, steer);
  }

  /**
   * Keep full lock reachable when a thumb begins closer to a side of the
   * viewport than the normal stick throw. This is directional: the constrained
   * edge becomes slightly more sensitive, while the other direction and every
   * roomy landscape gesture retain the authored travel exactly.
   */
  private steerTravel(displacementPx: number): number {
    const width = this.options.viewportWidth?.();
    if (width === undefined || !Number.isFinite(width) || !(width > 0)) {
      return this.stickTravelPx;
    }
    const available = displacementPx < 0
      ? this.stickOriginX
      : width - this.stickOriginX;
    if (!Number.isFinite(available) || !(available > 0)) return this.stickTravelPx;
    return Math.min(this.stickTravelPx, Math.max(this.stickDeadZonePx, available));
  }
}
