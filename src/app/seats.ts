/*! EUC Thrills — (c) 2026 VibezZzCoder — MIT — https://github.com/VibezZzCoder/EUC-thrills */
import type { Vector3 } from 'three';
import type { CharacterId } from '../data/riders.ts';
import type { EucController, EucPose } from '../simulation/EucController.ts';
import type { Paddle } from '../simulation/paddle.ts';
import type { RidingRig } from '../render/ridingRig.ts';
import type {
  ChaseCamera,
  ChaseCameraInput,
  ChaseCameraState,
  ChaseCameraView,
} from '../render/chaseCamera.ts';
import type { CameraViewId } from '../render/cameraPresets.ts';
import type {
  CameraBlend,
  CinematicCamera,
  CinematicInput,
  CinematicState,
} from '../render/cinematicCamera.ts';
import type { RiderSource } from '../input/riderSource.ts';
import type { NaturalRider } from '../simulation/naturalBody.ts';
import type { AirPoser, PoseShares } from './airPoses.ts';
import type { GroundFoot } from './groundFoot.ts';
import type { OneFootPoseState } from './oneFootPose.ts';
import type { Hud } from '../ui/hud.ts';
import type { HudModel, HudView } from '../ui/hudModel.ts';
import type { Onboarding } from '../ui/onboarding.ts';
import type { LandedTrick, TrickLine } from '../ui/trickLine.ts';

/**
 * Which way a seat is looking at its own rider.
 *
 * Defined here rather than in `Game.ts` since M25 Phase 3, because it became
 * a property of a seat the moment `cameraCycle` started acting per seat. The
 * list of modes and the cycling stay in the composition root; this is only
 * the name of the thing a seat holds. **1.3.0 widened it to the eleven views
 * of `render/cameraPresets.ts`** (§50); `'chase'` and `'orbit'` keep their
 * names and meanings, the latter now labelled "Inspect".
 */
export type CameraMode = CameraViewId;

/**
 * The seat model — what "the player" becomes at M25 (docs/PLANS.md §25.3).
 *
 * A seat is one rider's slice of the game: who is steering it (`source`), the
 * controller that integrates that intent, the three poses the fixed step and
 * the render frame pass between them, the rig those poses are drawn onto, the
 * paddle that rider swings, and the small edge flags that only mean anything
 * per rider. Phase 0 held only the source; **Phase 1 moved the rest off
 * `Game`**, where every one of these existed as a singleton.
 *
 * **Type-only imports on purpose, so this module has no runtime imports at
 * all** — `verbatimModuleSyntax` erases every line above, including the one
 * naming `three`. A seat *refers* to render and simulation objects; it is not
 * one, and it constructs none of them. The composition root builds seats
 * (`Game.createSeat`), which is the same rule that puts every other `new` in
 * this project's app layer.
 *
 * **Phase 3 kept that promise for the camera and the HUD**: both are below,
 * because the screen genuinely splits and a half of it is a rider's own.
 *
 * What is deliberately **not** here, and where it goes instead:
 *
 *   - **Device lifecycle.** A seat reads its source and never clears it
 *     (§25.3): claims, resets and disconnects belong to the Phase 4 router.
 *     `promptDevice` stays singular on `Game` for the same reason — it
 *     answers "what has this machine seen", not "what is this seat holding",
 *     and it becomes a seat's own the moment claims exist.
 *   - **The world.** The scene, the sun and its one shadow cascade, the sky,
 *     the particle pools, the audio mix, the app state machine, the pause and
 *     every referee stay singular. Two riders share one world; the world does
 *     not become plural. The shadow cascade and the surround plane are moved
 *     *between* the two render passes rather than duplicated, which is what
 *     "one world, two windows" means inside a frame.
 */
export interface RiderSeat {
  /**
   * Where this seat's intent comes from.
   *
   * Read-only by design (§25.3): a seat samples and consumes, it never
   * clears devices or writes scripted values — that is lifecycle, owned by
   * the concrete `ActionState`'s holder today and by the Phase 4 router
   * later.
   */
  readonly source: RiderSource;

  /**
   * This seat's physics.
   *
   * **Not readonly, because a world swap replaces it.** `Game.installLevel`
   * builds a new `EucController` on the new plan's sampler for every seat, on
   * the same argument the sampler and the referees are rebuilt: a controller
   * outliving its plan carries the last route's hazards into this one's road.
   */
  controller: EucController;

  /** NATURAL steering and the rider's weight, one per human seat. */
  readonly natural: NaturalRider;

  /**
   * What this seat is drawn as.
   *
   * Not readonly for the sibling reason: `Game.installCharacter` disposes and
   * rebuilds the rig when the rider changes, because two characters are
   * different geometry rather than a recolour.
   */
  rig: RidingRig;

  /**
   * Who this seat is — M25 Phase 2.
   *
   * The id the rig above was built from, written only where the rig is
   * written so it cannot drift from the geometry. **Per seat rather than one
   * `Game.installedCharacter`**, because with a second rider that field
   * answers for the wrong person: `snapshotFor(1).rider.installed` would
   * report the player, which makes q68's distinct-characters rule not merely
   * unenforced but unobservable — and a spec that cannot see seat 1's
   * character cannot fail when seat 1 wears seat 0's.
   *
   * `Game.installedCharacter` survives beside it and is still seat 0's,
   * because it is the *options* answer — what the player last chose and what
   * `applyOptions` compares against. Seat 1's pick is session state that never
   * reaches `GameOptions` (§25.5 Phase 5), which is exactly why it lives here
   * and not there.
   */
  character: CharacterId;

  /**
   * The pose at the two most recent steps, and the interpolation between them.
   *
   * Three preallocated objects rather than three allocations per frame: at
   * 120 Hz simulation and 60 Hz rendering that would be 180 short-lived
   * objects a second, which is exactly the shape of garbage that shows up
   * months later as an unexplained periodic hitch. Per seat now, so two
   * riders cost six objects once rather than 360 a second.
   */
  readonly previousPose: EucPose;
  readonly currentPose: EucPose;
  readonly renderPose: EucPose;

  /**
   * This seat's one-foot air pose — M36 (`docs/PLANS.md` §36.5).
   *
   * **Beside the poses and deliberately not inside them.** The pose triple
   * above is what the controller writes; this is what the *held* Hop level
   * makes of the controller's air facts, stepped by `app/oneFootPose.ts` in
   * `Game.stepSeat` straight after the physics and never read by it — that is
   * §36.5's physical-equality contract, kept structurally: no `EucPose` field
   * carries the channel, so no controller, ghost or cop can. Per seat because
   * a held key is one rider's, and two riders' feet leave their pedals on
   * their own holds.
   *
   * The two numbers below are its interpolation history, the same pair every
   * other render-only channel keeps: the step writes `current`, the render
   * frame draws `lerp(previous, current, alpha)` through
   * `RidingRig.setTrickPose` **before** `apply`, so the gesture is never a
   * frame behind the pose it rides. Collapsed wherever the poses are
   * (`syncSeatPose`), zeroed wherever the rider is put somewhere
   * (`resetRiderTo`, `placeRider`, a re-dress), cancelled at every input door.
   */
  readonly oneFoot: OneFootPoseState;
  previousOneFoot: number;
  currentOneFoot: number;

  // -- Riding one-footed, sitting, and the held air poses — §52 ---------------
  //
  // Looks only, like the one-foot air. `currentOneFoot` above is the greater of
  // that air and `groundFoot.share`; the scorer reads `oneFoot`, so a foot held
  // out on the ground is never a one-foot air.
  readonly groundFoot: GroundFoot;
  readonly airPoser: AirPoser;
  /** The air poser's shares at the two latest steps, and what a frame draws. */
  readonly previousShares: PoseShares;
  readonly currentShares: PoseShares;
  readonly renderShares: PoseShares;

  /** The small name of a landed trick: what this rider was told lately. */
  readonly trickLine: TrickLine;
  /** A flight that came down since the last drawn frame, for the name line. */
  landedTrick: LandedTrick | null;
  /** The name on the glass now, and the simulation time it goes. */
  trickName: string;
  trickNameUntil: number;

  /** This seat's swing state — M14. The paddle is wielder-agnostic; a seat is a wielder. */
  readonly paddle: Paddle;
  /** Where this seat's paddle head is this render frame, in world space — M14. */
  readonly paddleHead: Vector3;
  /**
   * Which of this seat's swings has already landed on **each** rider — M26
   * Phase 3, one entry per victim since M37 (§37.3).
   *
   * **One swing lands on one rider once**, which is a disc's rule (§13 q21)
   * said for something that is not removed from the world by being hit. It
   * lives on the seat rather than on `Game` because it is only meaningful
   * beside the paddle that produced it: a guest who leaves and comes back gets
   * a new `Paddle` counting from zero, and a latch kept anywhere else would
   * still be holding a number that new paddle is about to reach.
   *
   * **Indexed by victim seat, and that is the whole of M37's change here.** A
   * single number meant one swing lands on one *person* once ever: the first
   * rider the sweep reached consumed the swing and everybody else it passed
   * through — on that step or on a later active one — was silently skipped.
   * §37.3 asks for de-duplication by attacker × swing × victim precisely so
   * that q171's "one swing that downs two riders earns two" can happen at all.
   * One array per seat, `COUCH_SEATS` long, so the victim's own index is the
   * subscript.
   *
   * `-1` is "no swing yet", which `Paddle.swingCount` never returns. Nothing
   * clears it and nothing has to: `swingCount` is monotonic and never reset
   * (`simulation/paddle.ts`), so a stale entry can only ever hold a number this
   * paddle has already passed — including after the seat it names is vacated
   * and filled by somebody new.
   */
  readonly lastRiderStrikeSwings: number[];

  /**
   * How many times each one-shot has been claimed by this seat. The
   * automation wire reads it, per seat, through `Game.snapshotFor`.
   *
   * **Every `PressedAction` needs a zero here and the map is typed loosely
   * enough not to say so.** `consumed[action] += 1` on a missing key
   * evaluates `undefined + 1`, which compiles, yields `NaN`, and survives the
   * harness's `?? 0` — so every `after − before === 1` assertion silently
   * reads false while the overlay shows `NaN`. `Game.createSeat` is the one
   * place the zeros are written; keep it exhaustive.
   */
  readonly consumed: Record<string, number>;

  /**
   * Throttle and steer from this seat's most recent step, so the render frame
   * need not resample. `sample()` allocates, and the step has already paid.
   */
  lastThrottle: number;
  lastSteer: number;
  /**
   * What the player's own hand asked for that step, for the first-ride hints.
   * The two above are what the wheel was given: under NATURAL a full turn at
   * speed is a small `steer`, and letting go is a soft brake.
   */
  askedThrottle: number;
  askedSteer: number;

  /** Previous crashed state, so the composition root can see this seat's edge. */
  wasCrashed: boolean;
  /**
   * The controller's stumble count as last seen by the fixed step, so the
   * composition root can see this seat's rising edge and fire the stumble
   * cue (M29 Phase 4, q112). Zeroed wherever a controller is born or a seat
   * is re-dressed, because a fresh controller starts at zero and an edge
   * measured against the old count would either fire on nothing or miss the
   * first real one.
   */
  lastStumbles: number;

  // -- The seat's half of the screen — M25 Phase 3 ---------------------------

  /**
   * This seat's chase camera, stepped at the fixed rate like its controller.
   *
   * **A whole `ChaseCamera`, not one shared camera aimed twice.** It carries a
   * second of accumulated state — yaw lag, arm length, height lag, landing
   * dip, crash frame — every field of it a first-order response to *this*
   * rider's motion. One instance re-aimed per pass would give both halves the
   * lag of whichever rider was drawn last.
   *
   * Two things must reach it that a bare `new ChaseCamera()` does not have,
   * and both are loops in the composition root rather than arguments here:
   * the occlusion probe (`Game.installLevel`, so the arm pulls in against
   * *this* level's geometry) and the F4 tuning push (`Game.applyTuning`) —
   * which is the Phase 1 follow-up's defect exactly, one object along.
   */
  readonly chase: ChaseCamera;

  /**
   * The camera at the two most recent steps, and the interpolation between
   * them — the same triple as the poses above, and for the same reason.
   */
  readonly previousCamera: ChaseCameraState;
  readonly currentCamera: ChaseCameraState;
  readonly renderCamera: ChaseCameraState;

  /** Where this seat's interpolated camera resolves to in world space. */
  readonly chaseView: ChaseCameraView;

  /**
   * This seat's camera input, filled from its pose and read immediately.
   *
   * **Per seat rather than one shared scratch struct.** The single shared
   * input was safe while one seat filled it and consumed it inside a single
   * statement; with two seats it stays safe only while that remains true of
   * every caller, present and future. One struct each costs two objects for
   * the life of a session and removes the invariant instead of documenting it.
   */
  readonly chaseInput: ChaseCameraInput;

  /** Which way this seat is looking. `cameraCycle` acts per seat — §25.5. */
  cameraMode: CameraMode;

  /** The diagnostic orbit's angle, at the two most recent steps. */
  orbitAngle: number;
  previousOrbitAngle: number;

  // -- The rider-relative views — 1.3.0 (§50) --------------------------------

  /**
   * The view this pane is actually drawing: `cameraMode`, except that a crash
   * from First-Person or Action draws the native chase's crash framing until
   * the rider is back up. Written only by the fixed step, which is where a
   * change between the two starts the local blend; never saved, never a choice.
   */
  shownMode: CameraMode;
  /**
   * This seat's own cinematic solver — its side choice, Director phase and
   * scratch. One per seat for the reason the chase camera is one per seat: it
   * carries accumulated state about *this* rider. Stepped only while a
   * cinematic view is shown; snapped onto the view on every entry.
   */
  readonly cinematic: CinematicCamera;
  readonly previousCinematic: CinematicState;
  readonly currentCinematic: CinematicState;
  readonly renderCinematic: CinematicState;
  /** This seat's cinematic input, filled from a pose and read immediately. */
  readonly cinematicInput: CinematicInput;
  /** The local blend between the last view drawn and the one now shown. */
  readonly cameraBlend: CameraBlend;
  /**
   * What this pane last drew — written at the end of `placeCamera`, read by
   * the next view change to seed its blend, the snapshot and F3.
   */
  readonly drawnView: ChaseCameraView;
  /** The rider the drawn view was framed around, so a blend can be held relative to him. */
  readonly drawnAt: { x: number; y: number; z: number };
  /** Whether `drawnView` holds a real frame yet; no blend is seeded from nothing. */
  drawnValid: boolean;
  /**
   * The view the last return pane was written for (`writeReturnPane`), so
   * its half-angle takes the same trim rule the camera does.
   */
  paneMode: CameraMode;
  /** Scratch for the selected view resolved at the fixed step (`writeReturnPane`). */
  readonly stepView: ChaseCameraView;
  /** Simulation time until which the HUD names the view just chosen, s. */
  cameraNoticeUntil: number;

  /**
   * This seat's HUD, or `null` when the seat has no half of the screen.
   *
   * **Seat 0 always has one; seat 1's exists only while seat 1 does.** The DOM
   * is the reason it is nullable rather than always present and hidden: two
   * `.euc-hud` roots in the document break every Playwright locator naming
   * that class — loudly, which is the good kind — and a permanently mounted
   * second HUD would break them in single-player too, where nothing is split.
   */
  hud: Hud | null;

  /**
   * The dwell timers behind this seat's HUD — warnings, off-route, splits.
   *
   * Per seat because every field it holds is a latch on *this* rider's
   * situation. One shared model would let the second player's tilt-back
   * warning reset the first player's dwell, and the visible symptom would be
   * a warning that flickers when somebody else rides badly.
   */
  readonly hudModel: HudModel;

  /**
   * This seat's first-ride prompts.
   *
   * **Seat 1 starts from an empty seen set and never writes one back.** P2 may
   * be a genuine first-timer even on a machine whose owner finished the
   * sequence months ago, so the prompts have to be offered; and their progress
   * is session state, so it must never reach `GameOptions.seenPrompts` — the
   * same options firewall that keeps seat 1's character out of the saved
   * record (§25.5 Phase 5).
   */
  readonly onboarding: Onboarding;

  /** What this seat's HUD last resolved to, for the automation wire. */
  hudView: HudView;
  /** The prompt this seat is being shown, or `null`. */
  hudPrompt: string | null;

  /**
   * Whether this seat hopped since its HUD last updated.
   *
   * A step-rate edge consumed at the frame rate, so it cannot be read off the
   * pose: several steps happen per frame and the hop is over before the frame
   * arrives. Per seat since Phase 3 — it was gated on `ownsTheFrame` at Phase
   * 2 precisely so a second player's hop could not retire the player's prompt,
   * and the honest version of that guard is that it retires their own.
   */
  hoppedSinceHudUpdate: boolean;

  // -- The chase room's seat facts — M39 Part P (§39.6b.3b) -------------------

  /**
   * Whose body this seat's camera is following while its own rider is out of
   * the room, or `null`/absent for its own rider — q216, q226.
   *
   * **Only a busted outlaw in a couch chase ever holds a target.** He stays on
   * the couch and in the room (one out, the rest ride on), his rig is hidden
   * and out of contact, and his pane is still his, so it has to look at
   * *somebody*: the nearest standing outlaw when he goes down (Game picks that
   * with positions), then whatever `nextSpectateTarget` answers on each
   * camera-cycle press. Optional; absent or `null` means the seat's own
   * rider. Written by Game's `watch` and cleared by `releaseChaseSeats`; read
   * by `followedPose` (the step, the render and `refreshRoomPanes`),
   * `cycleSpectate`, the out-beat loop in `stepChaseWatchers` and the QA
   * snapshot.
   *
   * Session state like `character`: it never reaches `GameOptions`.
   */
  spectating?: SpectateTarget | null;
}

/**
 * Which side of the chase rule a seat is on — M39 Part P (§39.6b.3b, q215).
 *
 * Up to three outlaws against one cop slot, and a human takes the cop slot by
 * picking Officer Dorkins on the join wheel. So the role is **derived from the
 * seat's character and never stored**: a stored role could disagree with the
 * rig the seat is drawn as, and the whole couch would then argue with what it
 * can see. Outside a couch chase no seat can hold the cop (`rosterForRide`
 * re-deals him before anything is written), so every seat reads `'outlaw'`.
 */
export type SeatRole = 'outlaw' | 'cop';

/** `'cop'` exactly when the seat wears Officer Dorkins (q215); everybody else is an outlaw. */
export function seatRole(character: CharacterId): SeatRole {
  return character === 'cop' ? 'cop' : 'outlaw';
}

/**
 * What a busted outlaw's camera can be following — q226.
 *
 * A seat index for a body another seat rides (a standing outlaw, or the human
 * cop), a pursuer index for a CPU Dorkins. Two kinds rather than one number
 * because the two lists are indexed separately (`Game.seats`, the room's
 * pursuers) and a bare index would be a seat on one press and a cop on the
 * next.
 */
export type SpectateTarget =
  | { readonly kind: 'seat'; readonly index: number }
  | { readonly kind: 'pursuer'; readonly index: number };

/**
 * Where the spectator's cycle order puts a target: standing outlaw seats
 * first, by seat index, then the cop (the human cop's seat, or each CPU
 * pursuer by index). A number rather than a list position, so a target that
 * has just left the list (an outlaw who went down while being watched) still
 * has a place to step on from.
 */
function spectateRank(target: SpectateTarget, copSeat: number): number {
  if (target.kind === 'pursuer') return 1_000 + target.index;
  return target.index === copSeat ? 1_000 : target.index;
}

/**
 * The camera-cycle press for a busted outlaw — q226 ("the nearest standing
 * outlaw; the camera press cycles to the next standing body, the cop last").
 *
 * The cycle is: every standing outlaw seat ascending (never `self`, who is the
 * one watching), then the cop — the human cop's seat when `copSeat` is a seat,
 * else each standing CPU pursuer ascending (`copSeat` −1) — and then round
 * again. `current` null starts at the first entry. A `current` that is no
 * longer in the cycle (the outlaw he was watching went down too) steps to the
 * first entry after where it stood rather than jumping back to the start, so a
 * press still reads as "next". Null only when there is nobody left standing to
 * watch, which is the moment the room has ended anyway.
 *
 * Game picks the *first* target with positions (the nearest standing outlaw);
 * this only cycles, so it stays a pure function of indices. Called on a button
 * press, never per step, so the small list it builds is not a hot allocation.
 */
export function nextSpectateTarget(
  current: SpectateTarget | null,
  self: number,
  standingOutlawSeats: readonly number[],
  copSeat: number,
  standingPursuers: readonly number[],
): SpectateTarget | null {
  const cycle: SpectateTarget[] = [];
  for (const seat of [...standingOutlawSeats].sort((a, b) => a - b)) {
    if (seat === self || seat === copSeat) continue;
    if (cycle.some((entry) => entry.index === seat)) continue;
    cycle.push({ kind: 'seat', index: seat });
  }
  if (copSeat >= 0) {
    if (copSeat !== self) cycle.push({ kind: 'seat', index: copSeat });
  } else {
    for (const pursuer of [...standingPursuers].sort((a, b) => a - b)) {
      if (cycle.some((entry) => entry.kind === 'pursuer' && entry.index === pursuer)) continue;
      cycle.push({ kind: 'pursuer', index: pursuer });
    }
  }
  if (cycle.length === 0) return null;
  if (current === null) return cycle[0];

  const at = cycle.findIndex((entry) => entry.kind === current.kind && entry.index === current.index);
  if (at >= 0) return cycle[(at + 1) % cycle.length];
  const rank = spectateRank(current, copSeat);
  return cycle.find((entry) => spectateRank(entry, copSeat) > rank) ?? cycle[0];
}
