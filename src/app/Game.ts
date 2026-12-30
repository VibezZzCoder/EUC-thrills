/*! EUC Thrills — (c) 2026 VibezZzCoder — MIT — https://github.com/VibezZzCoder/EUC-thrills */
import { preparePopulationWorld, preparePopulationWorldSteps, recordWorldIdOf } from './populationWorld.ts';
import { driveSteps, runSteps, type Steps } from '../shared/preparationSteps.ts';
import { createBootSlicer } from './bootSlicer.ts';
import type { LoadingScreen } from '../ui/loadingScreen.ts';
import type { PopulationPlan } from '../level/populationPlan.ts';
import { populationRoster } from '../level/populationDensity.ts';
import { densityLayerFor } from './populationDensityTier.ts';
import { pricedPopulationRoster } from '../render/pricedPopulation.ts';
import { POPULATION, POPULATION_DENSITY, POPULATION_OCCUPANT, RIDER_CONTACT } from '../data/tuning.ts';
import type { RiderOccupancyPose } from '../shared/riderOccupancy.ts';
import { PopulationPhysicalCertificates } from '../simulation/populationPhysicalCertificates.ts';
import { PopulationCompactAnticipationHistory, type CompactAnticipationOwner, type CompactOwnerComponent } from '../simulation/populationCompactAnticipation.ts';
import { commitPopulationPhysicalTransaction } from '../simulation/populationPhysicalTransaction.ts';
import { PopulationOwnerSerialHistory } from '../simulation/populationOwnerSerials.ts';
import { RD_PELVIS } from '../simulation/ragdoll.ts';
import { populationPhysicalReactionAllowed } from '../simulation/populationPhysicalReactionAdmission.ts';
import { resolvePopulationCompoundMotionBatch } from '../simulation/populationCompound.ts';
import { PopulationSimulation, createPopulationPresentationSnapshot, type PopulationFootprint, type PopulationOccupant,
  type PopulationReservation, type PopulationContact } from '../simulation/population.ts';
import type { EucDynamicWorld, EucPreparedStep } from '../simulation/EucController.ts';
import { StreetLoops } from '../simulation/streetLoops.ts';
import * as THREE from 'three';
import {
  INSPECTION_CAMERA, CINEMATIC_CAMERA, CAMERA, CHALLENGE, CHASE, CONTACT, EUC, INPUT, KNOCKABOUT, RIDER, TARGET,
  RENDER, SIMULATION, TRICK_GLASS, TRICK_RUN, WHEEL,
} from '../data/tuning.ts';
import { LiveTuning } from '../data/liveTuning.ts';
import { GameRenderer } from '../render/Renderer.ts';
import { createRidingRig, pedalEdgeWorld, type RidingRig } from '../render/ridingRig.ts';
import { machineForCharacter } from '../data/machines.ts';
import { machineLook } from '../render/machineLook.ts';
import { riderLook } from '../render/riderLook.ts';
import {
  DEFAULT_CHARACTER,
  characterSpec,
  rideStyleFor,
  type CharacterId,
  type CrashVoiceId,
  type PlayableCharacterId,
} from '../data/riders.ts';
import type { RideStyle } from '../data/rideStyles.ts';
import {
  ChaseCamera,
  copyChaseCameraState,
  createChaseCameraState,
  createChaseCameraView,
  lerpChaseCameraState,
  resolveChaseView,
  type ChaseCameraInput,
  type ChaseCameraView,
  type OcclusionProbe,
} from '../render/chaseCamera.ts';
import {
  CAMERA_VIEW_LABELS,
  CINEMATIC_PROFILES,
  DEFAULT_CAMERA_VIEW,
  isCameraViewId,
  isCinematicView,
  nextCameraView,
} from '../render/cameraPresets.ts';
import {
  CinematicCamera,
  applyCameraBlend,
  beginCameraBlend,
  cameraBlendWeight,
  copyCinematicState,
  createCameraBlend,
  createCinematicInput,
  createCinematicState,
  endCameraBlend,
  lerpCinematicState,
  resolveCinematicView,
  stepCameraBlend,
  type CinematicInput,
} from '../render/cinematicCamera.ts';
import {
  DEFAULT_LEVEL,
  DEFAULT_SEED,
  MAX_SEED_LENGTH,
  ROUTE_SEED_SPACE,
  createLevel,
  createLevelSteps,
  normaliseSeed,
  requestRoute,
  requestRouteSteps,
  routeSeedFrom,
  type LevelId,
} from '../level/levels.ts';
import type { Checkpoint, LevelPlan } from '../level/plan.ts';
import { trickZoneAt } from '../level/trickZones.ts';
import { topSpeedPreset } from '../simulation/topSpeedPreset.ts';
import type { TerrainView } from '../render/terrain.ts';
import type { PresentationRecipeId } from '../render/presentation.ts';
import { SURFACE_IDS } from '../data/surfaces.ts';
import {
  ActionState,
  GLOBAL_PRESSED_ACTIONS,
  NEUTRAL_ACTIONS,
  PRESSED_ACTIONS,
  type ActionSnapshot,
  type PressedAction,
  type ScriptedActions,
} from '../input/actions.ts';
import { KeyboardInput } from '../input/keyboard.ts';
import { GamepadInput } from '../input/gamepad.ts';
import { PadSetup } from '../input/padSetup.ts';
import { TaughtPadSource } from '../input/taughtSource.ts';
import { TaughtPadStore } from './taughtPads.ts';
import { TouchInput } from '../input/touch.ts';
import {
  InputRouter,
  KEYBOARD_DEVICE,
  padDeviceId,
  padIndexOf,
  type DeviceId,
} from '../input/inputRouter.ts';
import type { RiderSource } from '../input/riderSource.ts';
import { NaturalRider } from '../simulation/naturalBody.ts';
import {
  nextSpectateTarget,
  seatRole,
  type CameraMode,
  type RiderSeat,
  type SpectateTarget,
} from './seats.ts';
import {
  cancelOneFoot,
  createOneFootPose,
  oneFootQualifiedThisFlight,
  resetOneFoot,
  stepOneFootFromController,
  type OneFootStateName,
} from './oneFootPose.ts';
import { AirPoser, createPoseShares, mixPoseShares, type PoseShares } from './airPoses.ts';
import { FirstRamp } from './firstRamp.ts';
import { GroundFoot } from './groundFoot.ts';
import { TouchControls } from '../ui/touchControls.ts';
import { BINDINGS, boundCodes, keyLabel, resolveBindings, type BindableAction } from '../input/bindings.ts';
import { TRICK_LINE, TrickLine } from '../ui/trickLine.ts';
import { TrickList, type TrickListView } from '../ui/trickList.ts';
import {
  EucController,
  copyPose,
  createPose,
  lerpPose,
  type EucPose,
  type EucSnapshot,
  type Spawn,
} from '../simulation/EucController.ts';
import { clamp, lerp, wrapAngle } from '../shared/maths.ts';
import { HazardField } from '../simulation/hazards.ts';
import { SoftBodyField } from '../simulation/softBodies.ts';
import { LaunchPadField, NO_LAUNCH_PADS } from '../simulation/launchPadField.ts';
import { cityLaunchPads, launchPadFinderRuns, type LaunchPadSite } from '../level/launchPadSites.ts';
import { effectiveState as launchPadEffectiveState, launchPadsLive } from './launchPadMode.ts';
import {
  DUEL_LATERAL_METRES,
  SLOT_LATERAL_METRES,
  SLOT_MIN_SEPARATION_METRES,
  raceGridSlot,
  spawnSlot,
} from '../simulation/spawnSlots.ts';
import { ContactRoom, type ContactBody, type ContactRider, type ContactTuning } from '../simulation/contact.ts';
import {
  Paddle,
  type HittableSet,
  type HittableVolume,
  type SwingPhase,
} from '../simulation/paddle.ts';
import { TargetField, sweptBodyHitsTarget } from '../simulation/targets.ts';
import {
  KnockaboutMatch,
  type MatchEvent,
  type MatchResult,
  type MatchState,
} from '../simulation/knockaboutMatch.ts';
import {
  GROUP_SPAWN_COUNTS,
  groupObstaclesFrom,
  groupSeparation,
  groupSpawns,
  type GroupSpawnResult,
} from '../simulation/groupSpawn.ts';
import { StrikeBatch, type StrikeParticipant } from '../simulation/strikeBatch.ts';
import {
  ChaseRoom,
  cpuPackSize,
  roomSpec,
  type ChaseDemand,
  type ChaseEvent,
  type ChaseOutcome,
  type ChasePhase,
  type ChaseRoomInput,
  type ChaseRoomState,
  type OutlawStatus,
  type PursuerPhase,
  type PursuerRole,
} from '../simulation/chase.ts';
import { COP_WHEEL_TUNING, CpuRider, type CapReason, type CpuView } from '../simulation/cpuRider.ts';
import {
  planRegroup,
  regroupFloor,
  type RegroupJudge,
  type RegroupRefusals,
} from '../simulation/copRegroup.ts';
import {
  bearingTo,
  chooseIntercept,
  choosePatrolPosts,
  choosePostReturn,
  followLine,
  framedByAnyPane,
  INTERCEPT_WAKE_MARGIN_METRES,
  packmateBands,
  packmatePositions,
  postHoldSlope,
  type PackBody,
  type PatrolPost,
  type PatrolPosts,
} from '../simulation/copPack.ts';
import { buildRouteField, type RouteBlocker, type RouteField } from '../simulation/routeField.ts';
import {
  RouteSpine,
  createSpineLocation,
  createSpineSample,
  type SpineLocation,
  type SpineSample,
} from '../simulation/routeSpine.ts';
import type { ChaseRecordsStore, ChaseRecord } from './chaseRecords.ts';
import { PlanTerrainSampler, paintedSurfaces } from '../simulation/planSampler.ts';
import { createGroundSample, type SurfaceId } from '../simulation/world.ts';
import { AudioEngine, type AudioSnapshot, parseLatencyHint } from '../audio/AudioEngine.ts';
import { environmentAudioEmitters } from './environmentAudio.ts';
import { populationAudioEmitters, updatePopulationAudio } from './populationAudio.ts';
import { SAMPLE_URLS } from '../audio/samples.ts';
import type { BusVolumes } from '../audio/mix.ts';
import { FixedStepLoop, createBrowserScheduler, type FrameSample, type LoopStats } from './loop.ts';
import { FrameProfiler, type ProfileReport } from '../diagnostics/profile.ts';
import { DebugOverlay, type DebugContext, type DebugChasePursuer } from '../diagnostics/DebugOverlay.ts';
import { TuningPanel } from '../diagnostics/TuningPanel.ts';
import { ScreenNotice } from '../ui/notice.ts';
import type { BootCache } from '../platform/bootCache.ts';
import { readBootCity, saveBootCity } from './bootCity.ts';
import { SafeStorage } from '../platform/storage.ts';
import {
  OptionsStore,
  deviceDefaults,
  frameRateCap,
  type GameOptions,
  type OrdinaryQuality,
  type QualityLevel,
  type Steering,
} from './options.ts';
import { createBests, otherSteeringNote, type Bests } from './bests.ts';
import {
  ULTRA_NOT_WANTED,
  ULTRA_SWITCH_PAINT_FRAMES,
  ULTRA_SWITCH_SETTLE_FRAMES,
  multiplayerAfter,
  qualityStateFor,
  resolveRenderTier,
  returnTierAfter,
  ultraFaultFrom,
  ultraKitOverrideFrom,
  qualitySwitchFor,
  ultraToggleTarget,
  type QualityStateView,
  type RenderTierInput,
  type UltraLiveState,
} from './renderTier.ts';
import { readUltraLive } from '../render/ultra/ultraLighting.ts';
import type {
  BuildRecipeId,
  UltraFaultPlant,
  UltraKitOverride,
} from '../render/ultra/ultraTypes.ts';
import type { RecordsStore, RouteRecord } from './records.ts';
import type { KnockaboutRecordsStore, KnockaboutRecord } from './knockaboutRecords.ts';
import { AppState, isRideState, type AppStateId } from './appState.ts';
import {
  ChallengeRun,
  type ChallengeEvent,
  type ChallengeResult,
  type ChallengeState,
} from '../simulation/challenge.ts';
import {
  TrackDayRun,
  type TrackDayEvent,
  type TrackDaySessionResult,
  type TrackDayState,
} from '../simulation/trackDay.ts';
import {
  RaceRun,
  type RaceEvent,
  type RaceResult,
  type RaceRiderInput,
  type RaceState,
} from '../simulation/raceRun.ts';
import {
  clearTrickFacts,
  createTrickFacts,
  type TrickFacts,
  type TrickTally,
} from '../simulation/trickEvents.ts';
import {
  TrickRun,
  type TrickBookState,
  type TrickRunPhase,
  type TrickRunResult,
} from '../simulation/trickRun.ts';
import type { TrickRecordsStore, TrickRecord } from './trickRecords.ts';
import {
  GhostPlayer,
  GhostRecorder,
  createGhostSample,
  decodeGhost,
  encodeGhost,
  type GhostSample,
} from '../simulation/ghost.ts';
import { Hud } from '../ui/hud.ts';
// M42 (Builder D): the frame-rate counter and the question barks.
import { FrameRateMeter } from '../ui/frameRateMeter.ts';
import { BarkModel, BarkRoom, type BarkActor, type BarkFrame } from '../ui/barkModel.ts';
import { quietNow } from './barkQuiet.ts';
import { BarkView, bubbleHidden, candidateHidden, ndcToPane } from './barkView.ts';
import { IdlePane } from '../ui/idlePane.ts';
import {
  CHASE_TOUCH_NOTE,
  chaseRoomResults,
  oneCopBestNote,
  type ChaseCardCop,
  type ChaseCardOutlaw,
  type ChaseRoomResultsInput,
} from '../ui/chaseRoomCard.ts';
import { createCopRidingRig } from '../render/copRider.ts';
import {
  HudModel,
  formatDelta,
  formatRunTime,
  formatSpeedPair,
  glassBusy,
  type ChaseCopHudInput,
  type ChaseSpectatorStatus,
  type HudInput,
  type HudView,
  type LapFlash,
  type TrickRunHudInput,
} from '../ui/hudModel.ts';
import {
  Menus,
  qualityBusyWords,
  type CouchSeatView,
  type CouchSpare,
  type MenuScreen,
  type ResultsRow,
  type ResultsTable,
  type ResultsView,
  type TricksCounts,
  type RoutePurpose,
  type CouchBlockReason,
  type RouteStatus,
} from '../ui/menus.ts';
import {
  COUCH_RIDE_LABELS,
  COUCH_SEATS,
  DEFAULT_COUCH_RIDE,
  couchEligible,
  cycleSeatCharacter,
  guestBeside,
  guestRoster,
  isCouchRide,
  rosterForRide,
  type CouchRide,
} from './couch.ts';
import {
  isTitleStage,
  TRICK_RUN_DESTINATION,
  isTrackVenueId,
  isVenueId,
  offersTrickRun,
} from './venues.ts';
import { paneGridFor } from '../shared/paneGrid.ts';

/**
 * The two answers the pause menu's mode switch takes for "what can this world
 * not become" — the owner's 2026-08-27 ride.
 *
 * Frozen module constants rather than literals at the call site, because the
 * common one is built on every pause and neither is allowed to be edited by
 * the screen it is handed to.
 */
const NO_RIDES_BLOCKED: readonly CouchRide[] = Object.freeze([]);
const KNOCKABOUT_ONLY: readonly CouchRide[] = Object.freeze(['knockabout']);

/**
 * One bout's accepted group start — M37 §37.4, q170.
 *
 * What `simulation/groupSpawn.ts` decided, kept for as long as the bout lasts
 * so that a quick reset can put one rider back without re-drawing the pack.
 * The three numbers beside the poses are the QA snapshot's: a spec that can
 * see the seed, the candidate it accepted and the closest two riders ended up
 * can reproduce the pack and check the weapon against it, which is the only
 * way "nobody blames the spawn" is a measurement rather than a screenshot.
 */
interface MatchPlacement {
  /** The pack, index-for-index with the seats. */
  readonly spawns: readonly LevelPlan['spawn'][];
  /** The match-placement seed this pack was drawn with. */
  readonly seed: string;
  /** Which candidate of the bounded search was accepted. */
  readonly candidate: number;
  /** The closest unordered pair in the accepted pack, metres. */
  readonly minPairClearance: number;
}

/**
 * The one-shots a room may still reach while a start is frozen — M37 §37.4.
 *
 * §37.4 asks for input polling, any-seat pause/mute and disconnect handling to
 * stay live through the count, and pause and mute are exactly
 * `GLOBAL_PRESSED_ACTIONS` — the two intents that belong to the machine rather
 * than to a rider (`input/actions.ts`). Derived from the two existing exports
 * rather than written out again, so a third global one-shot cannot arrive in
 * one list and be missed in the other, and in `PRESSED_ACTIONS`' own order.
 */
const FROZEN_PRESSED_ACTIONS: readonly PressedAction[] =
  Object.freeze(PRESSED_ACTIONS.filter((action) => GLOBAL_PRESSED_ACTIONS.has(action)));

/**
 * The results table's original words, which are still the right ones for the
 * two modes that are actually splits measured against a record.
 *
 * A shared constant because the timed run has two return sites — a finished
 * run and the empty card a results screen reached with nothing behind it shows
 * — and a mode whose two cards disagreed about what its own table is would be
 * a worse bug than the one `ResultsTable` was written to fix.
 */
/**
 * The race's own words — M27 Phase 3.
 *
 * `data-compare` is empty because the rows are measured against nothing
 * stored: a couch race keeps no records (q92), so a "vs best" column would be
 * a heading over a column that can never have anything in it. M26 Phase 6's
 * lesson, applied before the card shipped rather than after somebody read it.
 */
/**
 * What one standings row says beside a rider's name — M27 Phase 4.
 *
 * Three answers, and each is the most useful thing that is true at the time: a
 * finished rider gets their gap (or `Winner`), a rider still out gets the lap
 * they are on, and a grid nobody has left yet gets nothing at all — a column of
 * `Lap 1 / 3` before GO is furniture.
 *
 * A free function beside the composition root rather than a method, because it
 * composes words: the *choice* of which fact to show is the card's, and
 * `ui/idlePane.ts` is handed the answer already made (M12's rule, applied to a
 * row rather than to a sentence).
 */
function raceStandingDetail(rider: RaceState['riders'][number], laps: number): string {
  if (rider.finished) {
    const gap = rider.gapSeconds ?? 0;
    return gap > 0 ? `+${gap.toFixed(2)}` : 'Winner';
  }
  return rider.lap > 0 ? `Lap ${rider.lap} / ${laps}` : '';
}

const RACE_TABLE: ResultsTable = Object.freeze({
  caption: 'Finishing order',
  label: 'Position',
  value: 'Race time',
  delta: 'Gap',
  // The fourth column §27.4 asks for. It is the one figure on this card that
  // belongs to a rider rather than to the race, and it is what a room actually
  // argues about after the order is settled.
  extra: 'Best lap',
});

/**
 * The wide bout's four columns — M37 §37.5.
 *
 * **Place · Rider · Knockdowns · Targets, out of a four-column table that has
 * three headings and a fourth.** The row's own `<th scope="row">` is
 * `1. Trollina`, so Place and Rider are one column and one heading — the
 * finishing-order card's own arrangement, and the reason a screen reader
 * announces "1. Trollina, knockdowns, 5" rather than three unlabelled figures.
 *
 * `delta` is empty because nothing on this card is measured against anything: a
 * couch session keeps no records (q77), and M26 Phase 6's finding is that a
 * heading over a column of blanks is the defect rather than a smaller version
 * of it. The stylesheet takes the column's width away on the same attribute.
 */
const MATCH_TABLE: ResultsTable = Object.freeze({
  caption: 'Match summary',
  label: 'Place',
  value: 'Knockdowns',
  delta: '',
  extra: 'Targets',
});

/**
 * The Trick Run's own three words — M38 §38.5.
 *
 * "Trick / Count / Points", and M26 Phase 6's rule is why they are here rather
 * than inherited: the table below a results summary speaks the mode's own
 * vocabulary, and this card's rows are not checkpoints, not times and not
 * measured against a best.
 *
 * `delta` carries **Points** rather than a comparison, which is the one place
 * this table bends `data-compare`'s usual meaning and does it deliberately:
 * the alternative is a third column with no heading over it, which is the
 * exact defect that type's own header records.
 */
const TRICK_RUN_TABLE: ResultsTable = Object.freeze({
  caption: 'Run breakdown',
  label: 'Trick',
  value: 'Count',
  delta: 'Points',
});

/** The couch card's rows are seats in seat order, with no comparison at all. */
const COUCH_TRICK_RUN_TABLE: ResultsTable = Object.freeze({
  caption: 'Scores',
  label: 'Player',
  value: 'Points',
  delta: '',
});

/**
 * What the pause card's one session-ending control says, per mode.
 *
 * The words are here rather than in `ui/menus.ts` for the reason the venue id
 * crosses as an id: two modes share one slot, and which of them is paused is
 * this file's fact. The screen still owns how a button is drawn.
 */
const TRACK_DAY_END_WORDS = Object.freeze({
  label: 'End session',
  note: 'Pit in and see your best lap',
});

const TRICK_RUN_END_WORDS = Object.freeze({
  label: 'End run',
  note: 'Stop the clock. An unfinished run sets no best',
});

const SPLITS_TABLE: ResultsTable = Object.freeze({
  caption: 'Splits',
  label: 'Checkpoint',
  value: 'Time',
  delta: 'vs best',
});
import { loudestWarning, nearestCutout, type RiderWarningState } from './riderMix.ts';
import { PausedViewGate, type PausedViewFrame, type PausedViewStats } from './pausedView.ts';
import { createNearSolids, measureNearSolids } from './nearSolids.ts';
import { Onboarding, type PromptDevice } from '../ui/onboarding.ts';
import { shareableWorldLink } from './shareLink.ts';
import { PROVENANCE } from '../data/provenance.ts';

/**
 * The game object, and the QA bridge that hangs off it.
 *
 * M1 built the machinery every later milestone tunes against: one fixed-step
 * loop, one input abstraction, one measurement window, and one way for an
 * automated browser to drive all of it. M2 puts the EUC controller inside it,
 * which is the point all of that machinery existed for — `step` advances the
 * controller and `render` interpolates between the two most recent poses, so
 * the loop's central claim ("simulation is fixed-step, rendering interpolates")
 * is now made about the thing the game actually is.
 *
 * M3 adds the chase camera to the same arrangement. Its smoothed state is
 * stepped inside `step` and interpolated inside `render`, exactly as the
 * rider's pose is, so `advance(n)` reaches a named camera state as
 * deterministically as it reaches a named rider state — which is the only
 * reason a frozen screenshot of a camera transient means anything. The camera
 * maths itself lives in `render/chaseCamera.ts` and contains no three.js; this
 * file is the only place the result becomes a `PerspectiveCamera`.
 *
 * **The bridge is durable tooling, not a debug leftover** (master starter
 * 16.1). It ships. An automated browser throttles and defers, so a test that
 * waits on wall-clock time for the simulation to reach a state is a test that
 * either flakes or lies; `advance()` steps the real update path a known number
 * of times and forces a draw, and `loop.setRunning(false)` freezes simulation
 * while rendering continues, which is what makes a transient capturable at all.
 */

/**
 * Which camera is showing. `C` cycles them.
 *
 * `chase` is the game's camera and the only acceptance view — a pose or a
 * framing is only proven readable from the view the player actually rides
 * behind. `orbit` is kept deliberately as a diagnostic: it is the only view
 * that can show fore/aft articulation, which the chase camera looks almost
 * straight down the axis of (`docs/LESSONS_LEARNED.md`).
 */
/**
 * Re-exported from `app/seats.ts`, where it moved at M25 Phase 3 — a camera
 * mode became a property of a seat the moment `cameraCycle` acted per seat.
 * The name stays here because that is where every reader has always found it.
 */
export type { CameraMode };

/**
 * Which of the five mode records the results screen is showing — M26 Phase 5.
 *
 * `Game.resultsMode` is the only thing that produces one, and it exists so that
 * the union's precedence is written down once. `'challenge'` is also the
 * "nothing recorded" answer, which is what the card has always drawn from an
 * empty `lastResult`.
 */
type ResultsMode =
  'race' | 'match' | 'knockabout' | 'chase' | 'trackDay' | 'trickRun' | 'challenge';

type RouteDestination = 'freeRide' | 'challenge' | 'knockabout' | 'chase';
type RouteArrival = RouteDestination | 'choose';

/**
 * Which moment asked `Game.applyRenderTier` to re-resolve the tier — M39 W1
 * (`docs/M39_ULTRA.md` §6.3). Every one is a session or world boundary or an
 * options change; none is a frame. `boot` and `world` are the two followed at
 * once by `renderer.setLevel`, which builds whatever the intent says, so they
 * push intent only.
 */
type RenderTierTrigger =
  | 'boot' | 'options' | 'couch-open' | 'seat-spawn' | 'couch-close' | 'title' | 'world';


/**
 * The empty action list, for states that take no ride input.
 *
 * A frozen constant rather than a filter on `PRESSED_ACTIONS`, so the
 * not-riding path allocates nothing at all — it runs at 120 Hz behind the
 * title screen.
 */
const NO_ACTIONS: readonly never[] = Object.freeze([]);

/** F3's camera view row: two decimals, no allocation beyond the string (§50). */
const MS_VIEW = (value: number): string => value.toFixed(2);

/** One pursuer as a browser spec sees him — M39 Part P (`GameSnapshot.chase.pursuers`). */
export interface ChasePursuerSnapshot {
  readonly role: PursuerRole;
  /** The referee's phase, `returning` while a demanded return is owed, `riding` outside a round. */
  readonly phase: PursuerPhase | 'returning' | 'riding';
  readonly parked: boolean;
  readonly crashed: boolean;
  /** His own straight-line metres to the rider. */
  readonly gap: number;
  readonly x: number;
  readonly z: number;
  /** The outlaw the referee dealt him, −1 for none (and always −1 outside a round). */
  readonly quarry: number;
  readonly busts: number;
  readonly capReason: CapReason;
}

/**
 * A couch chase's room, as a browser spec sees it — M39 Part P (§39.6b.3b).
 * Everything the room decides and nothing it draws: who is who, how every
 * outlaw stands, who is watching whom, and the return cone's two inputs.
 */
export interface ChaseRoomSnapshot {
  /** The round was armed for a couch (`couchSession` at the entrance). */
  readonly couch: boolean;
  readonly phase: 'idle' | 'countdown' | 'running' | 'ended';
  /** Seconds of the count left (q223); 0 outside it. */
  readonly countdown: number;
  readonly bellSeconds: number;
  /** Outlaw k's seat. */
  readonly outlawSeats: readonly number[];
  /** The seat holding Officer Dorkins (q215), −1 for a CPU slot. */
  readonly copSeat: number;
  /** CPU cops in the room: `cpuPackSize(outlaws, humanCop)`, or the solo pack. */
  readonly pack: number;
  /** The room holds the cop after GO (q224). */
  readonly pursuersHeld: boolean;
  readonly standing: number;
  readonly outlaws: readonly {
    readonly seat: number;
    readonly status: OutlawStatus;
    /** The credited pursuer (the human cop is pursuer 0), −1 for none. */
    readonly by: number;
    readonly survived: number;
    readonly place: number;
    readonly nearestCopMetres: number;
  }[];
  /** Busts credited to each pursuer, index-for-index with the room's pursuers. */
  readonly busts: readonly number[];
  /** Per chair: its rig has left the world (q216). */
  readonly out: readonly boolean[];
  /** Per chair: whom its pane is watching (q226), null for its own rider. */
  readonly spectating: readonly (SpectateTarget | null)[];
  /** Per drawn pane: its horizontal half-angle now, radians (`paneHalfAngle`). */
  readonly paneHalfAngles: readonly number[];
  /** The cone a return refuses inside now: F4's, or the widest pane's if wider. */
  readonly returnCone: number;
}

/** The referee's demands in one round, as Game performed them — M39 Part P. */
export interface ChaseDemandCounts {
  readonly proximityWakes: number;
  readonly quietWakes: number;
  /** Tail returns placed (a `planRegroup` rung accepted). */
  readonly tailReturns: number;
  /** Post returns placed (a post accepted). */
  readonly postReturns: number;
  /** Patrols sent ahead and parked on the rider's road (the brutal pass's roadblock, `interceptAhead`). */
  readonly roadblocks: number;
  /** Returns demanded and not placed: the cop down, no rung, no roadblock spot or no post qualifying. */
  readonly refusedReturns: number;
  readonly reDeals: number;
}

/**
 * One CPU pursuer — M39 Part P (§39.6b.3, `docs/M39_CHASE.md` §2h).
 *
 * **The four cop fields became this record**: M18's `copController`,
 * `copBrain`, `copPaddle` and the poses, view, gap and strike latch around
 * them, held once per pursuer in `Game.pursuers`. Three of them in the solo
 * face (q207: `cpuPackSize(1, false)`), differing only in `role` — where they
 * begin and where they return — and nothing in `cpuRider.ts` knows the word.
 *
 * The body and the brain are the world's and rebuilt with it (a controller
 * outliving its plan carries the last route's hazards into this one's road);
 * the paddle, the poses, the view and the per-step scratch are the pursuer
 * *slot's* (`PursuerParts`), built once and reused by whoever holds the slot,
 * so a world swap allocates two objects per cop and the fixed step allocates
 * nothing.
 */
interface Pursuer extends PursuerParts {
  readonly index: number;
  readonly role: PursuerRole;
  readonly controller: EucController;
  readonly brain: CpuRider;
  /** The brain's own word on a spot (`CpuRider.landingAllowance`, Codex's M31 QA), bound once. */
  readonly landing: RegroupJudge;
  /** His post (a patrol), or null — the tail, or a patrol no post could stand for (echelon). */
  readonly post: PatrolPost | null;
  /** Standing at his post (§39.6b.3 "Waking"). Game flips it on a wake and on an accepted post return. */
  parked: boolean;
  /** One swing, one strike — `copStrikeSwing`, per cop since Part P (§39.6b.3 "The strike"). */
  strikeSwing: number;
  /** Straight-line metres to the rider, refreshed each step he rides. */
  gap: number;
  /** Placed by a start, a return or a post since the last room step: his two-body facts are void once (M23's rule). */
  placed: boolean;
  /** An actual checked reset installed this controller; construction is private scratch. */
  worldPlaced: boolean;
  /** A return the referee demanded could not be placed and is owed — F3's `returning`. */
  returning: boolean;
}

/**
 * What a pursuer slot keeps across worlds — the paddle (built once, like M18's
 * `copPaddle`, so a swing state machine never outlives nothing), his three
 * poses, the paddle head, the brain's view, and the pack input's scratch.
 */
interface PursuerParts {
  readonly paddle: Paddle;
  readonly previous: EucPose;
  readonly current: EucPose;
  readonly render: EucPose;
  readonly head: THREE.Vector3;
  /** Filled in place each step; the brain reads it and keeps nothing. */
  readonly view: { -readonly [K in keyof CpuView]: CpuView[K] };
  /** `packmateBands`' caller-owned list. */
  readonly bands: RouteBlocker[];
  /** The quarry handed to his brain, written in place. `id` is the outlaw index (§21.8). */
  readonly quarry: { x: number; y: number; z: number; speed: number; id: number };
  /** The pack input handed to his brain, written in place. */
  readonly pack: { bands: readonly RouteBlocker[]; followLine: number | null; mates: readonly { x: number; z: number }[]; livingBodies?: readonly PopulationFootprint[] };
  /** `packmatePositions`' caller-owned list: the other standing cops, for the close-quarters search. */
  readonly mates: { x: number; z: number }[];
  /** His body as the other brains see it this step (`copPack.PackBody`), snapshotted before anyone steps. */
  readonly body: { distance: number; lateral: number; speed: number; standing: boolean; x: number; z: number };
  /** His facts for the referee, written in place (index-for-index with `ChaseRoomSpec.pursuers`). */
  readonly facts: {
    crashed: boolean;
    parked: boolean;
    speed: number;
    teleported: boolean;
    paddleArmed: boolean;
    distance: number[];
    outlawClosing: number[];
  };
}

function createPursuerParts(): PursuerParts {
  return {
    paddle: new Paddle(),
    previous: createPose(),
    current: createPose(),
    render: createPose(),
    head: new THREE.Vector3(),
    view: {
      x: 0, y: 0, z: 0, headingY: 0, speed: 0,
      grounded: true, crashed: false, curbAhead: 0, lateralLimitG: EUC.maxLateralG,
    },
    bands: [],
    quarry: { x: 0, y: 0, z: 0, speed: 0, id: -1 },
    pack: { bands: [], followLine: null, mates: [] },
    mates: [],
    body: { distance: 0, lateral: 0, speed: 0, standing: true, x: 0, z: 0 },
    // One outlaw in the solo face (§2a.1: index-for-index with the room's
    // outlaws); the couch face sizes these when it arms a wider room.
    facts: {
      crashed: false, parked: false, speed: 0, teleported: false, paddleArmed: false,
      distance: [Infinity], outlawClosing: [0],
    },
  };
}

/**
 * The most CPU cops the rule fields — the solo face's pack, `CHASE.roomSize − 1`
 * (q207). Derived, never written: `roomSize` is the rule's one constant.
 */
const MAX_PACK = CHASE.roomSize - 1;

/**
 * The force a solo chase best is filed and read under — the rule's pack at one
 * human, three (q208, q207). A `?cops=` run is a probe and files nothing, so
 * no other force is ever written from the solo face.
 */
const SOLO_CHASE_FORCE = cpuPackSize(1, false);

/** A new round's demand counts, all zero. */
function emptyDemandCounts(): { -readonly [K in keyof ChaseDemandCounts]: number } {
  return { proximityWakes: 0, quietWakes: 0, tailReturns: 0, postReturns: 0, roadblocks: 0, refusedReturns: 0, reDeals: 0 };
}

/**
 * Did the last step move a body further than its own wheel could — a crash
 * respawn or a placement? The bench's `movedByReset` and `Paddle`'s teleport
 * guard: the step's travel against the faster of the two speeds, plus a metre
 * of slack. The referee voids a teleported body's two-body facts (M23's rule).
 */
function movedByReset(previous: EucPose, current: EucPose, dt: number): boolean {
  const travel = Math.hypot(current.x - previous.x, current.z - previous.z);
  return travel > Math.max(Math.abs(current.speed), Math.abs(previous.speed)) * dt + 1;
}

export interface ResourceCounts {
  readonly geometries: number;
  readonly textures: number;
  readonly programs: number;
  readonly sceneObjects: number;
  readonly lights: number;
}

export interface GameSnapshot {
  readonly tick: number;
  readonly simTimeSeconds: number;
  readonly loop: LoopStats;
  readonly actions: ActionSnapshot;
  /** How many times each one-shot has been claimed. Exactly one per press. */
  readonly consumed: Readonly<Record<string, number>>;
  /** The whole of the EUC controller's state. M2's authoritative readout. */
  readonly euc: EucSnapshot;
  /**
   * The seat's trick presentation — M36. `pose` is the one-foot air pose
   * (§36.5) as this seat's fixed step last left it: the render blend, the
   * released side, the state machine's own name for where it is, whether
   * this flight has had its pose, and the dwell counting toward one. Read
   * off the seat, never off the controller, because the controller has none
   * of it — that is the physical-equality contract, observable here.
   */
  readonly tricks: {
    readonly pose: {
      readonly oneFoot: number;
      readonly side: number;
      readonly state: OneFootStateName;
      readonly qualifiedThisFlight: boolean;
      readonly holdSeconds: number;
      /** One foot off while riding, 0 to 1. Never a one-foot air. */
      readonly ground: number;
      /** Sitting and the held air poses, 0 to 1 each. */
      readonly shares: PoseShares;
      /** The latest flight's best held pose (`POSE`). */
      readonly flown: number;
    };
    /** The small name line, and the tricks list where this seat has it. */
    readonly glass: {
      readonly name: string;
      readonly list: TrickListView | null;
      readonly ticks: number;
    };
    /**
     * The ten facts this seat's last fixed step handed the observer — §36.6.
     *
     * The assembled struct rather than nine getters read again, so a spec is
     * looking at exactly what the referee was told. This is where "arming is
     * not completing" is visible from the bridge: a spin that armed and ran
     * out of air reads `spinCompleted: false` here while `euc.spins` has
     * already counted the press.
     */
    readonly facts: TrickFacts;
    /**
     * What this seat's session has counted so far, or null when no session is
     * counting for this seat — a free ride, a timed run, Knockabout, a chase.
     *
     * §36.6's "counted everywhere" is about *eligibility*, not about every
     * mode growing a tally: a 180 on any rideable feature is a 180, and the
     * sessions that keep a count are the lap session and the race. A null
     * here is that sentence, readable.
     */
    readonly session: TrickTally | null;
  };
  readonly camera: {
    readonly mode: CameraMode;
    readonly orbitAngle: number;
    /** Follow yaw, lagging the rider's heading. Unwrapped, like the heading. */
    readonly yaw: number;
    /** Speed-eased spring-arm length, before obstruction. */
    readonly distance: number;
    /** Arm length actually used, after the obstruction pull-in. */
    readonly armDistance: number;
    /** Vertical field of view, radians. */
    readonly fov: number;
    /** Bank, radians. Positive tilts the camera's up axis toward screen-right. */
    readonly bank: number;
    /** How far ahead of the rider the camera is aiming, metres. */
    readonly lookAhead: number;
    /** How far below the rider the anchor sits while airborne, metres (M5). */
    readonly heightLag: number;
    /** Landing dip, metres. Decays to zero and never oscillates (M5). */
    readonly dip: number;
    /** How far into the wider crash framing the camera is, 0..1 (M6). */
    readonly crashFrame: number;
    /** True while a QA-scripted obstruction is installed. */
    readonly scriptedOcclusion: boolean;
    // -- 1.3.0, the rider-relative views (§50) ------------------------------
    /** The selected view's player-facing name ("Side Tracking"). */
    readonly label: string;
    /** The view drawn: `mode`, or `'chase'` while First-Person/Action defer to the crash framing. */
    readonly shown: CameraMode;
    /** The host's saved view for new rides (Settings → Default camera). */
    readonly defaultMode: CameraMode;
    /** What this pane last drew, after the blend: world position, aim, vertical FOV (rad, before trim and split) and roll. */
    readonly view: {
      readonly position: { readonly x: number; readonly y: number; readonly z: number };
      readonly target: { readonly x: number; readonly y: number; readonly z: number };
      readonly fov: number;
      readonly roll: number;
    };
    /** The cinematic solver's stepped state, side and Director phase (meaningful while one is shown). */
    readonly cinematic: {
      readonly yaw: number;
      readonly radius: number;
      readonly height: number;
      readonly lookYaw: number;
      readonly lookAhead: number;
      readonly lookHeight: number;
      readonly extension: number;
      readonly fov: number;
      readonly side: number;
      readonly directorPhase: number;
    };
    /** The local view blend's progress, 0..1; 1 is no blend. */
    readonly blend: number;
  };
  /** Live particle counts, for the QA bridge and the resource audit (M5). */
  readonly particles: { readonly sparks: number; readonly dust: number };
  readonly viewport: { readonly width: number; readonly height: number; readonly pixelRatio: number };
  readonly render: { readonly drawCalls: number; readonly triangles: number };
  readonly resources: ResourceCounts;
  readonly tuning: {
    readonly overrides: Record<string, number>;
    readonly overrideCount: number;
    readonly exposure: number;
    readonly fieldOfView: number;
  };
  readonly debug: { readonly overlayVisible: boolean; readonly panelVisible: boolean };
  readonly levelPlanId: string;
  /**
   * What the one plan produced, on both sides of it.
   *
   * Reported together on purpose: `cells` and `triangles` are the renderer's
   * reading and `colliders` and `segments` are the simulation's, and the point
   * of invariant 2 is that they came out of the same structure. A browser spec
   * that finds terrain triangles but no colliders has found a drift.
   */
  readonly level: {
    readonly segments: number;
    /** Authored segment blocks — kerbs, walls, plinths. What the renderer draws. */
    readonly colliders: number;
    /**
     * Colliders derived from the dressing (M8.6). Zero on the proving ground,
     * which carries no props.
     *
     * Reported apart from `colliders` because they are apart in the plan and
     * for the same reason: the renderer draws boxes for the first set and
     * meshes for the second, so a spec that added them together would be
     * asserting that a tree is drawn twice.
     */
    readonly solids: number;
    /** Knockabout targets the plan carries — M14. Zero on every hand-authored world. */
    readonly targets: number;
    readonly cellsDrawn: number;
    readonly triangles: number;
    /** Every surface the heightfield actually paints, sorted. */
    readonly surfaces: readonly string[];
  };
  /** Layout changes seen. A pixel-ratio-only change must not increment this. */
  readonly layoutChanges: number;
  /** True while the player has paused with the pause action. Distinct from
   *  `loop.running`, which the QA bridge also freezes. */
  readonly paused: boolean;
  /** True while the WebGL context is lost and the recovery notice is up. */
  readonly contextLost: boolean;
  /** The audio layer's model and its context state (M8). */
  readonly audio: AudioSnapshot;

  // -- M9 --------------------------------------------------------------------
  /** Which application state is current, and what it permits. */
  readonly app: {
    readonly state: AppStateId;
    readonly menu: MenuScreen;
    readonly acceptsRideInput: boolean;
    readonly simulates: boolean;
  };
  /**
   * What the HUD is currently saying, as the model decided it.
   *
   * On the bridge rather than left to a DOM query so a spec can assert the
   * *decision* — that a warning is up, that the off-route hint has cleared —
   * separately from whether the DOM agrees. When those two disagree the bug is
   * in `ui/hud.ts`, and a test that could only see the DOM would not be able
   * to say so.
   */
  readonly hud: HudView & { readonly prompt: string | null; readonly visible: boolean };
  /** The player's options, and whether they will survive a reload. */
  readonly options: GameOptions & { readonly persistent: boolean };
  /**
   * The render tier: what was asked for against what is drawing — M39
   * (`docs/PLANS.md` §39.6, `docs/M39_ULTRA.md` §6.3 W1).
   *
   * **Additive, and `options.quality` above keeps meaning what it always
   * has**: the saved request. A saved Ultra in a couch session reads
   * `options.quality === 'ultra'` and `quality.effective === 'high'`, which is
   * the split the plan asks for made observable — the preference is never
   * overwritten to make the frame honest.
   *
   * `effective` is read from the renderer at call time, never from the last
   * thing the game asked it for, so a renderer that fell back on its own
   * still reports High here. `recipe` is the recipe the installed world was
   * actually built with (`renderer.ultraReport().recipe`), Ultra rung or
   * ordinary. `multiplayer` is the session flag, not the seat count: a
   * one-seat remnant of a couch session still reads true until the session
   * ends. `suspension` is the state's machine-readable why, beside `reason`'s
   * words.
   */
  readonly quality: {
    readonly requested: QualityLevel;
    readonly effective: QualityLevel;
    readonly reason: string | null;
    readonly suspension: QualityStateView['suspension'];
    readonly multiplayer: boolean;
    readonly ultraOffered: boolean;
    readonly recipe: BuildRecipeId;
  };
  /** Whether a gamepad is connected and being read. */
  readonly gamepadConnected: boolean;

  /**
   * Which device drives which seat — M25 Phase 4.
   *
   * `devices[seat]` is what is holding that seat, `null` for a seat nothing
   * has claimed **and** for one whose pad has gone: the two look identical to
   * a panel drawing a card, and `awaiting` is what tells them apart. On the
   * bridge because claim-by-press is a *device* fact with no DOM of its own
   * until Phase 5 builds the panel, so this is the only way a spec can prove
   * a pad claimed the seat it meant to.
   */
  readonly input: {
    readonly claiming: boolean;
    readonly devices: readonly (DeviceId | null)[];
    /** The seat whose device went missing and is being held for it. */
    readonly awaiting: number | null;
    /** How many usable pads the pad layer is currently reading. */
    readonly pads: number;
  };

  /**
   * The couch session — M25 Phase 5.
   *
   * On the bridge because all three answers are decisions rather than DOM:
   * whether this machine may be offered the mode, whether the join panel would
   * let go, and who the guest is going to be. The last one especially — the
   * guest's character is session state that deliberately never reaches
   * `GameOptions`, so a spec that could only read the options record could not
   * see it at all, and q68's rule would be unobservable from here exactly as it
   * was from `installedCharacter` before Phase 2 gave the seat its own field.
   */
  readonly couch: {
    /** Whether the title is offering the entrance. See `app/couch.ts`. */
    readonly available: boolean;
    /** Whether every seat is held, which is what arms Start. */
    readonly ready: boolean;
    /** Who seat 1 will ride as. Never written to the options record. */
    readonly guest: CharacterId;
    /**
     * Who seat 0's card is showing — the options record, or `'cop'` while the
     * host holds the cop slot on the chase (M39 Part P, q215). Never written
     * to the options record.
     */
    readonly host: CharacterId;
    /** Who every guest card is showing, seat 1 first — M27 Phase 1. */
    readonly guests: readonly CharacterId[];
    /** What the session on the panel is for — M26 Phase 5, q78. */
    readonly ride: CouchRide;
  };

  /**
   * Rider-to-rider contact — M26 Phase 1 (§26.3).
   *
   * Two booleans that answer different questions on purpose. `enabled` is the
   * couch session's own setting — default on, never a `GameOptions` field, and
   * what Phase 2's join-panel toggle writes. `live` is `Game.contactLive`: the
   * one expression the fixed step actually reads, which is `enabled` **and** a
   * pair of seats to test. Single player reports `enabled: true, live: false`,
   * which is the honest description of a setting with nothing to apply to.
   */
  readonly contact: {
    /** What the room asked for. Session state; never saved. */
    readonly enabled: boolean;
    /** Whether the fixed step is resolving a pair. `Game.contactLive`. */
    readonly live: boolean;
  };

  /**
   * The on-screen controls (M11.5).
   *
   * `visible` is what is on screen; `wanted` is what the device and the option
   * say *should* be, which differ in exactly one interesting case — a menu,
   * where the controls leave and the answer to "is this a touch device" does
   * not change. A spec that could only see one of the two could not tell a
   * correctly hidden control from a broken one.
   */
  readonly touch: {
    readonly visible: boolean;
    readonly wanted: boolean;
    /** Live fore/aft stick intent, -1..1, exactly as the knob is drawing it. */
    readonly throttle: number;
    /** Live carve intent, -1..1, exactly as the knob is drawing it. */
    readonly steer: number;
    /** Which device's names the first-ride prompts are currently using. */
    readonly promptDevice: PromptDevice;
  };

  // -- M10 -------------------------------------------------------------------
  /**
   * The timed run, as the referee has it.
   *
   * On the bridge in full because a challenge is the one system in the game
   * whose *rules* a browser spec has to assert rather than its appearance: that
   * a gate was crossed, that an out-of-order gate was not, that the clock ran
   * from the right instant. The HUD's rendering of all that is a separate
   * question, asked separately, exactly as `hud` is kept apart from the DOM.
   */
  readonly challenge: ChallengeState & {
    /** Whether this level can be timed at all. False on the proving ground. */
    readonly available: boolean;
    /** Seconds until the results screen appears. Zero unless one is pending. */
    readonly resultsIn: number;
    /** Samples the ghost recorder has kept for the run in progress. */
    readonly recordedSamples: number;
  };
  /**
   * The track day, as the referee has it — M23.
   *
   * On the bridge in full for `challenge`'s reason: a lap's *rules* are what a
   * browser spec has to assert — that a lap counted, that a cut one did not,
   * that the clock restarted on the line — and its appearance is a separate
   * question asked separately. `available` is a property of the loaded plan
   * rather than of the state, so a spec can assert that the city declines to be
   * lapped without entering anything.
   */
  /**
   * The race referee's whole state — M27 Phase 3.
   *
   * `'idle'` in every session that is not a race, which is how a spec asks
   * "is this a race" without asking the app state, and how the HUD gates its
   * countdown on the referee's phase rather than on the row it rides.
   */
  readonly race: RaceState;
  readonly trackDay: TrackDayState & {
    readonly available: boolean;
    /** Lap length along the centreline, metres. Zero on a world with no lap. */
    readonly lapMetres: number;
    /** Samples the ghost recorder has kept for the lap in progress. */
    readonly recordedSamples: number;
    /**
     * Whether the ghost being raced is on screen this frame.
     *
     * Read off the renderer's own one-rider slot rather than from a flag this
     * file keeps, so a spec asserting "the ghost restarts on the line" is
     * asserting what is drawn rather than what was intended.
     */
    readonly ghostVisible: boolean;
    /** The finished session's best lap, or null while none has finished. */
    readonly sessionBest: number | null;
  };
  /**
   * The Trick Run's referee, as a spec sees it — M38 §38.6.
   *
   * **Reported in every session, idle included**, exactly as `race` is and for
   * its reason: "there is no hidden referee here" is the assertion this block
   * exists to make, and a field that vanished outside the mode could not carry
   * it. `phase: 'idle'` with no books is what every other mode looks like.
   */
  readonly trickRun: {
    readonly phase: TrickRunPhase;
    readonly remainingSteps: number;
    readonly elapsedSteps: number;
    readonly durationSteps: number;
    /** The finished attempt ran its full clock. False while none has finished. */
    readonly completed: boolean;
    /** Whether the finished attempt became the stored best — `submit`'s answer. */
    readonly wasRecord: boolean;
    /** The comparable best snapshotted when this attempt armed, or null. */
    readonly previousBest: number | null;
    /** Whether this attempt may still be filed at all. §38.5's latch. */
    readonly eligible: boolean;
    readonly seats: readonly {
      readonly seat: number;
      readonly score: number;
      readonly crashes: number;
      readonly pendingPoints: number;
      readonly tally: TrickTally;
      /** Flights this run opened, landed or not — M38 q189's observability. */
      readonly flights: number;
      /**
       * Flights that landed a trick off any park feature and were paid
       * nothing for it — M38 q189. The rule's own counter, so a spec can see
       * the refusal rather than infer it from a score that did not move.
       */
      readonly offZoneFlights: number;
      /** The open flight's launch feature, or null. Null with nothing in the air. */
      readonly openZone: string | null;
      readonly lastAward: {
        readonly kinds: readonly string[];
        readonly landing: string;
        readonly points: number;
        /** True when the flight's feature had paid within the repeat window (q185). */
        readonly repeated: boolean;
        /** The feature the banked flight launched from, or null for none. */
        readonly zone: string | null;
      } | null;
    }[];
  };
  /**
   * The stored personal best for the level being ridden, if there is one.
   *
   * `ghost` is reported as a sample count rather than as the track, because a
   * snapshot is serialised across the automation wire and a ghost is eighty
   * kilobytes of it.
   */
  /**
   * The paddle and this world's targets — M14.
   *
   * On the snapshot because the browser suite cannot otherwise see a swing at
   * all: the whole cycle is 0.44 s and the strike window inside it is 0.12 s,
   * so a spec that could only watch the screen would be sampling for a
   * transient it has no way to freeze on.
   */
  readonly paddle: {
    /** True when the rider is carrying one at all. Gates the button and the mesh. */
    readonly equipped: boolean;
    readonly phase: SwingPhase;
    /** Where the head is, in world space, at the end of the last fixed step. */
    readonly head: { readonly x: number; readonly y: number; readonly z: number };
    /** True if the last step threw its previous position away — the teleport guard. */
    readonly reseeded: boolean;
  };
  readonly targets: {
    readonly total: number;
    readonly struck: number;
    /** The best score saved for this world, or null. Never a timed record. */
    readonly best: number | null;
  };
  /**
   * The couch match's referee, as a browser spec can see it — M26 Phase 4.
   *
   * The referee's own state type, spread whole, exactly as the timed run's and
   * the lap's are. `phase` is also the answer to "which referee is this run
   * answering to" — `idle` is a single-player run — so a spec can assert that
   * one rider never arms a match without knowing how `Game` decides it.
   *
   * **Plus the bout's group start** — M37 §37.4, which asks for the placement
   * seed, the candidate the bounded search accepted and the closest pair to be
   * recorded. None of those are the referee's — it is handed facts and knows
   * nothing about ground — so they sit beside its state rather than inside it.
   */
  readonly match: MatchState & {
    /** The match-placement seed this bout's pack was drawn with. Empty for none. */
    readonly placementSeed: string;
    /** Which candidate of the bounded search was accepted, or −1 for none. */
    readonly placementCandidate: number;
    /** The closest unordered pair in the accepted pack, metres; 0 for none. */
    readonly placementClearance: number;
    /**
     * Whether three or four riders are in a bout without the pack they should
     * be standing on — **a tripwire, not a fallback**.
     *
     * Since M37's repair pass a world whose group search refuses never arms a
     * bout at all (`enterKnockabout`), so the only way this can read true is
     * the room changing width under a running match, which only the QA bridge
     * can do. Every door spec asserts it false.
     */
    readonly placementFallback: boolean;
    /**
     * Fixed steps a match countdown has held the room for, this session.
     *
     * The positive half of "nothing moved": a spec comparing positions across
     * a count proves an absence, and an absence cannot tell a working freeze
     * from a count that never ran. This counts the steps `stepSeat` returned
     * on above `EucController.step`.
     */
    readonly countdownHeldSteps: number;
  };
  /**
   * The chase, as a browser spec can see it — M18.
   *
   * Everything the mode decides and nothing it draws. `available` is a property
   * of the loaded plan rather than of the state, so a spec can assert the
   * entrance's refusal on the city without entering anything; `copGap` is what
   * the bust is judged on and is otherwise invisible; and `secondRider` is the
   * renderer's own slot, which is the assertion that keeps the render budget
   * honest — the ghost and the cop must never both be up.
   */
  readonly chase: {
    readonly available: boolean;
    readonly phase: ChasePhase;
    readonly outcome: ChaseOutcome;
    readonly remaining: number;
    readonly survived: number;
    readonly straying: boolean;
    readonly copGap: number;
    /** Distance from the canonical route or a declared city street loop, metres. */
    readonly offRoute: number;
    /** The director's free-riding clock, seconds beyond the quiet line (§31). */
    readonly quiet: number;
    /** Seconds of regroup respite left after the cop's last crash (§31). */
    readonly respite: number;
    readonly secondRider: 'none' | 'ghost' | 'cop';
    readonly best: number | null;
    readonly bestEscaped: boolean;
    /**
     * The pack — M39 Part P (§39.6b.3). One entry per pursuer this world
     * built, index-for-index with the referee's pursuers: the tail first, then
     * the patrols. `phase` is the referee's word while a round is armed
     * (`parked`, `waking`, `chasing`), `returning` while a return the referee
     * demanded is still owed, and `riding` outside a round (the probe). `gap`
     * is his own straight-line metres to the rider; `copGap` above is the
     * nearest *standing* one's, which is what the bust and the HUD read.
     */
    readonly pursuers: readonly ChasePursuerSnapshot[];
    /** Where the patrols' posts came from (F3's word), or `none` for a pack with no patrols. */
    readonly posts: PatrolPosts['source'] | 'none';
    /** The cop count this world's pack was built at: `cpuPackSize(1, false)`, or `?cops=`'s. */
    readonly force: number;
    /** `?cops=`'s count, or null with the probe off — which is every player. */
    readonly copsProbe: number | null;
    /** The pursuer the round's ending credited (caught or touched), −1 for none or still running. */
    readonly bustedBy: number;
    /** The referee's demands this round, as Game performed them — the specs' window on the director. */
    readonly demands: ChaseDemandCounts;
    /** The couch face's room — M39 Part P (§39.6b.3b). `couch` is false for every solo round. */
    readonly room: ChaseRoomSnapshot;
  };
  readonly record: {
    readonly totalSeconds: number | null;
    readonly splits: readonly number[];
    readonly hasGhost: boolean;
    readonly persistent: boolean;
  };

  // -- M12 Phase 4 -------------------------------------------------------------
  /**
   * Which world is loaded — level identity, and deliberately not an option.
   *
   * `docs/PLANS.md` §10 puts it plainly: *the seed is level identity, not an
   * option — it flows through app state the way level selection does and never
   * through the options firewall.* So it is reported here, beside the app
   * state, rather than inside `options`. A seed in `GameOptions` would be a
   * seed that persists across sessions, that a settings reset could silently
   * change, and — worst — that would be a *player configuration* reaching
   * `simulation/`, which is exactly what invariant 5 exists to forbid.
   */
  /**
   * Who is on the wheel — M14.5.
   *
   * **Separate from `options.character`, and the split is the same one
   * `touch.visible` makes against `touch.wanted`.** That field is what the
   * player *asked for*; this is what is *installed*, read off the rig's own
   * root the way a spec would read it off the scene. A swap that silently
   * failed — a rebuild that threw, a guard that skipped — would leave the two
   * disagreeing, and only one of them can be asserted from a bridge call.
   */
  readonly rider: {
    /** What the store says. */
    readonly chosen: CharacterId;
    /** What the scene is drawing. */
    readonly installed: CharacterId;
    /** Which crash recording the audio layer will play. */
    readonly crashVoice: CrashVoiceId;
  };

  readonly world: {
    readonly levelId: LevelId;
    /** The route's seed. Empty on the slice and on the proving ground. */
    readonly seed: string;
    readonly generated: boolean;
    /** The address that reproduces this world (the page's own, for `history`). */
    readonly link: string;
    /**
     * What "Copy link" shares (M40): `link` itself over http(s), the official
     * build's address with the world's query from a file (`app/shareLink.ts`).
     */
    readonly shareLink: string;
  };
  /**
   * What the fresh-route panel is doing, as the panel itself has it.
   *
   * On the bridge because the rejected-seed path is the one player-facing flow
   * with no visible consequence to assert: nothing moves, no state changes, and
   * the correct behaviour is precisely that *the world did not change*. A spec
   * that could only watch the DOM could not tell a refusal from a click that
   * did nothing at all.
   */
  readonly route: {
    readonly status: RouteStatus['kind'];
    /** The seed the status is about. */
    readonly seed: string;
    /** True while a route is being built and the panel is waiting. */
    readonly pending: boolean;
  };
}

interface PreparedGameBoot {
  readonly renderer: GameRenderer;
  readonly storage: SafeStorage;
  readonly options: OptionsStore;
  readonly levelId: LevelId;
  readonly seed: string;
  readonly level: LevelPlan;
  readonly population: PopulationPlan;
  readonly routeStatus: RouteStatus;
}

/** The options store with this device's defaults (`deviceDefaults`). */
/**
 * The plan's painted surfaces, sorted — read by every `snapshot()`. Scanning a
 * living-world heightfield (560,070 cells on `euc`) cost ~6 ms a call, which a
 * spec polling `snapshot()` each frame paid continuously (2026-10-05). Plans
 * are immutable once built, so one scan per plan object.
 */
const PAINTED_BY_PLAN = new WeakMap<LevelPlan, readonly SurfaceId[]>();
function paintedSurfaceList(plan: LevelPlan): readonly SurfaceId[] {
  let list = PAINTED_BY_PLAN.get(plan);
  if (list === undefined) {
    list = Object.freeze([...paintedSurfaces(plan)].sort());
    PAINTED_BY_PLAN.set(plan, list);
  }
  return list;
}

function deviceOptions(storage: SafeStorage): OptionsStore {
  const coarse = typeof window.matchMedia === 'function'
    && window.matchMedia('(pointer: coarse)').matches;
  return new OptionsStore(storage, deviceDefaults(coarse));
}

interface BootWorld { levelId: LevelId; seed: string; level: LevelPlan; routeStatus: RouteStatus }
function bootWorld(levelId: LevelId, seed: string, hazardProbe?: number, targetProbe?: number, topSpeedMph?: number): BootWorld {
  return runSteps(bootWorldSteps(levelId, seed, hazardProbe, targetProbe, topSpeedMph));
}
/** `bootWorld` as slices (2026-10-17 audit §3, "Building your course"): route
 * generation and the venue builders yield label-free slices; `Game.create`
 * alone drives them with the boot's time budget. */
function* bootWorldSteps(levelId: LevelId, seed: string, hazardProbe?: number, targetProbe?: number,
  topSpeedMph?: number): Steps<BootWorld> {
  const requested = levelId === 'generated' ? yield* requestRouteSteps(seed, hazardProbe, targetProbe, topSpeedMph) : null;
  const resolvedId = requested?.ok ? 'generated' : levelId === 'generated' ? 'slice' : levelId;
  return {
    levelId: resolvedId as LevelId,
    seed: requested?.ok ? requested.seed : '',
    level: requested?.ok ? requested.plan : yield* createLevelSteps(resolvedId, seed, hazardProbe, targetProbe, topSpeedMph),
    routeStatus: (requested !== null && !requested.ok ? { kind: 'no-route', seed: requested.seed } : { kind: 'idle' }) as RouteStatus,
  };
}

/** Prediction only (see `populationStepEntry`): exact certificates decide. */
const NATIVE_STEP_PREDICTION_METRES = 9;
function populationBodyWithin(body: PopulationFootprint, pose: EucPose, reach: number): boolean {
  const radius = reach + Math.hypot(body.halfWidthMetres, body.halfLengthMetres);
  return Math.abs(body.x - pose.x) < radius && Math.abs(body.z - pose.z) < radius;
}
/** Every field, the particle block element-wise; Object.is keeps -0 and NaN as read. */
function samePopulationPose(a: EucPose, b: EucPose): boolean {
  for (const key in b) {
    const left = a[key as keyof EucPose], right = b[key as keyof EucPose];
    if (key === 'ragdoll' || key === 'ragdollJointPoles') {
      const x = left as Float32Array, y = right as Float32Array;
      if (x.length !== y.length) return false;
      for (let index = 0; index < y.length; index += 1) if (!Object.is(x[index], y[index])) return false;
    } else if (!Object.is(left, right)) return false;
  }
  return true;
}
/** An exact owned copy of every field, reusing the caller's previous copy. */
function copyPopulationPose(from: EucPose, into: EucPose = createPose()): EucPose {
  const target = into as unknown as Record<string, unknown>;
  for (const key in from) {
    const value = from[key as keyof EucPose];
    if (key === 'ragdoll' || key === 'ragdollJointPoles') {
      const source = value as Float32Array;
      const existing = into[key];
      if (existing.length === source.length) existing.set(source);
      else target[key] = Float32Array.from(source);
    } else target[key] = value;
  }
  return into;
}

export class Game {
  /** Only the browser boot uses the staged path. Synchronous diagnostics and
   * later world swaps consume the very same renderer construction sequence. */
  static async create(canvas: HTMLCanvasElement, levelId: LevelId, seed: string,
    hazardProbe: number | undefined, targetProbe: number | undefined, chaseProbe: boolean,
    topSpeedMph: number | undefined, onStage: (label: string, completed: number) => Promise<void>,
    cache: BootCache | null = null): Promise<Game> {
    const storage = new SafeStorage();
    const options = deviceOptions(storage);
    let renderer: GameRenderer | null = null;
    // 2026-10-17 audit §3: street life and the first construction group are
    // step generators. Here alone they are driven with a time budget, yielding
    // to the browser at label-free slices; a slice is never a checkpoint, so
    // the nine loading steps and their labels are exactly as before. Swaps,
    // the QA bridge and tests drain the same generators synchronously.
    const slicer = createBootSlicer();
    const stage = async (label: string, completed: number): Promise<void> => {
      await onStage(label, completed);
      slicer.restart();
    };
    try {
      await stage('Building your course', 1);
      const restored = cache && levelId === 'generated' ? await readBootCity(cache, seed) : null;
      const world: BootWorld = restored ? { levelId, seed, level: restored.level, routeStatus: { kind: 'idle' } }
        : await driveSteps(bootWorldSteps(levelId, seed, hazardProbe, targetProbe, topSpeedMph), { slice: slicer.slice });
      await stage('Planning street life', 2);
      const living = restored ?? await driveSteps(preparePopulationWorldSteps(world.level), { slice: slicer.slice });
      await stage('Preparing graphics', 3);
      const cacheable = cache && world.levelId === 'generated';
      const paint = cacheable ? restored?.scenery.paint ?? {} : undefined;
      renderer = new GameRenderer(canvas, paint);
      const search = window.location.search;
      const presentation = presentationOverrideFrom(search);
      const fault = ultraFaultFrom(search);
      if (fault !== null) renderer.setUltraFault(fault);
      const tier = resolveRenderTier({ requested: options.current.quality, multiplayerSession: false,
        presentationOverride: presentation !== undefined, refused: false });
      if (tier.wantUltra) {
        renderer.setQuality('high', RENDER.maxPixelRatio);
        renderer.setUltraWanted(true, ultraKitOverrideFrom(search));
      }
      // An Ultra-first visit can still share city planning with an
      // ordinary visit. Only the latter can supply ordinary terrain buffers.
      const capture = cache && (!restored || (!tier.wantUltra && !restored.scenery.field));
      let completed = 4;
      await renderer.setLevelAsync(living.level, presentation, living.population,
        (label) => stage(label, completed++), slicer.slice, paint ? {
          paint, restored: restored?.scenery,
          capture: capture ? scenery => saveBootCity(cache, seed, living, scenery) : undefined,
        } : undefined);
      await stage('Preparing riders and controls', 7);
      return new Game(canvas, levelId, seed, hazardProbe, targetProbe, chaseProbe, topSpeedMph,
        { ...world, level: living.level, population: living.population, renderer, storage, options });
    } catch (error) {
      renderer?.dispose();
      options.dispose();
      throw error;
    }
  }

  private loadingScreen: LoadingScreen | null = null;
  private pendingSessionState: AppStateId | null = null;
  private sessionPaintFrames = 0;
  private sessionSettleFrames = 0;
  private executingSessionLoad = false;
  /**
   * A native world swap waiting behind the loading cover (2026-10-03). The
   * living world made preparing a place take long enough that a press which
   * replaced the world froze the page with the old screen still showing. The
   * whole entrance is queued, the cover paints, and the unchanged entrance is
   * re-run with `executingSessionLoad` set — the quality/session pattern.
   */
  private pendingWorldSwap: (() => void) | null = null;
  private worldPaintFrames = 0;
  private worldSettleFrames = 0;
  /** The pending Fresh route owns the cover it raised. */
  private routeCovered = false;
  /** A world-swap cover is up, from its press until input is released. */
  private worldCoverUp = false;
  /** Bridge entrances stay synchronous instruments, like the QA tier setters. */
  private synchronousWorldSwap = false;
  /** A cover's program warm-up; `disposed` drops a late completion. */
  private coverWarm: 'idle' | 'running' | 'disposed' = 'idle';
  private finishLoadingAfterPoll = false;
  private qualityResumeRunning: boolean | null = null;
  readonly renderer: GameRenderer;
  readonly loop: FixedStepLoop;
  readonly tuning: LiveTuning;
  /**
   * The world, and everything built from it.
   *
   * **These five stopped being `readonly` at M12 Phase 4, and that is the
   * milestone rather than a compromise in it.** Until now the world was chosen
   * before construction and could not change — `app/main.ts` still carries the
   * comment saying a mid-life swap "would be three teardowns for a developer
   * diagnostic", and it was right while the only other world was reached by
   * typing a query parameter. Phase 4 makes choosing a world something a player
   * does, from a menu, without losing their session, so the swap is now the
   * feature and `installLevel` is the single path that performs it.
   *
   * What makes it safe is that Phase 3 already proved the expensive half:
   * twelve sequential regenerations through `renderer.setLevel` return every
   * GPU counter to its boot value (invariant 10, `tests/m12.spec.ts`). The
   * plain-data half — sampler, controller, referee — is rebuilt from the new
   * plan here, and nothing else in this file holds a reference to any of them
   * across a frame.
   */
  levelPlan: LevelPlan;

  /**
   * The controller named in that last paragraph moved to `seats[0].controller`
   * at M25 Phase 1 (docs/PLANS.md §25.5). Nothing about the argument changed:
   * `installLevel` rebuilds one per seat from the new plan, because a
   * controller outliving its plan carries the last route's hazards into this
   * one's road. See `app/seats.ts`.
   *
   * **The name survives here as a seat-0 alias on purpose**, on exactly the
   * argument `setActions`/`snapshot` keep theirs below: `tests/m20.spec.ts`
   * casts the game to `{ controller, copController, copBrain }` and compares
   * the player's `derivedTopSpeed` against the cop's. A cast reaches past the
   * compiler, so deleting this property would fail that spec at *runtime*,
   * with a message about `undefined`, and the phase's "zero spec edits" gate
   * would have been met by breaking a spec instead of by keeping it.
   */
  get controller(): EucController {
    return this.seats[0].controller;
  }

  /**
   * The audio layer (M8).
   *
   * Owned here rather than by the renderer because it is driven by the
   * simulation's state, not by the scene: `render/` answers no gameplay
   * question, and "how hard is the wheel working" is a gameplay question. It
   * arms itself from the first real user gesture and is otherwise silent, so a
   * player who never touches the page never hears a thing — which is the
   * autoplay contract rather than a preference.
   */
  readonly audio: AudioEngine;

  /**
   * The player's options, and the state machine that decides what is on screen
   * (M9).
   *
   * Public because the QA bridge reaches both, and because the composition
   * root is the only place they may be read from: **nothing under
   * `simulation/` may see either of them** (AGENTS.md invariant 5, enforced in
   * `src/architecture.test.ts`). Everything below turns options into plain
   * scalars and pushes them into the systems that need them, exactly as
   * `applyTuning` has pushed developer values since M2.
   */
  readonly options: OptionsStore;
  readonly appState: AppState;

  /**
   * The timed run and the personal bests it is measured against (M10).
   *
   * `challenge` lives in `simulation/` because it is a rule rather than a
   * presentation — it decides what happened, not how it looks — and it takes
   * no options, so the firewall is untouched. `records` lives in `app/` beside
   * `options`, because persistence and hostile-input coercion are composition
   * concerns and `simulation/` may not reach `platform/` at all.
   *
   * They are separate objects rather than one because they answer to different
   * clocks: the run advances inside the fixed step and must be deterministic
   * under `advance(n)`, while a record is written once, from wall time, on the
   * frame a lap ends.
   */
  challenge: ChallengeRun;
  /**
   * The lap referee — M23, and `challenge`'s sibling in every respect above.
   *
   * Public and mutable for the same two reasons: a browser spec asserts the
   * *rules* rather than the pixels, and a world swap replaces it because the
   * circuit it refereed no longer exists. It shares `records` with the timed
   * run, because a personal best is a personal best and the store is keyed by
   * the plan id rather than by the mode — the two can never collide, since a
   * plan is either a route or a lap and never both.
   */
  trackDay: TrackDayRun;
  /**
   * The race referee — M27 Phase 3, and `trackDay`'s sibling on those terms.
   *
   * **A third referee, not a flag through the second.** `TrackDayRun` stays
   * solo-shaped on purpose (one rider, one reference, `arm()` snapshotting the
   * record its card compares against) and a race has no records at all (q92),
   * no ghost (q93), and one clock for the whole room rather than one per
   * rider. `Game` picks between them by **seat count**, which is the pattern
   * `knockaboutMatch.ts` established one milestone ago.
   *
   * Public and mutable for `trackDay`'s two reasons: a browser spec asserts
   * the rules rather than the pixels, and a world swap replaces it.
   */
  race: RaceRun;
  /** What the last finished race did, for the results card. Never stored. */
  private lastRace: RaceResult | null = null;
  /**
   * The Trick Run's referee — M38 §38.4, and the fourth of them.
   *
   * **World-independent, so it is built once and never rebuilt.** The other
   * three read the plan — checkpoints, a lap envelope, a through line — and a
   * world swap replaces them because the course they judge is gone. This one
   * judges a clock and what the rider landed under it, and neither is a
   * property of the ground; what a world swap does to it is *abandon* the
   * attempt (`installLevel`), which is §38.3's own rule rather than a rebuild.
   *
   * Public and mutable for `trackDay`'s first reason only: a browser spec
   * asserts the rules rather than the pixels.
   */
  readonly trickRun = new TrickRun();
  /** The last finished attempt, for the card and the bridge. */
  private lastTrickRun: TrickRunResult | null = null;
  /** Whether the store actually took that attempt's score. `submit`'s answer. */
  private lastTrickRunWasRecord = false;
  /**
   * The comparable best standing *before* the attempt was armed — §38.5.
   *
   * `lastTrackDayPreviousSplits`' twin and against its failure: by the time the
   * card is built the store may hold this very run, so re-reading it would
   * compare a record with itself and print "+0" under a new personal best.
   */
  private lastTrickRunPreviousBest: TrickRecord | null = null;
  /** Whether a filed best will still be there after a reload. Honesty, §38.5. */
  private lastTrickRunSaved = false;
  /** The plan id the attempt was armed on. A record is filed under this, or not at all. */
  private trickRunLevelId = '';
  /**
   * Whether this attempt may still reach `submit` — §38.5's one latched
   * eligibility decision.
   *
   * Set once when the run arms and only ever cleared: a non-default live
   * tuning override or a QA teleport during the attempt disqualifies it, and
   * putting the slider back does **not** re-qualify it. `Game.probing` is the
   * other half and is deliberately *not* folded in here: it is a property of
   * the session rather than of the attempt, and the filing decision asks both.
   */
  private trickRunEligible = false;
  /**
   * The struct the referee is handed each step, reused.
   *
   * A copy rather than `trickPool[seat]` itself, because one field has to
   * differ: `crashed` is filled in `stepSeat`, and §38.4 requires a crash
   * established *afterwards* — by the step's contact resolution — to be
   * visible before any landing banks. Writing that back into the pool would
   * change what the lap and race observers see, which is the one thing
   * scoring is not allowed to do.
   */
  private readonly trickRunFacts: TrickFacts = createTrickFacts();
  /**
   * Which grid slot each seat takes, rotated one place per race — §27.3.
   *
   * **Session state and nothing else.** The one asymmetry a start line leaves
   * is row position, and the owner's answer was to equalise it by rotation
   * rather than to pretend it is not there. Nothing persists: a room that
   * closes the couch starts again from the front row.
   */
  private gridRotation = 0;
  /**
   * The steering every human seat rides with **now**. `options.steering` is what
   * the player chose; `takeSteering` brings this to it, never during a scored
   * run. Everything about steering, bests included, reads this one.
   */
  private steering: Steering = 'natural';
  /** A set of bests for each steering (`app/bests.ts`). */
  private readonly bests: Readonly<Record<Steering, Bests>>;
  /** The four stores below are always the ridden steering's own. */
  get records(): RecordsStore { return this.bests[this.steering].laps; }

  /**
   * The paddle and this world's targets — M14.
   *
   * **Game fields beside `challenge`, deliberately not options on the
   * controller.** `HazardField` and `SoftBodyField` are handed to
   * `EucController` because the *wheel* meets them: they change what riding
   * feels like, every step, under the contact patch. A swing is not something
   * the wheel meets. Putting these in the controller's options object would
   * pull swing state, target reading and scoring into a 4,400-line ride file
   * that has no business knowing a mode exists — and would make the paddle a
   * property of the machine at exactly the moment the project needs it to be a
   * property of *whoever is holding one*.
   *
   * They differ in lifetime, and at M25 Phase 1 they differ in *owner* too.
   * `Paddle` holds no world — it is arithmetic about an arm — but it does
   * belong to whoever is swinging it, so it moved onto the seat
   * (`seats[0].paddle`): built once with the seat, retuned by F4, told to
   * `cancel()` when that rider teleports. `TargetField` *is* a world, stays
   * here, and is rebuilt with the sampler, the controllers and the referee on
   * every `installLevel` — one field of targets for every seat, because two
   * riders share one world.
   */
  targets: TargetField;
  /**
   * Knockabout's own personal bests — M14, §13 q15.
   *
   * **A second store rather than a second row in the first one.** `records.ts`
   * keys by level id alone and decides a record with `totalSeconds`, lower
   * winning; a score filed there would read as a lap time, beat every real lap
   * on the route, and evict its ghost. `knockaboutRecords.ts` says the rest.
   */
  get knockaboutRecords(): KnockaboutRecordsStore { return this.bests[this.steering].knockabout; }
  /** Simulation seconds this Knockabout run has lasted. Shown, worth nothing. */
  private knockaboutSeconds = 0;
  /**
   * The couch match's referee — M26 Phase 4 (§26.5).
   *
   * `readonly` and built once, on the chase referee's terms and for its reason: it is
   * handed no world, so a world swap has nothing to rebuild in it. Which
   * referee a Knockabout run answers to is decided by **seat count** at the
   * mode's entrance, and everything downstream asks this object's own phase
   * rather than the app state — `AGENTS.md`'s rule about gating a mode's lane
   * on its referee.
   */
  readonly match = new KnockaboutMatch();
  /**
   * Where this bout's three or four riders are standing — M37 §37.4, q170.
   *
   * **The whole pack or nothing.** `spawnSlot` answers one seat at a time and
   * two accepted individual slots can be the same slot, so a group start is
   * produced, validated and accepted as a unit by `simulation/groupSpawn.ts`
   * and then held here for the life of the bout. `spawnForSeat` reads it, so
   * one rider's quick reset puts *that* rider back on *their* slot without
   * re-drawing anybody else's — which is §37.4's rule, and the reason this is
   * a stored pack rather than a producer re-run per reset.
   *
   * Null means "no group start applies": one or two riders, or a run that is
   * not a match. A world whose search refuses never gets this far — the bout
   * is refused at the entrance instead (`drawGroupPack`). Cleared wherever the
   * referee stands down, through `abandonMatch`.
   */
  private matchPlacement: MatchPlacement | null = null;
  /**
   * How many bouts this session has armed — the match-placement seed's
   * ordinal (§37.4: "each new bout gets a fresh seed").
   *
   * **A counter rather than `Math.random`**, so the QA bridge reproduces a
   * pack: the same world, the same participant count and the same bout number
   * draw the same ring, every boot. *Ride it again*, *Retry*, a *New route*
   * and a mode round trip all pass through `enterKnockabout`, so all of them
   * are a new bout with a new draw — which is the fresh seed q170 asked for,
   * not a promise that two successive packs cannot resemble one another.
   */
  private boutOrdinal = 0;
  /**
   * Fixed steps the match countdown has held the room for, this session.
   *
   * Reported on `snapshot().match` and nowhere else. It exists because
   * "nothing moved" is the *absence* of an effect and a spec asserting only
   * absence cannot tell a working freeze from a countdown that never ran: this
   * is the positive half, and it counts the steps on which `stepSeat` returned
   * above `controller.step`.
   */
  private countdownHeldSteps = 0;
  /** Whether the group start's refusal has already been logged this session. */
  private packRefusalWarned = false;
  /**
   * The last answer to "can this world hold a bout for this room", and which
   * world and width it was about — `matchPackFits`' memo.
   *
   * The pause card's greyed-out control asks the question on every drawn
   * frame, and the question costs a thirty-two candidate validated search.
   */
  private packFits: { readonly key: string; readonly fits: boolean } | null = null;
  /**
   * Multiplier on the pair separation a group start must clear. **One in the
   * game, always** — the QA bridge's `setGroupSpawnSeparationScale` is the
   * only thing that moves it, so a spec can make the real producer refuse.
   */
  private groupSpawnSeparationScale = 1;
  /** What the last finished couch match scored, for the results screen. */
  private lastMatch: MatchResult | null = null;
  /** What the last finished run scored, for the results screen. */
  private lastKnockabout: { struck: number; total: number; seconds: number } | null = null;
  private lastKnockaboutWasRecord = false;

  // -- The chase (M18) --------------------------------------------------------
  //
  // Everything here is null on a world that cannot host a chase, and the mode's
  // entrance is what refuses such a world (§13 q26). The alternative — a cop
  // built on every world and hidden — would pay for a rig and a controller on
  // the title screen of the hand-authored city, which is where most players
  // spend their first minute.

  /**
   * The referee: the clock, the busts, the boundary, the deal and the
   * director — M39 Part P's `ChaseRoom` since P2 (§39.6b.3 "The endings"), in
   * the place M18's `ChaseRun` held. The solo face is its one-outlaw case,
   * armed for the pack `installChaseWorld` built; `ChaseRun` stays in
   * `simulation/chase.ts` as the one-cop wrapper its own suite pins (A-2).
   */
  readonly chaseRoom = new ChaseRoom();
  get chaseRecords(): ChaseRecordsStore { return this.bests[this.steering].chase; }
  /**
   * The Trick Run's personal bests — M38 §38.5, the fourth records sibling.
   *
   * Its own `SafeStorage` namespace for `trickRecords.ts`'s reason: a score of
   * 42 filed beside a lap time would read as forty-two seconds and beat every
   * real lap on the venue.
   */
  get trickRecords(): TrickRecordsStore { return this.bests[this.steering].tricks; }
  /**
   * The route as one line, derived once per world.
   *
   * Null when the plan states no through line, which is the proving ground and
   * every fixture. `Game.chaseAvailable` is that fact said as a question.
   */
  private spine: RouteSpine | null = null;
  private streetLoops: StreetLoops | null = null;
  /**
   * The pack — M39 Part P (§39.6b.3). Empty on a world that cannot host a
   * chase; otherwise `packSize` CPU pursuers, the tail first.
   *
   * Each is **a second `EucController` over the same sampler**, which is the
   * whole of what makes him ride like a player: hazards, wobble, kerbs, the
   * wall standoff and the ragdoll are all his too, and none of it is code this
   * file had to write. Rebuilt with the world beside the player's own
   * controller, for the reason the hazard field is: one outliving its plan
   * would put the last route's potholes under this one's cop.
   */
  private pursuers: Pursuer[] = [];
  /**
   * The slots the pack is dealt into, built once: each one's paddle is **his,
   * and only his** (§13 q28, one per cop since §39.6b.3 "The strike") — a
   * separate `Paddle` from the player's, because two wielders swinging one
   * state machine would share a cooldown and a swing phase. `Game.paddle`
   * stays exactly what it was: Knockabout's, in the player's hands.
   */
  private readonly pursuerParts: readonly PursuerParts[] =
    Array.from({ length: MAX_PACK }, () => createPursuerParts());
  /** This world's patrol posts (`copPack.choosePatrolPosts`), null with no patrols or no spine. */
  private patrolPosts: PatrolPosts | null = null;
  /**
   * The referee's input, built once per world around the pursuers' own
   * `facts` and the one outlaw's (§2a.1). Null with no pack.
   */
  private chaseInput: ChaseRoomInput | null = null;
  /** The solo outlaw's facts — seat 0's, written in place each step. */
  private readonly outlawFacts = { offRoute: 0, crashed: false, teleported: false, gaveUp: false };
  /**
   * Every outlaw's facts, index-for-index with the room's outlaws — M39 Part
   * P's couch face (§39.6b.3b, §2a.1). Entry 0 **is** `outlawFacts`, so the
   * solo face writes the object it always wrote; the other two exist for a
   * couch of three outlaws and are built once.
   */
  private readonly outlawFactsPool: { offRoute: number; crashed: boolean; teleported: boolean; gaveUp: boolean }[] = [
    this.outlawFacts,
    ...Array.from({ length: CHASE.roomSize - 2 }, () => ({ offRoute: 0, crashed: false, teleported: false, gaveUp: false })),
  ];
  /**
   * The human cop's facts, the room's pursuer 0 when a seat holds the slot
   * (§2a.1, q215). A seat rather than a `Pursuer`: he has no brain, no
   * director and no post, and his body is his seat's controller.
   */
  private readonly humanCopFacts: Pursuer['facts'] = {
    crashed: false, parked: false, speed: 0, teleported: false, paddleArmed: false,
    distance: [Infinity], outlawClosing: [0],
  };
  /**
   * Was this round armed for a couch? — §39.6b.3b. Set where a round is dealt
   * (`dealChaseRoom`) from `couchSession`, and cleared with the couch. Every
   * couch-only rule below asks it, so a solo round takes exactly the path the
   * solo face shipped with.
   */
  private chaseIsCouch = false;
  /** Outlaw k's seat, index-for-index with the room's outlaws; `[0]` solo. Game keeps the map (§2a.1). */
  private readonly chaseOutlawSeats: number[] = [0];
  /** Each chair's outlaw index this round, −1 for the cop's seat or a chair outside the room. */
  private readonly chaseSeatOutlaw: number[] =
    Array.from({ length: COUCH_SEATS }, (_unused, seat) => (seat === 0 ? 0 : -1));
  /** The seat holding Officer Dorkins this round (q215), −1 while the slot is the CPU's. */
  private chaseCopSeat = -1;
  /**
   * q225: an outlaw seat's R in a couch chase, latched where the seat's R is
   * read (`stepSeat`) and handed to the referee as `OutlawFacts.gaveUp` by
   * `stepChase`, which clears it — the `seatResetThisStep` pattern, because
   * seat 0's R used to return from `step` before the referee ran (§2a.1).
   */
  private readonly chaseGiveUp: boolean[] = new Array<boolean>(COUCH_SEATS).fill(false);
  /** A seat put somewhere this step (the cop righted in place, q225): his two-body facts are void once. */
  private readonly chaseSeatPlaced: boolean[] = new Array<boolean>(COUCH_SEATS).fill(false);
  /**
   * q216: the chairs whose rig has left the world — an outlaw down for good,
   * his crash beat played. Hidden, out of contact, out of every strike set,
   * and his pane a spectator's. Cleared at every arm.
   */
  private readonly chaseSeatOut: boolean[] = new Array<boolean>(COUCH_SEATS).fill(false);
  /** Seconds left of each busted outlaw's crash beat before his rig leaves (−1 = none running). */
  private readonly chaseOutBeat: number[] = new Array<number>(COUCH_SEATS).fill(-1);
  /** Each outlaw's route distance this step, for his own home arrow (the solo face reads `spineAt`). */
  private readonly chaseOutlawDistance: number[] = new Array<number>(COUCH_SEATS).fill(0);
  /** The grid's rotation for the couch chase, `gridRotation`'s own rule (§39.6b.3b "The start"). */
  private chaseGridRotation = 0;
  /**
   * Seat 0 holds Officer Dorkins on the join wheel (q215). **Session state,
   * never the options record**: seat 0's card is the player's saved rider
   * everywhere else, and a cop written into `GameOptions.character` would be
   * a rider the chooser cannot offer, persisted. Cleared with the couch and
   * by every door that re-deals the cop (`rosterForRide`).
   */
  private hostCop = false;
  /** The last couch round's card, frozen at its end (q222); null for every solo round. */
  private lastChaseRoom: ChaseRoomResultsInput | null = null;
  /** The room read once per drawn frame for the couch lanes and the room card (`state` allocates). */
  private chaseFrameState: ChaseRoomState | null = null;
  /** This world's shared route field, kept so a room of another size can re-deal its pack on it. */
  private routeField: RouteField | null = null;
  /** The cop seat's bearing readout (q220), written in place. */
  private readonly copBearing = { bearing: Number.NaN, range: Number.POSITIVE_INFINITY };
  /** One pane per human chair for the every-pane return predicate, built once; `panes` is refilled from these. */
  private readonly paneSlots: readonly { x: number; z: number; headingY: number }[] =
    Array.from({ length: COUCH_SEATS }, () => ({ x: 0, z: 0, headingY: 0 }));
  /** Scratch for the QA snapshot's half-angles; never one of `panes`. */
  private readonly snapshotPane = { x: 0, z: 0, headingY: 0 };
  /** A second pane per chair while its view blends (1.3.0, §50): the view it is leaving. */
  private readonly blendPaneSlots: readonly { x: number; z: number; headingY: number }[] =
    Array.from({ length: COUCH_SEATS }, () => ({ x: 0, z: 0, headingY: 0 }));
  /**
   * The widest horizontal half-angle any human pane showed at the last
   * refresh, radians — §39.6b.3b "Returns with several cameras", measured
   * rather than assumed (`paneHalfAngle`). A return, solo or couch, refuses
   * on the wider of it and F4's `returnConeRadians`.
   */
  private widestPaneHalfAngle = 0;
  /** The pack as `copPack` reads it, one entry per pursuer, rebuilt per world around the slots' `body`. */
  private packBodies: readonly PackBody[] = [];
  /** Every other cop's position for a return's occupied-rung and occupied-post refusals. Reused. */
  private readonly otherCops: { x: number; z: number }[] = [];
  /** `otherCops`' entries, allocated once. */
  private readonly otherCopSpots: readonly { x: number; z: number }[] =
    Array.from({ length: MAX_PACK }, () => ({ x: 0, z: 0 }));
  /** Scratch for a pursuer's follow line (the corridor's half width where he rides). */
  private readonly pursuerSample: SpineSample = createSpineSample();
  /**
   * The human panes, for the every-pane return predicate: the solo face's one
   * (seat 0's camera), or one per chair in a couch room (§39.6b.3b "Returns
   * with several cameras"). Refilled from `paneSlots`, so nothing allocates.
   */
  private readonly panes: { x: number; z: number; headingY: number }[] = [this.paneSlots[0]];
  /**
   * The tail return's refusals (§2d): the other cops' spots and the pane
   * cone, bound once so a return allocates nothing. The spacing is written
   * from F4's live value at each return.
   */
  private readonly regroupRefusals: { -readonly [K in keyof RegroupRefusals]: RegroupRefusals[K] } = {
    others: this.otherCops,
    spacingMetres: CHASE.packSpacingMetres,
    framed: (x, z) => framedByAnyPane(
      x, z, this.panes,
      this.returnCone(),
      this.tuning.get('CHASE.patrolReturnMetres'),
      this.chaseRoom.bustRadiusMetres + 1,
    ),
  };
  /** What the referee asked for this round and what Game made of it (the QA bridge's `demands`). */
  private chaseDemandCounts = emptyDemandCounts();
  /** F3's rows for the pack, one per slot, filled in place (`debugChaseContext`). */
  private readonly debugChaseRowPool: { -readonly [K in keyof DebugChasePursuer]: DebugChasePursuer[K] }[] =
    Array.from({ length: MAX_PACK }, () => ({ role: '', state: '', gap: Infinity, cap: '' }));
  private readonly debugChaseRows: DebugChasePursuer[] = [];
  private readonly debugChase: { posts: string; probe: number | null; pursuers: readonly DebugChasePursuer[] } = {
    posts: 'none',
    probe: null,
    pursuers: this.debugChaseRows,
  };
  /** The rider, as the one thing the cops' paddles can hit. See `RiderTarget`. */
  private readonly riderTarget = new RiderTarget();

  /**
   * Everybody a rider's paddle can hit besides a disc, and the set that
   * carries both — M26 Phase 3, addressed per seat by M37 (§37.3).
   *
   * One shared instance of each rather than one per seat: `SeatHittables` and
   * `SeatQuarries` both say why that is safe. What changed at M37 is *inside*
   * the quarry set — it was a single `RiderTarget` while the fight was two
   * riders by rule (q94), and q94 is reopened, so it is now one addressed
   * volume per seat and a sweep can find three people in one arc.
   */
  private readonly seatQuarries = new SeatQuarries();
  private readonly seatHittables = new SeatHittables();

  /**
   * Where each rider was when this tick began — M26 Phase 3, and it exists to
   * make the fight symmetric.
   *
   * **A swing is judged against the tick's own world, never against whatever
   * the other seat happens to have been stepped to.** The seats step in order,
   * so seat 0's paddle would otherwise sweep at a seat 1 that had not moved yet
   * while seat 1's swept at a seat 0 that had — half a step of advantage to
   * whoever sits second. That sounds like nothing and is not: two riders
   * closing head-on at the top speed cover **0.37 m** of relative ground in one
   * fixed step, against a capture window of `riderHitRadius + headRadius` =
   * 0.51 m. Nearly three quarters of the hit window, handed to one player,
   * invisible in every test that only asks whether a strike landed.
   *
   * So both swings read the same snapshot, taken once before the seat loop.
   * It is deliberately *not* `previousPose`, which means "the tick before this
   * one" for a seat that has stepped and "two ticks before" for one that has
   * not — a definition that depends on loop position is the bug rather than
   * the fix.
   */
  private readonly aimPoses: { x: number; y: number; z: number }[] =
    Array.from({ length: COUCH_SEATS }, () => ({ x: 0, y: 0, z: 0 }));

  /**
   * Which seats' paddles found the other rider this tick, still unspent — M26
   * Phase 5's QA repair, and `aimPoses`' other half.
   *
   * **The snapshot made the two swings ask the same question; this makes them
   * get the same answer.** `aimPoses` fixed *where* each paddle sweeps and left
   * *when* each hit lands inside the seat loop, so seat 0's strike was applied
   * while seat 1 was still waiting to be stepped — and a struck rider is a
   * crashing rider, whose paddle `stepPaddle` cancels on sight. Two riders
   * putting each other down on the same fixed step therefore scored once, for
   * seat 0, every time; seat 1's swing was cancelled by the crash it had
   * already earned. Either of them scores that exchange alone, which is what
   * made it invisible: nothing about the geometry was asymmetric, only the
   * order the effects were spent in.
   *
   * It is also what let a strike land across the map. The sweep is judged
   * against a pre-step snapshot, and a rider who pressed `R` this tick is no
   * longer anywhere near the pose their opponent swung at — thirty metres away,
   * at spawn, and still wobbled and audible. `stepContact` had the identical
   * problem and the identical answer (`seatReset`), because these are the same
   * kind of fact: something true of *two* riders, which cannot honestly be
   * resolved until both have moved.
   *
   * So a rider hit is recorded here and spent by `spendRiderStrikes`, once,
   * after the seat loop and beside contact.
   *
   * **What M37 changed: both ends, and the room for all of them** (§37.3). The
   * buffer this replaces held four `number`s — the *attacker's* index, with the
   * victim re-derived at spend time from a method that could only answer "the
   * other one". At four seats one step can legitimately carry all **twelve**
   * directed pairs, and the old capacity guard dropped the overflow with no
   * throw, no counter and no log. `StrikeBatch` is sized `seats × (seats − 1)`,
   * carries attacker × victim × swing identity with the immutable paddle facts
   * beside them, counts anything it could not take, and resolves the whole step
   * at once under q173's shared-credit rule. Pre-allocated and filled in place,
   * because this runs every tick of every couch match and `raceBodies` is this
   * file's own record of what a per-step allocation at 120 Hz costs.
   */
  private readonly strikes = new StrikeBatch(COUCH_SEATS);

  /**
   * Whether a pool overflow has already been reported this session — M37.
   *
   * §37.3 asks for "no silent overflow", and the honest reading of that is one
   * loud line rather than one per tick: a room that has started dropping
   * strikes would otherwise fill the console 120 times a second and drown the
   * evidence of what caused it. Every browser spec collects console errors, so
   * this is also the mechanism that would fail the suite.
   */
  private strikeOverflowReported = false;

  /**
   * Which seats teleported on the step being resolved, **for the strike batch
   * alone** — M37 §37.3.
   *
   * A second latch beside `seatResetThisStep` rather than a second *reader* of
   * it, which the section names explicitly: that flag is consumed and cleared
   * by `raceInputs`, so a strike resolver reading it would either race the race
   * referee for the fact or quietly clear it out from under them. Written in
   * the seat loop beside the other two and drained by `spendRiderStrikes` on
   * every step, hit or no hit.
   *
   * Per seat and not an aggregate, because that is the behaviour change: at two
   * seats "somebody teleported" and "this pair teleported" are the same
   * sentence, and at four they are not — an unrelated respawn must not void a
   * fight happening across the road.
   */
  private readonly strikeResetThisStep: boolean[] = new Array<boolean>(COUCH_SEATS).fill(false);

  /**
   * The per-seat facts `StrikeBatch.resolve` is handed, filled in place.
   *
   * `racePool`'s shape and for its reason: this is built on a step where a
   * paddle actually landed on somebody, which is rare, but the slots are made
   * once all the same. Index-for-index with the seats, `present` false for
   * chairs nobody is in — the resolver reads the array's length as the room's
   * width and refuses anybody who is not in the bout.
   */
  private readonly strikeParticipants: { -readonly [K in keyof StrikeParticipant]:
    StrikeParticipant[K] }[] = Array.from({ length: COUCH_SEATS }, () => ({
      present: false, down: false, immune: false, reset: false, headingY: 0,
    }));

  /**
   * Which seats teleported on the step being resolved — M27 Phase 3.
   *
   * The per-seat half of `seatReset`. Sized from `COUCH_SEATS` beside the
   * other scratch pools and written every step by the seat loop, so nothing
   * downstream can read a stale answer from a step that did not run.
   */
  private readonly seatResetThisStep: boolean[] = new Array<boolean>(COUCH_SEATS).fill(false);
  /**
   * Contact's own copy of the step's teleports (1.4.0, QA R2-COUCH1-CLEAR):
   * cleared before the seat loop and set beside `seatReset`, so it names this
   * step's resets and no other. Not `seatResetThisStep` (latched until
   * `raceInputs` drains it) nor `strikeResetThisStep` (drained just before
   * `stepContact`).
   */
  private readonly contactResetThisStep: boolean[] = new Array<boolean>(COUCH_SEATS).fill(false);
  /** Scratch for `raceInputs`: the per-seat slots, one each, made once. */
  private readonly racePool: { -readonly [K in keyof RaceRiderInput]: RaceRiderInput[K] }[] =
    Array.from({ length: COUCH_SEATS }, () => ({ x: 0, y: 0, z: 0, reset: false }));
  /**
   * The list `raceInputs` hands the referee — the pool's first `seats` slots.
   * Rebuilt only when the seat count changes; between changes the same array
   * goes out every step, because the old `slice(0, seats)` was an allocation
   * at 120 Hz under a comment claiming there were none (QA repair, 2026-08-31).
   */
  private readonly raceBodies: { -readonly [K in keyof RaceRiderInput]: RaceRiderInput[K] }[] = [];
  /**
   * Each seat's trick facts for the step being taken — M36 §36.6.
   *
   * The race input pool's shape and for its reason: this is written 120 times
   * a second for every seat that is riding, so it is filled in place. It is
   * the **one** place the §36.6 facts are assembled, and both referees are
   * handed the very same struct — `stepTrackDay` hands seat 0's to the lap
   * session and `raceInputs` hangs each seat's off the race input — so a race
   * and a track day cannot end up observing two different readings of one
   * step.
   *
   * Written at exactly two points in `stepSeat`: cleared on the reset path
   * (which integrates nothing and returns), and filled straight after the
   * controller and the pose have stepped. Nothing else writes it, so a slot
   * can never hold a stale edge from a step that did not run.
   */
  private readonly trickPool: TrickFacts[] =
    Array.from({ length: COUCH_SEATS }, () => createTrickFacts());
  /**
   * Whether a seat was *put* somewhere since its last step — M36 §36.6.
   *
   * The quick reset is handed to the referees through their own channels
   * (`TrackDayRun.restart`, `RaceRiderInput.reset`), but the bridge teleport,
   * the world swap and the re-dress are not resets and must not become them.
   * They are still teleports, and §36.6 is explicit that a teleport can never
   * look like a launch, a landing or a completion — so the fact is latched
   * here and spent into the next step's facts, where the observer discards the
   * flight it interrupted and credits nothing for it.
   */
  private readonly seatTeleported: boolean[] = new Array<boolean>(COUCH_SEATS).fill(false);
  /**
   * Where each seat's **contact patch** last touched the ground, world XZ — M38 q189.
   *
   * The launch feature of a flight is the feature the wheel was *standing on*
   * when it left, and on the takeoff step the pose is already in the air: a
   * hop's impulse and a ledge's falling ground both open a gap on the very
   * step `tookOff` is true, and the wheel has already travelled forward, which
   * on a kicker's lip is past the polygon that names it. So the XZ is latched
   * on every step the wheel is *down* and read on the step it is not — the
   * last grounded contact, which is the thing the feature is a fact about.
   *
   * Filled in place, two numbers per seat, allocated once: this is written 120
   * times a second per riding seat and §38's determinism contract is that the
   * same script rides the same way whether a run is armed or not.
   *
   * A teleport re-seats it rather than leaving it under the old world's
   * geometry, for the reason `seatTeleported` exists: a rider put somewhere is
   * not a rider who rode there, and a stale patch would name a feature that is
   * nowhere near them.
   */
  private readonly seatContactX: number[] = new Array<number>(COUCH_SEATS).fill(0);
  private readonly seatContactZ: number[] = new Array<number>(COUCH_SEATS).fill(0);
  private readonly spineAt: SpineLocation = createSpineLocation();
  /** Scratch for the HUD's "which way is the route" arrow (M20). Allocation-free. */
  private readonly spineSample: SpineSample = createSpineSample();
  /**
   * How far the nearest standing cop is from the rider right now, metres — the
   * pack's reduction since M39 Part P (§39.6b.3 "Sound, HUD, card": `copClose`
   * is *any* cop inside the bust radius), the same one the referee's
   * `nearestCopMetres` makes, kept here because the probe rides the pack with
   * no referee to ask. Parked patrols count: a cop standing at his post beside
   * the rider is close. Never the siren's input — that is the room's riding
   * pair (§2a.5).
   */
  private copGap = Infinity;
  /** What the last finished chase did, for the results screen. */
  private lastChase: { survived: number; escaped: boolean; outcome: string } | null = null;
  private lastChaseWasRecord = false;
  /**
   * `?chaseprobe=1` — a brain-ridden cop on any route, with no chase rules.
   *
   * M13's `?hazardprobe=` and M14's `?targetprobe=` on the same terms: it is
   * read at boot, held for the session, replayed into every world swap, and is
   * neither an option nor level identity. It is **not** in `Game.probing`,
   * because unlike those two it changes nothing about the world — no plan, no
   * placement, no id — so a personal best set while it is on is a best set on
   * the world everybody else rides.
   */
  private readonly chaseProbe: boolean;
  /**
   * `?cops=1|2|3` — the pack's A/B, M39 Part P (§39.6b.3 "Diagnostics").
   *
   * Sizes the solo pack instead of the rule (`cpuPackSize(1, false)`, three):
   * `?cops=1` is one cop on the new referee — the shipped chase plus A-1,
   * A-12 and the tail rung's pane refusal (docs/M39_CHASE.md §1 rule 3,
   * §2d), so the A/B against `?cops=3` varies the count alone — `?cops=2` a
   * tail and one patrol, `?cops=3` the rule itself. Parsed beside
   * `?chaseprobe=` in spirit and read here as a field initialiser, on
   * `presentationOverride`'s terms, because the boot world's pack is built in
   * the constructor. **It joins `probing`** (R-14, §39.6b.3 "Records"): a run
   * against a pack the rule did not deal is filed nowhere, and takes the
   * existing "Diagnostic run — personal best not saved" note rather than a
   * second predicate. Not an option, not level identity, never saved.
   */
  private readonly copsProbe: number | undefined
    = copsProbeFrom(typeof window === 'undefined' ? '' : window.location.search);

  /**
   * M13 Phase 2's diagnostic hazard cadence, metres, or undefined.
   *
   * **Not an option and never one** (invariant 5): what is lying in the road is
   * a fact about the world, not presentation the player configures, and it
   * reaches `simulation/` only as the plan that got built. It is also not part
   * of level *identity* — `worldLink` never writes it and records are still
   * filed under the same level id — so it sits here beside the renderer's
   * fields rather than in `GameOptions` or in the seed.
   */
  private readonly hazardProbe: number | undefined;
  /**
   * M14 phase 2's diagnostic target cadence, metres, or undefined.
   *
   * `hazardProbe`'s twin, on `?hazardprobe=`'s exact terms — read at boot
   * because it decides what is *in* the world and the world is settled before
   * the first frame, held for the session, replayed into every world swap, not
   * an option, and not level identity.
   */
  private readonly targetProbe: number | undefined;
  /**
   * `?mph=<n>` — M30 Phase 0's top-speed switch, mph, or undefined.
   *
   * `?wobble=` and `?hazardprobe=` at once (`docs/PLANS.md` §30.3a): read at
   * boot on `hazardProbeFromQuery`'s grammar, held here for the session, and
   * written as a preset into the live-tuning store in the constructor, which
   * is what carries it across every world swap — `installLevel` replays
   * `applyTuning()` onto every fresh controller, camera and director. It
   * joins `probing`, because a personal best has no tuning fingerprint. Not
   * an option, not level identity, never in `GameOptions` (invariant 5).
   *
   * **From M30 Phase 1 it is also handed to the generator**, at every
   * `requestRoute` and `createLevel` in this file: hazard and target
   * separation are *times* paid in metres, so a route ridden at 65 mph is
   * spaced for 65 (≈82 m and ≈26 m rather than ≈63 and ≈20) and its jumps are
   * judged against the run-up a 65 mph wheel actually builds. Without it an
   * overridden wheel would ride routes spaced for the shipped one, which is
   * unfair by the game's own rule. The three hand-authored worlds ignore it and
   * are covered by tests instead (`level/levels.ts`, `BUILDERS`).
   */
  private readonly topSpeedMph: number | undefined;

  /**
   * `?presentation=baseline|enhanced` — M36 Phase 5's one diagnostic.
   *
   * **A diagnostic on `?mph=`'s exact terms, and emphatically not an option.**
   * A presentation recipe is chosen by `render/presentation.ts` *after* a plan
   * exists, from whether the richer topology still fits every frame contract;
   * that selector is what every player gets and this parameter cannot change
   * it. What it does is make the other rung buildable from outside, so a
   * browser can install the baseline over a world the ladder enhanced and
   * compare live counters between the two — which was previously only half
   * provable (M36 Phase 4, `p34-browser`'s open issue 1).
   *
   * Three lines keep it on the diagnostic side of the options firewall
   * (invariant 5): it is read from the address and never from `GameOptions`,
   * it is never written back anywhere, and the plan is never re-priced for it,
   * so what a *record* is filed against is untouched. It is deliberately not
   * part of `probing`: unlike a hazard cadence it changes nothing the
   * simulation can see, so a ride under it is still a ride.
   *
   * Read as a field initialiser rather than in `applyDebugQuery`, because the
   * world is built in the constructor and a recipe applied one call later
   * would mean tearing down and rebuilding the terrain the boot frame drew.
   */
  private readonly presentationOverride: PresentationRecipeId | undefined
    = presentationOverrideFrom(typeof window === 'undefined' ? '' : window.location.search);

  /**
   * `?ultrakit=` and `?ultrafault=` — M39's two Ultra diagnostics
   * (`docs/M39_ULTRA.md` §6.3 W1, §8.1), on `?presentation=`'s exact terms.
   *
   * `?ultrakit=-lighting` builds Ultra with one component switched off, which
   * is how U1 shows what the forms and surfaces earn alone; `?ultrafault=sky`
   * makes the next Ultra activation fail at that stage, which is how the
   * fallback to High is proved from outside. Both are read from the address
   * and never from `GameOptions`, never saved and never written back, and
   * neither is part of `probing`: they change what is drawn and nothing the
   * simulation can see. The grammar is `app/renderTier.ts`'s, where it is
   * tested. Field initialisers for `presentationOverride`'s reason: both
   * must be in the renderer before the constructor builds the boot world.
   */
  private readonly ultraKitOverride: UltraKitOverride | null
    = ultraKitOverrideFrom(typeof window === 'undefined' ? '' : window.location.search);
  private readonly ultraFault: UltraFaultPlant | null
    = ultraFaultFrom(typeof window === 'undefined' ? '' : window.location.search);

  /**
   * Whether a multiplayer session owns the frame — M39 (PLANS §39.6).
   *
   * **A flag, not a seat count.** It rises at the first line of `openCouch`
   * and whenever a second seat is about to join the scene, and falls only
   * where the session ends: `closeCouch`, and the title. "A one-seat remnant
   * of a couch session remains multiplayer until that session ends", so a
   * guest leaving mid-session leaves this true and the frame on High. The
   * transitions are `renderTier.ts:multiplayerAfter`'s.
   */
  private multiplayerSession = false;
  /**
   * The ordinary tier the title's Ultra toggle turns back to — session only.
   *
   * Recorded whenever the requested quality moves from an ordinary tier to
   * Ultra, from either entrance, and cleared when Ultra is left
   * (`renderTier.ts:returnTierAfter`); null means "High". Never persisted:
   * PLANS §39.6 asks for the *previous ordinary tier for the session*, and a
   * saved Ultra at the next boot has none to return to.
   */
  private ultraReturnTier: OrdinaryQuality | null = null;
  /**
   * What `renderer.setQuality` was last told, or null before it was told
   * anything. **The guard that keeps session boundaries from calling it**:
   * the ordinary tier under a couch session is the one under solo play, so
   * opening and closing a couch never re-runs `setQuality` — which would
   * silently undo `applyTuning`'s pixel-ratio reset (q206) for Low and Medium
   * players, a behaviour change this milestone is not allowed to make.
   */
  private appliedOrdinary: OrdinaryQuality | null = null;
  /** What `renderer.setUltraWanted` was last told. */
  private appliedUltraWanted = false;
  /**
   * A quality choice that switches Ultra on or off, waiting for its notice to
   * reach the screen — the loading notice (the owner's rides, 2026-09-25).
   *
   * `pendingRoute`'s pattern: the press writes "Loading Ultra graphics…"
   * (`menus.setQualityBusy`) and arms this; `beforeFrame` counts
   * `ULTRA_SWITCH_PAINT_FRAMES` frames down and then makes the change, whose
   * `applyRenderTier` is the one- to three-second freeze. Driven from the
   * loop, so the game keeps one `requestAnimationFrame` owner.
   */
  private pendingQuality: { readonly from: QualityLevel; readonly to: QualityLevel } | null = null;
  private pendingQualityFrames = 0;
  /**
   * Frames the busy state outlives the switch (`ULTRA_SWITCH_SETTLE_FRAMES`),
   * so presses the browser queued behind the freeze reach a control that
   * refuses them. Zero when no switch is in flight.
   */
  private qualitySettleFrames = 0;

  /** Plain live footprints are read from controllers, never their render rigs. */
  private populationBodies(): readonly { id: string; kind: 'human' | 'cop'; controller: EucController; pose: EucPose; body: PopulationFootprint }[] {
    const bodies: { id: string; kind: 'human' | 'cop'; controller: EucController; pose: EucPose; body: PopulationFootprint }[] = [];
    const append = (id: string, kind: 'human' | 'cop', controller: EucController): void => {
      const pose = createPose(); controller.writePose(pose);
      bodies.push({ id, kind, controller, pose, body: { x: pose.x, z: pose.z, headingY: pose.headingY,
        minY: pose.y, maxY: pose.y + POPULATION_OCCUPANT.heightMetres,
        halfWidthMetres: POPULATION_OCCUPANT.halfWidthMetres,
        halfLengthMetres: POPULATION_OCCUPANT.halfLengthMetres,
        velocityX: Math.sin(pose.headingY) * pose.speed, velocityZ: Math.cos(pose.headingY) * pose.speed } });
    };
    // The first controller is built before the seat array. Hidden watching
    // outlaws have no world occupancy; held/parked visible bodies still do.
    for (const [index, seat] of (this.seats ?? []).entries()) {
      if (this.chaseIsCouch && this.chaseSeatOut[index]) continue;
      append(`human-${index}`, 'human', seat.controller);
    }
    for (const pursuer of this.pursuers) {
      // A pack controller is born at a private scratch spawn. It gains world
      // occupancy only after an actual checked placement installs it.
      if (this.copRiding && pursuer.worldPlaced) append(`cop-${pursuer.index}`, 'cop', pursuer.controller);
    }
    return bodies;
  }

  private populationOccupants(bodies = this.populationBodies()): readonly PopulationOccupant[] {
    return bodies.map(value => {
      const before = this.populationBefore.get(value.id);
      const teleported = this.populationBoundaryTeleports.has(value.id)
        || (before !== undefined && before.serial !== value.controller.discontinuitySerial);
      return { id: value.id, kind: value.kind, previous: before?.body ?? value.body,
        current: value.body, teleported };
    });
  }

  private populationReservationOwner(item: PopulationReservation): string {
    return item.id.split('/')[0];
  }

  /** Exact destination pose; the controller owns slope and suspension arithmetic. */
  private populationAllowsSpawn(id: string, spawn: Spawn): boolean {
    if (this.populationPlan.actors.length === 0) return true;
    const controller = this.populationPlacementControllers.get(id) ?? this.populationPlacementProbe;
    return this.populationPhysicalPlacementClear(id, controller.placementOccupancyPose(spawn));
  }

  private populationPhysicalPlacementClear(id: string, pose: RiderOccupancyPose): boolean {
    // **A seat never vetoes a seat** (MI-1/MI-2, 2026-10-03). Seat slots, race
    // grids and M37 packs are spaced against each other by their producers,
    // and M26 contact eases apart riders who do touch; counting the other
    // seats' pre-move bodies and reservations refused the accepted 1.6 m
    // abreast slots and every group re-placement. NPC actors and CPU cops
    // still block a seat, and a cop placement still sees every seat.
    const seat = id.startsWith('human-');
    const parts = this.populationPhysicalCertificates.components(id, pose, pose, 0, 'placement');
    const occupants: PopulationOccupant[] = this.populationBodies()
      .filter(value => value.id !== id && !(seat && value.kind === 'human'))
      .flatMap(value => this.populationPhysicalCertificates
        .components(value.id, value.pose, value.pose, 0, 'placement').map(component => {
          const body = component.at(0); return { id: `${value.id}/${component.componentId}`,
            kind: value.kind, previous: body, current: body };
        }));
    const reservations = this.populationReservations.filter(value => {
      const owner = this.populationReservationOwner(value);
      return owner !== id && !(seat && owner.startsWith('human-'));
    });
    if (!parts.every(component => this.population.recoveryClearance(component.at(0), occupants, reservations).clear)) return false;
    // A direct reset inside an open epoch may not install a body across an
    // NPC's already prepared path. This is placement refusal, never a sweep
    // from the previous controller position to the requested destination.
    // A held-step response recovers after actors are sealed: their final
    // bodies above are then the whole answer (CP-3).
    return !this.populationPhysicalEpochOpen || this.population.contactsCommitted
      || resolvePopulationCompoundMotionBatch(this.population.actorMotions(), parts).hits.length === 0;
  }

  /** One optional physical-world port shared by every active controller. */
  private populationPort(id: string, kind: 'human' | 'cop'): EucDynamicWorld | undefined {
    if (this.populationPlan.actors.length === 0) return undefined;
    return { hull: POPULATION_OCCUPANT, occupantKind: kind,
      // Native rag/wheel side constraints read the current sealed epoch when
      // they actually run. A captured installation-time actor array is stale.
      ragObstacleBodies: () => this.population.actorFootprints(),
      // Actual contact decisions belong to the complete private transaction.
      resolveMotion: () => null,
      canReact: request => populationPhysicalReactionAllowed({ ownerId: id, request,
        population: this.population, certificates: this.populationPhysicalCertificates,
        occupants: this.populationBodies().map(value => ({ id: value.id, pose: value.pose })),
        reservations: this.populationReservations }),
      canPlace: request => {
        // Private scratch construction is not a world placement. Its spawn
        // is deliberately the player's origin, already reserved by human-0.
        // Every actual CPU reset/recovery still checks all occupants/NPCs.
        // A seat's constructor is not a checked placement either (MI-1,
        // 2026-10-03): it runs inside `installLevel`, `openCouch` and
        // `growCouch`, where a throw leaves a world half-installed. The check
        // is the slot search before it (`spawnForSeat`) or the `resetSeats`
        // after it; old-world controllers never obstruct a new-world one.
        if (request.reason === 'construct') return true;
        return this.populationPhysicalPlacementClear(id, request.occupancyPose);
      },
      didPlace: request => {
        // A scratch CPU construction is never installed in the shared world.
        // Only committed player placements and actual CPU resets reserve space.
        if (kind === 'cop' && request.reason === 'construct') return;
        if (kind === 'cop') {
          const pursuer = this.pursuers.find(value => `cop-${value.index}` === id);
          if (pursuer) pursuer.worldPlaced = true;
          if (!this.copRiding && !this.placingPack) return;
        }
        this.populationReservations = this.populationReservations.filter(value => this.populationReservationOwner(value) !== id);
        for (const component of this.populationPhysicalCertificates.components(id,
          request.occupancyPose, request.occupancyPose, 0, 'placement')) {
          this.populationReservations.push({ id: `${id}/${component.componentId}`, footprint: component.at(0),
            expiresAtClockSeconds: this.population.clockSeconds + POPULATION.placementReservationSeconds });
        }
      } };
  }

  /** Read each already-censused native pose once; detach component values before
   * reusing a certificate slot. No compiled closure survives this method.
   * The placement footprint is a pure function of the certificate set and the
   * exact pose, and seal's pose is next begin's, so an unchanged body reuses it. */
  private populationAnticipationOwners(bodies = this.populationBodies()): readonly CompactAnticipationOwner[] {
    const certificates = this.populationPhysicalCertificates, cache = this.populationOwnerComponents;
    const owners = bodies.map(value => {
      let known = cache.get(value.id);
      if (known === undefined || known.certificates !== certificates || !samePopulationPose(known.pose, value.pose)) {
        let complete = true, components: readonly CompactOwnerComponent[];
        try {
          components = certificates.components(value.id, value.pose, value.pose, 0, 'placement')
            .map(part => ({ componentId: part.componentId, footprint: part.at(0) }));
        } catch {
          // Unrepresentable present occupancy is explicit behavioral refusal.
          // The original native transaction still receives the complete roster.
          complete = false; components = [];
        }
        known = { certificates, pose: copyPopulationPose(value.pose, known?.pose), complete, components };
        cache.set(value.id, known);
      }
      return { id: value.id, controller: value.controller, serial: value.controller.discontinuitySerial,
        complete: known.complete, components: known.components };
    });
    if (cache.size > bodies.length) for (const id of cache.keys()) if (!bodies.some(value => value.id === id)) cache.delete(id);
    return owners;
  }

  private beginPopulationStep(dt: number): void {
    this.populationBefore.clear(); this.populationProbed.clear();
    this.populationStepSeconds = dt; this.populationPhysicalEpochOpen = this.populationPlan.actors.length > 0;
    this.populationPreparedSteps=[];this.populationTransactionCommitted=false;this.populationPursuersPrepared=false;
    const bodies = this.populationBodies();
    this.populationBoundaryTeleports = this.populationSerialHistory.begin(bodies.map(value => ({ id: value.id, serial: value.controller.discontinuitySerial, controller: value.controller })));
    for (const value of bodies) this.populationBefore.set(value.id,
      { body: value.body, pose: value.pose, serial: value.controller.discontinuitySerial, controller: value.controller });
    this.populationReservations = this.populationReservations.filter(value =>
      value.expiresAtClockSeconds === undefined || value.expiresAtClockSeconds >= this.population.clockSeconds);
    const movingVehicle = this.populationPlan.actors.some(actor =>
      (actor.kind === 'trafficVehicle' || actor.kind === 'serviceVehicle') && actor.movement !== 'stationary');
    const anticipation = movingVehicle
      ? this.populationAnticipation.begin(this.populationAnticipationOwners(bodies), this.population.tickIndex, dt)
      : undefined;
    if (!movingVehicle) { this.populationAnticipation.clear(); this.populationOwnerComponents.clear(); }
    this.population.step(dt, this.populationOccupants(bodies), this.populationReservations, anticipation);
  }

  private finishPopulationStep(): void {
    const bodies = this.populationBodies();
    this.populationSerialHistory.seal(bodies.map(value => ({ id: value.id, serial: value.controller.discontinuitySerial, controller: value.controller })));
    if (this.populationAnticipation.pending)
      this.populationAnticipation.seal(this.populationAnticipationOwners(bodies), this.population.tickIndex);
    this.populationPhysicalEpochOpen = false;
    if(this.populationTransactionCommitted)return;
    const occupants = this.populationOccupants();
    const intents: PopulationOccupant[] = [];
    for (const value of this.populationBodies()) {
      const motion = value.controller.dynamicMotionIntent;
      if (!this.populationProbed.has(value.id) || !motion) continue;
      const before = this.populationBefore.get(value.id);
      if (before && before.serial !== value.controller.discontinuitySerial) continue;
      intents.push({ id: value.id, kind: value.kind, previous: motion.previous, current: motion.proposed });
    }
    this.populationContacts = this.population.queryContacts(occupants, intents);
  }

  /**
   * One owner's place in the epoch. An owner that starts grounded and upright
   * cannot place itself in a step (only a crash respawns) and reads no NPC rag
   * bodies, so its native step is exactly the candidate the transaction would
   * resolve; such an owner well clear of every actor is deferred instead of
   * prepared. The distance is only a prediction: `populationStepNatively`
   * proves the transaction's own admission false before keeping a native step.
   */
  private populationStepEntry(id: string, kind: 'human' | 'cop', controller: EucController, stepSeconds: number,
    actions: ActionSnapshot, finish: () => void): (typeof this.populationPreparedSteps)[number] {
    const before = this.populationBefore.get(id);
    let deferred = !controller.crashed && controller.isGrounded && before !== undefined
      && before.controller === controller && before.serial === controller.discontinuitySerial;
    if (deferred) {
      const reach = NATIVE_STEP_PREDICTION_METRES + Math.abs(before!.pose.speed) * stepSeconds * 2;
      for (const actor of this.population.actorMotionCensus().actors) {
        if (populationBodyWithin(actor.previous, before!.pose, reach) || populationBodyWithin(actor.current, before!.pose, reach)) {
          deferred = false; break;
        }
      }
    }
    // The intent as prepareStep would capture it: a later native or prepared
    // step must not see a source that has since been reused.
    const entry = { id, kind, controller, actions: Object.freeze({ ...actions }), deferred, native: false,
      finish } as (typeof this.populationPreparedSteps)[number];
    if (!deferred) this.populationPrepare(entry, stepSeconds);
    return entry;
  }

  private populationPrepare(entry: (typeof this.populationPreparedSteps)[number], stepSeconds = this.populationStepSeconds): void {
    const token = entry.controller.prepareStep(stepSeconds, entry.actions), pose = createPose();
    entry.controller.writePreparedPose(token, pose);
    entry.token = token; entry.pose = pose;
  }

  /** The provisional quarry: a deferred owner is prepared now, from its untouched start. */
  private populationProvisionalPose(id: string): EucPose | undefined {
    const entry = this.populationPreparedSteps.find(value => value.id === id);
    if (entry !== undefined && entry.pose === undefined) this.populationPrepare(entry);
    return entry?.pose;
  }

  /**
   * Step deferred owners natively, at the point the transaction would have
   * resolved them, so every earlier reader still saw their untouched start.
   * A native step is kept only when the transaction's own certificates refuse
   * to admit it, both as the original moving owner and as the parked body the
   * transaction now sees; otherwise the exact start is restored and the owner
   * is prepared in its original place. When a crashed or airborne owner makes
   * the transaction select actor yields from every neutral candidate first,
   * the neutral candidate must be unadmitted too. If a prepared owner is also
   * respawning there, its recovery clearance reads every other seat's pose,
   * so the neutral candidate must be exactly the native end (it skips wall
   * standoff, so a rider scraping a wall falls back to the transaction).
   */
  private populationStepNatively(): void {
    const entries = this.populationPreparedSteps;
    if (!entries.some(entry => entry.deferred)) return;
    const dt = this.populationStepSeconds, certificates = this.populationPhysicalCertificates;
    const actors = this.population.actorMotionCensus().actors;
    const neutralSelection = entries.some(entry => entry.controller.crashed || !entry.controller.isGrounded);
    // The transaction's own `discontinuous` test on every neutral candidate.
    // A deferred start is grounded and upright, so its candidate keeps its
    // serial (populationNativeStepPremise.test.ts): only an owner that is
    // already prepared can make this epoch respawning.
    const respawning = neutralSelection && entries.some(entry => {
      const start = this.populationBefore.get(entry.id);
      return start !== undefined && entry.token !== undefined && start.serial !== entry.token.discontinuitySerial;
    });
    // A deferred owner's neutral candidate is prepared up front only when a
    // respawn needs it to equal the native end, or when its start is not clear
    // of this census by the deferral reach (PERF-R2-1, 2026-10-04). A start
    // NATIVE_STEP_PREDICTION_METRES + 2|v|dt beyond every actor footprint is
    // far past one step's travel plus the coarse boxes, so that candidate
    // cannot be admitted; its native end is still certified below or falls
    // back to a real prepare.
    const clearOfActors = (entry: (typeof entries)[number]) => {
      const start = this.populationBefore.get(entry.id)!.pose;
      const reach = NATIVE_STEP_PREDICTION_METRES + Math.abs(start.speed) * dt * 2;
      return actors.every(actor => !populationBodyWithin(actor.previous, start, reach) && !populationBodyWithin(actor.current, start, reach));
    };
    if (neutralSelection) for (const entry of entries) if (entry.deferred && entry.token === undefined
      && (respawning || !clearOfActors(entry))) this.populationPrepare(entry);
    for (const entry of entries) {
      if (!entry.deferred) continue;
      const before = this.populationBefore.get(entry.id)!;
      if (neutralSelection && entry.token !== undefined && (entry.token.discontinuitySerial !== before.serial
        || certificates.owner(entry.id, before.pose, entry.pose!, dt, actors).admitted)) continue;
      let checkpoint = this.populationCheckpoints.get(entry.controller);
      if (checkpoint === undefined) this.populationCheckpoints.set(entry.controller, checkpoint = new EucController(this.terrain));
      checkpoint.copyMutableStateFrom(entry.controller);
      entry.controller.step(dt, entry.actions);
      // A fresh pose, as the census and a prepare form one: writePose leaves
      // the particle block untouched unless the rider is ragdolling.
      const end = createPose(); entry.controller.writePose(end);
      if (entry.controller.discontinuitySerial === before.serial
        && (!respawning || samePopulationPose(entry.pose!, end))
        && !certificates.owner(entry.id, before.pose, end, dt, actors).admitted
        && !certificates.owner(entry.id, end, end, 0, actors).admitted) { entry.native = true; continue; }
      entry.controller.copyMutableStateFrom(checkpoint);
      this.populationPrepare(entry);
    }
  }

  /** A freshly installed cop can enter after the epoch's initial body census. */
  private populationRememberPreparedStart(id: string, controller: EucController): void {
    const before = this.populationBefore.get(id);
    if (before?.controller === controller && before.serial === controller.discontinuitySerial) return;
    const pose = createPose(); controller.writePose(pose);
    this.populationBefore.set(id, { body: this.populationBodyFromPose(pose), pose,
      serial: controller.discontinuitySerial, controller });
  }

  /** The controller seals an exact whole step or its exact untouched start. */
  private resolvePopulationPreparedSteps(): void {
    this.populationStepNatively();
    const prepared = this.populationPreparedSteps.filter(entry => !entry.native);
    const result = commitPopulationPhysicalTransaction({ population: this.population,
      certificates: this.populationPhysicalCertificates, seats: this.populationBodies(),
      preparedSeats: prepared.map(entry => ({ ...entry, token: entry.token!, pose: entry.pose!,
        world: this.populationPort(entry.id, entry.kind) })), before: this.populationBefore,
      dt: this.populationStepSeconds, reservations: this.populationReservations, contactResponse: 'yield',
      preferActorYieldOwnerIds: prepared.filter(entry => entry.controller.crashed || !entry.controller.isGrounded).map(entry => entry.id),
      bodyFromPose: pose => this.populationBodyFromPose(pose) });
    this.populationContacts = result.contacts;
    this.populationPhysicalEpochOpen = false;
    this.populationTransactionCommitted = true;
  }

  private populationBodyFromPose(pose:EucPose):PopulationFootprint{
    return{x:pose.x,z:pose.z,headingY:pose.headingY,minY:pose.y,
      maxY:pose.y+POPULATION_OCCUPANT.heightMetres,halfWidthMetres:POPULATION_OCCUPANT.halfWidthMetres,
      halfLengthMetres:POPULATION_OCCUPANT.halfLengthMetres,
      velocityX:Math.sin(pose.headingY)*pose.speed,velocityZ:Math.cos(pose.headingY)*pose.speed};
  }

  /**
   * The city launch pads, read-only (M42 QA bridge). `visible` is the
   * renderer's own report — never a flag this file keeps — so a drawn/armed
   * mismatch cannot hide; `armed` is each human seat's controller; and
   * `pursuerPads` is each pursuer's pad count, all zeros by construction (the
   * cop holds the empty field). `finderRuns` counts the finder's memo misses.
   */
  launchPadState(): { sites: { id: string; x: number; z: number }[]; visible: boolean; armed: boolean[];
    pursuerPads: number[]; launches: number; finderRuns: number } {
    return {
      sites: this.launchPadSites.map(({ id, x, z }) => ({ id, x, z })),
      visible: this.renderer.presentation()?.launchPads.visible ?? false,
      armed: this.seats.map((seat) => seat.controller.launchPadArmed),
      pursuerPads: this.pursuers.map((pursuer) => pursuer.controller.launchPadCount),
      launches: this.launchPadLaunches,
      finderRuns: launchPadFinderRuns(),
    };
  }

  /** Durable QA/read-only provenance; no view advances this shared clock. */
  populationState() {
    return { sourceWorldId: this.populationPlan.sourceWorldId,
      installedWorldId: this.populationPlan.installedWorldId, digest: this.populationPlan.contentDigest,
      // M47: the drawn roster's density layer ('base' is living-r1), its size,
      // and whether a tier or seat change is waiting for the running session.
      densityLayer: this.populationPlan.densityLayer ?? 'base', rosterActors: this.populationPlan.actors.length,
      densityPending: this.densityRoster() !== this.populationPlan,
      report: this.populationPlan.report,
      paths: this.populationPlan.paths.map(value => ({ id: value.id, role: value.role,
        district: value.district, lengthMetres: value.lengthMetres, closed: value.closed })),
      simulation: this.population.snapshot(), contacts: this.populationContacts.map(value => ({ ...value })),
      reservations: this.populationReservations.map(value => ({ ...value, footprint: { ...value.footprint } })) };
  }

  /**
   * M42 (Builder D) QA bridge: each seat's question bubble, read-only. `line`
   * indexes `BARK_LINES` (−1 for none); `riddenMetres` is the distance the
   * ridden-first rule has counted since the seat's last placement.
   */
  barkState(): { seat: number; visible: boolean; actorId: string | null; line: number; riddenMetres: number }[] {
    return this.seats.map((_seat, seat) => {
      const output = this.barkModels[seat].output;
      return { seat, visible: output.visible, actorId: output.actorId, line: output.lineIndex,
        riddenMetres: this.barkModels[seat].riddenMetres };
    });
  }

  /**
   * M42 (Builder D) QA bridge: the barks' runtime switch — not an option, not
   * persisted. `forceChance` makes every roll pass and is a test hook only
   * (`BARKS` is not a live tunable); capture tools can switch barks off here.
   */
  setBarksEnabled(on: boolean, forceChance = false): void {
    this.pausedView.invalidate('bridge');
    this.barksEnabled = on;
    this.barkRoom.forceChance = on && forceChance;
  }

  /**
   * M42 (Builder D): one drawn frame of every seat's bark model, from `render`
   * right after the population endpoints are written. `dt` is `render`'s local
   * `hudSeconds` — the field is already zero by then, and reading it would
   * freeze every bubble. Presentation only: nothing here reaches the
   * simulation or a record.
   *
   * The mode table (§42.2a): on in free ride (solo and couch), Challenge, and
   * a chase beyond the quiet line; off everywhere else and whenever ride input
   * is not accepted (pause included). Never for a seat without a pane, a
   * spectator, or a chase outlaw who is no longer standing.
   */
  private updateBarks(
    hudSeconds: number,
    previous: readonly BarkActor[],
    current: readonly BarkActor[],
    alpha: number,
  ): void {
    const state = this.appState.current;
    const modeOn = this.barksEnabled && this.appState.acceptsRideInput
      && (state === 'freeRide' || state === 'challenge' || state === 'chase');
    const views = this.renderer.viewCount;
    const room = this.chaseRoom;
    for (let index = 0; index < this.barkModels.length; index += 1) {
      const model = this.barkModels[index];
      const frame = this.barkFrames[index];
      const seat = this.seats[index];
      if (seat === undefined) {
        frame.modeAllows = false;
        frame.controller = null;
        frame.world = null;
        model.update(frame);
        continue;
      }
      const pose = seat.renderPose;
      const outlaw = this.chaseSeatOutlaw[index] ?? -1;
      let allows = modeOn && index < views && seat.spectating == null && seat.hud !== null;
      if (allows && state === 'chase' && outlaw >= 0 && room.phase !== 'idle'
        && room.statusOf(outlaw) !== 'standing') allows = false;
      frame.dt = hudSeconds;
      frame.controller = seat.controller;
      frame.world = this.population;
      frame.x = pose.x;
      frame.z = pose.z;
      frame.headingY = pose.headingY;
      frame.speed = pose.speed;
      frame.crashed = seat.controller.crashed;
      frame.airborne = !seat.controller.isGrounded;
      frame.discontinuitySerial = seat.controller.discontinuitySerial;
      frame.modeAllows = allows;
      frame.quiet = allows && state === 'chase' && quietNow({
        state,
        roomPhase: room.phase,
        pursuersHeld: room.pursuersHeld,
        outlaw,
        nearestCopMetres: outlaw >= 0 ? room.nearestCopMetres(outlaw) : Infinity,
        sirenRangeMetres: room.sirenRangeMetres,
        quietLineMetres: this.tuning.get('CHASE.trackerQuietGapMetres'),
      });
      frame.previous = previous;
      frame.current = current;
      frame.alpha = alpha;
      model.update(frame);
      if (!model.output.visible) seat.hud?.clearBark();
    }
  }

  /**
   * M42 (Builder D): after pane `view` is drawn — its camera matrices are
   * fresh only now — project the seat's bubble into the pane and test its
   * pending candidate, then hand the verdict back to the model. Costs nothing
   * on a frame with neither, which is almost every frame.
   */
  private presentBarks(view: number): void {
    const model = this.barkModels[view];
    const seat = this.seats[view];
    const hud = seat?.hud;
    if (model === undefined || seat === undefined || hud == null) return;
    const output = model.output;
    if (!output.visible && output.pending === null) return;
    const camera = this.renderer.cameraFor(view);

    let inBand: boolean | null = null;
    let askerHidden = false;
    if (output.visible) {
      if (output.leaving) {
        hud.setBarkOpacity(output.opacity);
      } else {
        // In the display band, or it fades and ends. The asker's head hidden
        // behind another body (a partner who stepped between) ends it too,
        // once it has been read (the model's `minimumReadableSeconds`).
        inBand = this.barkView.bubbleInBand(camera, output.anchor, output.actorId ?? undefined);
        askerHidden = inBand && bubbleHidden(camera.position, output.actorId ?? '', output.anchor, this.barkFrames[view]);
        if (inBand) {
          const pane = this.renderer.viewBounds(view);
          ndcToPane(this.barkView.ndc.x, this.barkView.ndc.y, pane, this.barkPixel);
          inBand = hud.setBark(output.text, this.barkPixel.x, this.barkPixel.y, output.opacity, pane.width, pane.height);
        }
      }
    }

    let qualified: boolean | null = null;
    let occluded = false;
    const pending = output.pending;
    if (pending !== null && !output.visible) {
      qualified = this.barkView.candidateSeen(camera, pending.anchor, pending.relativeVelocity, seat.renderPose, pending.actorId);
      if (qualified) {
        // Checked once, at this moment: never a bubble through a wall. The
        // camera's own occlusion ray (terrain and occluding blocks). A hit
        // holds the candidate out briefly (`BARKS.occlusionHoldSeconds`), so
        // a person behind a corner costs one ray per hold, not one per frame.
        const origin = this.barkRayOrigin;
        const direction = this.barkRayDirection;
        origin.x = camera.position.x;
        origin.y = camera.position.y;
        origin.z = camera.position.z;
        direction.x = pending.anchor.x - origin.x;
        direction.y = pending.anchor.y - origin.y;
        direction.z = pending.anchor.z - origin.z;
        const distance = Math.hypot(direction.x, direction.y, direction.z);
        qualified = distance > 0 && this.terrain.raycast(origin, direction, distance) === null;
        // And the asker clearly: no other body's hull across the camera's rays
        // to their head and chest, now or along the prediction — riding up to
        // one of a facing pair puts the partner's back in front of the asker.
        if (qualified) {
          const pose = seat.renderPose;
          qualified = !candidateHidden(camera.position, pending, this.barkFrames[view],
            pose.speed * Math.sin(pose.headingY), pose.speed * Math.cos(pose.headingY));
        }
        occluded = !qualified;
      }
    }
    model.reportView(qualified, inBand, this.barkRoom, occluded, askerHidden);
  }

  private terrain: PlanTerrainSampler;
  /**
   * The near-solid answer one seat's drawn pose is given before `rig.apply`
   * (1.4.0 ride fixes, `app/nearSolids.ts`). One scratch for every seat:
   * filled and spent inside the same call, never held across seats.
   */
  private readonly nearSolids = createNearSolids();
  /** Each seat's drawn simulation time at its last near-solids call (the push's ease-out clock). */
  private readonly nearSolidsDrawnAt = new WeakMap<RiderSeat, number>();
  /**
   * M47: the world's prepared population — the living-r1 base roster carrying
   * its density layer (generated worlds only). The renderer prices its High
   * roster; nothing else consumes it directly.
   */
  private preparedPopulation: PopulationPlan;
  /**
   * The roster the effective ordinary tier and the seat count draw
   * (`densityRoster`): every consumer — simulation, certificates, the view,
   * audio, QA — takes this one. At Low it is `preparedPopulation` itself.
   */
  private populationPlan: PopulationPlan;
  private population: PopulationSimulation;
  /**
   * M47: a live roster swap held because one of its restarted actors would
   * stand in a seated body (`reconcileDensityRoster`): the roster's fresh
   * simulation, built once, and the population clock of the next try.
   */
  private densityCandidate: { readonly roster: PopulationPlan; readonly simulation: PopulationSimulation } | null = null;
  private densityRetryAtSeconds = 0;
  private readonly populationPresentationPrevious = createPopulationPresentationSnapshot();
  private readonly populationPresentationCurrent = createPopulationPresentationSnapshot();
  private populationPhysicalCertificates = new PopulationPhysicalCertificates(RIDER_CONTACT, createPose());
  /** Default constructor tuning for a not-yet-created human seat's spawn search. */
  private populationPlacementProbe: EucController;
  /** Old-world controllers cannot answer a new world's spawn query. */
  private readonly populationPlacementControllers = new Map<string, EucController>();
  private populationStepSeconds = 0;
  private populationPhysicalEpochOpen = false;
  private readonly populationSerialHistory = new PopulationOwnerSerialHistory();
  private readonly populationAnticipation = new PopulationCompactAnticipationHistory();
  private populationBoundaryTeleports: ReadonlySet<string> = new Set();
  private readonly populationBefore = new Map<string, { body: PopulationFootprint; pose: EucPose; serial: number; controller: EucController }>();
  private readonly populationProbed = new Set<string>();
  private populationReservations: PopulationReservation[] = [];
  /** Start placements share temporary reservations even before chase enters. */
  private placingPack = false;
  private populationContacts: readonly PopulationContact[] = [];
  /**
   * This epoch's physical owners in the original prepare order. A deferred
   * entry (no token yet) may be stepped natively at the transaction point;
   * `native` marks one that was, and is a parked body to the transaction.
   */
  private populationPreparedSteps:{id:string;kind:'human'|'cop';controller:EucController;actions:ActionSnapshot;
    deferred:boolean;native:boolean;token?:EucPreparedStep;pose?:EucPose;finish:()=>void}[]=[];
  /** Exact start-state buffers around a native step that may yet transact. */
  private readonly populationCheckpoints = new WeakMap<EucController, EucController>();
  /** Last placement components per owner, valid for one certificate set and exact pose. */
  private readonly populationOwnerComponents = new Map<string, { certificates: PopulationPhysicalCertificates;
    pose: EucPose; complete: boolean; components: readonly CompactOwnerComponent[] }>();
  private populationTransactionCommitted=false;
  private populationPursuersPrepared=false;

  /**
   * The terrain view the renderer is drawing — **asked for, never held**
   * (M39 W1).
   *
   * A field until M39, assigned from `setLevel`'s return at the two build
   * sites. An Ultra tier change rebuilds the renderer's terrain *without* a
   * `setLevel` (`renderer.reconcileUltra`), and a field would then have held
   * the disposed view — the next frame's `setSurroundCentre` writing into
   * freed geometry. Reading through `currentTerrain()` makes that state
   * unrepresentable rather than merely avoided.
   */
  private get terrainView(): TerrainView {
    return this.renderer.currentTerrain();
  }
  /**
   * The world's potholes and its shrubs, built once per world and handed to
   * every rider in it — M25 Phase 2.
   *
   * They were built per controller until a second rider existed, which was
   * correct while "per controller" and "per world" meant the same thing. Both
   * classes are immutable spatial indexes over the plan, so one pair for
   * everybody is an allocation saved and, more to the point, is the type
   * system agreeing with §25.5's "both riders rustle the same bush".
   *
   * Rebuilt with the sampler and the referees on a world swap, and for the
   * same reason they always were: a hazard field outliving its plan puts the
   * last route's potholes in this one's road.
   */
  private hazards: HazardField;
  private softBodies: SoftBodyField;
  /**
   * The city launch pads (M42, `docs/PLANS.md` §42): the derived site list for
   * the installed world and the trigger field built from it. Rebuilt with
   * `hazards` at both construction sites; handed to human seats only — never
   * to a pursuer, the placement probe or the population (§42.2d).
   */
  private launchPads: LaunchPadField = NO_LAUNCH_PADS;
  private launchPadSites: readonly LaunchPadSite[] = [];
  /** Pad takeoffs since boot, every seat (the QA bridge's `launches`). */
  private launchPadLaunches = 0;
  /**
   * A mode change that arrived while a population physical epoch was open,
   * applied at the next step boundary so nothing changes a seat's arming
   * mid-step (§42.3a).
   */
  private launchPadModePending = false;
  /** Which world is loaded. See `GameSnapshot.world`. */
  private levelId: LevelId;
  /** Its seed, normalised. Empty unless `levelId` is `generated`. */
  private seed = '';
  /**
   * The fresh-route panel's state, mirrored so the QA bridge can read it.
   *
   * The panel is the authority on what the player sees; this is the same fact
   * in a form a browser spec can assert without parsing prose.
   */
  private routeStatus: RouteStatus = { kind: 'idle' };
  /** The mode that sent the player through Fresh route, if it was a prerequisite. */
  private routePurpose: RoutePurpose = 'ride';
  /**
   * A route the player has asked for, and how many frames to wait first.
   *
   * **The wait is one frame and it is the whole point.** Generating a route is
   * a synchronous call that takes up to about a second and a half on the seeds
   * that need all twelve attempts — which is exactly the seeds that are then
   * refused. Doing it inside the click handler means the game stops dead and
   * then says no, with nothing in between. Resolving it on the second frame
   * instead lets the "Building…" line the click wrote actually reach the
   * screen first, because a rAF callback runs *before* the paint of its own
   * frame and never after it.
   *
   * Driven from the loop's `beforeFrame` rather than from a timer of its own,
   * so the game keeps exactly one `requestAnimationFrame` owner and this adds
   * nothing that needs disposing.
   */
  private pendingRoute:
    | { readonly kind: 'seed'; readonly seed: string; readonly destination: RouteDestination }
    | { readonly kind: 'surprise'; readonly destination: RouteArrival }
    | null = null;
  private pendingRouteFrames = 0;
  /**
   * Which rider the rig in the scene is actually wearing.
   *
   * Written only where the rig is built, so it cannot drift from the geometry
   * the way a value copied out of the options record could.
   */
  private installedCharacter: CharacterId = DEFAULT_CHARACTER;
  private readonly actionState: ActionState;
  /**
   * The seats — M25 Phases 0 and 1 (docs/PLANS.md §25.5).
   *
   * Seat 0 is the player. Phase 0 routed every per-seat *read* of intent
   * through `seats[0].source`; **Phase 1 moved the rider itself** — the
   * controller, the three poses, the rig, the paddle and its head, the
   * one-shot counters and the throttle/steer/crash edge flags — off this
   * class and into the seat, and extracted the two slices that are per-rider
   * rather than per-frame: `stepSeat` and `renderSeat`. The rest of this file
   * still says `seats[0]` at the sites that are genuinely about the player,
   * which is the honest spelling: in stage 1 the referees, the records, the
   * chase and the HUD are seat 0's and no other's.
   *
   * Device wiring, the QA bridge's scripted writes, and the layout-change
   * reset stay on the concrete `actionState` on purpose: lifecycle is not a
   * seat concern (§25.3), and moving those too would put a router in this
   * class that Phase 4 builds elsewhere.
   *
   * **Phase 2 made the array grow.** `spawnSecondRider` pushes a seat and
   * `despawnSecondRider` pops it, both reachable only from the QA bridge; the
   * step and the render frame iterate this array in index order, which is what
   * keeps `advance(n)` deterministic with more than one rider in the world.
   * **Phase 3 made the frame grow with it**: the render loop draws one pass
   * per seat, so the array's length is the number of views on the screen.
   * Everything that still says `seats[0]` says it because the thing it is
   * about — the audio mix, the saved options record, the referees, the chase
   * — is genuinely the world's rather than a rider's, and each of those sites
   * says which.
   */
  private readonly seats: RiderSeat[];
  /** Reused render-only observations; never handed back to a controller. */
  private readonly wildlifeRiders: { x:number;y:number;z:number;velocityX:number;velocityZ:number }[] = [];
  private readonly wildlifeRiderPool: typeof this.wildlifeRiders = [];
  /**
   * Which device drives which seat, and every seat's concrete input object —
   * M25 Phase 4 (docs/PLANS.md §25.5).
   *
   * **Deliberately beside the seats rather than on them.** A `RiderSeat` holds
   * a `RiderSource`, which is `sample` + `consume` and nothing else (§25.3);
   * writing a scripted value, clearing a device, deciding where a pad's
   * carving lands — all of that is *lifecycle*, and this is where lifecycle
   * lives. Phases 0 to 3 held it as a bare `ActionState[]` with a comment
   * saying Phase 4 would replace it; this is that replacement, and the array
   * is now inside `InputRouter` where the claims can see it.
   *
   * Seat 1's entry is an `ActionState` no device is wired to until one claims
   * it, which makes it a scripted source by construction rather than by a new
   * class: `setScripted` is the only thing that writes it in a QA session, and
   * `sample`/`consume` behave exactly as they do for the player either way.
   */
  private readonly router: InputRouter;
  /**
   * Whether any seat asked to pause this tick, and whether any asked to mute
   * — M25 Phase 4's any-seat-once aggregation (§25.9).
   *
   * Fields rather than locals threaded through `stepSeat`'s return, because
   * the two answers are the *tick's* and not a rider's: what they record is
   * "somebody pressed it", and the whole point is that it does not matter who
   * or how many. Cleared at the top of every step, so a claim can never
   * outlive the tick that made it.
   */
  private pauseAsked = false;
  private muteAsked = false;

  // -- Rider contact (M26 Phase 1) -------------------------------------------

  /**
   * The one unordered seat pair, and its edge — M26 Phase 1 (§26.3).
   *
   * **One `ContactPair` for one pair, held across steps, because the whole
   * mechanic is a piece of state**: the edge and the cooldown are what stop a
   * merged pair being punished on every one of the 120 steps a second they
   * spend overlapping. A pair rebuilt per step would be the cheap version
   * §25.6 retracted, wearing the new file's name.
   *
   * **It became the keyed collection its own comment predicted at M27 Phase
   * 1.** Stage 1 had two seats, so one pair covered them; four seats are six
   * pairs, and every one of them needs its own cooldown or two riders leaning
   * on each other would spend the charge a third pair had just armed. The key
   * is the unordered seat pair — `low * COUCH_SEATS + high`, computed in
   * `ContactRoom.pairFor` and nowhere else, so pair identity is one expression
   * exactly as `contactLive` is one expression.
   *
   * Created on demand rather than allocated square, because five of sixteen
   * slots would never be used and a `Map` keyed by a number allocates nothing
   * to read. Cleared as a whole whenever the step declines to resolve
   * *anything* (see `stepContact`), which is the same rule one pair obeyed.
   *
   * **The pairs moved into `ContactRoom` at 1.4.0** (QA COUCH-1/3/4), with the
   * per-seat charge clock a pair cannot keep and the two skatepark rules, so a
   * headless test drives the pass the game runs.
   */
  private readonly contactRoom = new ContactRoom(COUCH_SEATS);
  /** The seats' controllers, refilled in place every contact step. */
  private readonly contactRiders: ContactRider[] = [];
  /** A seat outside contact this step (the couch chase's cop and watchers). */
  private readonly contactExcluded = (seat: number): boolean => this.outOfChaseContact(seat);
  /**
   * Is contact on for this session? — §26.3, q71/q72. **Default on.**
   *
   * **Session state on `Game`, never a `GameOptions` field**, and the reason
   * is invariant 5 rather than convenience: a contact switch is a *physical*
   * quantity, and "no option is a physical quantity, so the ride is identical
   * for every player" is exactly the rule that keeps the options store out of
   * `simulation/`. It is held here on `guestCharacter`'s terms — a property of
   * the couch session, chosen by the room, forgotten when the room goes home.
   *
   * **Reachable from the QA bridge and nothing else in this phase**, on
   * `spawnSecondRider`'s discipline: no URL parameter, no menu, no option, on
   * purpose. Phase 2 gives it the join panel's toggle, and with it q81's
   * "resets to on at every session" — which needs a session boundary to reset
   * at, and the panel is what defines one.
   */
  private contactEnabled = true;
  /**
   * What this couch session is for — M26 Phase 5 (q78).
   *
   * `contactEnabled`'s sibling in every respect: session state on `Game`, never
   * a `GameOptions` field, chosen on the join panel and reset every time that
   * panel opens. **Two players is a session shape, not a mode** (M25), so this
   * does not name a sixth ride — it names which of the rides the game already
   * has the two seats are about to carry, and the couch race joins the list
   * when it is built rather than when it is guessed at.
   */
  private couchRide: CouchRide = DEFAULT_COUCH_RIDE;
  /**
   * The live values one contact resolution reads, refilled every step.
   *
   * **Filled from `LiveTuning` rather than left to `ContactPair.step`'s
   * default, and that is the whole point of the field.** The default is the
   * frozen `CONTACT` group from `data/tuning.ts`; `LiveTuning.set` writes into
   * its own override map and never mutates that group, so a caller that takes
   * the default rides boot-time constants and the four `LIVE_TUNABLES` entries
   * do nothing at all — with every test still green, and the Phase 2 ride
   * gate, whose entire purpose is tuning this feel at F4, silently untunable.
   * `CHASE.strikeSpeedCost` is read at its use site for the same reason.
   *
   * One mutable struct rather than an object literal per step: at 120 Hz a
   * literal here is 120 short-lived objects a second, which is the shape of
   * garbage that shows up months later as an unexplained periodic hitch.
   */
  private readonly contactTuning: { -readonly [K in keyof ContactTuning]: ContactTuning[K] } = {
    radiusMetres: CONTACT.radiusMetres,
    cooldownSeconds: CONTACT.cooldownSeconds,
    separationSpeed: CONTACT.separationSpeed,
    speedCost: CONTACT.speedCost,
  };
  /**
   * One body per seat, filled in place from the seats' poses.
   *
   * Scratch for the same reason as each pursuer's `view` and `spineSample`: this runs in
   * the fixed step and allocating here is allocating in the frame loop.
   *
   * **Sized from `COUCH_SEATS` rather than from the seats present**, so the
   * pool never grows or shrinks with a join: a seat that sits down mid-session
   * finds its scratch already there, and the array cannot silently bound a
   * loop that meant to walk the seats (the shape `aimPoses` had, below).
   */
  private readonly contactBodies: { -readonly [K in keyof ContactBody]: ContactBody[K] }[] =
    Array.from({ length: COUCH_SEATS }, () => ({ x: 0, z: 0, velocityX: 0, velocityZ: 0 }));

  private readonly keyboard: KeyboardInput;
  private readonly gamepad: GamepadInput;
  /** In front of the pad layer: turns controllers the player set up into standard ones (PLANS §52). */
  private readonly padSource: TaughtPadSource;
  private readonly taughtPads: TaughtPadStore;
  /** The set-up on the screen, or null. */
  private padSetup: PadSetup | null = null;
  private strangersSeen = 0;
  private readonly touch: TouchInput;
  private readonly touchControls: TouchControls;
  /**
   * Whether this device's *primary* pointer is a finger, from the media query.
   *
   * Live rather than sampled once: a tablet docked to a keyboard changes the
   * answer while the game is running, and a player who undocks it should get
   * the controls back without reloading.
   */
  private readonly coarsePointer: MediaQueryList | null;
  /**
   * Whether a mouse, trackpad or stylus exists — M25 Phase 5.
   *
   * **`any-pointer`, not `pointer`, and the Phase 5 QA pass caught the
   * difference.** `(pointer: fine)` asks about the machine's *primary*
   * pointer, so a touchscreen laptop — coarse primary, fine trackpad —
   * answers no, and that is precisely the hybrid machine §25.9 said must not
   * lose the mode. The question the entrance actually wants is whether a
   * precise pointer exists at all, which is what `any-pointer` answers.
   *
   * **Its own query rather than `!coarsePointer.matches`**, because those are
   * different questions and a machine can answer no to both: a TV browser
   * driven entirely by a pad has no pointer at all. A negated coarse query
   * would answer yes for that television and offer a two-player panel to a
   * device with one d-pad.
   */
  private readonly finePointer: MediaQueryList | null;
  /**
   * Whether a usable gamepad has been seen at any point this session — M25
   * Phase 5, and the second half of `couchEligible`.
   *
   * **Sticky, and `Game`'s rather than the pad layer's.** `GamepadInput`
   * answers "is one connected right now", which is the wrong question for an
   * entrance: a pad that was plugged in a minute ago is evidence that this
   * machine has pads, and hiding the button the moment somebody's battery
   * dies would take the mode away from exactly the session that was about to
   * use it. Switching pads off in the settings screen does not clear it
   * either, for the same reason it does not clear the memory of the pad.
   */
  private padEverSeen = false;
  /** The last answer `updateCouchAvailable` computed. See it for why. */
  private couchAvailable = false;
  /**
   * Who the guest is going to be — M25 Phase 5, and **session state**.
   *
   * The one player-visible choice in this game that is deliberately never
   * saved. `GameOptions.character` answers "who does the person whose browser
   * this is ride as"; the guest is somebody else's answer, on somebody else's
   * evening, and writing it down would mean the owner's own rider silently
   * changed the next time they opened the game alone. The same firewall keeps
   * a guest's first-ride prompts out of `seenPrompts` (`app/seats.ts`).
   *
   * Held here rather than on the seat because it outlives the seat: the panel
   * lets both players pick before anybody is spawned, and the choice has to
   * survive Back and a second visit within one session.
   *
   * **One per guest seat since M27 Phase 1.** An array rather than three named
   * fields for `COUCH_RIDES`' reason: the panel, the spawn and the specs all
   * have to agree about what the choices are, and a list is one edit where
   * hand-walked members are three.
   *
   * It holds the **guests only** — length `COUCH_SEATS - 1`, seat `n` at index
   * `n - 1` — because seat 0's rider is the options record and the whole point
   * of this field is that a guest's is not. The offset lives in
   * `guestCharacterFor` and `setGuestCharacter` and nowhere else.
   *
   * Seeded so that a couch nobody has touched already obeys q68: each seat
   * takes the first rider none of the seats before it is wearing.
   */
  // **The cop joins the cards on the chase ride only** — M39 Part P (q215).
  // `CharacterId` rather than `PlayableCharacterId` because a guest who picks
  // Officer Dorkins on the join wheel is the cop slot's holder; every door
  // that leaves the chase re-deals him before anything is written
  // (`dealRosterFor`), so off the chase this list is playable riders only.
  private readonly guestCharacters: CharacterId[] =
    guestRoster(DEFAULT_CHARACTER, COUCH_SEATS);
  /** `matchRosterNames`' one buffer — see that method for why it is reused. */
  private readonly matchRoster: string[] = [];
  /**
   * `prefers-reduced-motion`, watched rather than read once — M14.
   *
   * The knock-down is WebGL motion, so no CSS media query can reach it and the
   * composition root has to carry the preference across itself. Watched because
   * a player can change it while the game is running, and a target that keeps
   * toppling after they asked it not to is the preference being ignored.
   */
  private readonly reducedMotion: MediaQueryList | null;
  private readonly profiler: FrameProfiler;
  private readonly overlay: DebugOverlay;
  private readonly panel: TuningPanel;
  private readonly stopTuningListener: () => void;
  private readonly stopOptionsListener: () => void;
  private readonly stopStateListener: () => void;

  /**
   * The card in the quadrant nobody is sitting in — M27 Phase 1 (q95).
   *
   * Built on demand and disposed with the session, because a three-seat couch
   * is the only shape that has a hole: one and two seats fill their frames,
   * and four seats have four riders in four panes. Null the rest of the time,
   * which is most of the time.
   */
  private idlePane: IdlePane | null = null;

  private readonly menus: Menus;
  /**
   * Which device's names the first-ride prompts use **when nothing has been
   * claimed** — the machine-wide answer.
   *
   * It answers "what has this room been seen using", which is the only answer
   * available in a single-player session: the keyboard, the pad and the
   * touchscreen all cooperate on seat 0, so the prompts name whichever was
   * last picked up. **A claimed seat has a better answer** and
   * `promptDeviceFor` uses it — the reason this field's own note said Phase 4
   * would be where a device starts belonging to a seat.
   */
  private promptDevice: PromptDevice = 'keyboard';

  // -- The tricks list — §52 ---------------------------------------------------
  /** One a game: it belongs to the seat with the keyboard or the touch glass. */
  private readonly trickList: TrickList;
  private firstRamp: FirstRamp;
  private trickListView: TrickListView | null = null;
  /** How long nothing else has been on that seat's glass, seconds. */
  private trickListClear = 0;

  // -- M10 --------------------------------------------------------------------
  /**
   * The ghost, in its two halves.
   *
   * Both exist for the whole session rather than being built when a run starts,
   * because a `GhostRecorder` that is allocated on the start gate is an
   * allocation on the most latency-sensitive frame of the mode. Recording is
   * gated by the run's phase, not by whether the object exists.
   */
  private readonly ghostRecorder = new GhostRecorder();
  private ghostPlayer = new GhostPlayer(null);
  /** One preallocated sample, filled in place on the render frame. */
  private readonly ghostSample: GhostSample = createGhostSample();
  /**
   * Seconds of simulation left before the results screen appears, or zero.
   *
   * **Held here rather than in `ChallengeRun` deliberately.** The run is over
   * the instant the finish gate is crossed — that is a fact about the ride and
   * the referee owns it. How long the game waits before putting a dialog over
   * the top of the player's own finish is a fact about the *screen*, and it
   * belongs to the composition root along with every other decision about what
   * the player is looking at.
   */
  private resultsIn = 0;
  /**
   * The split the HUD is currently showing, handed to the model each frame.
   *
   * Latched from the fixed step for the same reason the audio one-shots are: a
   * crossing is a single step's edge, and a render frame that sampled for it
   * would miss most of them. The model owns how long it stays up.
   */
  private pendingSplit: { label: string; delta: number | null } | null = null;
  /** The most recent finished run, kept for the results screen and the bridge. */
  private lastResult: ChallengeResult | null = null;
  /** Whether the last finished run was actually kept by the store. */
  private lastResultWasRecord = false;
  /** Whether the store had to drop the ghost to fit the record in. */
  private lastResultGhostDropped = false;
  /**
   * The split table that was standing *before* the finished run, for the
   * results screen's per-leg deltas.
   *
   * **Captured rather than re-read, because by the time the panel is built the
   * store has already been given the new run.** Reading `records.best()` there
   * compares a record lap against itself and prints a column of `0.00`s under
   * a summary line correctly reading several seconds faster — which looks
   * exactly like the split table being broken, on the one screen whose whole
   * job is to be believed.
   *
   * Empty when there was no previous record, or when the stored table did not
   * line up with this route; `challenge.ts` refuses a misaligned reference for
   * the same reason and the results screen has to refuse it too, or a record
   * whose splits were dropped by coercion prints every leg as a loss of the
   * entire elapsed time.
   */
  private lastResultPreviousSplits: readonly number[] = [];

  // -- Track Day — M23 --------------------------------------------------------

  /**
   * The lane flash the HUD is currently showing, latched from the fixed step.
   *
   * `pendingSplit`'s counterpart, and separate from it rather than shared
   * because a lap has three things to announce where a timed run has one: a
   * sector, a lap that counted, and a lap that did not. The union is composed
   * into words by `ui/hudModel.ts`, which is where every other string on the
   * HUD is composed.
   */
  private pendingLapFlash: LapFlash | null = null;
  /** The most recent finished session, for the results card and the bridge. */
  private lastTrackDay: TrackDaySessionResult | null = null;
  /** Whether that session's best lap was actually kept by the store. */
  private lastTrackDayWasRecord = false;
  /** Whether the store had to drop the ghost to fit that lap in. */
  private lastTrackDayGhostDropped = false;
  /**
   * The split table standing *before* the session, for the card's per-sector
   * deltas.
   *
   * `lastResultPreviousSplits` for laps, captured on the same argument and
   * against the same failure: by the time the card is built the store has been
   * given the new best, so re-reading it would compare a record lap with itself
   * and print a column of zeroes under a summary line correctly reading several
   * seconds faster.
   *
   * **Captured when the session's first record lands, not when it ends**, which
   * is the one place the two differ. A track day can beat the stored best four
   * times in an afternoon; the table worth comparing against on the card is the
   * one the player arrived with.
   */
  private lastTrackDayPreviousSplits: readonly number[] = [];

  private tick = 0;
  private simTimeSeconds = 0;
  private layoutChanges = 0;
  /** True while the document is hidden. A hidden ride is a frozen ride. */
  private pageHidden = typeof document !== 'undefined' && document.visibilityState === 'hidden';

  /**
   * Context loss, which is the one reason the game freezes the loop that is
   * not an application state.
   *
   * **Player pause moved into `appState` at M9.** It was a boolean here from
   * M1, and `docs/PLANS.md` §3.2 has always described it as a state; now that
   * there are five of them and each declares whether simulation advances, the
   * boolean would have been a sixth opinion about the same question. Context
   * loss stays separate on purpose: it is not a pause, it is the GPU going
   * away, it can happen in any state, and simulating behind a dead canvas
   * serves nobody.
   */
  private contextLost = false;
  private readonly contextNotice: ScreenNotice;

  /**
   * The held paused view — performance pass 2026-10-17 (`app/pausedView.ts`).
   *
   * A settled player pause stops submitting to the GPU and the canvas keeps
   * the picture it last presented; every CPU-side part of `render` still runs.
   * `admitPausedView` describes each frame to the gate, and every write that
   * can change the paused picture calls `this.pausedView.invalidate(…)`: the
   * tuning, options, state, pose, camera, step, visibility, reduced-motion,
   * context and layout choke points, and every QA-bridge entry that writes
   * (`pausedViewWiring.test.ts` is the census). The three identities below are
   * belt and braces for a world, living world or options record replaced
   * without passing a choke point.
   */
  private readonly pausedView = new PausedViewGate(RENDER.pausedViewSettleFrames);
  private readonly pausedViewFrame: PausedViewFrame = {
    holdable: false, bufferWidth: 0, bufferHeight: 0, pixelRatio: 0, views: 0, seats: 0,
  };
  private pausedViewPlan: LevelPlan | null = null;
  private pausedViewPopulation: PopulationSimulation | null = null;
  private pausedViewOptions: GameOptions | null = null;

  /**
   * A scripted camera obstruction, or `null` for the level's own geometry.
   *
   * Every seat's camera reads through it, because it is a QA affordance about
   * the *world* rather than about a rider (see `setOcclusion`).
   */
  private scriptedOcclusion: number | null = null;

  /** Scratch for the pedal-strike spark origin. Filled in place, never held. */
  private readonly strikePoint = new THREE.Vector3();


  /**
   * Simulation seconds owed to the audio model, and the wall clock behind them.
   *
   * **The audio model advances on simulation time while the game is
   * simulating, and on wall time while it is not**, and both halves are
   * needed. Simulation time is what makes `advance(n)` reach the same beep
   * count and the same duck level every run — the whole reason a browser spec
   * can assert anything about sound. Wall time is what covers pause and
   * context loss, where no steps run at all and the only thing left to do is
   * fade to silence: driven from the step clock, that fade would freeze
   * half-way and the wheel would hum behind the pause card forever.
   */
  private audioStepSeconds = 0;
  private lastFrameMs = -1;
  private frameSeconds = 0;
  /**
   * M42 (Builder D). The window's frame-rate counter: fed from `beforeFrame`
   * (real frames only, never `advance()`) while `showFps` is on, shown in seat
   * 0's speed lane. **The owner's instrument** — its value never enters the
   * profiler, F3 or `snapshot()`.
   */
  private readonly fpsMeter = new FrameRateMeter();
  /**
   * M42 (Builder D). One question-bark model per seat, here rather than on
   * `RiderSeat` (declared in `seats.ts`); each resets itself when handed a
   * different controller or world. The room shares the last line.
   */
  private readonly barkModels = Array.from({ length: COUCH_SEATS }, (_unused, seat) => new BarkModel(seat));
  private readonly barkRoom = new BarkRoom();
  private readonly barkFrames: BarkFrame[] = Array.from({ length: COUCH_SEATS }, () => ({
    dt: 0, controller: null, world: null, x: 0, z: 0, headingY: 0, speed: 0, crashed: false,
    airborne: false, discontinuitySerial: 0, modeAllows: false, quiet: false,
    previous: [], current: [], alpha: 1,
  }));
  private readonly barkView = new BarkView();
  private readonly barkPixel = { x: 0, y: 0 };
  private readonly barkRayOrigin = { x: 0, y: 0, z: 0 };
  private readonly barkRayDirection = { x: 0, y: 0, z: 0 };
  /** The QA bridge's runtime switch (`setBarksEnabled`): not an option, never persisted. */
  private barksEnabled = true;
  /**
   * Simulation seconds owed to the HUD, and whether a hop left the ground in
   * them.
   *
   * Kept apart from `audioStepSeconds` even though both count the same thing:
   * that one is consumed and zeroed by the audio update, which runs first, so
   * sharing it would hand the HUD a zero every frame. The hop flag is latched
   * here for the same reason the audio one-shots are dispatched from `step` —
   * a single step's edge seen from the render frame is a coin toss.
   */
  private hudStepSeconds = 0;
  /** The FOV trim in radians, converted once per change rather than per frame. */
  private fieldOfViewTrimRadians = 0;
  /**
   * The options record that is currently installed, so `applyOptions` can push
   * only what actually changed. Null until the first push.
   */
  private appliedOptions: GameOptions | null = null;
  /** Previous suspension travel, for the tyre's grain rate. */
  private lastSuspensionOffset = 0;
  /** Previous cop gap, for the siren's closing speed (M18). Infinity between pursuits. */
  private lastSirenGap = Number.POSITIVE_INFINITY;
  /**
   * One preallocated overlay context, filled in place.
   *
   * The overlay is only handed this when it is both visible and due a refresh,
   * so the assembly below runs about five times a second at most — and never
   * at all for a player who has not opened it.
   */
  private readonly debugContext: DebugContext = {
    tick: 0,
    simTimeSeconds: 0,
    loop: {} as LoopStats,
    actions: {} as ActionSnapshot,
    // Bound to seat 0's live counter map in the constructor, once, by
    // reference — the seats do not exist yet at field-initialiser time.
    consumed: {},
    euc: {} as EucSnapshot,
    cameraMode: 'chase',
    cameraView: '',
    cameraDistance: 0,
    cameraFov: 0,
    cameraLookAhead: 0,
    cameraBank: 0,
    cameraYawLag: 0,
    viewportWidth: 0,
    viewportHeight: 0,
    pixelRatio: 0,
    drawCalls: 0,
    triangles: 0,
    geometries: 0,
    textures: 0,
    programs: 0,
    profile: {} as ProfileReport,
    tuningOverrides: 0,
    audio: {} as AudioSnapshot,
  };

  /**
   * @param levelId Which world to build. The default is the shipped slice
   *   level; `proving` is the M4 course, kept as the movement phase's measuring
   *   instrument and reachable only through `?level=proving`. See
   *   `level/levels.ts` for the decision and its reasons.
   */
  constructor(
    canvas: HTMLCanvasElement,
    levelId: LevelId = DEFAULT_LEVEL,
    /** Only read when `levelId` is `generated`. See `level/levels.ts`. */
    seed: string = DEFAULT_SEED,
    /**
     * M13 Phase 2's diagnostic hazard cadence, metres. Absent for every player.
     *
     * Held for the life of the session and replayed into **every** world swap
     * below, for `?wobble=`'s reason one layer up: `installLevel` rebuilds the
     * plan, so a probe that only reached the boot world would vanish the moment
     * the owner opened a fresh route — which is exactly the moment he wants to
     * see whether a hole reads on a road he has not memorised.
     */
    hazardProbe?: number,
    targetProbe?: number,
    /**
     * `?chaseprobe=1` — M18 Phase 2's early ride. Absent for every player.
     *
     * The third of these and the cheapest: it puts a brain-ridden cop on
     * whatever world is loaded with no chase rules attached, so the owner can
     * answer "does a second rider on the road read instantly, and is his look
     * right" before the mode exists to answer it inside.
     */
    chaseProbe = false,
    /**
     * `?mph=<n>` — M30 Phase 0's top-speed switch. Absent for every player.
     *
     * A constructor argument like the probes rather than an `applyDebugQuery`
     * write like `?wobble=`, because it is handed to the boot world's
     * generator a few lines below (M30 Phase 1) and the boot world is built
     * here. Every later world build reads `this.topSpeedMph` for the same
     * reason the probes do — anything added to one path must be added to the
     * other, or the first world of a session is spaced unlike every world
     * after it.
     */
    topSpeedMph?: number,
    prepared?: PreparedGameBoot,
  ) {
    this.hazardProbe = hazardProbe;
    this.targetProbe = targetProbe;
    this.chaseProbe = chaseProbe;
    this.topSpeedMph = topSpeedMph;
    this.tuning = new LiveTuning();
    // **Into the store before anything reads it.** The first `applyTuning()`
    // below pushes the preset to the boot world's controller, cameras and
    // director exactly as every later `installLevel` will, so the first world
    // of a session rides the same wheel as every world after it.
    if (topSpeedMph !== undefined) this.applyTopSpeedPreset(topSpeedMph);

    // **Options are read before anything they configure is built.** Quality
    // decides a pixel ratio and whether the sun casts, and both are cheaper to
    // set once at construction than to change on the first frame — a player
    // who chose Low should never see one High frame.
    // One `SafeStorage` shared by both stores, so the probe that decides
    // whether this browser can save anything runs once rather than twice and
    // both stores agree about the answer. A settings screen saying persistence
    // works while the records screen says it does not would be a bug nobody
    // could reproduce without a private window.
    const storage = prepared?.storage ?? new SafeStorage();
    this.options = prepared?.options ?? deviceOptions(storage);
    this.trickList = new TrickList(this.options.current.trickTicks);
    this.steering = this.options.current.steering;
    // The same `SafeStorage`, four namespaced slots for each steering.
    this.bests = createBests(storage);
    this.taughtPads = new TaughtPadStore(storage, INPUT.taughtPad);
    this.padSource = new TaughtPadSource(navigator, { numbers: INPUT.taughtPad });
    this.appState = new AppState();

    this.renderer = prepared?.renderer ?? new GameRenderer(canvas);

    // One LevelPlan, two consumers that cannot drift (invariant 2). At M4 this
    // is no longer a claim about a future: the sampler builds the controller's
    // ground from the plan's heightfield and colliders, the renderer builds its
    // meshes from the same two arrays, and the renderer's own copy of the
    // ground — the M1 placeholder plane — no longer exists. From M7 there are
    // two producers of that structure and neither consumer can tell them apart,
    // which is the invariant finally being demonstrated rather than asserted.
    //
    // **A generated world asked for at boot goes through the same refusal a
    // typed seed does** (M12 Phase 4). `?level=generated&seed=<seed>` stopped
    // being purely a developer's diagnostic the moment the fresh-route panel
    // started writing that address into the URL bar as the shareable form of a
    // route: a link is now something one player sends another. About one seed
    // in 360 fails every attempt, and the owner's decision (`docs/PLANS.md`
    // §13, under q6) admits no exception — *no silent world swap, ever*. So a
    // failing seed lands on the shipped slice **and says so**, on the title
    // screen, rather than looking like the route the link promised.
    const world = prepared ?? bootWorld(levelId, seed, hazardProbe, targetProbe, topSpeedMph);
    this.levelId = world.levelId;
    this.seed = world.seed;
    this.routeStatus = world.routeStatus;
    const living = prepared === undefined ? preparePopulationWorld(world.level)
      : { level: prepared.level, population: prepared.population };
    this.levelPlan = living.level;
    this.firstRamp = new FirstRamp(this.levelPlan);
    // M47: the boot's roster is a pure function of options.quality, the URL's
    // presentation override and one seat (no multiplayer session yet).
    this.preparedPopulation = living.population;
    this.populationPlan = this.densityRoster(1);
    this.terrain = new PlanTerrainSampler(this.levelPlan);
    this.population = new PopulationSimulation(this.populationPlan, this.terrain);
    this.populationPlacementProbe = new EucController(this.terrain);
    this.populationPhysicalCertificates = new PopulationPhysicalCertificates(RIDER_CONTACT, createPose());
    if (this.populationPlan.actors.length > 0) this.populationPhysicalCertificates.warm();
    this.populationPhysicalEpochOpen = false;
    this.populationSerialHistory.clear(); this.populationBoundaryTeleports = new Set();
    this.populationAnticipation.clear();
    this.populationOwnerComponents.clear();
    this.populationPlacementControllers.clear();
    // Both construction sites hand the controller the same three things, and
    // this one exists because the boot path cannot call `installLevel` — it is
    // building the fields `installLevel` replaces. Anything added to one must
    // be added to the other or the first world of a session behaves unlike
    // every world after it, which is the least findable class of bug this file
    // can produce.
    //
    // **The Ultra intent goes in before the first build** — M39 W1. A saved
    // Ultra told to the renderer after this `setLevel` would build the boot
    // world twice, ordinary and then Ultra; told here, it builds once. A
    // planted `?ultrafault=` has to be in place for that same first build.
    // An ordinary player's boot does neither: `applyRenderTier('boot')`
    // returns at once unless Ultra is wanted, and `setQuality` stays where it
    // always ran, in `applyOptions` after the first `applyTuning`.
    if (this.ultraFault !== null) this.renderer.setUltraFault(this.ultraFault);
    this.applyRenderTier('boot');
    // The renderer is handed the prepared plan and prices its High roster
    // (`render/pricedPopulation.ts`); it draws the tier's roster.
    if (prepared === undefined) this.renderer.setLevel(this.levelPlan, this.presentationOverride, this.preparedPopulation);
    this.renderer.setPopulation(this.populationPlan);
    this.hazards = new HazardField(this.levelPlan.hazards ?? []);
    this.softBodies = new SoftBodyField(this.levelPlan.softBodies ?? []);
    this.installLaunchPads(this.levelPlan, this.preparedPopulation);
    // A local rather than a field, because it is about to become seat 0's and
    // the seat cannot be built until the rig below exists — M25 Phase 1.
    const controller = new EucController(this.terrain, {
      spawn: this.levelPlan.spawn,
      dynamicWorld: this.populationPort('human-0', 'human'),
      launchPads: this.launchPads,
      hazards: this.hazards,
      softBodies: this.softBodies,
    });
    this.populationPlacementControllers.set('human-0', controller);

    // The referee reads the same plan the sampler and the renderer do, which is
    // invariant 2 arriving at its third consumer: a checkpoint is authored
    // once, detected from that authoring, and drawn from that authoring, so a
    // gate cannot be somewhere different for the player than for the clock.
    // The proving ground carries no checkpoints and `available` is false there,
    // which is what keeps the time trial off a level that is a measuring
    // instrument rather than a place.
    this.challenge = new ChallengeRun(this.recordWorldId, this.levelPlan.checkpoints);
    // And the lap referee beside it — M23. Same plan, same gates, different
    // question: `ChallengeRun` asks whether a route can start and stop and
    // `TrackDayRun` asks whether it closes on itself, so exactly one of them
    // says yes about any world and neither needs to know which world it is.
    this.trackDay = new TrackDayRun(
      this.recordWorldId,
      this.levelPlan.checkpoints,
      this.levelPlan.lap ?? null,
    );
    // Built here as well as in `installLevel`, for the reason stated above the
    // controller: this path constructs the fields that one replaces, and
    // anything added to one and not the other makes the first world of a
    // session behave unlike every world after it.
    // And the race's referee, on the same argument one file along: a boot
    // straight onto the circuit is a world a race could be started on, and
    // building it only in `installLevel` would make the first world of a
    // session the one world that cannot hold one.
    this.race = new RaceRun(this.levelPlan.checkpoints, this.levelPlan.lap ?? null);
    this.targets = new TargetField(this.levelPlan.targets ?? []);
    // And the chase's world half, on exactly that argument — M18. A boot
    // straight onto a generated route through `?level=generated&seed=` is a
    // world a chase can run on, and building the spine only in `installLevel`
    // would make the first world of a session the one world the mode refuses.
    this.installChaseWorld(this.levelPlan);

    // Wearing whoever the player last chose. Read straight from the store
    // rather than left to `applyOptions` below, because a rig built as Cool
    // Rider and swapped one frame later is a frame of the wrong character on
    // every boot — and because `installCharacter` would then dispose a rig that
    // had never drawn anything.
    this.installedCharacter = this.options.current.character;
    // **And the ride style with it** — M29 (`docs/PLANS.md` §29.4 S2). The
    // boot path is the fourth place a seat's controller is born, and the note
    // above the controller says what happens to anything added to one birth
    // and not the others: the first world of a session rides unlike every
    // world after it. Read off the roster, never off an option.
    controller.setRideStyle(this.rideStyleFromStore(this.installedCharacter));
    const rig = createRidingRig(
      riderLook(this.installedCharacter),
      machineLook(machineForCharacter(this.installedCharacter)),
    );
    this.renderer.scene.add(rig.group);
    this.renderer.setCharacter(this.installedCharacter);

    // **Seat 0, and everything the player used to be** — M25 Phase 1
    // (docs/PLANS.md §25.5). Built here rather than beside the other input
    // objects below because a seat holds the controller and the rig, and both
    // of those are the world's and the character's rather than the device's.
    // `syncPoses()` at the end of this block is the first thing that reads it.
    this.actionState = new ActionState();
    // The router owns every seat's input from here on — M25 Phase 4. Seat 0's
    // state is the shared one the keyboard, the pad and the touchscreen all
    // cooperate on, which is what makes "no claims" the single-player game
    // rather than a mode the router has to check for.
    this.router = new InputRouter(this.actionState, {
      onKeyboardSeat: (state, rides) => {
        this.keyboard.setSink(state);
        // The other half of `sinkForPad`'s rule, finally applied to the device
        // it was always missing from — M25 Phase 5 QA.
        this.keyboard.setSpectating(!rides);
      },
      onClaimsChange: () => {
        this.updateGamepadStatus();
        // The join panel is the other reader of the same fact. One producer,
        // two writers, and neither is polled — a card that lit up a frame late
        // is a player who pressed their button twice.
        //
        // **A third player used to take the fight off the menu here** (q94):
        // this line read `if (this.rideBlockedForSeats(this.couchRide))
        // this.couchRide = DEFAULT_COUCH_RIDE;`, so a claim arriving on a room
        // that had chosen Knockabout silently demoted it to a free ride. M37
        // opened q94 (§37.1), so a claim changes who is in the room and
        // nothing about what the room is playing — the selection stays lit and
        // the third player joins the fight.
        this.updateCouchPanel();
        // And the third reader: on the panel the split *is* the claims, so a
        // player pressing their button is what opens their pane.
        this.applyViewCount();
      },
    });
    this.seats = [this.createSeat(
      this.router.sourceFor(0),
      controller,
      rig,
      this.installedCharacter,
      this.options.current.seenPrompts,
    )];
    // A live reference, captured once, exactly as the field initialiser used
    // to capture it: the overlay reads whatever the counters currently say.
    this.debugContext.consumed = this.seats[0].consumed;

    // Constructed at boot, silent until a gesture. The model runs from the
    // first frame regardless of whether anything is audible, so the wheel is
    // already at the right pitch on the step the context comes alive rather
    // than sliding up to it over the following second.
    this.audio = new AudioEngine();
    this.audio.replaceAmbienceWorld(this.levelPlan.id, [...environmentAudioEmitters(this.levelPlan),
      ...populationAudioEmitters(this.populationPlan)]);
    // The approved recordings' URLs, handed in here because only the
    // composition root may know the bundler exists. Optional recordings are
    // requested after the first clean view; decoding still waits for a gesture.
    // Whose crash plays. A plain string across the boundary, never an options
    // record (invariant 5). Set here as well as in `applyOptions` because the
    // engine holds it until a gesture builds the sink.
    this.audio.setCrashVoice(crashVoiceFor(this.options.current.character));

    // The camera reaches the world through the same `TerrainSampler` the
    // controller does, which `simulation/world.ts` has named as the route for
    // camera obstruction since M0. The renderer still answers no gameplay
    // question, and the controller is asked no camera question: both of them
    // read one plan (invariants 2 and 3).
    // **Every seat's camera, not one camera** — M25 Phase 3. Each seat built
    // its own `ChaseCamera` in `createSeat`; this is where they learn what
    // they can be hidden behind. A loop rather than a line, so a seat added
    // later gets the same wiring from `spawnSecondRider` instead of a camera
    // whose arm pulls in against nothing.
    this.wireSeatCameras();
    this.syncPoses();
    if (this.chaseProbe) this.placePackAtStart();

    this.profiler = new FrameProfiler();
    this.overlay = new DebugOverlay();
    this.panel = new TuningPanel(this.tuning);

    // The HUD, the menus, and the first-ride prompts (M9). The pause card that
    // `ui/notice.ts` carried since M1 is gone, replaced by the real pause
    // menu, exactly as that file's own header said it would be; the
    // context-loss panel below it stays, because it is stability tooling
    // rather than a placeholder.
    // Seat 0's HUD, in its own container — M25 Phase 3. The model and the
    // prompts were built with the seat; this is the DOM half, mounted here
    // because the document belongs to the composition root.
    this.mountSeatHud(this.seats[0]);
    this.menus = new Menus(this.options.current, {
      callbacks: {
        onStartRide: () => this.goTo('freeRide'),
        onStartPlace: (place) => this.startPlaceRide(place),
        // **Not `goTo('freeRide')`.** From M10 there are two rides and Resume
        // has to return to the one that was paused; sending every resume to
        // free ride would silently end a timed run the player had two minutes
        // invested in, with the clock still on screen as they were paused.
        onResume: () => {
          this.appState.resumeRide();
        },
        onOpenSettings: () => this.goTo('settings'),
        onCloseSettings: () => {
          this.appState.exitSettings();
        },
        onQuitToTitle: () => {
          this.resetRider();
          this.goTo('title');
        },
        // A quality choice goes through `requestQuality`, which lets a switch
        // across Ultra say so before it freezes the game (M39's loading
        // notice); everything else, and every ordinary tier, is set at once.
        onChange: (patch) => {
          if (patch.quality !== undefined && Object.keys(patch).length === 1) this.requestQuality(patch.quality);
          else this.options.set(patch);
        },
        onResetOptions: () => this.resetOptions(),

        // -- M10 -------------------------------------------------------------
        onStartChallenge: () => this.startChallenge(),
        onStartKnockabout: () => this.enterKnockabout(),
        onStartChase: () => this.enterChase(),
        // -- M23 ---------------------------------------------------------
        onStartTrackDay: (venue) => this.chooseTrackDay(venue),
        // -- M38 ---------------------------------------------------------
        // One callback for every Trick Run control — the title's entry and the
        // routes panel's contextual action both land here, because both mean
        // "score tricks at the park" and `enterTrickRun` is what decides
        // whether that is possible from where the player is standing.
        onStartTrickRun: () => this.enterTrickRun(),
        onRetryRun: () => this.retryTrickRun(),
        // **One slot, two sessions** — see `enterState`. The door picks the
        // session by the same predicates the words were chosen with, so a
        // press can never end the mode the card is not describing.
        onEndSession: () => {
          if (this.canEndTrickRun()) this.endTrickRunSession();
          else this.endTrackDaySession();
        },
        // **Retry means the mode the run that just finished was in** — M14.
        // One button, two modes, and the results screen must not have to know
        // which: `lastKnockabout` is set only by a Knockabout run and cleared
        // by the next one starting, so it is the honest record of what the
        // player is looking at the results of.
        onRetryChallenge: () => {
          // Retry means "again", and again means the mode that just ended —
          // which `resultsMode` answers for all three readers of that union
          // since M26 Phase 5's QA repair. This chain used to be written out
          // here and did not learn about the couch match, so `Ride it again`
          // under a finished match started a two-rider time trial.
          //
          // A match retries as Knockabout because that is what it *is*: the
          // referee is chosen by seat count inside `enterKnockabout`, so two
          // seats still on the couch are armed for a fresh match and one seat
          // gets the single-player run, with no mode flag either way.
          switch (this.resultsMode()) {
            // **Race again re-grids, rotates and re-counts, on the same
            // world** (§27.4). `enterTrackDay` is the one door: it arms the
            // referee by seat count and lays the grid out with the rotation
            // one place further on, so nobody sits on the front row twice
            // before everybody has.
            case 'race': this.enterTrackDay(); break;
            case 'match':
            case 'knockabout': this.enterKnockabout(); break;
            case 'chase': this.enterChase(); break;
            case 'trackDay': this.enterTrackDay(); break;
            // **Try again is a fresh fixed-clock attempt** — M38 §38.6. The
            // entrance re-places the rider and re-arms, which is the same door
            // the title takes, so a retried run is the same run.
            case 'trickRun': this.enterTrickRun(); break;
            default: this.startChallenge(); break;
          }
        },
        onResultsToTitle: () => {
          this.resetRider();
          this.goTo('title');
        },

        // -- M12 Phase 4 -----------------------------------------------------
        onOpenRoutes: () => this.openRoutes(),
        onCloseRoutes: () => this.closeRoutes(),
        onRideRoute: (typed) => this.requestFreshRoute(typed, false),
        onTimeTrialRoute: (typed) => this.requestFreshRoute(typed, true),
        onSurpriseSeed: () => this.surpriseSeed(),
        onPickVenue: (venue) => this.pickVenue(venue),
        onCopyLink: () => this.copyWorldLink(),

        // -- M20 -------------------------------------------------------------
        onNewRoute: () => this.newRouteHere(),

        // -- M14.5 -----------------------------------------------------------
        // Opening the panel is what retires its advertisement, and it is
        // written here rather than in `ui/` because this is where the record
        // lives — the same reason picking a rider goes straight into the store
        // below. `set` is a no-op once the flag is true, so this costs one
        // comparison on every later visit and never writes again.
        onOpenRiders: () => {
          this.options.set({ seenRiderChooser: true });
          this.goTo('riderSelect');
        },
        onCloseRiders: () => this.goTo('title'),
        // Straight into the store, exactly like every other player choice: the
        // swap happens in `applyOptions`, so the one path that changes a rider
        // is the one path that persists it. A method that swapped the rig here
        // and wrote the option afterwards would be two sources of truth for who
        // is on the wheel.
        onPickRider: (id) => this.options.set({ character: id }),

        // -- M25 Phase 5 -----------------------------------------------------
        // Four buttons, four transitions, and no session teardown here: what a
        // couch session costs on the way in and gives back on the way out is
        // `enterState`'s, because this panel has four exits and only one of
        // them is a button on it.
        onOpenCouch: () => this.goTo('couchJoin'),
        onCloseCouch: () => this.goTo('title'),
        onStartCouch: () => this.startCouch(),
        onCycleCouchRider: (seat, delta) => this.cycleCouchRider(seat, delta),
        // The mode choice, on its own door and never through `onChange` —
        // what a session is for is not a saved preference (§26.3's firewall).
        // `onSetCouchContact` used to sit beside it and is gone with the toggle
        // (the owner's 2026-08-27 ride); `setContactEnabled` survives as the
        // bridge's door, which is what keeps `contactLive`'s two clauses
        // separable by a spec.
        onSetCouchRide: (ride) => this.setCouchRide(ride),
        onSwitchCouchRide: (ride) => this.switchCouchRide(ride),

        // -- M39 (PLANS §39.6, q201) -----------------------------------------
        // The title's Ultra Graphics shortcut: a second door onto the *same*
        // quality field Settings writes, never a Boolean of its own. It goes
        // through the store like every other choice, so the tier change,
        // the saved value and both entrances' labels all follow from
        // `applyOptions` — one path, whichever door was used.
        onToggleUltra: () => this.toggleUltra(),

        // -- PLANS §52 -------------------------------------------------------
        onOpenPadSetup: (kind) => this.openPadSetup(kind),
        onClosePadSetup: () => {
          this.padSetup = null;
          this.menus.setSuppressConfirmKeys(this.claimsFirst(KEYBOARD_DEVICE));
        },
        onKeepPad: () => this.keepPad(),
        onForgetPad: (kind) => {
          this.taughtPads.forget(kind);
          this.usePads();
          this.updateGamepadStatus();
        },
      },
      seedMaxLength: MAX_SEED_LENGTH,
    });
    this.menus.setPersistenceWarning(this.options.persistent);
    // The `New route` buttons introduce themselves at boot rather than on first
    // press — M20. Their note is the sentence that tells a player other courses
    // exist at all, which is the whole feature, and a control whose explanation
    // only appears after it has been used explains nothing.
    this.menus.setNewRouteStage('idle');
    // Whether a level has a route is a property of the plan, so this is asked
    // at construction *and* again on every world swap (`installLevel`). It was
    // a construction-time question only until M12 Phase 4, when the plan
    // started being able to change while the game is running.
    this.menus.setChallengeAvailable(this.challenge.available);
    this.publishWorld();
    this.menus.setRouteStatus(this.routeStatus);
    // A link whose seed did not build is a link that now names a world the
    // player is not in. Rewriting it is the same honesty the title screen's
    // message is, applied to the address bar — and it is the only boot-time
    // rewrite, so `?level=proving`, `?debug=1` and the capture tools' own
    // addresses are left exactly as they arrived.
    if (this.routeStatus.kind === 'no-route') this.syncWorldUrl();

    this.contextNotice = new ScreenNotice({
      id: 'euc-context-notice',
      role: 'alert',
      title: 'Graphics interrupted',
      message:
        'The browser took the graphics context away — usually a GPU reset or '
        + 'the machine waking up. The game is paused while it waits for the '
        + 'context to come back. If nothing happens, reload.',
      actionLabel: 'Reload the game',
      onAction: () => window.location.reload(),
    });
    this.renderer.setContextLossCallbacks({
      onLost: () => this.handleContextLost(),
      onRestored: () => this.handleContextRestored(),
    });

    this.loop = new FixedStepLoop(
      {
        beforeFrame: this.beforeFrame,
        step: this.step,
        render: this.render,
        onFrameSampled: this.onFrameSampled,
      },
      createBrowserScheduler(),
    );

    this.keyboard = new KeyboardInput(this.actionState, {
      now: () => this.simTimeSeconds,
      onDebugAction: (action) => {
        if (action === 'toggleOverlay') this.overlay.toggle();
        else this.panel.toggle();
      },
      // A key held when focus leaves never delivers its keyup, and the clock
      // kept running while nothing was drawn. Both are reset together.
      //
      // **Every seat, not only the keyboard's** — M25 Phase 4. The keyboard
      // layer clears its own sink; focus leaving the window is the *world's*
      // event, so a pad-driven rider must not come back from a tab switch
      // still holding the throttle the browser stopped reporting.
      onInputReset: () => {
        this.router.clearAll();
        // And the pose the held level was driving — M36 §36.5.
        this.cancelOneFootPoses();
        this.loop.resetTime();
      },
      onClaimPress: () => this.claimSeatFor(KEYBOARD_DEVICE),
    });

    // The pad (M9). Keyboard remains authoritative and both are live at once —
    // `ActionState` carries one set of devices per action for exactly this
    // reason. Polled from `beforeFrame`, because the Gamepad API has no events
    // for button state.
    this.usePads();
    this.gamepad = new GamepadInput(this.actionState, {
      now: () => this.simTimeSeconds,
      // From the tuning table rather than the module's own defaults, because
      // invariant 4 says every tuning constant lives in one place. The device
      // layer keeps documented fallbacks so it stays testable standalone.
      stickDeadZone: INPUT.gamepadStickDeadZone,
      triggerThreshold: INPUT.gamepadTriggerThreshold,
      menuStickThreshold: INPUT.menuStickThreshold,
      menuRepeatDelaySeconds: INPUT.menuRepeatDelaySeconds,
      menuRepeatIntervalSeconds: INPUT.menuRepeatIntervalSeconds,
      onConnectionChange: (connected) => {
        // The prompts change their wording rather than their timing: a player
        // who picks up a pad mid-ride should not be told to press W.
        //
        // **A pad leaving hands the prompts back to whatever is actually
        // there**, which since M11.5 is not always a keyboard: a phone with a
        // pad paired to it falls back to the on-screen controls, not to keys
        // it does not have. `updateTouchControls` is the one place that
        // decides, so this asks it rather than guessing a second time.
        if (connected) this.promptDevice = 'gamepad';
        else this.updateTouchControls();
        this.updateGamepadStatus();
      },
      onMenuAction: (action, padIndex) => this.handleMenuAction(action, padDeviceId(padIndex)),
      // The status line's fourth state: a pad the browser reports without the
      // standard mapping is a fact the player can act on (another browser, a
      // different connection), where "searching" reads as "plug one in".
      onUnusablePad: () => this.updateGamepadStatus(),
      // **Where each pad's carving lands** — M25 Phase 4. With nothing
      // claimed this resolves to exactly what M9 shipped; a couch session is
      // a session that has made claims, not a flag either side checks.
      routing: this.router,
      onPadChange: (index, present) => {
        // A pad arriving is evidence this machine has pads, which is half of
        // whether it may be offered a couch — and the flag is sticky, so the
        // entrance does not blink out when a battery dies (`padEverSeen`).
        if (present && !this.padEverSeen) {
          this.padEverSeen = true;
          this.updateCouchAvailable();
        }
        if (!present) this.onPadLost(index);
        // A standard pad coming or going beside a taught one changes who rides.
        this.updateGamepadStatus();
      },
      onClaimPress: (index) => this.claimSeatFor(padDeviceId(index)),
    }, window, this.padSource);

    // The touchscreen (M11.5). Split in two on purpose: `TouchInput` holds what
    // a drag means and is provable headlessly, `TouchControls` holds the
    // elements. Neither knows the other's half.
    this.touch = new TouchInput(this.actionState, {
      now: () => this.simTimeSeconds,
      viewportWidth: () => this.renderer.viewport().width,
      stickTravelPx: INPUT.touchStickTravelPx,
      stickDeadZonePx: INPUT.touchStickDeadZonePx,
      stickCurve: INPUT.touchStickCurve,
      chargeKeepSeconds: INPUT.touchChargeKeepSeconds,
      onStickChange: (throttle, steer) => this.touchControls.showStick(throttle, steer),
      onButtonsChange: () => this.touchControls.showButtons(),
    });
    this.touchControls = new TouchControls({
      input: this.touch,
      // The media query cannot answer for a laptop with a touchscreen, which
      // reports a mouse until somebody reaches up and uses it. This is that
      // moment, and it is the only signal that gets that case right.
      onFirstTouch: () => {
        this.updateTouchControls();
        this.updateTouchStatus();
      },
    });
    this.coarsePointer = typeof window.matchMedia === 'function'
      ? window.matchMedia('(pointer: coarse)')
      : null;
    this.coarsePointer?.addEventListener('change', this.onPointerKindChange);
    this.finePointer = typeof window.matchMedia === 'function'
      ? window.matchMedia('(any-pointer: fine)')
      : null;
    this.finePointer?.addEventListener('change', this.onPointerKindChange);
    this.reducedMotion = typeof window.matchMedia === 'function'
      ? window.matchMedia('(prefers-reduced-motion: reduce)')
      : null;
    this.reducedMotion?.addEventListener('change', this.onReducedMotionChange);
    this.renderer.setTargetsReducedMotion(this.reducedMotion?.matches ?? false);
    for (const seat of this.seats) seat.natural.still = this.reducedMotion?.matches ?? false;

    // A second `visibilitychange` observer, and unlike the `resize` case above
    // that is fine: observing visibility is idempotent, so nothing is consumed
    // and neither observer can hide the event from the other. The keyboard's
    // handler clears held keys; this one gives the audio thread back, which is
    // a different job with a different lifetime — it has to *undo* itself when
    // the tab comes back, and an input reset never does.
    document.addEventListener('visibilitychange', this.onVisibilityChange);

    this.stopTuningListener = this.tuning.onChange(() => {
      // **The eligibility latch, and it only ever falls** — M38 §38.5. A
      // non-default live value during an attempt disqualifies it, and dragging
      // the slider back must not re-qualify the run it altered; asked of
      // `overrideCount` rather than of the changed path because "any override
      // at all" is the rule, and because F4's own reset writes through here.
      if (this.tuning.overrideCount() > 0) this.trickRunEligible = false;
      this.applyTuning();
    });
    this.stopOptionsListener = this.options.onChange((options) => this.applyOptions(options));
    this.stopStateListener = this.appState.onChange((to, from) => this.enterState(to.id, from.id));
    this.applyTuning();
    this.applyOptions(this.options.current);
    this.enterState(this.appState.current);

    // Measure once before the first frame so a boot that lands before layout
    // does not draw one frame through a degenerate projection.
    this.renderer.resize();
    // **After that measure and not before it** — M25 Phase 5. The entrance
    // predicate is a question about the canvas's width, and a canvas that has
    // not been measured is zero pixels wide, so asking earlier hides the button
    // on every machine until the first resize happens to change something.
    this.updateCouchAvailable();
  }

  /**
   * Assemble one seat — M25 Phase 1 (docs/PLANS.md §25.5).
   *
   * **The composition root composes.** `app/seats.ts` is types only and
   * constructs nothing, so this is the single place a seat's preallocated
   * poses, paddle, head vector and counter map come into existence. Phase 2
   * `spawnRider` calls it again for every later seat; nothing else in this
   * file may build a seat literal, or the seats will differ in the field
   * somebody forgot.
   *
   * The three things a seat cannot make for itself are handed in, because
   * each belongs to a different owner: the **source** is the device layer's,
   * the **controller** is the world's (rebuilt by `installLevel`), and the
   * **rig** is the character's (rebuilt by `installCharacter`) — with the id
   * that rig was built from beside it, so the two cannot drift.
   */
  private createSeat(
    source: RiderSource,
    controller: EucController,
    rig: RidingRig,
    character: CharacterId,
    seenPrompts: readonly string[],
  ): RiderSeat {
    const hudModel = new HudModel({ speedUnit: this.options.current.speedUnit });
    const natural = new NaturalRider();
    natural.on = this.steering === 'natural';
    natural.still = this.reducedMotion?.matches ?? false;
    return {
      source,
      controller,
      natural,
      rig,
      character,
      previousPose: createPose(),
      currentPose: createPose(),
      renderPose: createPose(),
      // The one-foot air pose and its interpolation pair — M36 §36.5. Born
      // idle on the shipped released side; stepped in `stepSeat`, drawn in
      // `renderSeat`, cleared with the poses.
      oneFoot: createOneFootPose(),
      previousOneFoot: 0,
      currentOneFoot: 0,
      groundFoot: new GroundFoot(),
      airPoser: new AirPoser(),
      previousShares: createPoseShares(),
      currentShares: createPoseShares(),
      renderShares: createPoseShares(),
      trickLine: new TrickLine(),
      landedTrick: null,
      trickName: '',
      trickNameUntil: -1,
      paddle: new Paddle(),
      paddleHead: new THREE.Vector3(),
      // One entry per victim seat — see `app/seats.ts`. Made here, with the
      // seat, and never cleared afterwards: a monotonic swing count cannot
      // collide with a number it has already passed.
      lastRiderStrikeSwings: new Array<number>(COUCH_SEATS).fill(-1),
      // Every `PressedAction` needs a zero — see the note in `app/seats.ts`.
      // A missing key makes `consumed[action] += 1` evaluate `undefined + 1`,
      // which compiles, yields `NaN`, and survives the harness's `?? 0`.
      consumed: {
        hop: 0,
        swing: 0,
        reset: 0,
        cameraCycle: 0,
        trickList: 0,
        pause: 0,
        muteAudio: 0,
      },
      lastThrottle: 0,
      lastSteer: 0,
      askedThrottle: 0,
      askedSteer: 0,
      wasCrashed: false,
      lastStumbles: 0,

      // -- The seat's half of the screen — M25 Phase 3 -----------------------

      // Its own camera, with its own second of accumulated lag. The occlusion
      // probe and the F4 tuning are pushed in by `installLevel` and
      // `applyTuning`, which loop every seat — a camera wired here from a
      // level that may be replaced would answer the *last* route's geometry.
      chase: new ChaseCamera(),
      previousCamera: createChaseCameraState(),
      currentCamera: createChaseCameraState(),
      renderCamera: createChaseCameraState(),
      chaseView: createChaseCameraView(),
      chaseInput: {
        x: 0,
        y: 0,
        z: 0,
        headingY: 0,
        rollAngle: 0,
        speed: 0,
        groundY: 0,
        airborne: false,
        crashed: false,
        bodyX: 0,
        bodyY: 0,
        bodyZ: 0,
      },
      cameraMode: 'chase',
      orbitAngle: 0,
      previousOrbitAngle: 0,
      shownMode: 'chase',
      paneMode: 'chase',
      cinematic: new CinematicCamera(),
      previousCinematic: createCinematicState(),
      currentCinematic: createCinematicState(),
      renderCinematic: createCinematicState(),
      cinematicInput: createCinematicInput(),
      cameraBlend: createCameraBlend(),
      drawnView: createChaseCameraView(),
      drawnAt: { x: 0, y: 0, z: 0 },
      drawnValid: false,
      stepView: createChaseCameraView(),
      cameraNoticeUntil: -1,

      // The HUD's *model* is built here; the DOM it drives is mounted
      // separately by `mountSeatHud`, because a second `.euc-hud` in the
      // document is only correct while a second rider is in the world.
      hud: null,
      hudModel,
      // **Seat 0 resumes the saved sequence; everybody else starts fresh.**
      // The player finished these prompts months ago and a guest on the couch
      // did not — and the guest's progress is session state that must never
      // reach the saved record (`persistSeenPrompts`).
      //
      // Handed in rather than decided here, and not only for clarity: this
      // factory builds seat 0 *before* `this.seats` exists, so anything that
      // reasoned about the seat count would read `undefined` at boot.
      onboarding: new Onboarding(seenPrompts),
      // Primed rather than left undefined: `snapshotFor` may be asked for this
      // seat before a frame has drawn it, and a HUD reading of `undefined` is
      // an automation wire that reports a bug it does not have.
      hudView: hudModel.update(0, {
        speed: 0,
        powerStage: 'normal',
        overspeed: 0,
        tiltBack: 0,
        offCourse: false,
        crashed: false,
      }),
      hudPrompt: null,
      hoppedSinceHudUpdate: false,
    };
  }

  /**
   * Give a seat its own HUD, in its own half of the screen — M25 Phase 3.
   *
   * The DOM is mounted here rather than in `createSeat` because the document
   * is the composition root's business and because a HUD's *lifetime* is the
   * seat's half of the screen rather than the seat's model. Each seat's HUD
   * lives inside its own container, and `game.css` owns what a container means
   * — `Hud` itself still only writes text, toggles `hidden`, and sets one data
   * attribute (`DESIGN.md`).
   */
  private mountSeatHud(seat: RiderSeat): void {
    const index = this.seats.indexOf(seat);
    const container = document.createElement('div');
    container.className = 'euc-hud-seat';
    container.dataset.seat = String(index);
    // **The container must not take clicks.** It covers the whole viewport in
    // single-player and half of it in a split, so without this it would sit
    // between the player and the canvas — the exact failure `m9.spec.ts`'s
    // `elementFromPoint` check exists to catch.
    container.dataset.split = 'false';
    document.body.appendChild(container);
    seat.hud = new Hud({
      parent: container,
      onDismissPrompt: () => this.dismissPromptFor(seat),
      onFoldTricks: () => this.toggleTrickList(seat),
      // One countdown voice for the whole room — the race clock is shared,
      // and four assertive regions saying "3" on the same step would have a
      // screen reader interrupt itself three times (`HudOptions`' doc).
      announcesCountdown: index === 0,
    });
    seat.hud.setVisible(this.appState.spec.showsHud);
    // M42 (Builder D): seat 0 owns the frame clock; a freshly mounted HUD
    // takes the meter's current text (empty, so hidden, until a window closes).
    if (index === 0 && this.options.current.showFps) seat.hud.setFrameRate(this.fpsMeter.text);
    this.applySplitLayout();
  }

  /**
   * Take a seat's HUD off the screen and out of the document.
   *
   * The container goes with it, so a dismissed rider leaves no `.euc-hud-seat`
   * behind — which is what keeps a Playwright locator naming either class
   * resolving to exactly as many elements as there are riders.
   */
  private unmountSeatHud(seat: RiderSeat): void {
    const hud = seat.hud;
    if (hud === null) return;
    const container = hud.root.parentElement;
    hud.dispose();
    seat.hud = null;
    if (container !== null && container.classList.contains('euc-hud-seat')) {
      container.remove();
    }
    this.applySplitLayout();
  }

  /**
   * Tell every HUD container which half of the screen it is, or that there are
   * no halves — M25 Phase 3.
   *
   * **One data attribute, and the stylesheet owns every consequence of it** —
   * the idiom `Hud.setTouchLayout` established and that `DESIGN.md` states as
   * a rule. In particular the halves' geometry is keyed off this attribute and
   * never off a viewport media query: an `@media (max-width: 34rem)` rule
   * still measures the whole window, which is desktop-wide even when each pane
   * is 500 px, so the lane collision that rule exists to prevent would come
   * back inside both halves with every test still green.
   */
  /**
   * **How many people are in this room** — seats, except on the join panel,
   * where it is the players who have actually claimed.
   *
   * Read by everything that means *the room* rather than *the furniture*: how
   * many passes the frame draws, and — until M37 opened q94 — whether the room
   * was too wide for a two-seat fight (`joinBlockReason`). Both were asking
   * the seat count, and both were wrong on the one screen where the two
   * differ. The refusal is gone and the view count is not, so this is still
   * the answer the split follows.
   *
   * A claim can only point at a seat that already exists
   * (`InputRouter.nextSeatToFill` walks the seats there are and answers `null`
   * when they are all taken), so the panel has to put a chair out *before*
   * anybody can sit in it. Views follow riders, so the screen used to split one
   * pane ahead of the room: two players claimed, three panes drawn, one of them
   * for a chair nobody had taken — the owner's 2026-08-31 ride, and his call on
   * which way to fix it. While the panel is open the split follows the
   * **claims** instead, so a pane arrives as each player presses their button.
   *
   * The empty chair keeps its rider: `renderSeat` poses every seat whatever the
   * view count, so the next player still stands in the world where the room can
   * see who they would be. What they do not have is a window of their own.
   *
   * Everywhere else this is the seat count exactly as it has always been —
   * `trimUnclaimedSeats` takes the empty chairs away on the way into a ride, so
   * the two answers agree from the first frame anybody is riding.
   */
  private roomSize(): number {
    if (this.appState.current !== 'couchJoin') return this.seats.length;
    const claimed = this.router.claimList().filter((device) => device !== null).length;
    return Math.max(1, Math.min(claimed, this.seats.length));
  }

  /** Draw the passes `roomSize` asks for, and lay the HUD out to match. */
  private applyViewCount(): void {
    this.renderer.setViewCount(this.roomSize());
    this.applySplitLayout();
  }

  private applySplitLayout(): void {
    // **The same grid the passes are drawn on** (`shared/paneGrid.ts`), asked
    // of the renderer rather than restated here: the HUD panes and the render
    // panes are two views of one partition, and two places computing "which
    // quarter is this" is how a lane ends up over the wrong rider. Asked of the
    // *view* count rather than the seat count since the join panel's split
    // began following the claims (`viewSeats`) — a chair nobody has taken has
    // no pane to be a half of.
    const views = this.renderer.viewCount;
    const grid = paneGridFor(views);
    const split = views > 1;
    for (let index = 0; index < this.seats.length; index += 1) {
      const hud = this.seats[index].hud;
      if (hud === null) continue;
      if (!split || index >= views) {
        hud.setSplit(null);
        continue;
      }
      // Reading order, exactly as the panes are numbered: seat 0 top-left,
      // seat 1 top-right, seat 2 bottom-left, seat 3 bottom-right.
      const side = index % grid.columns === 0 ? 'left' : 'right';
      const row = grid.rows === 1
        ? null
        : Math.floor(index / grid.columns) === 0 ? 'top' : 'bottom';
      hud.setSplit(side, row);
    }
    this.updateIdlePane();
  }

  /**
   * Fill or remove the quadrant nobody is sitting in — M27 Phase 1 (q95).
   *
   * **Asked of the renderer's own partition**, not of the seat count: "is
   * there a hole" is a fact about the grid, and a second opinion here is how
   * a card ends up floating over a pane somebody is riding in. Today only a
   * three-seat frame has one.
   *
   * The card is shown only while the HUD is — it is a HUD element in every
   * sense but the seat, so it disappears with the menus for the same reason.
   *
   * `frame` is the couch room already read for this drawn frame
   * (`chaseFrameState`), so the room card never takes a second `state` (it
   * allocates, and a drawn frame reads it once — QA r2). The callers outside
   * a frame (a layout change, a ride switch, a state transition) pass
   * nothing and read the room fresh, so they never show a stale card.
   */
  private updateIdlePane(frame: ChaseRoomState | null = null): void {
    const hole = this.seats.length > 1 ? this.renderer.idleViewBounds() : null;
    if (hole === null) {
      this.idlePane?.dispose();
      this.idlePane = null;
      return;
    }
    const pane = this.idlePane ?? (this.idlePane = new IdlePane());
    // **The standings while a race is on, the world card otherwise** — M27
    // Phase 4 (q95). Gated on the referee's own phase, exactly as the per-pane
    // lane is: the box belongs to the room, and what the room is arguing about
    // is whichever of the two is true.
    // **The bout first, and explicitly rather than by falling through** — M37
    // §37.5. A session is one referee or the other and never both (every mode
    // entrance abandons the rest), so the order is documentation: it says which
    // card wins if that ever stops being true, and it keeps the world card as
    // the answer to "nothing is running" rather than as the answer to "the race
    // is idle".
    //
    // Gated on the *referee's* phase, which is this method's own rule one
    // branch down and M23's lap-lane lesson: a room pauses to read a
    // scoreboard, and a card keyed on the app state would blank the moment they
    // did. It goes idle when the bout is abandoned, so leaving a fight restores
    // the world card with no second owner to remember.
    const match = this.match.state;
    // **The card stops being a voice while a bout is on** — §37.5's no-storm
    // rule, which the pane list obeys by having no live region at all and this
    // box obeys by switching its own off. It is the same box, so it is one
    // write rather than a second card; the room's polite strip says the three
    // things worth saying and this card is read by eye.
    pane.setAnnouncing(match.phase === 'idle');
    if (match.phase !== 'idle') {
      const names = this.matchRosterNames(match.seats);
      pane.setMatchStandings({
        phase: match.phase,
        target: match.target,
        // **Empty while the bout runs, and empty for a draw.** `winner` is null
        // for two different things and `phase` separates them
        // (`MatchState.winner`); the card only asks once it has ended.
        winner: match.phase === 'ended' && match.winner !== null
          ? names[match.winner] ?? `Player ${match.winner + 1}`
          : '',
        // **The referee's own shared place (q169), never the array order**, and
        // the seat is the tie-break rather than the sort's own stability: a
        // 5/5/2 room shows two firsts, and which of the two is drawn above the
        // other must be a stated rule instead of an implementation detail —
        // the race branch below states the same one.
        riders: names
          .map((_name, seat) => seat)
          .sort((a, b) => (match.places[a] ?? a + 1) - (match.places[b] ?? b + 1) || a - b)
          .map((seat) => ({
            place: match.places[seat] ?? seat + 1,
            name: names[seat] ?? `Player ${seat + 1}`,
            knockdowns: match.scores[seat]?.knockdowns ?? 0,
            discs: match.scores[seat]?.discs ?? 0,
          })),
      });
      pane.setVisible(this.appState.spec.showsHud);
      return;
    }

    // **The couch chase's room card** — M39 Part P (§39.6b.3b "Sound, HUD,
    // card"): the clock, every outlaw's state and time, the cop's busts, read
    // from nobody's point of view, with the announcer muted for the fight's
    // reason (a running chase changes a row every second). Gated on the
    // referee's own phase, as the bout's card is: a room paused to read it
    // keeps it.
    if (this.chaseIsCouch && this.chaseRoom.phase !== 'idle') {
      const room = frame ?? this.chaseRoom.state;
      pane.setAnnouncing(false);
      pane.setChaseRoom({
        phase: room.phase,
        remaining: room.remaining,
        outlaws: this.chaseOutlawSeats.map((seatIndex, outlaw): ChaseCardOutlaw => ({
          seat: seatIndex,
          name: characterSpec(this.seats[seatIndex]?.character ?? DEFAULT_CHARACTER).name,
          status: room.outlaws[outlaw]?.status ?? 'standing',
          survived: room.outlaws[outlaw]?.survived ?? 0,
          place: room.outlaws[outlaw]?.place ?? 0,
        })),
        cop: {
          seat: this.chaseCopSeat,
          busts: room.pursuers.reduce((sum, pursuer) => sum + pursuer.busts, 0),
        },
      });
      pane.setVisible(this.appState.spec.showsHud);
      return;
    }

    const race = this.race.state;
    if (race.phase === 'idle') {
      pane.setCouchStatus({
        ride: COUCH_RIDE_LABELS[this.couchRide],
        level: this.levelId,
        seed: this.seed,
        // The people, not the chairs: on the join panel a chair is put out
        // before anybody sits in it, and this card names who is *here*.
        riders: this.seats.slice(0, this.roomSize())
          .map((seat) => characterSpec(seat.character).name),
      });
    } else {
      pane.setStandings({
        title: race.phase === 'countdown' ? 'On the grid' : `${race.laps} laps`,
        riders: [...race.riders]
          .sort((a, b) => a.position - b.position || a.seat - b.seat)
          .map((rider) => ({
            position: rider.position,
            name: this.seats[rider.seat] === undefined
              ? `Player ${rider.seat + 1}`
              : characterSpec(this.seats[rider.seat].character).name,
            detail: raceStandingDetail(rider, race.laps),
          })),
      });
    }
    pane.setVisible(this.appState.spec.showsHud);
  }

  start(): void {
    this.profiler.begin();
    // World, required UI and first render are ready before this public handoff.
    this.appState.goTo('loading');
    this.appState.goTo('title');
    this.loop.start();
  }

  setLoadingScreen(screen: LoadingScreen): void { this.loadingScreen = screen; }

  /** Draw the complete requested world/rig before making the title interactive.
   * The prewarm is outside the loop's profiler/cadence accounting. A forced
   * draw (`synthetic`): the held paused view never applies to it. */
  prepareFirstFrame(): void {
    this.renderer.resize();
    this.render(0, true);
  }

  preloadOptionalAudio(): void { this.audio.setSampleUrls(SAMPLE_URLS); }

  /** Open the overlay and/or panel from the URL, for QA and for screenshots. */
  applyDebugQuery(search: string): void {
    this.pausedView.invalidate('bridge');
    const params = new URLSearchParams(search);
    if (params.get('debug') === '1') this.overlay.setVisible(true);
    if (params.get('panel') === '1') this.panel.setVisible(true);
    // `?audiolatency=playback` — the Ubuntu Chrome wind diagnosis, on
    // `?wobble=`'s exact terms: the machine that can answer the question is
    // not this one, the F4 panel cannot reach a value fixed at context
    // construction, and a URL works identically on every machine the owner
    // plays on. See `parseLatencyHint` for what it means and why.
    const latency = parseLatencyHint(params.get('audiolatency'));
    if (latency !== null) this.audio.setLatencyHint(latency);
    // `?audiosamples=off` — the other half of the same diagnosis: hold the
    // pink-noise fallbacks so the one-time swap to the recorded loops never
    // happens. See `AudioEngine.samplesDisabled` for the reasoning.
    if (params.get('audiosamples') === 'off') this.audio.setSamplesDisabled();

    this.applyWobbleQuery(params);
  }

  /**
   * `?wobble=<gain>` — the one switch that turns M13 on, for the owner's ride.
   *
   * **It exists because the gate device is a phone.** `wobbleMasterGain` ships
   * at zero and stays there until the owner rides the redesign and says
   * otherwise (`docs/PLANS.md` §10, M13), so something has to open it for that
   * ride — and the F4 panel that would normally do it is a keyboard surface the
   * touch layout has no route to. A query parameter is the only affordance that
   * works identically on both machines he plays on, and it is the same
   * diagnostic terms `?level=proving` already ships under.
   *
   * **Written into the live-tuning store rather than onto the controller**, and
   * that is the load-bearing detail: `installLevel` builds a *new*
   * `EucController` on every world swap and replays `applyTuning()` onto it, so
   * a value set directly on the controller would vanish the moment the player
   * opened a fresh route — which is exactly what the ride would do. It also
   * means the F4 sliders and this parameter are writing to one place and cannot
   * disagree. It is deliberately **not** an option: `wobbleMasterGain` is a
   * physical quantity, and invariant 5 keeps player options out of
   * `simulation/`.
   *
   * **This parameter opens the gate and does nothing else.** It used to also
   * arm a distance-cadence probe (an impulse every 60 m of travel) because at
   * Phase 0 no hazard existed and an armed gate with nothing to trigger it
   * proved nothing. Phase 3 put real hazards on every generated route, and the
   * owner's Phase 4 exit ride caught the leftover exactly as a rider would:
   * the weave felt "always on", because it was — the road was wobbling him on
   * a timer, not the hazards. His standing rule is that nothing but a hazard
   * may ever trigger wobble, so no URL arms the probe any more. The cadence
   * mechanism itself survives in `EucController` as a bench instrument —
   * `EUC.wobbleProbeMetres` ships at zero and only a test or the F4 panel can
   * raise it — because the wobble suites charge the oscillator through it
   * deterministically, which riding over a placed hazard cannot do.
   */
  private applyWobbleQuery(params: URLSearchParams): void {
    const gain = readNumberParam(params, 'wobble', 0, 1);
    if (gain === null) return;
    this.tuning.set('EUC.wobbleMasterGain', gain);
  }

  /**
   * `?mph=<n>` — write the top-speed preset into the live-tuning store (M30
   * Phase 0, `docs/PLANS.md` §30.3a).
   *
   * **Six writes, one recipe, and the recipe lives in `simulation/`** where
   * `node --test` can hold it to M16's numbers: `topSpeedPreset` derives the
   * drag from the pavement terminal and scales the four constants M16 found
   * by hand. Written into the store rather than onto a controller for
   * `applyWobbleQuery`'s reason — `installLevel` builds a fresh controller on
   * every world swap and replays `applyTuning()` onto it — and it is the same
   * store F4 writes, so the panel and the parameter cannot disagree. The
   * beeps, the cutout and the cop's cap are shares of `derivedTopSpeed` and
   * follow the drag on their own; nothing here names them.
   *
   * Spelled out as six literal paths rather than a loop over the preset's
   * record, because `data/liveTuning.test.ts` greps this file for every
   * store write and checks each path against the registry — the check that
   * turns an unregistered path from a refused boot into a headless failure.
   */
  private applyTopSpeedPreset(mph: number): void {
    const preset = topSpeedPreset(mph);
    this.tuning.set('EUC.dragCoefficient', preset.dragCoefficient);
    this.tuning.set('EUC.powerComfortSpeed', preset.powerComfortSpeed);
    this.tuning.set('EUC.powerLimitSpeed', preset.powerLimitSpeed);
    this.tuning.set('CAMERA.speedReference', preset.speedReference);
    this.tuning.set('AUDIO.speedReference', preset.speedReference);
    this.tuning.set('CAMERA.crashDistance', preset.crashDistance);
  }

  // ---------------------------------------------------------------------------
  // QA bridge
  // ---------------------------------------------------------------------------

  /**
   * Run exactly `steps` fixed steps through the real update path, then draw.
   *
   * Not a fast-forward: it is the same `step` a real frame calls, at the same
   * `dt`, so anything it reaches is reachable in play.
   */
  advance(steps: number): void {
    this.loop.advance(steps);
    // The synthetic draw above always submits; the real frames after it
    // redraw too (the settle window), exactly as they did before the held
    // paused view existed. `advance(0)` is therefore the bridge's way to show
    // a write made straight to `game.renderer` while paused.
    this.pausedView.invalidate('advance');
  }

  /**
   * The held paused view's counters — performance pass 2026-10-17. For
   * instruments: a held frame submits nothing, and `renderer.info` keeps the
   * last drawn frame's numbers, so count submissions or read this. Allocates
   * only when called; not part of `snapshot()`.
   */
  pausedViewState(): PausedViewStats {
    return this.pausedView.stats();
  }

  /**
   * Restart the living world from its first step — the restart every timed
   * start runs (`restartPopulation`). For the automation wire: a spec that
   * compares two rides gives both the same world to ride through (2026-10-05).
   */
  restartLivingWorld(): void {
    this.pausedView.invalidate('bridge');
    this.restartPopulation();
  }

  /**
   * Build a `LevelPlan` without installing it — M12 Phase 3's regeneration
   * audit.
   *
   * Phase 3 has to prove that N sequential generations plateau GPU objects
   * (`docs/PLANS.md` §10, invariant 10), and that measurement needs several
   * worlds inside one page: a reload proves nothing about a leak, because a
   * reload throws away the renderer too. So the spec builds worlds with this
   * and hands them to `renderer.setLevel`, which is the real rebuild path and
   * already disposes what it replaces.
   *
   * **It installs nothing and changes nothing.** `createLevel` is a pure
   * function of an id and a seed, so this is the plan as data — the caller
   * decides whether anything ever draws it. Making the *game* swap levels
   * mid-life is Phase 4's business (the seed becomes level identity and flows
   * through app state), and nothing here anticipates that decision.
   */
  buildLevel(levelId: LevelId, seed: string): LevelPlan {
    // **Carries this session's hazard probe**, so the plan it returns is a
    // world like the one that is loaded rather than a hazard-free twin of it.
    // A regeneration audit that rebuilt a *different* shape of world would
    // plateau perfectly while leaking the family it never built (M13 Phase 2);
    // undefined for every session that did not ask for the diagnostic, which
    // leaves M12's use of this untouched.
    return createLevel(levelId, seed, this.hazardProbe, this.targetProbe, this.topSpeedMph);
  }

  /**
   * Write semantic actions into one seat. See `ActionState.setScripted`.
   *
   * **Not routed through `seat.source`, deliberately.** A `RiderSource` is
   * `sample` + `consume` and nothing else (§25.3) — scripting is a *device*
   * write, which is the router's half of the world and not the seat's. So
   * this resolves the seat (which is what makes the address meaningful and
   * what rejects a bad index) and then asks the router for the concrete input
   * object behind it — the lifecycle half of the seam (§25.3). Seat 0's is the
   * shared `ActionState` every device cooperates on; seat 1's is an
   * `ActionState` no device is wired to until one claims it, which is what
   * makes it scripted.
   *
   * **This is the method Phase 2 had to teach.** Until it did, an index of 1
   * was validated and then thrown away, and `setActionsFor(1, …)` silently
   * steered the player — the failure mode that would have made a two-rider
   * spec pass while proving nothing.
   */
  setActionsFor(seat: number, actions: ScriptedActions): void {
    this.requireSeat(seat);
    this.router.stateFor(seat).setScripted(actions, this.simTimeSeconds);
  }

  /** Write semantic actions directly. Seat 0 — see `setActionsFor`. */
  setActions(actions: ScriptedActions): void {
    this.setActionsFor(0, actions);
  }

  /**
   * Hand the axes back to the devices — **every seat's, not seat 0's**.
   *
   * Identical to what it always did while one seat existed, and the honest
   * reading once two do: a spec that has finished scripting and clears its
   * input, or a harness that resets the ride, means "nobody is being driven
   * from a script now". Leaving seat 1 on a held throttle after that would be
   * a rider nothing in the test is still steering.
   */
  clearActions(): void {
    this.router.clearScripted();
  }

  /**
   * Resolve a seat index, or say so loudly — M25 Phase 1.
   *
   * The bridge is driven from a page-evaluated string, where a wrong index is
   * `undefined` and every read off it is a different confusing error several
   * lines later. One message naming the range is worth the branch.
   */
  private requireSeat(seat: number): RiderSeat {
    const found = this.seats[seat];
    if (found === undefined) {
      throw new Error(`no such seat: ${seat} (seats: ${this.seats.length})`);
    }
    return found;
  }

  /** How many riders this game is currently simulating. One, until asked. */
  get seatCount(): number {
    return this.seats.length;
  }

  /**
   * Seat a second rider in the world that is already running — M25 Phase 2
   * (docs/PLANS.md §25.5). Returns the new seat's index.
   *
   * **The bridge and nothing else.** No URL parameter, no menu, no option:
   * this is reachable from a spec and from the owner's own console, and that
   * is the whole of it until Phase 5 puts a join panel in front of it. It is
   * also why the phone contract is untouched — no path a phone player can
   * take arrives here, and `tests/touch.spec.ts` pins that.
   *
   * What it builds is a *seat*, not a companion. The ghost and the cop share
   * one mutually-exclusive slot in the renderer because the budget needed
   * them to (`render/Renderer.ts`, `secondRider`); this rider is a full
   * `RidingRig` of their own, added to the same scene the player's rig is in,
   * stepped by the same `stepSeat` and drawn by the same `renderSeat`. The
   * architecture proof of the phase is precisely that there is no second code
   * path.
   *
   * Three things are handed over and one is shared, which is the seat model's
   * whole claim (§25.3): the **source** is theirs (a scripted `ActionState`
   * nothing is wired to), the **controller** is theirs, the **rig** is theirs
   * — and the **world** is not. The same `TerrainSampler`, so both riders
   * read one ground; and the same hazard and soft-body fields as seat 0's
   * controller was built with, because both riders must rustle the same bush.
   *
   * `applyTuning()` afterwards rather than a pair of pushes: a fresh
   * `EucController` starts on `defaultEucTuning()`, so a seat spawned into a
   * session with F4 overrides live would otherwise ride a different physics
   * from the player beside them — the exact defect the Phase 1 follow-up
   * fixed for the seats that already existed.
   *
   * `character` is a *preference*, not an instruction: ask for the rider the
   * player is already wearing and you get somebody else, because q68 says two
   * riders on one screen are never the same character and seat 0 is the seat
   * that never moves. Omit it and the same rule picks for you.
   *
   * **They are seated where the world starts, not beside wherever the player
   * has ridden to.** The slot is derived from `plan.spawn` because that is the
   * one pose a world guarantees and validates (§25.5), and because Phase 5's
   * join panel enters the ride at the spawn with both riders on it. Spawn the
   * second rider before setting off — or press `R` first — and they are beside
   * you; do it three hundred metres out and they are back at the start, which
   * is the honest answer rather than a surprising one.
   */
  spawnRider(character?: CharacterId): number {
    this.pausedView.invalidate('bridge');
    if (this.seats.length >= COUCH_SEATS) {
      throw new Error(`the couch is full (seats: ${this.seats.length} of ${COUCH_SEATS})`);
    }

    const index = this.seats.length;
    // **q68 at the door as well as at the chooser.** A named character is a
    // preference, not an override: seat 0 is already dressed, so an arriving
    // rider who asks for what the player is wearing is the one who moves.
    // That is `installCharacter`'s resolution read from the other direction —
    // **seat 0's character is the one that never moves** — and without it the
    // rule was enforced from the settings screen and bypassable from the very
    // call that seats the second player, which is not a rule.
    //
    // Compared against the *seat* rather than `installedCharacter` because
    // q68 is about who is on screen. The two agree today; this is the one
    // that stays right if they ever stop agreeing.
    //
    // **Every seated rider since M27 Phase 1, not only seat 0's.** With four
    // seats the rule is "nobody on this screen is wearing this", and a check
    // against the host alone would have let seats 2 and 3 arrive as twins —
    // which reads as a rendering bug rather than as a rule that was never
    // widened.
    //
    // **The cop for a couch-chase seat and nothing else** — M39 Part P
    // (§39.6b.3b, q215). Officer Dorkins is on the join wheel only while the
    // room has chosen the chase, and the seat that holds him *is* the cop
    // slot; asked for on any other ride he is a preference refused like a
    // taken rider, so no other session can seat him. A guest is always seat
    // 1 or later and a phone never seats one (`couchEligible`), which is why
    // the mobile contract still pins one seat and no cop seat.
    const taken = this.seatedCharacters();
    const id = character !== undefined && !taken.includes(character)
      && (character !== 'cop' || this.couchRide === 'chase')
      ? character
      : this.characterBeside(taken);
    // The seat and the panel's card move together (§25.5's two places): a
    // cop seated here is that card's pick, so the door that re-deals him
    // (`dealRosterFor`) finds him in both.
    if (id === 'cop') this.setGuestCharacter(index, id);
    const controller = this.buildSeatController(index);
    // The style is the character's, read off the roster the moment the
    // character is decided — M29 S2. A controller born sober and dressed
    // later would be one frame of the wrong ride, and a seat nobody
    // re-dressed would be the leak the safeguard exists to close.
    controller.setRideStyle(this.rideStyleFromStore(id));

    const rig = rigFor(id);
    // **A second seat is a multiplayer session, and Ultra leaves before it
    // arrives** — M39 W1. Here rather than only in `openCouch` because the QA
    // bridge seats riders directly, and before the rig joins the scene and
    // before `applyViewCount` below splits the frame: Ultra is a single-view
    // recipe, so the renderer must already be ordinary when either happens
    // (it would otherwise have to demote itself, which counts as a fault).
    // A no-op when `openCouch` already did it, and for ordinary tiers.
    this.multiplayerSession = multiplayerAfter(this.multiplayerSession, 'seat-spawn');
    this.clearUltraForMultiplayer();
    this.applyRenderTier('seat-spawn');
    this.renderer.scene.add(rig.group);

    // A device-less `ActionState`, built by the router because the router is
    // what a device will later be claimed *to*: `setScripted` is the only
    // thing that writes it until then, which is what makes this seat scripted
    // without inventing a second kind of source (§25.3).
    // Index for index with `seats` by construction: the router held exactly
    // as many states as there are seats when this method began, so the seat it
    // appends is the one about to be pushed below.
    const seated = this.router.addSeat();
    if (seated !== index) {
      throw new Error(`seat ${index} does not match its input ${seated}`);
    }
    // **An empty seen set**: a guest is entitled to the hints even on a
    // machine whose owner finished them months ago (§25.5).
    this.seats.push(this.createSeat(this.router.sourceFor(index), controller, rig, id, []));

    // **After the push, and it has to be**: `applyTuning` and
    // `wireSeatCameras` both loop the seats, so a camera wired before the seat
    // existed is a camera that never gets either. This is the Phase 1
    // follow-up's lesson applied ahead of time rather than after a QA pass.
    this.applyTuning();
    this.wireSeatCameras();
    // Collapse the new seat's interpolation onto its spawn and draw it there,
    // or the first frame smears a rig from the origin to wherever it now is —
    // `installCharacter`'s reason, one seat along. Its camera snaps with it;
    // seat 0's is untouched, so nobody's view moves because somebody sat down.
    this.syncSeatPose(this.seats[index]);
    this.syncCamera(this.seats[index]);
    // **The screen splits here** — M25 Phase 3. The number of views is derived
    // rather than passed in, so it cannot drift from the room: `viewSeats` is
    // the one place that decides it, and on the join panel it counts the
    // players rather than the chairs.
    this.applyViewCount();
    this.mountSeatHud(this.seats[index]);
    // M47: a third seat (the 2×2 grid) rides at most the Medium roster.
    this.reconcileDensityRoster();
    // **A chair that arrives used to take the mode away with it** — M27 Phase
    // 1 (q94), the bridge's copy of the claim-change demotion. It read
    // `if (this.rideBlockedForSeats(this.couchRide)) this.couchRide =
    // DEFAULT_COUCH_RIDE;` and both copies are gone with M37 (§37.1): a room
    // of three or four is a legal Knockabout, so a seat arriving changes the
    // width of the fight and never what the room chose to play.
    return index;
  }

  /**
   * Send the second rider home again, and give the GPU back what they cost.
   *
   * The order is `installCharacter`'s and it is load-bearing for the same
   * reason: **remove from the scene before disposing**, or the scene keeps a
   * node whose geometry has been freed and `resources().sceneObjects` climbs
   * by a whole rig every time. `RidingRig.dispose` detaches its own group as
   * well, which makes the explicit removal belt-and-braces rather than
   * redundant — the rule is what the plateau depends on, not the call.
   *
   * The controller and the source need no teardown: neither holds a GPU
   * handle, a listener or a timer, so dropping the seat is the whole of it.
   */
  despawnRider(): void {
    this.pausedView.invalidate('bridge');
    if (this.seats.length < 2) throw new Error('there is no second rider to despawn');
    const index = this.seats.length - 1;
    const seat = this.seats[index];
    // The HUD first, while the seat is still in the array: `unmountSeatHud`
    // re-reads the split layout, and it must see the seat it is removing.
    this.unmountSeatHud(seat);
    this.renderer.scene.remove(seat.rig.group);
    seat.rig.dispose();
    // The fraction of a spark and of a droplet this rider was owed goes with
    // them, so the next rider seated at this index does not inherit it — and
    // their one-shot bookkeeping goes the same way, for the same reason: a
    // seat dismissed mid-ragdoll would otherwise hand its crash to whoever
    // sits down there next.
    this.renderer.forgetEmitter(index);
    this.audio.resetRider(index);
    // **And their trick facts** — M36 §36.6, on the emitter's own argument:
    // the slot is per index rather than per rider, and a seat dismissed
    // mid-flight would otherwise hand its last airborne step to whoever sits
    // down here next. The *tally* needs nothing — a race's counts live in its
    // rider book and go when the race is armed again, and a lap session is
    // seat 0's, which never leaves.
    const facts = this.trickPool[index];
    if (facts !== undefined) {
      clearTrickFacts(facts);
      facts.flightIndex = 0;
    }
    // **And the attempt, whole** — M38 §38.3's "seat disposal abandons". A run
    // is armed for a fixed number of seats sharing one clock, so a room that
    // loses one is no longer riding the attempt it started; nothing partial is
    // filed and the card goes with it.
    if (this.trickRun.phase !== 'idle') this.abandonTrickRun();
    this.seatTeleported[index] = false;
    // And the launch patch, for the same reason the facts above are cleared:
    // the slot is the index's, not the rider's.
    this.seatContactX[index] = 0;
    this.seatContactZ[index] = 0;
    // **And their contact history** — QA repair, 2026-08-31. `stepContact`
    // clears every pair on a discontinuity, but only on a step it is handed —
    // and once this seat is gone, its pairs are outside the seat loop and
    // nothing ever runs their cooldowns down again. A seat despawned and
    // refilled between steps would hand the replacement rider an armed
    // cooldown, and their first real bump would go missing. The pair objects
    // stay in the room (`ContactRoom.pairFor` promises a rejoining seat the
    // same object) — cleared, with the seat's charge clock (1.4.0).
    this.contactRoom.clearSeat(index);
    this.seats.length = index;
    this.populationPlacementControllers.delete(`human-${index}`);
    // The router drops the seat's input *and* any claim that pointed at it: a
    // pad claimed to the rider who just left has no opinion about the rider
    // who stayed, and inheriting one would hand the player's wheel to whoever
    // was holding the guest's controller.
    this.router.removeSeat();
    // The screen goes back to one view, and every remaining HUD is told it is
    // no longer a half.
    this.applyViewCount();
    // M47: back under three seats, the tier's own roster returns.
    this.reconcileDensityRoster();
  }

  /** Whether switching to Knockabout needs a fresh course for this room. */
  private couchBlockReason(): CouchBlockReason {
    if (this.targets.count === 0) return 'no-targets';
    if (!this.matchPackFits()) return 'no-room';
    return null;
  }

  /**
   * The same question **at the join panel**, where neither clause applies —
   * M27 Phase 1, emptied by M37.
   *
   * **A world with nothing to hit is not a refusal here, and never was.** The
   * entrance already answers it: `enterKnockabout` sends a bare world to the
   * routes panel, which is a legal successor of the join panel and is the
   * player being offered a route to fight on. Pause/results switches build a
   * compatible course directly, through the deferred New route path.
   *
   * The seat clause was the one this pair existed for — *"a room of three may
   * not be offered a two-seat fight"* (q94) — and M37 opened it, so the panel
   * now blocks nothing at all. **The pair is kept rather than deleted**: it is
   * the panel's one "why" channel, `CouchView.blocked`/`.blockReason` are the
   * shape a future refusal would arrive in, and the distinction between the
   * two doors is the thing §37.2 insists must not be flattened.
   */
  private joinBlockedCouchRides(): readonly CouchRide[] {
    return this.joinBlockReason() === null ? NO_RIDES_BLOCKED : KNOCKABOUT_ONLY;
  }

  private joinBlockReason(): CouchBlockReason {
    // The history, because the repair it records still constrains the code
    // above: it read `this.roomSize() > 2 ? 'too-many-seats' : null` — **people,
    // not chairs** (the owner's 2026-08-31 ride). The panel puts the next chair
    // out as soon as the last one is claimed, so two players with a spare pad
    // plugged in were a room of *three seats*, and a two-player couch was
    // refused the two-player fight. That is why `roomSize` counts claims on
    // this one screen, which is still true and still load-bearing for the view
    // count even though nothing is refused here any more.
    return null;
  }

  /**
   * The pre-M27 names for the two methods above — exact aliases, kept.
   *
   * **The bridge addresses seats, and "second" stopped being a seat number**
   * the day the couch could hold four (§27.6). The plural surface is
   * `spawnRider` / `despawnRider`; these two are what every M25 and M26 spec
   * calls, and they are aliases rather than deprecations for `setActions`'
   * reason — a spec that says "seat the other rider" is not wrong, it is
   * merely one seat's worth of the question, and rewriting two hundred call
   * sites to prove a rename would be churn nobody reads.
   *
   * `spawnSecondRider` no longer refuses a third seat. It never meant "seat
   * exactly the second one"; it meant "seat the next one", and the guard it
   * carried was the couch's width rather than the method's contract. That
   * width is `spawnRider`'s to enforce, and it does.
   */
  spawnSecondRider(character?: PlayableCharacterId): number {
    this.pausedView.invalidate('bridge');
    return this.spawnRider(character);
  }

  despawnSecondRider(): void {
    this.pausedView.invalidate('bridge');
    this.despawnRider();
  }

  /**
   * Somebody other than the rider named — q68's distinct-characters rule, as
   * the default seat 1 wears when a caller states no preference.
   *
   * Derived from the roster rather than written down, so the day a sixth
   * character ships this keeps meaning "not that one" instead of naming a
   * rider who may no longer be first. The fallback is the roster's own first
   * entry, which is unreachable while more than one character exists and is
   * here because a total function is easier to reason about than one that
   * cannot fail *yet*.
   */
  private characterBeside(taken: readonly CharacterId[]): PlayableCharacterId {
    return guestBeside(taken);
  }

  /**
   * Who every seat currently is — the list q68 is asked against.
   *
   * **The seats, not the panel's records**, because q68 is a rule about what
   * is on screen: a guest whose rig has been re-dressed is wearing what the
   * rig says, and asking the stored preference instead would let two riders
   * agree on paper and collide in the world.
   */
  private seatedCharacters(): CharacterId[] {
    return this.seats.map((seat) => seat.character);
  }

  /**
   * Who is fighting, by name, for the wide bout's HUD rows — M37 §37.5.
   *
   * **One array for the session, rewritten rather than rebuilt.** This is read
   * once per pane per drawn frame — four times a frame in the room it exists
   * for — and a `slice().map()` there would be four arrays and four closures a
   * frame for a list that changes when somebody changes character. The view
   * built from it copies every string it uses, so nothing downstream holds this
   * array past the call.
   *
   * A seat outside the room answers `Player N` rather than throwing, on
   * `buildRaceResults`' own terms: the callers are a HUD frame and a card, and
   * neither should fail because a seat count moved underneath it.
   */
  private matchRosterNames(seats: number): readonly string[] {
    this.matchRoster.length = seats;
    for (let seat = 0; seat < seats; seat += 1) {
      const rider = this.seats[seat];
      this.matchRoster[seat] = rider === undefined
        ? `Player ${seat + 1}`
        : characterSpec(rider.character).name;
    }
    return this.matchRoster;
  }

  /**
   * The character a guest seat is set to wear, and the one writer for it.
   *
   * The `seat - 1` offset lives here and in `setGuestCharacter`, so nothing
   * else has to remember that the array holds guests rather than seats. A seat
   * outside the couch answers with the first guest's rider rather than
   * throwing: the callers are a panel redraw and a spawn, and neither should
   * fail because a seat count moved underneath it.
   */
  private guestCharacterFor(seat: number): CharacterId {
    return this.guestCharacters[Math.max(0, seat - 1)] ?? this.guestCharacters[0];
  }

  private setGuestCharacter(seat: number, id: CharacterId): void {
    const index = seat - 1;
    if (index < 0 || index >= this.guestCharacters.length) return;
    this.guestCharacters[index] = id;
  }

  /**
   * Where seat `index` starts in the world that is loaded.
   *
   * Seat 0 is the plan's own spawn, byte for byte. Everyone else gets a slot
   * derived from it and checked against the terrain sampler
   * (`simulation/spawnSlots.ts`) — the validated contract §25.9 asked for, so
   * that a producer nobody had in mind cannot put the second rider inside a
   * wall.
   *
   * **A bout of three or four answers from its pack instead** — M37 §37.4.
   * The group start is drawn once for the whole bout (`drawGroupPack`) and
   * every seat's slot is read out of it here, so the three call sites that
   * stand a rider up — the first spawn, a world swap's rebuild and the quick
   * reset — all agree about where that rider belongs. Running the independent
   * producer N times is what §37.4 forbids: two accepted individual slots can
   * be the same slot, and a validator that never looks at the pair cannot see
   * it.
   *
   * The guards live in `packForRoom` so that the QA snapshot and this method
   * cannot disagree about whether a pack is the one the room is standing on
   * (the repair pass's first nit: the snapshot used to report a stale pack's
   * seed and clearance while every rider came from `spawnSlot`).
   *
   * **The fall-through is not a bout's fallback any more.** Since the repair
   * pass, a world whose group search refuses is refused *at the entrance*
   * (`enterKnockabout`, `matchPackFits`), so no three- or four-seat bout is
   * ever armed without a pack: running the independent producer N times is
   * exactly what §37.4 forbids — `spawnSlots.test.ts`'s
   * `the independent producer can hand two seats the same slot` measures both
   * ways it goes wrong — and the entrance is what stops it happening rather
   * than a sentence here. What is left below serves one, two and every ride
   * that is not a match; the only way a wider room can still reach it is the
   * QA bridge changing the room's width under a running bout, which no player
   * control can do (`growCouch` needs `couchJoin`, and `despawnRider` is
   * `closeCouch`'s and `trimUnclaimedSeats`').
   */
  private spawnForSeat(index: number): LevelPlan['spawn'] {
    const placement = this.packForRoom();
    if (placement !== null && index >= 0 && index < placement.spawns.length) {
      return placement.spawns[index];
    }
    return spawnSlot(this.levelPlan.spawn, index, this.terrain, this.slotSpacing,
      index > 0 ? spawn => this.populationAllowsSpawn(`human-${index}`, spawn) : undefined);
  }

  /**
   * The city launch pads for a freshly installed world (M42, §42.3a): the
   * derived sites and the trigger field the human seats are built with. The
   * finder is memoised per plan object, and the renderer asked it first with
   * these same objects, so this is the free second answer. It never touches
   * the plan.
   */
  private installLaunchPads(plan: LevelPlan, population: PopulationPlan): void {
    // M47: the very roster the renderer priced its pads with, so the finder's
    // memo answers both (one run per world). Pads read only the shared paths,
    // so every tier's roster finds the same sites.
    this.launchPadSites = cityLaunchPads(plan, pricedPopulationRoster(population));
    this.launchPads = new LaunchPadField(this.launchPadSites);
  }

  /** The pads' presentation and arming for the state on screen now (`app/launchPadMode.ts`). */
  private launchPadLive(): { visible: boolean; armed: boolean } {
    const app = this.appState;
    return launchPadsLive(launchPadEffectiveState(app.current, app.settingsReturn, app.rideReturn), this.chaseProbe,
      app.current);
  }

  /**
   * Apply the mode table to every human seat and the renderer — from
   * `enterState`, or at the next step boundary when a population physical
   * epoch was open (§42.3a): nothing changes a seat's arming mid-step.
   */
  private applyLaunchPadMode(): void {
    if (this.populationPhysicalEpochOpen) {
      this.launchPadModePending = true;
      return;
    }
    this.launchPadModePending = false;
    const live = this.launchPadLive();
    for (const seat of this.seats) {
      seat.controller.setLaunchPadsArmed(live.armed);
      // R16: a drawn pad is a dome the seat rides; a hidden one is nothing.
      seat.controller.setLaunchPadsShown(live.visible);
    }
    this.renderer.setLaunchPadsVisible(live.visible);
  }

  /**
   * Seat `index`'s controller in the current world, at its own slot — the one
   * constructor `installLevel` and `spawnRider` share (MI-1, 2026-10-03).
   *
   * The port admits every `'construct'` (`populationPort`), so the dynamic
   * world cannot refuse this; the catch is the safety net that still keeps a
   * world swap or a join from being left half-installed if it ever does — the
   * controller is then built without the port and handed it afterwards, and
   * the checked placement that follows stands it where it belongs.
   */
  private buildSeatController(index: number): EucController {
    const id = `human-${index}`;
    const options = {
      spawn: this.spawnForSeat(index),
      // **The world's own fields, shared rather than rebuilt.** Both are
      // immutable spatial indexes — every field on `HazardField` and
      // `SoftBodyField` is `readonly` — so this is an allocation saved, and
      // more importantly it is the statement that there is one world: a
      // second rider given their own copy would still hit the same potholes,
      // but nothing in the types would say they had to.
      hazards: this.hazards,
      softBodies: this.softBodies,
      launchPads: this.launchPads,
    };
    const dynamicWorld = this.populationPort(id, 'human');
    let controller: EucController;
    try {
      controller = new EucController(this.terrain, { ...options, dynamicWorld });
    } catch (error) {
      if (dynamicWorld === undefined) throw error;
      controller = new EucController(this.terrain, options);
      controller.setDynamicWorld(dynamicWorld);
    }
    this.populationPlacementControllers.set(id, controller);
    // A fresh seat (a couch join, a world swap) takes the room's current pad
    // arming and Pad lift; `enterState` re-applies both on the next change.
    const pads = this.launchPadLive();
    controller.setLaunchPadsArmed(pads.armed);
    controller.setLaunchPadsShown(pads.visible);
    controller.setLaunchPadVerticalSpeed(this.tuning.get('LAUNCH_PAD.verticalSpeed'));
    return controller;
  }

  /**
   * The group pack this room is actually standing on, or null — M37 §37.4.
   *
   * Three guards, and each rules out a stale pack rather than a wrong one:
   * an idle referee is not a bout, and a pack of a different width belongs to
   * a room somebody has left or joined. One accessor rather than two copies,
   * because the two readers are `spawnForSeat` and the QA snapshot and a
   * surface that reported a pack the step was not using would be a report of
   * something that is not happening.
   */
  private packForRoom(): MatchPlacement | null {
    const placement = this.matchPlacement;
    if (placement === null) return null;
    if (this.match.phase === 'idle') return null;
    if (placement.spawns.length !== this.seats.length) return null;
    return placement;
  }

  /**
   * How far apart the seats are stood when anything puts them down — the
   * owner's 2026-08-28 couch ride.
   *
   * **Asked of the referee, because the referee is what makes it a fight.** A
   * duel's spacing exists to keep the host's opening swing off a guest who has
   * not moved yet (`DUEL_LATERAL_METRES` carries the arithmetic and the owner's
   * report); everywhere else two riders want to be *together*, which is what
   * `SLOT_LATERAL_METRES` has meant since M25 Phase 2.
   *
   * A getter rather than an argument threaded through five call sites, and a
   * referee's phase rather than `couchRide` or the app state, for the reason
   * `buildHudModel` gives one field over: `couchRide` is the join panel's
   * *intent* — what the next Start will begin — and the app state is
   * `knockabout` for the single-player run too. The armed match is the only
   * fact that is exactly "these two are about to hit each other", and it is
   * armed before `enterKnockabout` stands anybody anywhere.
   *
   * **Two seats** — M37 §37.4. Three and four are placed as a pack and never
   * reach this getter for their opening placement; a world that cannot hold
   * such a pack is refused the bout outright since the repair pass, rather
   * than being stood on this line N times over (which is what §37.4 forbids,
   * and what `spawnSlots.test.ts` measures going wrong).
   *
   * `match.phase`, not `match.state.phase`: the card — scores, places,
   * leaders — would be built and thrown away to compare one string (Phase 1's
   * carried note). Same value, same object, no allocation.
   */
  private get slotSpacing(): number {
    return this.match.phase === 'idle' ? SLOT_LATERAL_METRES : DUEL_LATERAL_METRES;
  }

  /**
   * Put a seat's camera on a named view — 1.3.0 (§50). **Bridge only**, for
   * the diagnostic captures that used to reach Inspect with one press: since
   * Inspect moved to the end of an eleven-view cycle, a capture asking for it
   * by name is honest where ten scripted presses would be a test of the cycle.
   * The same door as a press (`selectCameraMode`), so the view is snapped and
   * blended on the next step exactly as a player's would be; `snap` also
   * finishes that step's blend at once, for a capture that wants the view and
   * not the swing toward it. Never writes the saved default.
   */
  setCameraMode(mode: CameraMode, index = 0, snap = true): void {
    this.pausedView.invalidate('bridge');
    if (!isCameraViewId(mode)) throw new Error(`no such camera view: ${String(mode)}`);
    const seat = this.requireSeat(index);
    // Silent: a scripted set is not a player's press, and the view's name
    // must not sit over a capture (the README shot).
    this.selectCameraMode(seat, mode, false);
    if (snap) {
      this.snapSeatView(seat, this.followedPose(seat, false));
      seat.drawnValid = false;
    }
  }

  /**
   * Pretend something solid sits `distance` metres along the spring arm, or
   * `null` to hand obstruction back to the level.
   *
   * The M2 plane is a single ground slab with nothing above it to hide behind,
   * so the obstruction pull-in has no way to fire in the shipped world until
   * M4 brings geometry. Rather than add level content nobody asked for, this
   * scripts the probe the same way `setActions` scripts the input — one
   * override, cleared explicitly, driving the real code path rather than a
   * parallel one. The general probe is covered headlessly with a test double
   * in `src/render/chaseCamera.test.ts`.
   */
  setOcclusion(distance: number | null): void {
    this.pausedView.invalidate('bridge');
    this.scriptedOcclusion = distance;
    // **Every seat**, because this scripts the *world* rather than a rider:
    // "something solid is three metres up the arm" is a statement about the
    // level, and a second camera left reading the real geometry would make the
    // override look like it had failed on one half of the screen.
    this.wireSeatCameras();
  }

  /**
   * Point every seat's camera at whatever it is currently allowed to hide
   * behind — M25 Phase 3.
   *
   * One place, called from the constructor, from `spawnSecondRider`, and from
   * `setOcclusion`, so that "which probe is live" has a single answer no
   * matter how many cameras are asking. The scripted override wins for all of
   * them or none of them.
   */
  private wireSeatCameras(): void {
    const scripted = this.scriptedOcclusion;
    const probe: OcclusionProbe = scripted === null
      ? (origin, direction, maxDistance) => this.terrain.raycast(origin, direction, maxDistance)
      : (_origin, _direction, maxDistance) => (scripted <= maxDistance ? scripted : null);
    for (const seat of this.seats) {
      seat.chase.setOcclusionProbe(probe);
      seat.cinematic.setOcclusionProbe(probe);
    }
  }

  /**
   * Put the rider somewhere and point them, exactly as quick reset does but at
   * a stated place rather than at the spawn.
   *
   * Durable tooling, not a test-only hook. It is the same operation M6's crash
   * recovery ("restore the rider at the last validated safe position") and
   * M10's checkpoint respawn both need, and it exists now because M4's terrain
   * specs have to ask questions about specific places — is the camera occluded
   * *behind the gateway*, does the wheel mount *this* kerb — and riding to each
   * of them would make every one of those specs a test of the route as much as
   * of the thing it names.
   *
   * Collapses the interpolation history and snaps the camera, for the same
   * reason `resetRider` does: otherwise the next frame draws a rig smeared
   * across the map and several seconds of the rider being chased from wherever
   * they used to be.
   *
   * **The rider it moves, and only that rider** — M25 Phase 2. This is seat
   * 0's teleport (a seat-addressed sibling is Phase 4's business if a spec
   * ever wants one), and the pose collapse is now that seat's alone: a second
   * rider whose history was collapsed because somebody else was teleported
   * would jump a frame for no reason a player could see.
   */
  placeRider(
    position: { x: number; y: number; z: number },
    headingY: number,
    index = 0,
    /** Arrive riding at this speed, m/s (M42: a spec rides a pad from 15 m out); 0 for every existing caller. */
    initialSpeed = 0,
  ): void {
    this.pausedView.invalidate('bridge');
    // **Addressed since M25 Phase 5's QA repair**, on `setActionsFor`'s and
    // `snapshotFor`'s pattern and for their reason: a spec that has to stand
    // the *guest* somewhere — in front of the one wall in the world that is
    // known to be solid, say — could otherwise only move the player, and the
    // per-seat rules that need a specific place would be untestable.
    const seat = this.requireSeat(index);
    // **A teleport disqualifies the attempt** — M38 §38.5, and the latch falls
    // before the rider moves so a spec cannot stand somebody at the lip of a
    // jump and file the score. The run itself survives: the flight is
    // discarded (the pool's `reset`), the clock keeps running, and the card
    // says why no best was saved rather than hiding the run.
    this.trickRunEligible = false;
    if (!seat.controller.reset({ position, headingY }, initialSpeed))
      throw new Error('Rider placement is occupied by the living world');
    // A teleport ends the flight, so it ends the pose — M36 §36.5.
    this.clearOneFootPose(seat);
    this.syncSeatPose(seat);
    this.syncCamera(seat);
    // The world's own half, for the seat the world is following — `resetRider`'s
    // division exactly.
    if (this.ownsTheFrame(seat)) this.renderer.clearParticles();
    // **`seat.wasCrashed` is deliberately left alone**, unlike `resetRiderTo`
    // which clears it. That is what makes a teleport heal itself: the
    // controller comes back upright while this seat still remembers being
    // down, so the next step's own falling edge fires `recovered` and the
    // audio layer's crash flag clears through the one detector that owns it.
    // A second clear here would be a defensive line with nothing to defend —
    // and, worse, it would mask the two real ones (`resetRiderTo`,
    // `despawnSecondRider`) from every spec that stands a rider somewhere.
    // The automation wire's own teleport, and the one a spec uses to set a shot
    // up beside a target. Without it the first swing afterwards sweeps from
    // wherever the rider was parked before.
    seat.paddle.cancel();
  }

  /**
   * Ask the level what the ground is at a point, through the same sampler the
   * controller uses.
   *
   * On the bridge rather than reachable only from the controller because a
   * browser spec's most useful terrain question is about ground the rider is
   * not standing on — is the kerb where the plan says, is the far side of the
   * gate solid, does the surround start where the heightfield ends. Allocates,
   * which is fine: nothing in the frame loop calls it.
   */
  sampleGround(x: number, z: number): {
    height: number;
    normal: { x: number; y: number; z: number };
    surface: string;
    /** The ridden grip where it differs from the drawn surface (Switchback's
     * trail cues, 2026-10-04); absent elsewhere. Kept in the sample's own key
     * order so a spec can compare this with a sampler's output verbatim. */
    traction?: string | undefined;
    offCourse: boolean;
  } {
    const sample = createGroundSample();
    this.terrain.sampleGround(x, z, sample);
    return {
      height: sample.height,
      normal: { ...sample.normal },
      surface: sample.surface,
      traction: sample.traction,
      offCourse: sample.offCourse,
    };
  }

  /**
   * The tally the session counting for this seat has reached — M36 §36.6.
   *
   * **Asked of whichever referee owns the seat, never kept here.** A tally
   * held by the composition root would be a second copy of counts the
   * referees already keep under lifecycle rules this file does not have — when
   * a quick reset keeps them, when a new session clears them — and two copies
   * of a count is how the two start to disagree. A race owns one per rider; a
   * lap session owns seat 0's; everything else owns none, which is the null.
   */
  private sessionTricksFor(index: number): TrickTally | null {
    // **The Trick Run first, because while it runs it owns the ride** — M38
    // §38.4. Its entrance abandons the other two referees precisely so this
    // chain can never have two answers; asking it first is the statement that
    // it is the owner rather than a fourth opinion.
    if (this.trickRun.phase !== 'idle') return this.trickRun.book(index)?.tally ?? null;
    const race = this.race.state;
    if (race.phase !== 'idle') return race.riders[index]?.tricks ?? null;
    const trackDay = this.trackDay.state;
    if (index === 0 && trackDay.phase !== 'idle') return trackDay.tricks;
    return null;
  }

  /** The whole picture, from seat 0's chair. See `snapshotFor`. */
  snapshot(): GameSnapshot {
    return this.snapshotFor(0);
  }

  /**
   * The whole picture, from one seat's chair — M25 Phase 1 (§25.5).
   *
   * **The same `GameSnapshot`, not a narrower per-seat one.** Four of its
   * fields are a rider's — `actions`, `consumed`, `euc`, and the three
   * swing fields inside `paddle` — and every other field is the *world's*,
   * which answers the same whichever seat asks. Splitting the type instead
   * would mean a spec that wanted a seat's speed and the world's clock had to
   * make two calls and correlate them, and this is a bridge rather than a
   * frame path: it already allocates a large object and nothing in the loop
   * calls it.
   *
   * `snapshot()` is `snapshotFor(0)` so every existing spec runs untouched,
   * which is this phase's gate. Phase 2's divergence proof — two seats ridden
   * apart, asserted apart — is `snapshotFor(0)` against `snapshotFor(1)`.
   *
   * **`camera` and `hud` became this seat's at Phase 3**, and both had to:
   * each read `this.` and so answered for seat 0 whichever seat was asked,
   * which is the same defect `rider.installed` had at Phase 2 and has the
   * same consequence — a spec asserting that seat 1's view followed seat 1
   * would have compared seat 0 with seat 0 and passed. What is still read off
   * `this.` below is the world's: the referees, the route, the render
   * counters, and the player's own saved options.
   */
  snapshotFor(index: number): GameSnapshot {
    const seat = this.requireSeat(index);
    const info = this.renderer.renderer.info;
    return {
      tick: this.tick,
      simTimeSeconds: this.simTimeSeconds,
      loop: this.loop.stats(),
      actions: seat.source.sample(this.simTimeSeconds),
      consumed: { ...seat.consumed },
      euc: seat.controller.snapshot(),
      tricks: {
        pose: {
          oneFoot: seat.oneFoot.oneFoot,
          side: seat.oneFoot.side,
          state: seat.oneFoot.state,
          qualifiedThisFlight: oneFootQualifiedThisFlight(
            seat.oneFoot,
            seat.controller.flightIndex,
          ),
          holdSeconds: seat.oneFoot.holdSeconds,
          ground: seat.groundFoot.share,
          shares: { ...seat.airPoser.shares },
          flown: seat.airPoser.flown(seat.controller.flightIndex),
        },
        glass: {
          name: seat.trickName,
          list: index === this.router.keyboardSeat ? this.trickListView : null,
          ticks: this.trickList.ticks,
        },
        facts: { ...(this.trickPool[index] ?? createTrickFacts()) },
        session: this.sessionTricksFor(index),
      },
      // **This seat's camera, not the frame's** — M25 Phase 3. Every field
      // below was `this.currentCamera` while one camera existed, which would
      // have made `snapshotFor(1).camera` quietly report the *player's* view:
      // the same defect `rider.installed` had at Phase 2, and the same
      // consequence — a spec asserting that seat 1's camera followed seat 1
      // would have compared seat 0 with seat 0 and passed.
      camera: {
        mode: seat.cameraMode,
        orbitAngle: seat.orbitAngle,
        yaw: seat.currentCamera.yaw,
        distance: seat.currentCamera.distance,
        armDistance: seat.currentCamera.armDistance,
        fov: seat.currentCamera.fov,
        bank: seat.currentCamera.bank,
        lookAhead: seat.currentCamera.lookAhead,
        heightLag: seat.currentCamera.heightLag,
        dip: seat.currentCamera.dip,
        crashFrame: seat.currentCamera.crashFrame,
        scriptedOcclusion: this.scriptedOcclusion !== null,
        label: CAMERA_VIEW_LABELS[seat.cameraMode],
        shown: seat.shownMode,
        defaultMode: this.defaultCameraView(),
        view: {
          position: { x: seat.drawnView.positionX, y: seat.drawnView.positionY, z: seat.drawnView.positionZ },
          target: { x: seat.drawnView.targetX, y: seat.drawnView.targetY, z: seat.drawnView.targetZ },
          fov: seat.drawnView.fov,
          roll: seat.drawnView.roll,
        },
        cinematic: {
          ...seat.currentCinematic,
          side: seat.cinematic.side,
          directorPhase: seat.cinematic.directorPhase,
        },
        blend: seat.cameraBlend.progress,
      },
      particles: this.renderer.particleCounts(),
      viewport: this.renderer.viewport(),
      render: { drawCalls: info.render.calls, triangles: info.render.triangles },
      resources: this.resources(),
      tuning: {
        overrides: this.tuning.overrides(),
        overrideCount: this.tuning.overrideCount(),
        exposure: this.renderer.renderer.toneMappingExposure,
        fieldOfView: this.renderer.camera.fov,
      },
      debug: { overlayVisible: this.overlay.visible, panelVisible: this.panel.visible },
      levelPlanId: this.levelPlan.id,
      level: {
        segments: this.levelPlan.segments.length,
        colliders: this.levelPlan.segments.reduce(
          (total, segment) => total + segment.colliders.length,
          0,
        ),
        solids: this.levelPlan.solids?.length ?? 0,
        targets: this.levelPlan.targets?.length ?? 0,
        cellsDrawn: this.terrainView.cellsDrawn,
        triangles: this.terrainView.triangles,
        surfaces: [...paintedSurfaceList(this.levelPlan)],
      },
      layoutChanges: this.layoutChanges,
      paused: this.appState.current === 'paused',
      contextLost: this.contextLost,
      audio: this.audio.snapshot(),
      app: {
        state: this.appState.current,
        menu: this.menus.current,
        acceptsRideInput: this.appState.acceptsRideInput,
        simulates: this.appState.simulates,
      },
      // This seat's HUD, on the same terms as its camera above.
      hud: {
        ...seat.hudView,
        prompt: seat.hudPrompt,
        visible: seat.hud?.visible ?? false,
      },
      options: { ...this.options.current, persistent: this.options.persistent },
      quality: this.qualitySnapshot(),
      gamepadConnected: this.gamepad.connected,
      input: {
        claiming: this.router.claiming,
        devices: this.router.claimList(),
        awaiting: this.router.awaitingSeat,
        pads: this.gamepad.padCount,
      },
      couch: {
        // What this session is for — M26 Phase 5. Reported beside the flag it
        // sits next to on the panel, and for the same reason `contact` reports
        // both `enabled` and `live`: a choice that is only observable through
        // the ride it produces is a choice no spec can watch being made.
        ride: this.couchRide,
        available: this.couchAvailable,
        ready: this.couchReady,
        // **Seat 1's, and the whole list beside it** — M27 Phase 1. `guest` is
        // what every M25 and M26 spec reads and it still means exactly what it
        // meant: who the second card is showing. `guests` is the plural
        // surface, one entry per guest card in seat order, because a spec that
        // cannot see seat 3's rider cannot fail when seat 3 wears seat 2's.
        guest: this.guestCharacterFor(1),
        guests: [...this.guestCharacters],
        host: this.hostCharacter,
      },
      // Rider contact — M26 Phase 1. **Both halves, because they answer
      // different questions**: `enabled` is what the room asked for and what
      // Phase 2's toggle writes, `live` is whether the step is actually
      // resolving a pair. Reporting only the flag would make a spec unable to
      // see that single player never runs contact; reporting only the verdict
      // would make the flag itself unobservable.
      contact: {
        enabled: this.contactEnabled,
        live: this.contactLive,
      },
      touch: {
        visible: this.touchControls.visible,
        wanted: this.touchWanted,
        throttle: this.touch.throttle,
        steer: this.touch.steer,
        promptDevice: this.promptDeviceFor(index),
      },
      challenge: {
        ...this.challenge.state,
        available: this.challenge.available,
        resultsIn: this.resultsIn,
        recordedSamples: this.ghostRecorder.sampleCount,
      },
      // The race — M27 Phase 3. Reported whole rather than as a summary,
      // because a spec asserting the *rules* needs the standings and the
      // phase, and a second summary would be a place for the two to disagree.
      race: this.race.state,
      trackDay: {
        ...this.trackDay.state,
        available: this.trackDay.available,
        lapMetres: this.trackDay.lapMetres,
        recordedSamples: this.ghostRecorder.sampleCount,
        ghostVisible: this.renderer.secondRiderShown === 'ghost',
        sessionBest: this.lastTrackDay?.bestLapSeconds ?? null,
      },
      trickRun: (() => {
        const state = this.trickRun.state;
        const finished = this.lastTrickRun;
        return {
          phase: state.phase,
          remainingSteps: state.remainingSteps,
          elapsedSteps: state.elapsedSteps,
          durationSteps: state.durationSteps,
          completed: finished?.completed ?? false,
          wasRecord: this.lastTrickRunWasRecord,
          previousBest: this.lastTrickRunPreviousBest?.score ?? null,
          eligible: this.trickRunEligible,
          // The live books while a run is on screen, the frozen ones once it
          // has ended — which is the same object either way, because the
          // referee freezes its books into the result.
          seats: (finished !== null && state.phase !== 'running'
            ? finished.books
            : state.books).map((book) => ({
            seat: book.seat,
            score: book.score,
            crashes: book.crashes,
            pendingPoints: book.pendingPoints,
            tally: book.tally,
            flights: book.flights,
            offZoneFlights: book.breakdown.offZoneFlights,
            openZone: book.openZone,
            lastAward: book.lastAward === null ? null : {
              kinds: [...book.lastAward.kinds],
              landing: book.lastAward.landing,
              points: book.lastAward.points,
              repeated: book.lastAward.repeated,
              zone: book.lastAward.zone,
            },
          })),
        };
      })(),
      paddle: {
        // `equipped` is this seat's answer since M39 Part P (R-11): the mode's,
        // the same for every seat, except in a couch chase, where only the
        // cop's seat carries one. The three below are this seat's own arm.
        equipped: this.paddleEquippedFor(index),
        phase: seat.paddle.phase,
        head: seat.paddle.headPosition,
        reseeded: seat.paddle.reseeded,
      },
      targets: {
        total: this.targets.count,
        struck: this.targets.struckCount,
        best: this.probing ? null : this.knockaboutRecords.best(this.recordWorldId)?.struck ?? null,
      },
      // The couch match's referee, whole — M26 Phase 4. Its own state type
      // spread, exactly as the timed run's and the lap's are, so a spec asserts
      // the *rules* rather than the pixels — and M37's group start beside it,
      // which is `Game`'s rather than the referee's.
      match: (() => {
        // **`packForRoom`, not `matchPlacement`** — the repair pass's first
        // nit. `spawnForSeat` refuses a pack of the wrong width, so reading the
        // raw field here reported a seed, a candidate and a clearance belonging
        // to a pack no rider was standing on.
        const placement = this.packForRoom();
        return {
          ...this.match.state,
          placementSeed: placement?.seed ?? '',
          placementCandidate: placement?.candidate ?? -1,
          placementClearance: placement?.minPairClearance ?? 0,
          // **A tripwire rather than a state the game can reach.** Since the
          // repair pass a world whose group search refuses never arms a bout
          // at all (`enterKnockabout` sends the room to the routes panel), so
          // three or four riders in a bout with no usable pack means the room
          // changed width under a running match — which only the QA bridge can
          // do. One and two never ask for a pack.
          placementFallback: placement === null
            && this.match.phase !== 'idle'
            && GROUP_SPAWN_COUNTS.includes(this.seatCount),
          countdownHeldSteps: this.countdownHeldSteps,
        };
      })(),
      chase: (() => {
        const room = this.chaseRoom;
        const { phase, outcome } = this.chaseOutcome();
        const armed = room.phase !== 'idle';
        const strayedFor = armed ? room.strayClockOf(0) : 0;
        // The force this mode files and reads (q208): the rule's three. A
        // probe reads no record at all.
        const best = this.probing ? null : this.chaseRecords.best(this.recordWorldId, SOLO_CHASE_FORCE);
        // The referee's view of the pack, once per snapshot (its `state`
        // allocates, which a bridge read may).
        const roomPursuers = armed ? room.state.pursuers : null;
        let offRoute = Infinity;
        if (this.spine !== null) {
          // Seat 0's, not `seat`'s: the chase is seat 0's in stage 1 (§25.3),
          // and reporting seat 1's distance off the route under a phase and a
          // gap that are seat 0's would be three numbers about two riders.
          const chased = this.seats[0].currentPose;
          this.spine.locate(chased.x, chased.z, -1, this.spineAt);
          offRoute = this.streetLoops?.offRoute(chased.x, chased.z, this.spineAt.offRoute)
            ?? this.spineAt.offRoute;
        }
        return {
          available: this.chaseAvailable,
          phase,
          outcome,
          // Before a round the full bell, as M18's referee reported it.
          remaining: armed ? room.remaining : this.tuning.get('CHASE.escapeSeconds'),
          survived: room.elapsed,
          straying: strayedFor > 0,
          copGap: this.copGap,
          offRoute,
          quiet: armed ? room.quietOf(0) : 0,
          // The tail's respite: M18's field named his, and he is still pursuer 0.
          respite: armed ? room.respiteOf(0) : 0,
          secondRider: this.renderer.secondRiderShown,
          best: best?.seconds ?? null,
          bestEscaped: best?.escaped ?? false,
          pursuers: this.pursuers.map((pursuer): ChasePursuerSnapshot => {
            const referee = roomPursuers?.[pursuer.index] ?? null;
            return {
              role: pursuer.role,
              phase: this.pursuerPhaseWord(pursuer, referee?.phase ?? null),
              parked: pursuer.parked,
              crashed: pursuer.controller.crashed,
              gap: pursuer.gap,
              x: pursuer.current.x,
              z: pursuer.current.z,
              quarry: referee?.quarry ?? -1,
              busts: referee?.busts ?? 0,
              capReason: pursuer.brain.capReason,
            };
          }),
          posts: this.patrolPosts?.source ?? 'none',
          force: this.pursuers.length,
          copsProbe: this.copsProbe ?? null,
          bustedBy: room.phase === 'ended' ? room.creditOf(0) : -1,
          demands: { ...this.chaseDemandCounts },
          room: this.chaseRoomSnapshot(),
        };
      })(),
      record: (() => {
        const best = this.recordForCurrentWorld();
        return {
          totalSeconds: best?.totalSeconds ?? null,
          splits: best?.splits ?? [],
          hasGhost: best?.ghost != null,
          persistent: this.records.persistent,
        };
      })(),
      rider: {
        // The player's saved pick, which is the *options* answer and the same
        // whichever seat asks. Seat 1's pick is session state and never
        // reaches the record (§25.5 Phase 5).
        chosen: this.options.current.character,
        // This seat's own rider, and its own voice — M25 Phase 2. It was
        // `this.installedCharacter` while one seat existed, which would have
        // made `snapshotFor(1).rider` quietly report the player and left
        // q68's distinct-characters rule not merely unenforced but
        // unobservable. For seat 0 the two are the same value by
        // construction, so nothing a spec already asserts moves.
        installed: seat.character,
        crashVoice: crashVoiceFor(seat.character),
      },

      world: {
        levelId: this.levelId,
        seed: this.seed,
        generated: this.levelId === 'generated',
        link: this.worldLink(),
        shareLink: this.shareLink(),
      },
      route: {
        status: this.routeStatus.kind,
        seed: 'seed' in this.routeStatus ? this.routeStatus.seed : '',
        // Until the cover lifts: the new world is not the player's yet.
        pending: this.pendingRoute !== null || this.worldCoverUp,
      },
    };
  }

  // ---------------------------------------------------------------------------
  // Menus and options, on the QA bridge (M9)
  // ---------------------------------------------------------------------------

  /**
   * Drive the application state machine directly.
   *
   * The same operation a menu button performs, and it goes through the same
   * `AppState`, so a spec that reaches a ride this way has reached the state a
   * player reaches — not a parallel one. Returns whether the move was legal,
   * which is itself worth asserting.
   */
  setAppState(state: AppStateId): boolean {
    this.pausedView.invalidate('bridge');
    // Diagnostic transitions remain synchronous; native controls use goTo's
    // painted loading gate. The session policy is enforced at open/spawn too.
    return this.appState.goTo(state);
  }

  /** Change options exactly as the settings screen does. */
  setOptions(patch: Partial<GameOptions>): void {
    this.pausedView.invalidate('bridge');
    this.options.set(patch);
  }

  /**
   * Start a timed run exactly as the title screen's Time trial button does
   * (M10).
   *
   * On the bridge for the same reason `setAppState` is: a spec that reaches a
   * run this way has reached the state a player reaches, through the same
   * reset, the same reference load, and the same state transition — not a
   * parallel one that only the tests can see.
   */
  /**
   * Start Knockabout, for the automation wire — M14.
   *
   * `startTimeTrial`'s twin, and it exists for the same reason: a browser spec
   * cannot press a title-screen button that may be one gamepad walk away from
   * where the last spec left the focus. On a world with nothing to hit this
   * opens the fresh-route panel instead, which is the shipped behaviour rather
   * than a test-only branch.
   */
  startKnockabout(): void {
    this.pausedView.invalidate('bridge');
    this.enterKnockabout();
  }

  startTimeTrial(): void {
    this.pausedView.invalidate('bridge');
    this.startChallenge();
  }

  /**
   * Start a track day, for the automation wire — M23.
   *
   * `startTimeTrial`'s twin, and unlike every other entrance on this bridge it
   * changes the world: the mode brings BelVar with it, which is the shipped
   * behaviour and is the whole reason the button is always live.
   */
  startTrackDay(): void {
    this.pausedView.invalidate('bridge');
    this.bridgeWorldSwap(() => this.enterTrackDay());
  }

  /**
   * Pit in, for the automation wire — M23.
   *
   * A session ends from the pause card, so this is the two presses a player
   * makes rather than a test-only door into `endTrackDaySession`: pause, then
   * End session. A spec that reached past the pause would be asserting a path
   * no player can take, and would keep passing on the day the button stopped
   * being reachable.
   */
  endTrackDay(): void {
    this.pausedView.invalidate('bridge');
    if (this.appState.current === 'trackDay') this.goTo('paused');
    this.endTrackDaySession();
  }

  /**
   * Start a Trick Run, for the automation wire — M38 §38.6.
   *
   * **The same guards as the buttons and no others.** `enterTrickRun` is the
   * one entrance, so an invalid venue, an illegal state or a world with no
   * start line refuses a bridge call exactly as it refuses a press — which is
   * what stops a spec arming a run no player could have started, and stops a
   * green suite describing a door that does not exist.
   */
  startTrickRun(): void {
    this.pausedView.invalidate('bridge');
    this.bridgeWorldSwap(() => this.enterTrickRun());
  }

  /**
   * End a Trick Run early, for the automation wire — M38 §38.6.
   *
   * `endTrackDay`'s twin, and the two presses a player makes rather than a
   * test-only door: pause, then End run. A spec that reached past the pause
   * would assert a path nobody can take.
   */
  endTrickRun(): void {
    this.pausedView.invalidate('bridge');
    if (this.appState.current === 'trickRun') this.goTo('paused');
    this.endTrickRunSession();
  }

  /**
   * Start a police chase, for the automation wire — M18.
   *
   * `startKnockabout`'s twin and it exists for the same reason: a browser spec
   * cannot press a title-screen button that may be one gamepad walk away from
   * wherever the last spec left the focus. On a world that cannot host a chase
   * this opens the fresh-route panel instead, which is the shipped behaviour
   * rather than a test-only branch.
   */
  startChase(): void {
    this.pausedView.invalidate('bridge');
    this.enterChase();
  }

  /**
   * Forget every saved personal best and ghost.
   *
   * Deliberately **not** offered anywhere in the game's own UI. It exists so a
   * browser spec can start from a known-empty store, and because a records
   * feature with no way to clear it during development is a feature nobody can
   * test twice. A player-facing "delete all my times" button with no undo is
   * one misclick away from being the worst thing this game can do to somebody,
   * and nothing in M10's brief asked for one.
   */
  clearRecords(): void {
    this.pausedView.invalidate('bridge');
    // Every store of both steerings — M14, M38 §38.5. "Clear my records" that
    // left some of them behind would be the kind of half-answer a player only
    // discovers by opening the mode that still remembers.
    for (const books of Object.values(this.bests)) {
      books.laps.clearAll();
      books.knockabout.clearAll();
      books.chase.clearAll();
      books.tricks.clearAll();
    }
    this.loadRecordReference();
    // A lap best is filed in `records` beside the timed run's, so `clearAll`
    // above already took it — what this re-points is the *live* session: a
    // referee still comparing against a record that no longer exists would go
    // on printing deltas against it, and its ghost would go on racing.
    this.loadLapReference();
  }

  /**
   * Forget every saved option, exactly as the settings screen's reset does.
   *
   * The onboarding is re-armed with it, because "reset everything to defaults"
   * clears the seen-prompt flags in the saved record and a live `Onboarding`
   * holding its own set would go on believing the player had seen them. The
   * button would look like it worked, the record would say the prompts were
   * unseen, and they would never appear again.
   */
  resetOptions(): void {
    this.pausedView.invalidate('bridge');
    // The toggle's memory is session state about a choice the reset is
    // taking away (M39 W1), so it goes first — a reset from Ultra lands on
    // High, and a later toggle off must not return to a tier from before it.
    this.ultraReturnTier = null;
    // A switch still waiting for its notice to paint is a choice the reset
    // takes away as well; it must not land on top of the defaults.
    this.cancelQualitySwitch();
    this.options.reset();
    // **Seat 0 restarts from the record; every other seat restarts empty** —
    // M25 Phase 3. Restoring a guest's prompts from the player's saved list
    // would be the options firewall leaking in the one direction it has never
    // leaked: out of the record and onto somebody it is not about.
    for (const seat of this.seats) {
      seat.onboarding.restart(this.ownsTheFrame(seat) ? this.options.current.seenPrompts : []);
    }
    this.trickList.restart(this.options.current.trickTicks);
  }

  /**
   * Whether saving works in this browser.
   *
   * Separate from `snapshot()` so a spec can ask before doing anything that
   * would depend on the answer — a private-window run asserting persistence
   * would otherwise fail for a reason that says nothing about the game.
   */
  optionsPersist(): boolean {
    return this.options.persistent;
  }

  // ---------------------------------------------------------------------------
  // The challenge (M10)
  // ---------------------------------------------------------------------------

  /**
   * Begin a timed run, from the title screen or from the results screen's
   * Retry. Both are the same operation and neither is a special case.
   *
   * The rider goes to the start checkpoint's derived run-up first, so every
   * attempt starts from an identical wheel — same place, same heading, stopped
   * — and a personal best measures riding rather than leftover momentum. The
   * plan owns that checkpoint, so a generated course inherits the same rule.
   */
  /**
   * The living world from its first step, on the same plan and ground
   * (2026-10-04). A generated time trial shares its line with traffic, and
   * where that traffic stood at GO depended on how long the title had run, so
   * the same seed's ghost-raced attempt differed from attempt to attempt.
   * Every timed start — time trial, Trick Run, Track Day, couch race — now
   * meets the same world (2026-10-05), and restarts it *before* placing riders
   * so the start is checked against the actors the attempt will meet.
   */
  private restartPopulation(): void {
    // M47: a roster the tier or the seats changed while a session ran is taken now.
    this.adoptDensityRoster();
    const candidate = this.densityCandidate;
    this.densityCandidate = null;
    this.population = candidate?.roster === this.populationPlan ? candidate.simulation
      : new PopulationSimulation(this.populationPlan, this.terrain);
    this.populationBefore.clear(); this.populationProbed.clear();
    this.populationReservations = []; this.populationContacts = [];
    this.populationPhysicalEpochOpen = false;
    this.populationSerialHistory.clear(); this.populationBoundaryTeleports = new Set();
    this.populationAnticipation.clear();
    this.populationOwnerComponents.clear();
    this.populationPlacementControllers.clear();
  }

  // ---------------------------------------------------------------------------
  // M47: the living world's density follows the effective tier (PLANS §47.3)
  // ---------------------------------------------------------------------------

  /**
   * The roster the effective ordinary tier draws for this many seats
   * (`app/populationDensityTier.ts`): Low the living-r1 base itself, Medium
   * and High their density layers (Ultra draws High), at most Medium with
   * three or four seats. A world without a density layer (every hand-built
   * venue) has one roster at every tier. Pure: it reads the session facts.
   */
  private densityRoster(seatCount = this.seats.length): PopulationPlan {
    const ordinary = resolveRenderTier({ ...this.renderTierFacts(), refused: false }).ordinary;
    return populationRoster(this.preparedPopulation, densityLayerFor(ordinary, seatCount));
  }

  /**
   * Whether a timed attempt, race, Track Day, Trick Run, Knockabout match or
   * chase is running (its referee is not idle: armed, counting down, live or
   * holding its card). A roster change restarts the living world, so it waits
   * for these. A chase room counts only while the chase (or its pause,
   * Settings or card) is on screen: a solo room quit to the title is left as
   * it ended until the next mode entrance stands it down.
   */
  private populationSessionRunning(): boolean {
    const app = this.appState;
    const shown = launchPadEffectiveState(app.current, app.settingsReturn, app.rideReturn);
    return this.challenge.state.phase !== 'idle' || this.trackDay.state.phase !== 'idle'
      || this.race.state.phase !== 'idle' || this.trickRun.phase !== 'idle' || this.match.phase !== 'idle'
      || (this.chaseRoom.phase !== 'idle' && (shown === 'chase' || shown === 'results'));
  }

  /**
   * Take the roster `densityRoster` names, if it is not the one drawn: the
   * view (whose contact-blob capacity follows it), the certificates and the
   * ambience beds. The simulation is `restartPopulation`'s, the only caller.
   * Never a world install, a rider move or a record (records are shared
   * across tiers: actors key nothing persisted).
   */
  private adoptDensityRoster(): void {
    const roster = this.densityRoster();
    if (roster === this.populationPlan) return;
    this.pausedView.invalidate('population');
    this.populationPlan = roster;
    this.renderer.setPopulation(roster);
    if (roster.actors.length > 0) this.populationPhysicalCertificates.warm();
    this.audio.replaceAmbienceWorld(this.levelPlan.id, [...environmentAudioEmitters(this.levelPlan),
      ...populationAudioEmitters(roster)]);
  }

  /**
   * A tier or seat-count change that changes the roster (`applyRenderTier`,
   * a seat arriving or leaving, the title or a free ride). Applied at once
   * unless a session is running; then it waits, and is taken at the next
   * `restartPopulation` (every timed start), world install, or return to the
   * title or a free ride. Applied live, the living world restarts in place
   * and every seated rider is briefly reserved, as a committed placement is
   * (`didPlace`), so the restarted actors yield rather than spawn into them.
   * A restarted actor that would START inside a seated body stays put inside
   * it (an initial overlap is never resolved by moving), so such a swap is
   * held, its simulation kept, and tried again every
   * `POPULATION_DENSITY.swapRetrySeconds` between steps until the seats are clear.
   */
  private reconcileDensityRoster(): void {
    const roster = this.densityRoster();
    if (roster === this.populationPlan || this.populationSessionRunning()) { this.densityCandidate = null; return; }
    if (this.densityCandidate?.roster !== roster) {
      this.densityCandidate = { roster, simulation: new PopulationSimulation(roster, this.terrain) };
    }
    const { simulation } = this.densityCandidate;
    const reservations = this.seatReservations(simulation.clockSeconds + POPULATION.placementReservationSeconds);
    if (reservations.some(item => !simulation.recoveryClearance(item.footprint, [], [], 0).clear)) {
      this.densityRetryAtSeconds = this.population.clockSeconds + POPULATION_DENSITY.swapRetrySeconds;
      return;
    }
    this.pausedView.invalidate('population');
    this.restartPopulation();
    this.populationReservations.push(...reservations);
  }

  /** Every seated body's placement components as reservations lasting until `expires` (`didPlace`'s). */
  private seatReservations(expires: number): PopulationReservation[] {
    const reservations: PopulationReservation[] = [];
    for (const body of this.populationBodies()) {
      let components: ReturnType<PopulationPhysicalCertificates['components']>;
      try {
        components = this.populationPhysicalCertificates.components(body.id, body.pose, body.pose, 0, 'placement');
      } catch {
        // An unrepresentable present occupancy reserves nothing (as `populationAnticipationOwners`).
        continue;
      }
      for (const component of components) {
        reservations.push({ id: `${body.id}/${component.componentId}`, footprint: component.at(0),
          expiresAtClockSeconds: expires });
      }
    }
    return reservations;
  }

  private startChallenge(): void {
    if (!this.challenge.available) return;

    this.takeSteering();
    this.clearLastResults();
    this.chaseRoom.abandon();
    this.abandonMatch();
    this.trackDay.abandon();
    // **And the race**, which the other three entrances learned to stand down
    // a milestone after they were written (the 2026-09-01 audit). No shipped
    // path reaches this with a race armed — every exit from one goes through
    // `title`, `freeRide`, `installLevel` or `enterTrackDay`, all of which
    // abandon it — but an entrance that stands down four of the five referees
    // is a list waiting to be one short again.
    this.race.abandon();
    this.restartPopulation();
    this.resetChallengeRider();
    this.loadRecordReference();
    this.challenge.arm();
    // `goTo('challenge')` makes the gate group visible immediately. Point it
    // at the armed start before that happens, or a retry can show the previous
    // attempt's finish for one frame.
    this.renderer.setCheckpointProgress(this.challenge.state.nextIndex);
    this.ghostRecorder.reset();
    this.resultsIn = 0;
    this.pendingSplit = null;
    this.lastResult = null;
    this.lastResultWasRecord = false;
    this.lastResultGhostDropped = false;
    this.goTo('challenge');
  }

  /**
   * Ride with the steering the player chose (`options.steering`).
   *
   * Taken at once in free ride and at the title, and otherwise by the next
   * entrance into any mode: **a scored run is ridden with one steering from
   * start to end**, because its best is filed under that steering
   * (`app/bests.ts`). Human seats only, the cop's seat among them when a person
   * holds it. CPU cops never leave the game's own turning table.
   */
  private takeSteering(): void {
    const chosen = this.options.current.steering;
    if (chosen === this.steering) return;
    this.steering = chosen;
    for (const seat of this.seats) seat.natural.on = chosen === 'natural';
    // `dress` runs inside, after the tuning replay it has to follow.
    this.applyTuning();
    for (const seat of this.seats) seat.natural.reset(seat.controller);
  }

  /** Is a ride that is scored or raced on screen, behind a pause or Settings included? */
  private scoredRideShown(): boolean {
    const app = this.appState;
    const shown = launchPadEffectiveState(app.current, app.settingsReturn, app.rideReturn);
    return shown === 'results' || (isRideState(shown) && shown !== 'freeRide');
  }

  /** The best the other steering holds, as a card's small line; null when there is none to show. */
  private otherSteeringBest(best: (books: Bests) => string | null): string | null {
    if (this.probing) return null;
    const other = this.bests[this.steering === 'natural' ? 'classic' : 'natural'];
    return otherSteeringNote(this.steering, best(other));
  }

  /**
   * Forget every mode's last result.
   *
   * **`buildResultsView` is a tagged union with no tag** — it picks whichever
   * of four nullable records is non-null, in a fixed precedence — so the whole
   * scheme rests on every entrance clearing the other three. That was three
   * hand-written blocks of five assignments each, kept in step by hand, and it
   * had already failed once: a completed chase survived a trip through the
   * title screen and turned Time trial's results card and its New route button
   * back into Police chase. A fourth mode would have made it four blocks of
   * seven, which is twenty-eight assignments and four chances to miss one.
   *
   * So there is one of them and every entrance calls it. Adding a fifth mode
   * means adding two lines here rather than remembering four call sites.
   */
  /**
   * Which mode's card the results screen is showing — M26 Phase 5's QA repair.
   *
   * **`clearLastResults` made the *writing* of this union one place and left
   * the *reading* of it in three**, which is the half that broke. The fifth
   * record arrived at Phase 4 and only `buildResultsView` learned about it;
   * `onRetryChallenge` and `rideDestination` read the same five fields in the
   * same precedence, missed `lastMatch`, and fell through to their shared
   * default — so both buttons under a finished couch match started a two-rider
   * *time trial*. Nothing was null-checked wrongly and no test could have
   * noticed, because each of the three chains was internally correct.
   *
   * So the precedence is one function and the three readers call it. A sixth
   * mode is one line here rather than three chains kept in step by hand, and
   * the two that are not `buildResultsView` now differ from it only where they
   * *mean* to (see `rideDestination` on why a track day goes to free ride).
   */
  private resultsMode(): ResultsMode {
    if (this.lastRace !== null) return 'race';
    if (this.lastMatch !== null) return 'match';
    if (this.lastKnockabout !== null) return 'knockabout';
    if (this.lastChase !== null) return 'chase';
    if (this.lastTrackDay !== null) return 'trackDay';
    if (this.lastTrickRun !== null) return 'trickRun';
    return 'challenge';
  }

  private clearLastResults(): void {
    this.lastRace = null;
    this.lastResult = null;
    this.lastResultWasRecord = false;
    this.lastResultGhostDropped = false;
    this.lastResultPreviousSplits = [];
    this.lastKnockabout = null;
    this.lastKnockaboutWasRecord = false;
    this.lastMatch = null;
    this.lastChase = null;
    this.lastChaseWasRecord = false;
    this.lastChaseRoom = null;
    this.lastTrackDay = null;
    this.lastTrackDayWasRecord = false;
    this.lastTrackDayGhostDropped = false;
    this.lastTrackDayPreviousSplits = [];
    // **The attempt's card and its comparison, together** — M38 §38.5. The
    // previous best is snapshotted at the arm, so a card left holding one from
    // an abandoned attempt would print a delta against a run nobody rode.
    this.lastTrickRun = null;
    this.lastTrickRunWasRecord = false;
    this.lastTrickRunPreviousBest = null;
    this.lastTrickRunSaved = false;
  }

  // ---------------------------------------------------------------------------
  // Track Day (M23 Phase B2)
  // ---------------------------------------------------------------------------

  /** Start only the track explicitly chosen in the title subpanel. */
  private chooseTrackDay(venue: string): void {
    if (this.appState.current !== 'title' || this.menus.current !== 'tracks'
      || this.pendingRoute !== null || !isTrackVenueId(venue)) return;
    if (venue !== this.levelId) {
      if (this.coverWorldSwap('Heading to the track', () => this.chooseTrackDay(venue))) return;
      const plan = createLevel(venue, DEFAULT_SEED, this.hazardProbe, this.targetProbe, this.topSpeedMph);
      if (plan.lap === undefined) return;
      this.installLevel(venue, '', plan);
    }
    this.enterTrackDay();
  }

  /**
   * The player chose Track Day, from the title screen or from Retry.
   *
   * **This is the one entrance that brings its own world**, and that is what
   * makes it always available rather than conditionally offered. Every other
   * mode asks something of whatever is loaded — a route to time, targets to
   * hit, a through line for the cop — and refuses, or opens the fresh-route
   * panel, when the answer is no. A lap is not a property a world might happen
   * to have on the way to somewhere else, so pressing the button takes a player
   * who has none to a venue that is one. The title now asks for a track first;
   * retries and couch entrances retain this fallback rather than a silent world swap
   * M12's `no-route` rule forbids.
   *
   * **BelVar is the default, not the destination** — M36 §36.2 item 6. The
   * swap below used to fire whenever `levelId !== 'track'`, which is a test of
   * *which world is loaded* and therefore the one shape invariant 2 forbids
   * (`AGENTS.md`, "The circuit (M23)": a venue is a `LevelPlan` producer and
   * nothing anywhere branches on which of them is on screen). It also had the
   * defect that rule predicts the moment a second lap venue exists: a rider
   * already at Switchback Park would press Track Day and be taken to BelVar.
   * The question is the *plan's own*, and `LevelPlan.lap` is where it is
   * written — absent on the slice, on the proving ground and on every generated
   * route, present on any venue that closes a ring. Asking it rather than
   * asking a level name means a sixth producer that emits a lap is retained by
   * this entrance on the day it is registered, with nothing here to edit.
   *
   * Deliberately `lap` rather than `this.trackDay.available || this.race.available`:
   * both referees derive their availability from exactly this field plus the
   * gates, so asking them would be asking the same fact through two objects
   * that are about to be rebuilt by `installLevel` anyway — and the pair would
   * then have to be kept in step with whichever one the seat count picks below.
   * The referee *is* still asked, after the swap, which is what refuses a world
   * whose lap exists but whose gates do not compose.
   *
   * The probes are replayed into the swap exactly as `pickVenue` replays
   * them: a diagnostic session must not be able to ask for the circuit and
   * silently get a different circuit from the one everybody else rides.
   */
  private enterTrackDay(): void {
    // A world swap is in flight. Starting a mode on top of one would arm a
    // referee against a plan that is about to be replaced.
    if (this.pendingRoute !== null) return;

    // **Refuse before arming, not after** — M27 Phase 3. Everything below arms
    // a referee, stands riders on a grid and swaps a world, and the `goTo` at
    // the end is the only thing that can say no. A transition missing from
    // `APP_STATE_SPECS` fails *silently* (the join panel's own comment records
    // that), so without this line a refused entrance leaves a race armed in a
    // free ride: no countdown on screen, riders frozen at a grid nobody can
    // see, and nothing saying why. M23's stranded-card lesson, one door along.
    if (this.appState.current !== 'trackDay' && !this.appState.canGoTo('trackDay')) return;

    // The world this session is already in cannot be lapped, so the mode
    // brings the one that can. A world that *can* is kept, whichever it is.
    if (this.levelPlan.lap === undefined) {
      if (this.coverWorldSwap('Heading to the track', () => this.enterTrackDay())) return;
      this.installLevel(
        'track',
        '',
        createLevel('track', DEFAULT_SEED, this.hazardProbe, this.targetProbe, this.topSpeedMph),
      );
    }
    // After the swap, because `installLevel` rebuilt the referees this asks.
    // **Whichever referee this session is actually going to run**, on
    // `enterKnockabout`'s rule: the mode's front door asks the referee it is
    // about to arm, not a sibling that happens to answer the same today.
    // Asked of `couchSession` since M39 Part P — the one predicate that says a
    // couch keeps nothing (§39.6b.3b "Records"): a race files no lap.
    const racing = this.couchSession;
    if (!(racing ? this.race.available : this.trackDay.available)) return;

    this.takeSteering();
    this.clearLastResults();
    this.chaseRoom.abandon();
    this.abandonMatch();
    this.challenge.abandon();

    this.restartPopulation();
    if (racing) {
      // **A race, decided once, here** — M27 Phase 3, and by seat count and
      // nothing else (§27.1). One rider on this circuit is the Track Day the
      // mode has always been; two or more are a race, and the referee below is
      // simply never armed for the other one.
      //
      // No reference, no ghost recorder, no lap store: a race keeps nothing
      // (q92) and has no ghost (q93), so the three lines a track day spends on
      // records are the three lines a race must not.
      this.trackDay.abandon();
      this.placeRaceGrid();
      // A latched reset from before the lights is not this race's business —
      // the flag outlives a step now, so the one place it must not outlive is
      // the start of a race.
      this.seatResetThisStep.fill(false);
      this.race.arm(this.seatCount);
    } else {
      this.race.abandon();
      // The rider goes to the start line's own run-up rather than the level
      // spawn, exactly as a timed run does: an out lap that begins in the same
      // place every time is what makes the first flying lap comparable with the
      // fortieth. On this venue the two happen to be seventy metres apart, and
      // relying on that would be relying on a layout that iterates.
      this.resetChallengeRider();
      this.loadLapReference();
      this.trackDay.arm();
    }
    // Point the gates at the armed line before `goTo` makes them visible, or a
    // retry shows the previous session's last sector for one frame.
    this.renderer.setCheckpointProgress(0);
    this.ghostRecorder.reset();
    this.resultsIn = 0;
    this.pendingLapFlash = null;
    this.pendingSplit = null;
    this.setRoutePurpose('ride');
    this.goTo('trackDay');
  }

  /**
   * Stand every rider on the grid, rotated one place per race — M27 Phase 3.
   *
   * **The grid is laid out in the start line's frame, not the plan's spawn.**
   * A race starts where the lap does; BelVar's spawn is seventy metres away
   * and a future circuit's could be anywhere.
   *
   * The rotation is what makes the one asymmetry a start line leaves — row
   * position — fair across a session rather than pretended away (§27.3). Seats
   * take slots `(seat + rotation) % seats`, so nobody sits on the front row
   * twice before everybody has.
   */
  private placeRaceGrid(): void {
    const line = this.startLine();
    if (line === null) return;
    const seats = this.seats.length;
    // One batch (`placeSeatGroup`): a seat whose slot another seat is still
    // standing on is no longer refused, so the rotation actually rotates.
    this.placeSeatGroup(this.seats.map((seat, index) =>
      ({ seat, spawn: raceGridSlot(line, (index + this.gridRotation) % seats, this.terrain) })));
    this.gridRotation = (this.gridRotation + 1) % Math.max(1, seats);
  }

  /**
   * The circuit's start line, or null on a world that has no lap.
   *
   * Sorted rather than trusted, and the *first* rather than the one that says
   * `'start'`, because `TrackDayRun`'s own availability rule already requires
   * those to be the same checkpoint — asking twice is how the two come to
   * disagree.
   */
  private startLine(): Checkpoint | null {
    const lines = [...this.levelPlan.checkpoints].sort((a, b) => a.routeIndex - b.routeIndex);
    return lines.length === 0 ? null : lines[0];
  }

  /**
   * The race's card — M27 Phase 3, completed by Phase 4.
   *
   * **Position, rider, time, gap.** The table speaks the race's own words
   * rather than the time trial's, which is M26 Phase 6's vocabulary lesson
   * applied at birth: `data-compare` says the rows are measured against
   * nothing stored, because a couch race stores nothing (q92) and the column
   * that would say "vs best" has no best to name.
   *
   * A shared win prints as one heading with nobody's name in it (q86's draw
   * shape, inherited from the match card): `Race drawn`, plus a note, because
   * a heading with no name reads as a bug on a screen the player has never
   * seen before.
   */
  private buildRaceResults(result: RaceResult): ResultsView {
    const notes: string[] = [];
    if (result.winner === null) notes.push('You crossed the line on the same step');
    notes.push('Couch races are not saved');

    // One name per finish row, composed once and read twice: the row wants it
    // and so does the Tricks group beside it — M36 §36.6 asks the race to
    // associate the counts with their rider, and two spellings of one rider's
    // name on one card is the plainest way to fail that.
    const nameFor = (seat: number): string => {
      const rider = this.seats[seat];
      return rider === undefined ? `Player ${seat + 1}` : characterSpec(rider.character).name;
    };

    const rows = result.order.map((finish) => {
      const name = nameFor(finish.seat);
      return {
        label: `${finish.position}. ${name}`,
        time: finish.finished ? formatRunTime(finish.seconds ?? 0) : 'Did not finish',
        // The winner's own row carries no gap: "+0.00" is a number that says
        // nothing, and the position beside it already says they won.
        delta: finish.finished && (finish.gapSeconds ?? 0) > 0
          ? `+${(finish.gapSeconds ?? 0).toFixed(2)}`
          : '',
        // A rider who never closed a lap has no best lap, and an em dash says
        // so where a `0:00.00` would read as an impossibly quick one.
        extra: finish.bestLapSeconds === null ? '—' : formatRunTime(finish.bestLapSeconds),
        ahead: finish.position === 1,
      };
    });

    const winnerRow = result.order.find((finish) => finish.position === 1);
    const winnerName = winnerRow === undefined || this.seats[winnerRow.seat] === undefined
      ? 'Nobody'
      : characterSpec(this.seats[winnerRow.seat].character).name;

    return {
      heading: result.winner === null ? 'Race drawn' : `${winnerName} wins`,
      isRecord: false,
      totalCaption: 'Laps',
      bestCaption: 'Race time',
      total: `${result.laps}`,
      // **The winner's clock, not the room's.** `result.seconds` is when the
      // *race* ended — the last finisher, or the grace running out — and a
      // headline reading "Race time" over the back-marker's number would be
      // the field's time wearing the winner's label (QA repair, 2026-08-31).
      // The order is laps-then-clock sorted, so the first row is the winner —
      // or, in a dead heat, one of the riders sharing the winning time.
      best: formatRunTime(result.order[0]?.seconds ?? result.seconds),
      deltaToBest: '',
      ahead: false,
      table: RACE_TABLE,
      rows,
      // **One group per rider, in the rows' own order, named** — M36 §36.6.
      // The name is the association and the position is deliberately not
      // repeated here: the order is the finishing order because the rows are,
      // and a number in front of a trick count would read as a ranking of
      // trick counts, which is the one thing §36.6 forbids this region from
      // implying.
      tricks: result.order.map((finish) => tricksCounts(nameFor(finish.seat), finish.tricks)),
      notes,
    };
  }

  /**
   * Point the lap referee and the ghost at the stored best lap.
   *
   * `loadRecordReference`'s twin, and separate rather than shared because the
   * two hand the same record to different referees — and because the ghost the
   * two build is the same object read at a different clock: a time-trial ghost
   * is sampled at run seconds and a lap ghost at *lap* seconds, so it restarts
   * beside the player every time they cross the line.
   */
  private loadLapReference(): void {
    const best = this.recordForCurrentWorld();
    this.trackDay.setReference(
      best === null ? null : { totalSeconds: best.totalSeconds, splits: best.splits },
    );
    this.lastTrackDayPreviousSplits = best === null ? [] : best.splits;
    this.ghostPlayer = new GhostPlayer(best?.ghost ? decodeGhost(best.ghost) : null);
  }

  /**
   * One fixed step of a track day.
   *
   * `stepChallenge`'s shape, including the guard on the first line — which is
   * load-bearing for the reason recorded there: the results countdown must not
   * keep running behind the settings screen, which also simulates, because
   * `settings` lists no `results` successor and the transition would be refused
   * with the countdown already spent.
   *
   * **The ghost is recorded after the events are handled, not before.** A lap
   * that closes opens the next one inside the same step, and the recorder is
   * reset by that `open` event; recording first would put the closing lap's
   * final sample at the head of the new lap's track, at a clock of forty-odd
   * seconds, after which every genuine sample of the new lap would be silently
   * dropped for not moving the clock forward.
   */
  private stepTrackDay(stepSeconds: number): void {
    if (this.appState.current !== 'trackDay') return;

    // **The referee this session answers to, asked once, by its own phase** —
    // M27 Phase 3, and `stepKnockabout`'s shape exactly. A race and a track day
    // are alternatives; a mode that had to check whether the other was running
    // would be two modes wearing one state.
    if (this.race.state.phase !== 'idle') {
      this.stepRace(stepSeconds);
      return;
    }

    if (this.resultsIn > 0) {
      this.resultsIn -= stepSeconds;
      if (this.resultsIn <= 0) {
        this.resultsIn = 0;
        this.goTo('results');
        return;
      }
    }

    // Whose lap the referee is timing. Seat 0's in stage 1 — a couch session
    // is free ride and keeps no records (§25.6).
    const seat = this.seats[0];
    const pose = seat.currentPose;
    const events = this.trackDay.step(stepSeconds, {
      x: pose.x,
      y: pose.y,
      z: pose.z,
      speed: pose.speed,
      landed: seat.controller.touchedDown,
      landingClean: seat.controller.scoredLandingQuality === 'clean',
      crashed: seat.controller.crashed,
      // Seat 0's trick facts, assembled once in `stepSeat` — M36 §36.6. The
      // same struct the race would be handed, so the two referees cannot be
      // observing two readings of one step.
      tricks: this.trickPool[0],
    });

    const state = this.trackDay.state;
    this.renderer.setCheckpointProgress(state.crossed);
    this.renderer.stepCheckpoints(stepSeconds);

    for (const event of events) this.handleTrackDayEvent(event);

    if (this.trackDay.state.phase === 'running' && !this.probing) {
      this.ghostRecorder.record(this.trackDay.state.elapsed, {
        x: pose.x,
        y: pose.y,
        z: pose.z,
        groundY: pose.groundY,
        headingY: pose.headingY,
        rollAngle: pose.rollAngle,
        speed: pose.speed,
        crouch: pose.crouch,
      });
    }
  }

  /**
   * One fixed step of a race — M27 Phase 3.
   *
   * `stepTrackDay`'s sibling, including the results guard on the first line
   * and for the reason recorded there. The referee is stepped **once, with
   * every seat's position**, after the seat loop has moved all of them: a fact
   * about more than one rider cannot honestly be resolved until they have all
   * moved (M23), and here that fact is the standings.
   *
   * There is no ghost recording and no reference: a race keeps nothing (q92)
   * and has none (q93).
   */
  private stepRace(stepSeconds: number): void {
    if (this.resultsIn > 0) {
      this.resultsIn -= stepSeconds;
      if (this.resultsIn <= 0) {
        this.resultsIn = 0;
        this.goTo('results');
        return;
      }
    }

    const events = this.race.step(stepSeconds, this.raceInputs());
    for (const event of events) this.handleRaceEvent(event);

    // The gates light for the leader, which is the only answer a single
    // cascade of markers can give a room — and it is the right one: the
    // player behind is looking at where the race is, not at their own sector.
    const leader = this.race.state.riders.find((rider) => rider.position === 1);
    if (leader !== undefined) this.renderer.setCheckpointProgress(leader.lapsCompleted);
    this.renderer.stepCheckpoints(stepSeconds);

    if (this.race.state.phase === 'ended' && this.lastRace === null) this.finishRace();
  }

  /**
   * Every seat's position for the referee, allocation-free.
   *
   * The array is scratch and the objects in it are the seats' own slots, on
   * `contactBodies`' argument: this runs 120 times a second for as long as a
   * race lasts.
   */
  private raceInputs(): readonly RaceRiderInput[] {
    const seats = this.seats.length;
    for (let index = 0; index < seats; index += 1) {
      const pose = this.seats[index].currentPose;
      const input = this.racePool[index];
      input.x = pose.x;
      input.y = pose.y;
      input.z = pose.z;
      input.reset = this.seatResetThisStep[index] ?? false;
      // Consumed: the latch above holds a reset until the referee has been
      // handed it, which is this line and nowhere else.
      this.seatResetThisStep[index] = false;
      // This seat's trick facts, assembled once in `stepSeat` — M36 §36.6.
      // The slot, not a copy: the pool is the same lifetime as this one.
      input.tricks = this.trickPool[index];
    }
    // The list must be exactly `seats` long — a longer one would hand the
    // referee stale slots for seats that left, where the old short `slice`
    // honestly said "untouched". Truncation and growth both land here, on a
    // seat-count change, never in the steady state.
    if (this.raceBodies.length !== seats) {
      this.raceBodies.length = 0;
      for (let index = 0; index < seats; index += 1) this.raceBodies.push(this.racePool[index]);
    }
    return this.raceBodies;
  }

  /** A countdown tick, a release, a lap, or a finish. */
  private handleRaceEvent(event: RaceEvent): void {
    if (event.kind === 'go') {
      // **The fourth menu-boundary door** (§27.3). Every seat's intent was
      // replaced with neutral through the freeze, but a one-shot latched
      // during it is still sitting in its buffer — and a hop that fires on the
      // first racing step is a jump-start nobody pressed for. The three doors
      // M25 Phase 4 enumerated are blur/visibility, a layout-changing resize
      // and a menu boundary; GO is the fourth, and it is the same clear.
      this.router.clearPending();
      // Held levels stand through GO by design (a held Hop is airborne-only
      // and the grid is on the ground), but any dwell a scripted hold began
      // is dropped with the presses — M36 §36.5's fifth door.
      this.cancelOneFootPoses();
      this.audio.raceGo();
      return;
    }
    if (event.kind === 'count') {
      this.audio.raceCount();
      return;
    }
    if (event.kind === 'lap') {
      // The leader's lap flares the line for the room, on the gates' own
      // argument above: one cascade, pointed at the race.
      this.renderer.flareCheckpoint(0);
    }
  }

  /**
   * The race is over: keep the card and start the results countdown.
   *
   * `finishMatch`'s shape, and nothing is written to a record store —
   * §27.3 q92, which is q77's rule holding at its third mode.
   */
  private finishRace(): void {
    this.lastRace = this.race.result();
    this.resultsIn = CHALLENGE.resultsDelaySeconds;
  }

  /** A line was crossed. Flare it, flash it, and file a lap if one ended. */
  private handleTrackDayEvent(event: TrackDayEvent): void {
    if (event.kind === 'open') {
      // A fresh lap is a fresh recording. This fires on the first crossing of
      // the session, on every lap close, and on the restart a lap that reached
      // no sector line gets — three doors into one requirement.
      this.ghostRecorder.reset();
      return;
    }

    this.renderer.flareCheckpoint(event.routeIndex);

    if (event.kind === 'sector') {
      this.pendingLapFlash = {
        kind: 'sector',
        label: event.label,
        delta: event.totalDelta,
      };
      return;
    }

    const lap = event.lap;
    if (lap === null) return;
    this.pendingLapFlash = lap.counted
      ? { kind: 'lap', seconds: lap.seconds, delta: event.totalDelta }
      : { kind: 'void' };
    if (lap.counted) this.fileLap(lap.seconds, lap.splits);
  }

  /**
   * A counting lap: keep it if it beat the record, and race it from now on.
   *
   * **The store is offered every counting lap, not only the session's best**,
   * and `RecordsStore.submit` is what decides — it holds the same
   * "a tie is not a record" law the referee reports on its own events, in the
   * same algebraic form, for the reason `challenge.ts` records at length.
   *
   * On a record the reference is replaced *immediately*, and so is the ghost.
   * That is the whole difference between a track day and a time trial: a rider
   * who improves on lap four is racing their lap-four ghost on lap five, not
   * the one they arrived with. Waiting until the session ended would make the
   * ghost a recording of a lap the player has already beaten, which is the one
   * thing a ghost must never be.
   */
  private fileLap(seconds: number, splits: readonly number[]): void {
    if (this.probing) {
      // The probe changes the course without changing its level id, so a lap
      // set on one is not a lap of the world anybody else rides. The session
      // still reports itself; the store and the ghost codec never see it.
      this.ghostRecorder.reset();
      return;
    }

    const track = this.ghostRecorder.finish(this.recordWorldId, seconds);
    const candidate: RouteRecord = {
      levelId: this.recordWorldId,
      totalSeconds: seconds,
      splits,
      // The only wall time in this mode, exactly as in the timed run: a label
      // on a saved record that reaches no clock the simulation reads.
      setAt: new Date().toISOString(),
      ghost: track === null ? null : encodeGhost(track),
    };

    const kept = this.records.submit(candidate);
    if (!kept) return;

    this.lastTrackDayWasRecord = true;
    const stored = this.recordForCurrentWorld();
    this.lastTrackDayGhostDropped = this.lastTrackDayGhostDropped
      || (candidate.ghost !== null && (stored === null || stored.ghost === null));
    this.trackDay.setReference({ totalSeconds: seconds, splits });
    this.ghostPlayer = new GhostPlayer(
      stored?.ghost ? decodeGhost(stored.ghost) : track,
    );
  }

  /**
   * The player pitted — the pause card's End session.
   *
   * **The only place a menu ends a ride**, and the reason `paused` lists
   * `results` as a successor. It goes straight to the card with no delay:
   * `CHALLENGE.resultsDelaySeconds` exists so a player who has just crossed a
   * finish line at speed sees themselves finish rather than a dialog, and there
   * is nothing to watch here — the player is stationary behind a pause menu and
   * pressed a button asking for exactly this screen.
   */
  private endTrackDaySession(): void {
    if (!this.canEndTrackDaySession()) return;
    const result = this.trackDay.end();
    if (result === null) return;
    this.lastTrackDay = result;
    this.resultsIn = 0;
    this.pendingLapFlash = null;
    this.goTo('results');
  }

  /**
   * May this pause pit out of a session? — the control and the door, once.
   *
   * **Three clauses, and the third is M27 Phase 3's.** A race rides on the
   * `trackDay` row (§27.1), so the first two were true of a paused race — and
   * `endTrackDaySession` asks the *lap* referee to end, which during a race is
   * idle, so the control was drawn for a session its own handler would not
   * serve. That is M26's rule stated exactly: **the door and the control must
   * refuse on identical terms**, which is why this is one expression read by
   * both rather than two that agree today.
   *
   * **Hidden rather than made to work**, and that is a decision rather than
   * the easy fix: pitting in is a track day's idea — an out lap, a flying lap,
   * a lap you stop after — and a race is quit by changing what the couch is
   * doing. §27.4 already says so, which is why the card has a print for a
   * rider who left through the mode switch.
   */
  private canEndTrackDaySession(): boolean {
    return this.appState.current === 'paused'
      && this.appState.rideReturn === 'trackDay'
      && this.race.state.phase === 'idle';
  }

  // ---------------------------------------------------------------------------
  // Trick Run (M38 §38.3–§38.6)
  // ---------------------------------------------------------------------------

  /**
   * The player chose Trick Run — from the title, the routes panel, the couch
   * join panel, a pause-card mode switch, Retry, or the QA bridge.
   *
   * **One entrance, one eligibility predicate, every control** (§38.6), modelled
   * line for line on `enterTrackDay` and refusing in the same order — pending
   * world work, then the transition, then the destination, then the world's own
   * capability — because **everything after the refusals arms a referee, stands
   * riders somewhere and can swap a world**, and a transition missing from
   * `APP_STATE_SPECS` fails *silently*.
   *
   * **The offer roster is `app/venues.ts`' and the referee has never heard of
   * it.** `offersTrickRun` is the pure predicate every door asks; `TrickRun`
   * receives facts and a rules table, so invariant 22 holds — nothing in the
   * scoring branches on which world is loaded. Switchback opened the roster
   * (q176) and Foundry Yard joined it in 1.4.0 without this method changing;
   * a door that has to bring a world still brings `TRICK_RUN_DESTINATION`,
   * the first entry.
   *
   * **The park is brought rather than demanded.** The title button explicitly
   * selects it (§38.6's "no one-option selection screen"), which is
   * `enterTrackDay`'s "this is the one entrance that brings its own world" said
   * about a place rather than about a capability — and the probes and `?mph=`
   * are replayed into the swap exactly as both of its siblings replay them.
   *
   * **A couch uses the existing grid-slot arithmetic and arms no `RaceRun`**
   * (§38.3): the grid is a validated way to stand N riders at a start line, and
   * a race is a different question about the same line. `seatResetThisStep` is
   * deliberately untouched here — that latch belongs to `raceInputs`, and a
   * second writer of a one-shot is a race between two modes (§37.3's rule 2).
   */
  private enterTrickRun(): void {
    if (this.pendingRoute !== null) return;
    if (this.appState.current !== 'trickRun' && !this.appState.canGoTo('trickRun')) return;

    if (!offersTrickRun(this.levelId)) {
      if (this.coverWorldSwap('Heading to the park', () => this.enterTrickRun())) return;
      this.installLevel(
        TRICK_RUN_DESTINATION,
        '',
        createLevel(
          TRICK_RUN_DESTINATION,
          DEFAULT_SEED,
          this.hazardProbe,
          this.targetProbe,
          this.topSpeedMph,
        ),
      );
    }
    // After the swap, because that is what could have changed the answer — and
    // a refused swap (a builder that vanished, a plan that failed) must not
    // leave a run armed on a world that does not host one.
    if (!offersTrickRun(this.levelId)) return;

    // **Safe start and grid capability, before anything is armed.** The solo
    // start is the line's own run-up (`resetChallengeRider`) and the couch
    // start is the grid laid out in that line's frame; both need the plan to
    // state one, so both are asked here rather than discovered by a rider
    // standing at the level spawn with a clock already running.
    // `couchSession`, the records' one predicate since M39 Part P: a couch
    // attempt loads, compares and files nothing (§38.5).
    const couch = this.couchSession;
    const start = this.levelPlan.checkpoints.find((checkpoint) => checkpoint.kind === 'start');
    if (start === undefined || this.startLine() === null) return;

    this.takeSteering();
    this.clearLastResults();
    this.chaseRoom.abandon();
    this.abandonMatch();
    this.challenge.abandon();
    // **The other two referees are abandoned rather than left counting**
    // (§38.4): a lap session and a race each own a `TrickObserver`, and two
    // owners counting one session is how the two come to disagree.
    this.trackDay.abandon();
    this.race.abandon();

    this.restartPopulation();
    if (couch) this.placeRaceGrid();
    else this.resetChallengeRider();

    this.trickRunLevelId = this.recordWorldId;
    // **The latch, set once and only ever cleared** (§38.5). A run armed with
    // a slider already dragged is disqualified from the first step rather than
    // from the moment somebody touches it again.
    this.trickRunEligible = this.tuning.overrideCount() === 0;
    this.lastTrickRunPreviousBest = this.trickRunReference(couch);
    this.trickRun.arm(this.seatCount);

    this.renderer.setCheckpointProgress(0);
    this.ghostRecorder.reset();
    this.resultsIn = 0;
    this.pendingLapFlash = null;
    this.pendingSplit = null;
    this.setRoutePurpose('ride');
    this.goTo('trickRun');
  }

  /**
   * The best this attempt is being ridden against, snapshotted at the arm.
   *
   * Null on a couch (§38.5: a couch session loads, compares and saves nothing,
   * seat 0 included) and null under `Game.probing`, which is the *shared*
   * diagnostic predicate rather than a second copy of it — the same getter that
   * gates the filing below, asked here so a diagnostic run cannot even be shown
   * a reference it will never be measured against.
   */
  private trickRunReference(couch: boolean): TrickRecord | null {
    if (couch || this.probing) return null;
    return this.trickRecords.comparableBest(
      this.recordWorldId,
      this.trickRun.durationSteps,
      this.trickRun.rulesRevision,
    );
  }

  /** This venue's best by the first rules, for a run that may show one: solo and not a diagnostic. */
  private firstRulesBest(): TrickRecord | null {
    if (this.couchSession || this.probing) return null;
    return this.trickRecords.firstRulesBest(this.trickRunLevelId);
  }

  /**
   * One fixed step of a Trick Run — §38.4's record → decide, once for the room.
   *
   * **Called above `Game.step`'s `worldReset` return**, with the paddle strikes
   * and the contact pass, and for M37's reason restated for a clock: seat 0
   * pressing `R` must not stop three guests' scoring, skip the shared deadline,
   * or deliver this step's awards on the next one. Every live seat is recorded
   * and the referee is stepped exactly once, whatever seat 0 did.
   *
   * **`crashed` is re-read after contact.** `stepSeat` fills `trickPool` before
   * the step's pair test runs, so a rider rammed onto the ground on this step
   * would otherwise bank a landing the world has already taken from them
   * (§38.4 step 1). The re-read goes into this method's own struct: writing it
   * back into the pool would change what the lap and race observers see.
   *
   * The app-state gate is the referee's suspension contract (§38.3).
   * `Game.step` also freezes the running attempt's physics inside Settings;
   * the producer and consumer must preserve the same airborne flight.
   */
  private stepTrickRun(stepSeconds: number): void {
    if (this.trickRun.phase !== 'running') return;
    if (this.appState.current !== 'trickRun') return;

    const seats = this.seats.length;
    for (let index = 0; index < seats; index += 1) {
      const facts = this.trickPool[index];
      if (facts === undefined) continue;
      const out = this.trickRunFacts;
      out.flightIndex = facts.flightIndex;
      out.tookOff = facts.tookOff;
      out.hopped = facts.hopped;
      out.hopCharge = facts.hopCharge;
      out.spinCompleted = facts.spinCompleted;
      out.halfTurns = facts.halfTurns;
      out.heldPose = facts.heldPose;
      out.oneFootQualified = facts.oneFootQualified;
      out.touchedDown = facts.touchedDown;
      out.landingQuality = facts.landingQuality;
      out.crashed = facts.crashed || this.seats[index].controller.crashed;
      out.reset = facts.reset;
      // **q189 — which of the park's nine features this flight launched from.**
      //
      // Asked only where the answer can matter, and stated rather than
      // decided: `trickZoneAt` is a pure point-in-polygon over the plan's own
      // convex zones, the referee reads the argument only on the step
      // `tookOff` is true, and a plan with no zones (every world but the park)
      // answers null for every point, which is the shipped behaviour of every
      // other venue by construction rather than by a branch on venue id.
      //
      // The point is the *contact patch's*, latched on the last grounded step
      // (`seatContactX/Z`), not this step's airborne pose.
      this.trickRun.record(index, out, trickZoneAt(
        this.levelPlan.trickZones,
        this.seatContactX[index] ?? 0,
        this.seatContactZ[index] ?? 0,
      ));
    }

    if (this.trickRun.step(stepSeconds).ended) this.finishTrickRun();
  }

  /**
   * One seat's Trick Run lane, or `undefined` outside a run — M38 §38.6.
   *
   * **Absent rather than zeroed**, on `trackDay`'s terms: "not scoring" and
   * "scoring, having landed nothing yet" are different things, and the second
   * draws a clock and a zero rather than no lane at all.
   *
   * **The cue's clock is the run's own step count.** `TRICK_RUN.cueSeconds` is
   * converted against the fixed rate and measured from the step the award
   * banked on, so a paused game — which does not step — does not age the line
   * behind the menu, and `advance(n)` reproduces the dwell exactly.
   *
   * `best` is solo-only and comes from the snapshot taken at the arm, never
   * from a second read of the store: four panes each naming a different
   * personal best is four scoreboards (§38.5's couch rule).
   */
  private trickRunHud(index: number): TrickRunHudInput | undefined {
    const state = this.trickRun.state;
    if (state.phase === 'idle') return undefined;
    const book = state.books[index];
    if (book === undefined) return undefined;
    const cueSteps = TRICK_RUN.cueSeconds * SIMULATION.hz;
    const seconds = state.elapsedSteps / SIMULATION.hz;
    // The couch's one predicate, as in `trickRunReference`: a room of guests
    // is given no best, no old best and no tip.
    const solo = state.seats === 1 && !this.couchSession;
    const sinceAward = book.lastAwardStep < 0
      ? Number.POSITIVE_INFINITY
      : state.elapsedSteps - book.lastAwardStep;
    return {
      phase: state.phase,
      remainingSeconds: state.remainingSeconds,
      score: book.score,
      best: state.seats === 1 ? this.lastTrickRunPreviousBest?.score ?? null : null,
      newRules: solo && this.firstRulesBest() !== null,
      // One tip, for somebody who has no best yet and has scored nothing: a
      // trick on the flat pays only its landing, and nothing else says so.
      tip: solo && this.lastTrickRunPreviousBest === null && book.score === 0
        && seconds >= TRICK_RUN.tipFromSeconds && seconds < TRICK_RUN.tipUntilSeconds,
      pendingPoints: book.pendingPoints,
      lastAward: book.lastAward === null ? null : {
        kinds: book.lastAward.kinds,
        landing: book.lastAward.landing,
        points: book.lastAward.points,
        // **A flight that landed tricks and launched from nowhere** — q189.
        // The rule is only worth saying on the flights it actually took
        // something from, so a plain clean landing (no kinds) is not "off
        // feature", it is a landing, and says so in the words it always has.
        offFeature: book.lastAward.zone === null && book.lastAward.kinds.length > 0,
        repeated: book.lastAward.repeated,
        spent: book.lastAward.spent,
      },
      cueSecondsLeft: Math.max(0, (cueSteps - sinceAward) / SIMULATION.hz),
    };
  }

  /** The clock ran out. The card is frozen, filed if it may be, and shown. */
  private finishTrickRun(): void {
    const result = this.trickRun.result();
    if (result === null) return;
    this.fileTrickRun(result);
    this.lastTrickRun = result;
    this.resultsIn = 0;
    this.goTo('results');
  }

  /**
   * May this pause end the run? — the control and the door, once.
   *
   * `canEndTrackDaySession`'s twin and written for its lesson: the button and
   * the handler refuse on one expression, so a card cannot draw a control its
   * own door will not serve.
   */
  private canEndTrickRun(): boolean {
    return this.appState.current === 'paused'
      && this.appState.rideReturn === 'trickRun'
      && this.trickRun.phase === 'running';
  }

  /** The pause card's **End run** — an explicitly unfinished card (§38.3). */
  private endTrickRunSession(): void {
    if (!this.canEndTrickRun()) return;
    const result = this.trickRun.end();
    if (result === null) return;
    // Asked anyway, and it refuses on `completed`: the full fixed duration is
    // what makes an attempt comparable, so the one filing decision is the one
    // place that says so rather than a caller remembering not to call.
    this.fileTrickRun(result);
    this.lastTrickRun = result;
    this.resultsIn = 0;
    this.goTo('results');
  }

  /** The pause card's **Retry** — a fresh clock and the start again (§38.3). */
  private retryTrickRun(): void {
    if (this.appState.current !== 'paused' || this.appState.rideReturn !== 'trickRun') return;
    this.enterTrickRun();
  }

  /**
   * **The one filing decision** — §38.5, and the whole of it.
   *
   * Five refusals, in the order they are cheapest to state, and none of them
   * lives in `trickRecords.ts`: that file takes a record and decides whether it
   * beats the stored one, and "completed", "solo", "diagnostic" and "eligible"
   * are not words it should learn.
   *
   * **"New personal best" is `submit`'s answer**, never a second comparison
   * here: the store owns what beats what, and a duplicate predicate is how two
   * layers come to disagree at a margin of one point.
   *
   * **Persistence is reported rather than assumed.** An in-memory best is
   * usable this session and must not be presented as saved for the next visit.
   */
  private fileTrickRun(result: TrickRunResult): void {
    this.lastTrickRunWasRecord = false;
    this.lastTrickRunSaved = false;
    if (!result.completed) return;
    // `couchSession`, the records' one predicate (§39.6b.3b "Records"); the
    // referee's own count stays beside it as the run's provenance, like
    // `completed`.
    if (this.couchSession || result.seats !== 1) return;
    if (this.probing) return;
    if (!this.trickRunEligible) return;
    // The world the attempt was armed on. A swap abandons the run outright, so
    // this cannot normally differ; it is here because a record filed under the
    // wrong venue is the one mistake this store cannot be talked out of.
    if (this.trickRunLevelId !== this.recordWorldId) return;
    const book = result.books[0];
    if (book === undefined) return;

    this.lastTrickRunWasRecord = this.trickRecords.submit({
      levelId: this.trickRunLevelId,
      score: book.score,
      durationSteps: result.durationSteps,
      rulesRevision: result.rulesRevision,
      setAt: new Date().toISOString(),
    });
    this.lastTrickRunSaved = this.trickRecords.persistent;
  }

  /**
   * Leave the attempt behind — a venue change, the title, a seat disposal.
   *
   * §38.3: abandon and clear *before* the new world or session runs, and file
   * nothing. The card goes with the run, because a frozen card over a world
   * that has been replaced underneath it is M23's stranded-card defect.
   */
  private abandonTrickRun(): void {
    this.trickRun.abandon();
    this.lastTrickRun = null;
    this.lastTrickRunWasRecord = false;
    this.lastTrickRunPreviousBest = null;
    this.lastTrickRunSaved = false;
    this.trickRunEligible = false;
    this.trickRunLevelId = '';
  }

  /**
   * A finished attempt, in words — §38.5's card.
   *
   * **The breakdown is the referee's attribution**, never `count × value`: the
   * counts beside the points are the observer's and the points are the
   * scorer's, and the two deliberately disagree wherever a landing multiplier
   * or a forfeit came between them. That is what `qualityAdjustment` is for,
   * and it is why the column adds up.
   *
   * **The vocabulary travels with the numbers** (M26 Phase 6): this table says
   * Trick / Count / Points and can never inherit Checkpoint / Time / vs best.
   */
  private buildTrickRunResults(result: TrickRunResult): ResultsView {
    const elapsedSeconds = result.elapsedSteps / SIMULATION.hz;
    const durationSeconds = result.durationSteps / SIMULATION.hz;
    const clock = `${formatRunTime(elapsedSeconds)} of ${formatRunTime(durationSeconds)}`;
    return result.seats > 1
      ? this.buildCouchTrickRunResults(result, clock)
      : this.buildSoloTrickRunResults(result, clock);
  }

  private buildSoloTrickRunResults(result: TrickRunResult, clock: string): ResultsView {
    const book = result.books[0];
    const notes: string[] = [clock];
    if (book === undefined) {
      return {
        heading: 'Run ended',
        isRecord: false,
        totalCaption: 'Run score',
        bestCaption: 'Previous best',
        total: '0',
        best: '—',
        deltaToBest: '',
        ahead: false,
        table: TRICK_RUN_TABLE,
        rows: [],
        mode: 'trickRun',
        notes,
      };
    }

    const previous = this.lastTrickRunPreviousBest;
    const delta = previous === null ? null : book.score - previous.score;
    const old = this.firstRulesBest();
    // Every best by the first rules is older than Natural.
    const withClassic = this.steering === 'natural' ? ' Classic' : '';

    if (!result.completed) {
      notes.push('Run ended early — the clock decides a comparable attempt, so no best was saved');
    } else if (this.probing) {
      notes.push('Diagnostic session — no best saved');
    } else if (!this.trickRunEligible) {
      notes.push('Development tuning or a teleport during the run — no best saved');
    } else if (previous === null) {
      notes.push(old === null ? 'First completed run' : `New rules: your old${withClassic} best, ${old.score}, is kept`);
    }
    // Every other card with an old best behind it names it, smaller.
    const saidOld = notes.some((note) => note.startsWith('New rules:'));
    if (old !== null && !saidOld) notes.push(`First rules${withClassic === '' ? '' : ', Classic steering'}: ${old.score}`);
    const otherScore = this.otherSteeringBest((books) => {
      const row = books.tricks.comparableBest(this.trickRunLevelId, result.durationSteps, result.rulesRevision);
      return row === null ? null : `${row.score}`;
    });
    if (otherScore !== null) notes.push(otherScore);
    if (this.lastTrickRunWasRecord && !this.lastTrickRunSaved) {
      notes.push('This browser will not save scores after you close the tab');
    }
    // **The rule, said where the number that proves it is** — M38 q189. A
    // player who hopped their way down the start straight has a row of zeroes
    // and no idea why; this is the one sentence that explains it, and it is
    // printed only when it actually happened to them.
    if (book.breakdown.offZoneFlights > 0) {
      notes.push(book.breakdown.offZoneFlights === 1
        ? 'Tricks only score on flights launched from a park feature; 1 had no ramp.'
        : `Tricks only score on flights launched from a park feature; ${book.breakdown.offZoneFlights} had no ramp.`);
    }
    if (book.breakdown.chargedHopsForfeited > 0) {
      notes.push(book.breakdown.chargedHopsForfeited === 1
        ? 'One charged hop was forfeited before it banked'
        : `${book.breakdown.chargedHopsForfeited} charged hops were forfeited before they banked`);
    }

    return {
      heading: this.lastTrickRunWasRecord
        ? 'New personal best'
        : result.completed ? 'Run complete' : 'Run ended early',
      isRecord: this.lastTrickRunWasRecord,
      totalCaption: 'Run score',
      bestCaption: 'Previous best',
      total: `${book.score}`,
      best: previous === null ? '—' : `${previous.score}`,
      deltaToBest: delta === null || delta === 0 ? '' : `${delta > 0 ? '+' : ''}${delta}`,
      ahead: delta !== null && delta > 0,
      table: TRICK_RUN_TABLE,
      rows: trickBreakdownRows(book),
      // **Sent, and withdrawn by the screen** (`ResultsView.mode`). The four
      // counts are already in this table's own Count column, so the region is
      // a repeat on this card alone; the view keeps carrying them because the
      // decision is a layout one and belongs where the layout is.
      tricks: [trickRunCounts('', book)],
      mode: 'trickRun',
      notes,
    };
  }

  /**
   * The couch card — one named group per seat, in seat order, and no best.
   *
   * **No winner, no ranking, no tie-break** (q188): the rows are seats in seat
   * order and the headline is the room's rather than anybody's, because a
   * number at the top of this card with a name beside it would be the ranking
   * §38.2 says this milestone does not add.
   */
  private buildCouchTrickRunResults(result: TrickRunResult, clock: string): ResultsView {
    const nameFor = (seat: number): string => {
      const rider = this.seats[seat];
      return rider === undefined ? `Player ${seat + 1}` : characterSpec(rider.character).name;
    };
    // **The clock is the summary's, not a note's.** `bestCaption` beside the
    // rider count already prints the run's length, and a note repeating it is
    // a line this card cannot spare (§38.5's card is measured at the couch's
    // own 1000 x 700 minimum, `tests/m38.spec.ts`).
    const notes: string[] = ['Couch runs are not saved'];
    if (!result.completed) notes.push(`Run ended early — ${clock}`);

    return {
      heading: result.completed ? 'Run complete' : 'Run ended early',
      isRecord: false,
      totalCaption: 'Riders',
      bestCaption: 'Run length',
      total: `${result.seats}`,
      best: formatRunTime(result.durationSteps / SIMULATION.hz),
      deltaToBest: '',
      ahead: false,
      table: COUCH_TRICK_RUN_TABLE,
      rows: result.books.map((book) => ({
        label: nameFor(book.seat),
        time: `${book.score}`,
        delta: '',
        ahead: false,
      })),
      // **The region is the only place a couch sees a count.** This table
      // carries a seat's *points*, not its tricks, so nothing here repeats
      // anything and the region stays at every height (`ResultsView.mode`).
      tricks: result.books.map((book) => trickRunCounts(nameFor(book.seat), book)),
      mode: 'trickRunCouch',
      notes,
    };
  }

  /**
   * The player chose Knockabout — M14.
   *
   * **The entrance is always on the title screen** (§13 q13), so this is
   * reached on worlds that carry nothing to hit, and what happens then is not a
   * shrug: it opens the fresh-route panel with a line saying what the mode
   * needs. That is `no-route`'s shape — name the fix, do not apologise, never
   * silently swap the world for one that would have worked — and it is why the
   * button is not simply hidden. A control that appears and disappears is a
   * mode nobody learns exists.
   *
   * §13 q21 makes a target-free generated route legal rather than a world to
   * throw away, so this path is a real one and not only a slice-and-proving
   * -ground case.
   *
   * **A second refusal with the same shape since M37's repair pass** (§37.4).
   * A bout of three or four is stood on a pack `simulation/groupSpawn.ts`
   * proposes and validates *as a whole*, and that file deliberately has no
   * fallback — "the caller is the only thing that can decide what *this world
   * cannot hold a bout* should look like". This is the caller deciding, and
   * §37.4 leaves it no choice of answer: *"do not … run the existing
   * independent-slot fallback N times: two accepted individual slots can be
   * the same slot"*, and *"never accept the current overlapping-base fallback
   * for a bout"*. So a refused world does not arm a bout on the duel line — it
   * arms nothing, moves nobody, and names the fix on the routes panel exactly
   * as a world with nothing to hit does.
   *
   * Phase 2 measured 174/174 packs accepted across every shipped producer and
   * a 24-seed sweep, so no world this game ships takes this door; it is
   * reached in the specs by driving the real producer to a real refusal
   * (`setGroupSpawnSeparationScale`).
   */
  private enterKnockabout(): void {
    // **A refusal that cannot be shown is still a refusal, and it writes
    // nothing** — the repair pass, §37.8 item 2. `openRoutes` now reports
    // whether the panel actually opened, and both refusals below fall silent
    // when it did not. Pause/results mode switches generate a compatible
    // course first, then arrive here through the normal entrance.
    //
    // **The results card is left silent on purpose.** Its *Ride it again* is
    // the only edge that arrives here, and it can only be refused on a world
    // that has just finished hosting this exact room — pack acceptance is a
    // property of the world and the seat count (Phase 2: 174/174), and the one
    // results edge that swaps the world, New route, lands in `freeRide`. So
    // the branch is unreachable on shipped content and a greyed *Ride it
    // again* would be a control explaining a state no player can be in; what
    // matters is that the press leaves no stale line behind for the next
    // panel. The spec *"a refused bout writes nothing on the one card that
    // cannot open the routes panel"* drives it with the QA bridge.
    if (this.targets.count === 0) {
      if (this.openRoutes('knockabout')) this.setRouteStatus({ kind: 'needs-targets' });
      return;
    }

    // **Drawn before anything is written**, which is what makes the refusal
    // cost nothing: the two statements below reset every target and the run's
    // clock, and a door that refused after them would leave the world half
    // rebuilt behind a panel the player did not ask for.
    const drawn = this.drawGroupPack();
    if (drawn !== null && !drawn.ok) {
      if (this.openRoutes('knockabout')) {
        this.setRouteStatus({ kind: 'needs-room', count: this.seatCount });
      }
      return;
    }

    // Every target back up, and the run's own clock at zero. A fresh run on the
    // same world, which is not the same thing as a reload — the plan is
    // immutable and standing is what a target is when a world is built.
    this.targets.reset();
    this.renderer.resetTargets();
    this.knockaboutSeconds = 0;
    this.takeSteering();
    this.clearLastResults();
    this.chaseRoom.abandon();
    this.trackDay.abandon();
    // A race belongs to the circuit, and a fight is not one (see
    // `startChallenge` for why this line exists on all three entrances).
    this.race.abandon();
    this.resultsIn = 0;
    // **Which referee this run answers to, decided once, here** — M26 Phase 4
    // (§26.5), widened to the whole couch by M37 (§37.3). Seat count and
    // nothing else: two, three or four riders are a match, one rider is the
    // route-clearing run this mode has always been, and the second referee is
    // simply never armed for it. `>= 2` since q94 was reopened — a third seat
    // is six directed pairs rather than a different question (§37.1).
    //
    // **Only three and four count down** (q170). Two is the regression
    // contract: the two-player match starts the instant it is armed, and
    // `slotSpacing` plus the m26 specs read the phase on the arming tick. The
    // duration is handed over rather than read by the referee, so one call site
    // decides which rooms count.
    //
    // **The count is real from Stage B on**: `matchFrozen` holds every seat's
    // controller above `EucController.step` while it runs, `handleMatchEvent`
    // plays the room's cue and `buildHudModel` announces it in seat 0's pane.
    this.abandonMatch();
    // `couchSession` since M39 Part P: the predicate a couch match's
    // no-record rule is asked by (a match files nothing; `finishKnockabout`,
    // which files, is reached only with the referee idle).
    if (this.couchSession) {
      this.match.arm(this.seatCount, this.seatCount >= 3 ? KNOCKABOUT.countdownSeconds : 0);
    }
    // **Then the pack, before anybody is stood anywhere** — M37 §37.4, q170.
    // The draw itself happened at the top, because a refused world must not
    // reach a single one of the statements above; what happens here is the
    // *commit*, after `arm` because the group start is a property of the bout
    // `arm` begins, and before `resetSeats` two statements down, which is the
    // call that actually puts every rider on their slot through
    // `spawnForSeat`. Three and four only (`drawGroupPack` answers null
    // otherwise): two keeps the duel spacing that is its regression contract,
    // and one rider is not a bout.
    this.matchPlacement = drawn !== null && drawn.ok
      ? {
        spawns: drawn.spawns,
        seed: drawn.seed,
        candidate: drawn.candidate,
        minPairClearance: drawn.minPairClearance,
      }
      : null;
    // Deliberately **not** `resetChallengeRider`: there is no start gate to run
    // up to. Knockabout begins where the world begins, which is also what makes
    // "ride it again" mean the same thing every time.
    //
    // **Every seat**, and byte-identical for one: `resetSeats` is a loop over
    // `resetRider`, whose no-argument form was seat 0's. A guest left standing
    // wherever the free ride ended is not a fight starting fairly.
    //
    // **And it is what takes the paddles out of everybody's hands.** This
    // method used to cancel `this.seats[0].paddle` explicitly, three lines
    // above — a singleton §26.6 named for this phase, and one that turned out
    // to be redundant in both numbers: `resetRiderTo` cancels the swing of the
    // rider it teleports, and always has, so the explicit line could not be
    // falsified even after it was made plural. It is gone, and the spec that
    // was written for it now points at the loop that actually owns the rule.
    this.resetSeats();
    this.setRoutePurpose('ride');
    this.goTo('knockabout');
  }

  /**
   * Stand the referee down and forget where its riders were standing.
   *
   * **One call instead of two, everywhere the match ends** — M37 §37.4. The
   * pack is bout state exactly as the tallies are, and §37.3 asks for every
   * piece of it to clear "through the normal lifecycle"; pairing the two here
   * is what makes that true at the five existing `match.abandon` seams (the
   * three mode entrances, the world swap and `enterState`'s stand-down block)
   * without a sixth owner having to remember.
   *
   * `spawnForSeat` also refuses a pack while the referee is idle, so this is
   * belt and braces on the read side — but the QA snapshot reports the seed,
   * and a stale seed on a screen where no bout is running would be a report
   * of something that is not happening.
   */
  private abandonMatch(): void {
    this.match.abandon();
    this.matchPlacement = null;
  }

  /**
   * Draw this bout's group start — M37 §37.4, q170.
   *
   * **Three and four only, once per bout, atomically.** The producer is handed
   * plain data and the live sampler and hands back the *whole* proposed pack
   * or a refusal; nothing here places anybody, because `resetSeats` two lines
   * after the call site is what stands every rider on the slot `spawnForSeat`
   * reads out of the accepted pack.
   *
   * **The seed is the world plus the bout's ordinal**, which is what makes it
   * both fresh and reproducible: a new bout draws a new ring, and the same
   * world replayed from a fresh boot draws the same one, so a spec can check
   * the pack against a real paddle instead of against a screenshot. It is
   * deliberately not the route generator's stream (§37.4) and deliberately not
   * `Math.random`.
   *
   * **The refusal places nobody** — the repair pass, §37.4. This used to leave
   * `matchPlacement` null and let `spawnForSeat` fall through to the
   * independent slot producer once per seat, which is the thing §37.4 names
   * twice: *"do not … run the existing independent-slot fallback N times: two
   * accepted individual slots can be the same slot"*, and *"never accept the
   * current overlapping-base fallback for a bout"*. Both failures are real
   * rather than theoretical — `spawnSlots.test.ts` drives the shipped
   * `spawnSlot` to hand seats 1 and 2 the *same* point at
   * `DUEL_LATERAL_METRES`, and to hand both of them the plan's own spawn. So
   * the refusal now goes back to `enterKnockabout`, which arms nothing and
   * sends the room to the routes panel.
   *
   * Phase 2 measured 174/174 packs accepted across every shipped producer and
   * a 24-seed sweep at both counts and three seeds, so no world this game
   * ships reaches the refusal; the specs reach it by making the real producer
   * really refuse (`setGroupSpawnSeparationScale`).
   */
  private drawGroupPack(): GroupSpawnResult | null {
    if (!GROUP_SPAWN_COUNTS.includes(this.seatCount)) return null;

    this.boutOrdinal += 1;
    // The world, the route's own seed and which bout of this session it is.
    // `levelPlan.id` alone would repeat across two generated routes built from
    // different seeds; `seed` alone is empty on the slice and the proving
    // ground.
    const pack = this.groupPackFor(
      `${this.levelPlan.id}|${this.seed}|${this.seatCount}|${this.boutOrdinal}`,
    );
    if (pack === null) return null;
    this.packFits = { key: this.packFitKey(), fits: pack.ok };
    if (!pack.ok) {
      // Once per session, with the measurements that refused it — a warning
      // per bout on a world that cannot host one would be a console nobody
      // reads. The routes panel carries the same fact for the player.
      if (!this.packRefusalWarned) {
        this.packRefusalWarned = true;
        console.warn(
          `M37: no group start fits ${this.levelPlan.id} at ${this.seatCount} seats `
          + `after ${pack.tried} candidates; the bout is refused. `
          + `Refusals: ${pack.refused.map((entry) => `#${entry.candidate} ${entry.reason}`).join('; ')}`,
        );
      }
    }
    return pack;
  }

  /**
   * The producer call itself, in one place — M37 §37.4.
   *
   * Entrances, menu availability and prospective course validation all use
   * this producer with the same live weapon and the requested world.
   */
  private groupPackFor(seed: string, plan: LevelPlan = this.levelPlan): GroupSpawnResult | null {
    if (!GROUP_SPAWN_COUNTS.includes(this.seatCount)) return null;
    return groupSpawns(
      plan.spawn,
      this.seatCount,
      plan === this.levelPlan ? this.terrain : new PlanTerrainSampler(plan),
      seed,
      groupObstaclesFrom(plan),
      // Off the real weapon, never a copied 2.15 m: one expression computes
      // the bound and both the producer and its tests read it.
      this.groupSeparationMetres(),
    );
  }

  /**
   * How far apart this room's bout must stand any two riders, metres.
   *
   * **One expression, because two readers ask about it** — the producer call
   * above and the memo key below. `groupSpawnSeparationScale` is 1 in the game
   * and is never anything else outside a spec (see
   * `setGroupSpawnSeparationScale`); the paddle is the live one, which is the
   * whole reason the key has to name this number rather than the scale.
   */
  private groupSeparationMetres(): number {
    // Match aimAt's live hit sphere; F4 can enlarge it independently of the
    // paddle. The same separation also invalidates the pack-fit memo.
    return groupSeparation(this.seats[0].paddle, this.tuning.get('CHASE.riderHitRadius'))
      * this.groupSpawnSeparationScale;
  }

  /** The world, the room width and the weapon a `packFits` answer belongs to. */
  private packFitKey(): string {
    // **The weapon is in the key** — the repair pass. The question this memo
    // caches is asked with the *live* paddle, and `PADDLE.reach` is a
    // registered F4 row (0.8–2.2 m) that `applyTuning` pushes straight onto
    // that paddle without coming anywhere near here. A key that named only the
    // QA scale let the greyed control and `switchCouchRide`'s guard hold two
    // different opinions about the same room the moment the slider moved —
    // and a stale `true` is exactly the press that changes `couchRide`, gets
    // refused by `enterKnockabout`, and switches nothing. The separation term
    // subsumes the scale, because the product is what the producer is handed.
    return `${this.levelPlan.id}|${this.seed}|${this.seatCount}|${this.groupSeparationMetres()}`;
  }

  /**
   * Can this world hold a bout for the room that is on the couch? — the door
   * half of the refusal, M37 §37.4.
   *
   * **Memoised, and the pause card asks it once per state transition** — not
   * once a frame, which is what this said before the repair pass: the search
   * is thirty-two validated candidates, around ten milliseconds cold, and
   * `couchBlockReason` also checks it when a mode is requested. The answer cannot
   * change without the world, the room's width or the weapon changing:
   * `groupSpawns` reads its seed *only* through `groupSeatDeal`, which renames
   * the points of an already-accepted layout, so acceptance is a property of
   * the world, the count and the separation and not of the bout. The key
   * carries all three (`packFitKey`), so a new route, a new chair **or a moved
   * reach slider** re-asks it.
   *
   * One and two are always true here: they are not group starts, and the duel
   * spacing they keep is the regression contract m26 pins.
   */
  private matchPackFits(): boolean {
    if (!GROUP_SPAWN_COUNTS.includes(this.seatCount)) return true;
    const key = this.packFitKey();
    if (this.packFits !== null && this.packFits.key === key) return this.packFits.fits;
    const pack = this.groupPackFor(`${key}|fit`);
    const fits = pack !== null && pack.ok;
    this.packFits = { key, fits };
    return fits;
  }

  /**
   * Make the group search refuse — **the QA bridge and nothing else**.
   *
   * `spawnSecondRider`'s discipline exactly: no URL parameter, no menu, no
   * option. It exists because the refusal door is unreachable on every world
   * this game ships (Phase 2: 174/174 accepted), and a door with no test is a
   * door nobody can trust; scaling the required separation drives the **real**
   * producer through its real bounded search to a real refusal, rather than
   * stubbing the answer.
   */
  setGroupSpawnSeparationScale(scale: number): void {
    this.pausedView.invalidate('bridge');
    if (!Number.isFinite(scale) || scale <= 0) return;
    this.groupSpawnSeparationScale = scale;
    this.packFits = null;
  }

  /**
   * One fixed step of the Knockabout run — M14.
   *
   * The clock and the ending, and nothing else: the swings themselves are
   * `stepPaddle`, which runs in every ride state because the paddle is a
   * property of whoever is carrying one rather than of the mode.
   *
   * **A run ends when the last target is down.** There is no timer to run out
   * and no finish line to cross — §13 q14 makes elapsed a number that is shown
   * and counts zero — so the only two ways out are clearing the route and
   * choosing to stop, which is the pause menu's quit.
   *
   * **The guard on the first line is also how a count is paused** — M37
   * §37.4, and it is `stepRace`'s answer to the same question (`stepTrackDay`
   * returns on its own app state for the same reason). A pause moves the app
   * state, so the referee is simply not stepped: its phase, its remaining
   * seconds and the number it last showed are all untouched, and resuming
   * carries on from exactly where it stopped. No new code, and nothing that
   * can disagree with the screen.
   */
  private stepKnockabout(stepSeconds: number): void {
    if (this.appState.current !== 'knockabout') return;

    if (this.resultsIn > 0) {
      this.resultsIn -= stepSeconds;
      if (this.resultsIn <= 0) {
        this.resultsIn = 0;
        this.goTo('results');
      }
      return;
    }

    // **A decided bout reaches its card even if the delay was taken from it**
    // — M37 Phase 5's repair, and `stepChallenge`'s own comment is the record
    // of the same shape happening once before.
    //
    // `R` inside the delay is the most ordinary thing a beaten player does, and
    // `stepSeat`'s reset branch zeroes `resultsIn` for every seat — correctly,
    // because in a timed run `R` *restarts the run* and the card belongs to the
    // run being thrown away. A match has no restart to arm: the delay simply
    // vanished, the referee stayed `ended`, and the block below cannot rescue
    // it (`KnockaboutMatch.step` answers an ended match with a quiet step, so
    // `outcome.ended` is false and `finishMatch` never runs again). The room
    // was left in `knockabout` with paddles equipped, nothing scoring and no
    // card, and only the pause menu could get out of it.
    //
    // Read off the referee's own phase rather than off who pressed what, so it
    // holds for any future path that spends the delay early, and placed here
    // rather than in the reset branch so a timed run's `R`, the chase's and the
    // race's all keep the behaviour they have. `lastMatch` was frozen by
    // `finishMatch` on the ending step, so the card this shows is the one the
    // delay was going to show.
    if (this.match.phase === 'ended') {
      this.goTo('results');
      return;
    }

    // **The match, when there is one** — M26 Phase 4. Asked of the referee's
    // own phase rather than of the seat count a second time: one place decides
    // which referee a run has (`enterKnockabout`), and everywhere else reads
    // the answer off the object that was armed.
    //
    // A couch match does **not** end when the last disc falls. Discs are a side
    // tally that can never decide it (q76), so the route running out of
    // scenery leaves two riders with nothing to do but fight, which is the
    // mode's own name for what it is about.
    if (this.match.phase !== 'idle') {
      // `phase`, not `state.phase`: this runs every fixed step and the rest of
      // the card — the scores, the places, the leaders — would be built and
      // thrown away to compare one string.
      //
      // **The step's other facts, dispatched exactly as the race's are** —
      // M37 §37.4. `MatchEvent` carries `RaceEvent`'s fields and `MatchStep`
      // carries the ending beside them, so this is `stepRace`'s three lines
      // with one referee swapped: events first, the ending after, and the
      // ending is `MatchStep.ended` rather than a phase compared twice.
      const outcome = this.match.step(stepSeconds);
      for (const event of outcome.events) this.handleMatchEvent(event);
      if (outcome.ended) this.finishMatch();
      return;
    }

    this.knockaboutSeconds += stepSeconds;
    if (this.targets.struckCount < this.targets.count) return;
    this.finishKnockabout();
  }

  /**
   * A countdown tick or the release — M37 §37.4 (q170).
   *
   * **`handleRaceEvent`'s `count` and `go` branches, for the bout**, and
   * deliberately the same cues: §37.4 asks for the race's 3-2-1-GO convention
   * rather than a second one, so this reuses `audio.raceCount` / `audio.raceGo`
   * and the HUD's existing count element. One room cue per event, not one per
   * pane — the event carries `seat: -1` and this runs once per step.
   *
   * **GO is the release, and everything a held count could have arranged is
   * dropped here**:
   *
   *   - `router.clearPending()` — the fourth menu-boundary door. Every seat's
   *     intent was replaced with neutral through the freeze, but a one-shot
   *     latched during it is still sitting in its buffer, and a hop or a swing
   *     that fires on the first live step is a jump-start nobody pressed for.
   *     A button *held* through the count therefore buys nothing at GO; the
   *     existing held-input convention applies from the release onward, which
   *     is the same answer the race gives.
   *   - every seat's `paddle.cancel()` — the reseed. A paddle cannot have
   *     swung during the count (`stepPaddle` never ran), so this is the belt
   *     to the braces: `cancel` clears the phase, the elapsed, the head speed,
   *     the travel and the arc's seed, so no bout can begin holding a sweep
   *     that belongs to the last one.
   *   - the contact history, cleared for the same reason and already empty for
   *     it (`stepContact` clears on every frozen step).
   *   - `cancelOneFootPoses()` — any dwell a held input began, M36 §36.5's
   *     fifth door.
   *
   * `ended` is not read here: `MatchStep.ended` is the fact `finishMatch`
   * hangs off, one line above the call to this method.
   */
  private handleMatchEvent(event: MatchEvent): void {
    if (event.kind === 'go') {
      this.router.clearPending();
      for (const seat of this.seats) seat.paddle.cancel();
      this.clearContactHistory();
      this.cancelOneFootPoses();
      this.audio.raceGo();
      return;
    }
    if (event.kind === 'count') this.audio.raceCount();
  }

  /**
   * The referee's decision alone, on a step that is about to be cut short —
   * M37 §37.3's repair of the `worldReset` seam.
   *
   * Called from exactly one place: above `Game.step`'s early return for seat
   * 0's respawn, after `spendRiderStrikes` has handed this step's knockdowns
   * over. `stepKnockabout` cannot be hoisted there wholesale, because it also
   * ages `knockaboutSeconds` and the results delay and a reset step integrates
   * nothing; what must not wait a tick is the *decision*, because the tallies
   * it reads are already final for this step and one more tick of collecting
   * can change who wins.
   *
   * `step(0)` and not `step(stepSeconds)`: `KnockaboutMatch` adds the seconds
   * only while the match is running and not ending, so a zero leaves its clock
   * exactly where the skipped step would have left it, and a step that earned
   * no credit is `QUIET_STEP`. The two-seat tick is therefore byte-identical —
   * at two riders every pair involves seat 0, whose own exchanges the batch
   * has already voided, so nothing can be recorded on a tick seat 0 reset on.
   *
   * **`running` and not merely "armed"**: a counted room refuses every
   * knockdown, so there is nothing to decide during it, and stepping the count
   * here would consume a `count` event on a step that integrates nothing.
   */
  private decideMatchAfterStrikes(): void {
    if (this.appState.current !== 'knockabout') return;
    if (this.resultsIn > 0) return;
    if (this.match.phase !== 'running') return;
    if (this.match.step(0).ended) this.finishMatch();
  }

  /**
   * Somebody reached five — M26 Phase 4 (q76, q77).
   *
   * `finishKnockabout`'s counterpart with the store cut out of it: §25.6's
   * couch rule holds, so nothing here submits a record and nothing consults
   * one. The card still gets its pause, because the fifth knockdown is the
   * payoff and a dialog on that frame steals the moment the winner just
   * earned.
   */
  private finishMatch(): void {
    this.lastMatch = this.match.result();
    this.resultsIn = CHALLENGE.resultsDelaySeconds;
  }

  /** The last target went down. Score it, offer it, and show the results. */
  private finishKnockabout(): void {
    const result = {
      struck: this.targets.struckCount,
      total: this.targets.count,
      seconds: this.knockaboutSeconds,
    };
    this.lastKnockabout = result;
    this.lastKnockaboutWasRecord = false;

    // A probe session changes the course without changing its id, so a best set
    // on one would be filed against a world nobody else can ride. One
    // chokepoint, shared with the timed run's three.
    //
    // **And a couch files nothing**, asked of the records' one predicate
    // (M39 Part P, §39.6b.3b): a couch session arms the match instead and
    // never reaches this, and the rule is stated where the record is written.
    if (!this.probing && !this.couchSession) {
      const candidate: KnockaboutRecord = {
        levelId: this.recordWorldId,
        struck: result.struck,
        total: result.total,
        seconds: result.seconds,
        setAt: new Date().toISOString(),
      };
      this.lastKnockaboutWasRecord = this.knockaboutRecords.submit(candidate);
    }

    // The same pause the finish line gets, and for the same reason: the last
    // target going down is the payoff, and a results dialog on that frame
    // steals the moment the player just earned.
    this.resultsIn = CHALLENGE.resultsDelaySeconds;
  }

  /**
   * A finished Knockabout run, as words — M14, §13 q14.
   *
   * **The score is targets struck out of the total, elapsed is shown and counts
   * zero, and a miss costs nothing.** All three are the owner's answer, and the
   * third is why there is no "missed" row and no per-target line: the recorded
   * rule against scolding a player for exploring cut the "Missed: Park gate"
   * line at M10, and a results screen listing what you did not hit is that line
   * twelve times over.
   *
   * The rows are the two facts a player wants and nothing else. Formatting is
   * upstream, like every other number that reaches this screen, so the HUD's
   * clock and this total cannot disagree about what 92.005 seconds looks like.
   */
  /**
   * A finished couch match, as words — M26 Phase 4 (q76, q77, §26.5).
   *
   * **The card names the winner**, which is the whole of what q77 asked for
   * once records were ruled out. The two big numbers are the two players'
   * knockdowns rather than a run and a best, because there is no best: nothing
   * about a couch session reaches storage, so a "Best" column would be an empty
   * promise in the one mode that deliberately keeps nothing.
   *
   * Discs get a row and never a headline. They are a side tally with per-seat
   * credit — the field is worth riding and it cannot win a fight — and putting
   * them beside the knockdowns rather than above them is that decision written
   * where a player can see it.
   *
   * `Player 1` and `Player 2` are the join panel's own words, so the screen
   * that ends a match calls the two of you what the screen that started it did.
   *
   * **A draw is an ending with no winner in it** — q86, answered 2026-08-28.
   * `MatchResult.winner` is null when two riders reached the target on the
   * same fixed step, and the card says so and says why: a heading nobody's
   * name is in reads as a bug unless the screen explains itself.
   */
  private buildMatchResults(result: MatchResult): ResultsView {
    // **Three and four are a different card, not a wider one** — M37 §37.5.
    // Branching here rather than generalising the builder is deliberate: the
    // two-seat card is a shipped screen with its own specs and its own words
    // (`Player 1` / `Player 2`, the en-dash rows, "You both got there on the
    // same swing"), and §37.5 says to keep its behaviour. A single builder
    // covering both would be one expression per field deciding which game it
    // was describing.
    if (result.seats >= 3) return this.buildGroupMatchResults(result);
    const scores = result.scores;
    const winner = result.winner;
    const notes: string[] = [];
    if (this.levelId === 'generated') notes.push(`Route seed ${this.seed}`);
    // **Why nobody won**, and only when nobody did. A draw is rare enough that
    // a player who sees one has never seen one before, which is exactly when a
    // results screen owes an explanation rather than a number.
    if (winner === null) notes.push('You both got there on the same swing');
    // Said out loud rather than left to be discovered. The single-player card
    // talks about personal bests on this same screen, so a match that says
    // nothing would read as a match whose record failed to save.
    notes.push('Two-player matches are not saved');

    return {
      heading: winner === null ? 'Match drawn' : `Player ${winner + 1} wins`,
      isRecord: false,
      totalCaption: 'Player 1',
      bestCaption: 'Player 2',
      total: `${scores[0]?.knockdowns ?? 0}`,
      best: `${scores[1]?.knockdowns ?? 0}`,
      deltaToBest: '',
      ahead: false,
      // Not "Splits / Checkpoint / Time / vs best", which is what this table
      // said until 2026-08-28 — see `ResultsTable`. Nothing here is a
      // checkpoint, none of the three figures is a time, and a couch match is
      // the one mode with no best to be measured against.
      table: { caption: 'Match summary', label: 'Result', value: 'This match', delta: '' },
      rows: [
        {
          label: `Knockdowns (first to ${result.target})`,
          time: scores.map((score) => score.knockdowns).join(' – '),
          delta: '',
          ahead: false,
        },
        {
          label: 'Targets struck',
          time: scores.map((score) => score.discs).join(' – '),
          delta: '',
          ahead: false,
        },
        {
          label: 'Time taken',
          time: formatRunTime(result.seconds),
          delta: '',
          ahead: false,
        },
      ],
      notes,
    };
  }

  /**
   * A finished bout of three or four, as words — M37 §37.5 (q168, q169).
   *
   * **The table is the scoreboard and the heading is the outcome.** At two
   * seats the card's two big figures could *be* the scoreboard; at four they
   * cannot, so the rows carry Place, Rider, Knockdowns and Targets — §37.5's
   * four columns, on the surface M27 Phase 4 already grew a fourth column for
   * — and the summary above them says what the bout was rather than repeating
   * what the table says.
   *
   * **A draw names the riders who drew, and only them.** `tiedLeaders` is the
   * seats sharing the top tally and is empty whenever there is a winner (q168),
   * so a 5/5/2 says two names and never three; "You both got there on the same
   * swing" is the two-seat card's sentence and is wrong here in both halves —
   * there may be three of them, and they are not all "you".
   *
   * **Elapsed is a note, not a headline.** §37.5 asks for it as a small "Time
   * taken" fact; the notes are this card's small facts, and a third big figure
   * would put the clock in the same type as the thing that decided the bout.
   */
  private buildGroupMatchResults(result: MatchResult): ResultsView {
    const names = this.matchRosterNames(result.seats);
    const nameFor = (seat: number): string => names[seat] ?? `Player ${seat + 1}`;

    // Seat order in, place order out — the ranking is the referee's (q169) and
    // the seat is the tie-break, which is `updateIdlePane`'s rule on the other
    // surface that ranks these same riders.
    const rows = result.scores
      .map((_score, seat) => seat)
      .sort((a, b) => (result.places[a] ?? a + 1) - (result.places[b] ?? b + 1) || a - b)
      .map((seat) => ({
        label: `${result.places[seat] ?? seat + 1}. ${nameFor(seat)}`,
        time: `${result.scores[seat]?.knockdowns ?? 0}`,
        // Nothing on this card is compared against anything (q77), so the third
        // column stays empty and `data-compare` stays false — the widths follow
        // from that, in the stylesheet.
        delta: '',
        extra: `${result.scores[seat]?.discs ?? 0}`,
        ahead: result.winner === seat,
      }));

    const best = result.scores.reduce((most, score) => Math.max(most, score.knockdowns), 0);
    const notes: string[] = [];
    if (this.levelId === 'generated') notes.push(`Route seed ${this.seed}`);
    notes.push(`Time taken ${formatRunTime(result.seconds)}`);
    if (result.winner === null) {
      // Explicitly, by name, in the order the referee lists them. An Oxford-less
      // "and" for the last pair because the note is a sentence somebody reads
      // out loud across a sofa.
      const tied = result.tiedLeaders.map(nameFor);
      const who = tied.length <= 1
        ? tied.join('')
        : `${tied.slice(0, -1).join(', ')} and ${tied[tied.length - 1]}`;
      notes.push(`${who} finished level on ${best} knockdowns`);
    }
    // The two-seat card says "Two-player matches are not saved"; this one has
    // three or four people on it, and §37.5 asks for the room's own word.
    notes.push('Couch matches are not saved');

    return {
      heading: result.winner === null ? 'Match drawn' : `${nameFor(result.winner)} wins`,
      isRecord: false,
      // **Not the outcome, which the heading and the table already carry.** The
      // race card's pair is the same shape — the two rules the run was held
      // under (`Laps`, and the winner's clock) rather than a second printing of
      // the finishing order.
      totalCaption: 'Riders',
      bestCaption: 'Knockdowns to win',
      total: `${result.seats}`,
      best: `${result.target}`,
      deltaToBest: '',
      ahead: false,
      table: MATCH_TABLE,
      rows,
      notes,
    };
  }

  private buildKnockaboutResults(
    run: { struck: number; total: number; seconds: number },
  ): ResultsView {
    const best = this.probing ? null : this.knockaboutRecords.best(this.recordWorldId);
    // The score to compare against is the one standing *before* this run. On a
    // record run the store already holds this run, so the comparison has to come
    // off the run itself rather than off the store.
    const previous = this.lastKnockaboutWasRecord ? null : best;
    const notes: string[] = [];
    if (this.levelId === 'generated') notes.push(`Route seed ${this.seed}`);
    if (this.probing) notes.push('Diagnostic run — personal best not saved');
    else if (!this.knockaboutRecords.persistent) {
      notes.push('This browser is not keeping personal bests');
    }
    const otherStruck = this.otherSteeringBest((books) => {
      const row = books.knockabout.best(this.recordWorldId);
      return row === null ? null : `${row.struck} of ${row.total}`;
    });
    if (otherStruck !== null) notes.push(otherStruck);

    return {
      heading: this.lastKnockaboutWasRecord ? 'New record' : 'Route cleared',
      isRecord: this.lastKnockaboutWasRecord,
      totalCaption: 'This run',
      bestCaption: 'Best',
      total: `${run.struck} of ${run.total}`,
      best: previous === null ? '—' : `${previous.struck} of ${previous.total}`,
      deltaToBest: previous === null || previous.struck === run.struck
        ? ''
        : `${run.struck > previous.struck ? '+' : ''}${run.struck - previous.struck}`,
      ahead: previous !== null && run.struck > previous.struck,
      // The two big numbers above are compared; these two are not, so the
      // third column has no heading over its blanks.
      table: { caption: 'Run summary', label: 'Result', value: 'This run', delta: '' },
      rows: [
        {
          label: 'Targets struck',
          time: `${run.struck} of ${run.total}`,
          delta: '',
          ahead: false,
        },
        {
          // Shown because a player wants to know, and worth nothing because the
          // owner said so. Naming it "Time taken" rather than "Time" is the
          // difference between a fact and a scoreboard.
          label: 'Time taken',
          time: formatRunTime(run.seconds),
          delta: '',
          ahead: false,
        },
      ],
      notes,
    };
  }


  // ---------------------------------------------------------------------------
  // The chase (M18)
  // ---------------------------------------------------------------------------

  /**
   * Build the chase's world half — M18, and the whole pack's since M39 Part P.
   *
   * Called from the constructor and from `installLevel`, because those are the
   * two places a world arrives and anything built in one and not the other
   * makes the first world of a session behave unlike every world after it.
   *
   * **One route field for the whole pack** (§39.6b.4 "Field construction",
   * q214's first remedy). `buildRouteField` projects the world's blockers and
   * builds the street rings once, and every brain — and this file's own
   * `StreetLoops`, on the field's own ring instances (R-18) — reads that one
   * read-only field: three private builds measured 143 ms against 48 ms shared
   * on the reference Mac (`docs/M39_CHASE.md`, the bench's C4). Then the posts,
   * chosen once from the plan alone and deterministic per seed, so a player
   * learns the town's beat (§39.6b.3 "Posts"); then the pursuers, the tail
   * first. `postStandoffMetres` is read here, so its F4 slider applies from
   * the next world (§2h).
   */
  private installChaseWorld(plan: LevelPlan): void {
    this.chaseRoom.abandon();
    this.abandonMatch();
    for (const parts of this.pursuerParts) parts.paddle.cancel();
    this.pursuers = [];
    this.packBodies = [];
    this.patrolPosts = null;
    this.chaseInput = null;
    this.routeField = null;
    this.copGap = Infinity;
    this.spine = RouteSpine.fromPlan(plan);
    const spine = this.spine;
    if (spine === null) {
      this.streetLoops = new StreetLoops(plan);
      return;
    }
    const field = buildRouteField(spine, plan, this.terrain);
    this.routeField = field;
    this.streetLoops = new StreetLoops(plan, { rings: field.streetRings, mainLengths: field.streetMainLengths });
    this.buildPack(this.packSize, plan, spine, field);
  }

  /**
   * Deal this world a pack of `count` CPU pursuers on its one field — the
   * solo face's `packSize` at every world install, and a couch room's own
   * size at its entrance (`sizePack`, §39.6b.3b "The room"). Zero is a legal
   * pack: beside a human cop the CPU fields nobody.
   *
   * The posts are chosen for the pack's own patrol count, because the ring
   * fractions are (A-5): two patrols stand at the ring's thirds, a 2v2
   * room's one patrol at its half.
   */
  private buildPack(count: number, plan: LevelPlan, spine: RouteSpine, field: RouteField): void {
    this.patrolPosts = null;
    if (count <= 0) {
      this.pursuers = [];
      this.packBodies = [];
      this.chaseInput = { outlaws: [this.outlawFacts], pursuers: [] };
      return;
    }
    const tail = this.buildPursuer(0, 'tail', null, plan, spine, field);
    const pursuers: Pursuer[] = [tail];
    if (count > 1) {
      // Judged by the tail's brain: every brain on this world believes the one
      // field, and a post is a spot a cop is stood on with no run-up — exactly
      // the landing judge's question (§2b.1). The walk's metres are F4's live
      // values (R-20), the stand-off above all, and so is the gradient he can
      // stand still on (QA r2): rolling resistance at the live scale, the
      // same number his parked wheel will be holding against.
      const posts = choosePatrolPosts(plan, spine, field.blockers, this.terrain, count - 1, tail.landing, {
        postStandoffMetres: this.tuning.get('CHASE.postStandoffMetres'),
        trackerGapMetres: this.tuning.get('CHASE.trackerGapMetres'),
        riderHitRadius: this.tuning.get('CHASE.riderHitRadius'),
        streetMargin: CHASE.streetMargin,
        holdSlope: postHoldSlope(this.tuning.get('TERRAIN.rollingResistanceScale')),
      });
      this.patrolPosts = posts;
      for (let index = 1; index < count; index += 1) {
        pursuers.push(this.buildPursuer(index, 'patrol', posts.posts[index - 1] ?? null, plan, spine, field));
      }
    }
    this.pursuers = pursuers;
    this.packBodies = pursuers.map((pursuer) => pursuer.body);
    this.chaseInput = {
      outlaws: [this.outlawFacts],
      pursuers: pursuers.map((pursuer) => pursuer.facts),
    };
  }

  /**
   * One pursuer of this world's pack, dealt into slot `index` — M39 Part P.
   *
   * His wheel is the cop's wheel from birth — his own cutout edge
   * (`COP_WHEEL_TUNING`, 2026-09-22), not only from the next `applyTuning` —
   * and his brain reads the world's one shared field. The slot's paddle,
   * poses and scratch are reused, so nothing here is a per-step cost.
   */
  private buildPursuer(
    index: number,
    role: PursuerRole,
    post: PatrolPost | null,
    plan: LevelPlan,
    spine: RouteSpine,
    field: RouteField,
  ): Pursuer {
    const controller = new EucController(this.terrain, {
      spawn: plan.spawn,
      dynamicWorld: this.populationPort(`cop-${index}`, 'cop'),
      hazards: new HazardField(plan.hazards ?? []),
      softBodies: new SoftBodyField(plan.softBodies ?? []),
      tuning: { ...COP_WHEEL_TUNING },
    });
    this.populationPlacementControllers.set(`cop-${index}`, controller);
    // Sober by data rather than by default — M29 S3. The roster says so for
    // him as for everyone, and the chase's threat never inherits a style
    // because a default happened to be the right one.
    controller.setRideStyle(this.rideStyleFromStore('cop'));
    const brain = new CpuRider(spine, plan, this.terrain, field);
    return {
      ...this.pursuerParts[index],
      index,
      role,
      controller,
      brain,
      // The super tracker's landing judge: the brain's own word on a spot
      // (`CpuRider.landingAllowance`, Codex's M31 QA). Bound once so a return
      // allocates nothing.
      landing: (distance, direction) => brain.landingAllowance(distance, direction),
      post,
      parked: false,
      strikeSwing: -1,
      gap: Infinity,
      placed: false,
      worldPlaced: false,
      returning: false,
    };
  }

  /**
   * How many CPU cops this world's pack holds — the rule at one human,
   * `cpuPackSize(1, false)` (three: q207, "no more Mr Nice Guy"), or
   * `?cops=`'s A/B count.
   */
  private get packSize(): number {
    return this.copsProbe ?? cpuPackSize(1, false);
  }

  /**
   * The tail's controller — M18's `copController`, kept under that name as a
   * read-only alias because `tests/m20.spec.ts` and `tests/m30.spec.ts` reach
   * it through a cast (`controller`'s own argument above: a cast reaches past
   * the compiler, so a deleted property would fail those specs at runtime).
   * Null with no pack.
   */
  get copController(): EucController | null {
    return this.pursuers[0]?.controller ?? null;
  }

  /** The tail's brain — M18's `copBrain`, the same alias for the same casts. Null with no pack. */
  get copBrain(): CpuRider | null {
    return this.pursuers[0]?.brain ?? null;
  }

  /** The tail's pose — M18's `copCurrent`, read through a cast by `tests/m18.spec.ts` and `tests/m26.spec.ts`. */
  get copCurrent(): EucPose {
    return this.pursuerParts[0].current;
  }

  /** The tail's paddle — M18's `copPaddle`, the same casts. Built once and never replaced, as it always was. */
  get copPaddle(): Paddle {
    return this.pursuerParts[0].paddle;
  }

  /**
   * Can this world host a chase? — §13 q26.
   *
   * One expression, and it is a property of the *plan* rather than of the level
   * id: a world can host a chase when its own data states a through line to
   * follow. Generated routes do; the hand-authored city and the proving ground
   * do not, and `RouteSpine.fromPlan` refuses rather than guessing.
   */
  get chaseAvailable(): boolean {
    // **Two conditions, and the second is the owner's rather than the code's.**
    // A spine is what the cop follows, and the hand-authored city produces a
    // perfectly good one — it has six checkpoints and a stitched segment graph
    // like any generated route, so `fromPlan` succeeds there. §13 q26 still says
    // generated routes only, on Knockabout's argument: the mode's pacing, its
    // hazards and its cop were measured on generated routes, and the city is
    // the tuned first impression rather than a place to be chased around.
    return this.spine !== null && this.levelId === 'generated';
  }

  /**
   * The player chose the chase — M18, and `enterKnockabout`'s twin.
   *
   * The entrance is always on the title screen, so this is reached on worlds
   * that cannot host one, and what happens then is Knockabout's answer rather
   * than a shrug: it opens the fresh-route panel with a line saying what the
   * mode needs. Name the fix, do not apologise, never silently swap the world.
   */
  private enterChase(): void {
    // **The venue rule is the solo chase's for the couch too** (§39.6b.3b
    // "The room"): the town or a fresh route. The join panel's entrance and
    // the title's both land on the routes panel's `needs-route` line from
    // here; the pause and results cards' doors build a route first
    // (`switchCouchRide`), because `routes` is not their successor.
    if (!this.chaseAvailable || this.routeField === null) {
      this.openRoutes('chase');
      this.setRouteStatus({ kind: 'needs-route' });
      return;
    }

    this.takeSteering();
    this.clearLastResults();
    this.trackDay.abandon();
    // And the race, for `startChallenge`'s reason.
    this.race.abandon();
    // **And the match, which this entrance alone used to keep** — the repair
    // pass's fourth nit. Every other mode entrance stands the referee down, and
    // `enterState`'s stand-down block does not name `chase`; a bout left
    // counting here would hold `matchFrozen` true for ever while
    // `stepKnockabout` returned on the app state, so no seat would ever be
    // released. Only the QA bridge can reach it (the title screen and the
    // routes panel both abandon first), and a chase carrying a live match was
    // wrong before the count existed as well.
    this.abandonMatch();
    this.resultsIn = 0;
    // **Who is who, then the pack the rule deals that room** — M39 Part P
    // (§39.6b.3b "The room", q207, q215). Solo, the one outlaw against the
    // world's `packSize` (three, or `?cops=`'s count). In a couch, every seat
    // wearing a rider is an outlaw and the seat wearing Officer Dorkins is the
    // cop; the CPU fills the slot with `roomSize − outlaws` cops when nobody
    // picked him, and fields nobody beside a human cop. The CPU never fills
    // anything but the cop slot. Any rig a previous round took out of the
    // world is back in it first.
    this.releaseChaseSeats();
    this.dealChaseRoom();
    this.sizePack(this.chaseIsCouch ? cpuPackSize(this.chaseOutlaws, this.chaseCopSeat >= 0) : this.packSize);
    if (this.chaseIsCouch) {
      // **Every seat, on the room's start** (§39.6b.3b "The start"): the
      // outlaws on the race grid at the spawn, the human cop in the tail's
      // place, the CPU pack behind the rearmost outlaw and at its posts.
      this.placeChaseGrid();
    } else {
      // Deliberately **not** `resetChallengeRider`: there is no start gate to
      // run up to, and the chase begins where the world begins — which is
      // also what makes "ride it again" mean the same thing every time. The
      // reset stands the pack where a round begins (`placePackAtStart`).
      this.resetRider();
    }
    this.armChaseRoom();
    this.setRoutePurpose('ride');
    this.goTo('chase');
  }

  /**
   * The outlaws in this round — the solo face's one (§39.6b.3), or every seat
   * of a couch room but the cop's (§39.6b.3b). Everything below is written
   * for the room it is handed.
   */
  private get chaseOutlaws(): number {
    return this.chaseOutlawSeats.length;
  }

  /**
   * Who is who in this round — M39 Part P (§39.6b.3b "The room", q215).
   *
   * **The role is read off the rig, never stored** (`seatRole`): the seat
   * wearing Officer Dorkins is the cop, and every other seat is an outlaw
   * whose index is its order among the outlaws — outlaw k is not a seat index
   * (§2a.1), which is why the two maps live here. Solo, the map is seat 0 as
   * outlaw 0 and nothing else, whatever the couch fields say.
   *
   * `chaseIsCouch` is `couchSession`, asked once here so every rule that
   * differs by face reads the answer the round was armed with.
   */
  private dealChaseRoom(): void {
    const couch = this.couchSession;
    this.chaseIsCouch = couch;
    this.chaseSeatOutlaw.fill(-1);
    this.chaseOutlawSeats.length = 0;
    this.chaseCopSeat = -1;
    if (!couch) {
      this.chaseOutlawSeats.push(0);
      this.chaseSeatOutlaw[0] = 0;
      return;
    }
    // **A full room has no chair for the CPU** (§39.6b.3b "The room": at most
    // `roomSize` bodies, one cop slot). Four humans with nobody on Officer
    // Dorkins would be four outlaws and a CPU cop in a room of four — a room
    // the rule cannot seat and the referee refuses. A refused Start would be
    // a control that does nothing, so the last seat to sit down is dealt the
    // cop instead, through both places at once (the card and the rig, §25.5),
    // before anything else is written; he reads "The cop" on the panel from
    // then on, and any seat may take him on the wheel next time.
    const seated = this.seats.some((rider) => seatRole(rider.character) === 'cop');
    const last = this.seats.length - 1;
    if (!seated && this.seats.length >= CHASE.roomSize && last >= 1) {
      this.setGuestCharacter(last, 'cop');
      this.dressSeat(this.seats[last], 'cop');
      this.updateCouchPanel();
    }
    for (let seat = 0; seat < this.seats.length; seat += 1) {
      if (seatRole(this.seats[seat].character) === 'cop' && this.chaseCopSeat < 0) {
        this.chaseCopSeat = seat;
        continue;
      }
      this.chaseSeatOutlaw[seat] = this.chaseOutlawSeats.length;
      this.chaseOutlawSeats.push(seat);
    }
  }

  /**
   * Re-deal this world's pack at the room's size, if it is not that size
   * already — M39 Part P (§39.6b.3b "The room").
   *
   * `installChaseWorld` deals the solo face's pack with every world, so a
   * solo round finds it built and this changes nothing. A couch room of two
   * outlaws rides two cops, three outlaws one, and a human cop none, and each
   * of those is dealt here on the world's one shared field (so it costs the
   * brains and their controllers, never a field). The live F4 values reach
   * the new controllers and brains through `applyTuning`, the one push every
   * fresh world already takes.
   */
  private sizePack(count: number): void {
    if (this.pursuers.length === count) return;
    const spine = this.spine;
    const field = this.routeField;
    if (spine === null || field === null) return;
    for (const parts of this.pursuerParts) parts.paddle.cancel();
    this.buildPack(count, this.levelPlan, spine, field);
    this.applyTuning();
  }

  /**
   * Stand every seat where a couch chase begins — M39 Part P (§39.6b.3b "The
   * start", R-22).
   *
   * **The outlaws take the race grid's slots on the spine at the spawn**,
   * rotated one place per round as the race's grid is (`placeRaceGrid`), so
   * nobody starts on the front row twice before everybody has. A one-outlaw
   * room keeps the plain spawn, as the solo face does (R-22). **The human cop
   * takes the tail's place**, `spawnGapMetres` behind the rearmost outlaw,
   * stopped — the same spot the CPU tail is stood on (`placePackAtStart`),
   * which follows. Every seat goes through `resetRiderTo`, so each one's
   * camera, HUD dwell and swing are reset with it: `resetSeats`' promise,
   * kept on the room's own slots.
   */
  private placeChaseGrid(): void {
    const spawn = this.levelPlan.spawn;
    const line = { centre: spawn.position, headingY: spawn.headingY };
    const outlaws = this.chaseOutlawSeats.length;
    // The outlaws are one batch (`placeSeatGroup`, MI-2), then the human cop
    // behind wherever they actually stand.
    const grid: { seat: RiderSeat; spawn: Spawn }[] = [];
    for (let k = 0; k < outlaws; k += 1) {
      const rider = this.seats[this.chaseOutlawSeats[k]];
      if (rider === undefined) continue;
      grid.push({ seat: rider,
        spawn: outlaws === 1 ? spawn : raceGridSlot(line, (k + this.chaseGridRotation) % outlaws, this.terrain) });
    }
    this.placeSeatGroup(grid);
    this.chaseGridRotation = (this.chaseGridRotation + 1) % Math.max(1, outlaws);
    const cop = this.seats[this.chaseCopSeat];
    if (cop !== undefined) {
      this.placeSeatGroup([{ seat: cop,
        spawn: this.spotBehind(this.rearmostOutlawPose(), this.tuning.get('CHASE.spawnGapMetres')) }]);
    }
    // After every outlaw is on his slot: `resetRiderTo` stood the pack behind
    // whoever seat 0 was on the way, and "behind" means the rearmost outlaw.
    this.placePackAtStart();
  }

  /**
   * The outlaw furthest back along the spawn's heading — who the tail starts
   * behind (§39.6b.3b "The start"). Seat 0's pose for a solo round, or when
   * the room's seats have gone.
   */
  private rearmostOutlawPose(): EucPose {
    let rear = this.seats[0].currentPose;
    if (!this.chaseIsCouch) return rear;
    const spawn = this.levelPlan.spawn;
    const headX = Math.sin(spawn.headingY);
    const headZ = Math.cos(spawn.headingY);
    let rearAlong = Infinity;
    for (const seat of this.chaseOutlawSeats) {
      const pose = this.seats[seat]?.currentPose;
      if (pose === undefined) continue;
      const along = (pose.x - spawn.position.x) * headX + (pose.z - spawn.position.z) * headZ;
      if (along < rearAlong) {
        rearAlong = along;
        rear = pose;
      }
    }
    return rear;
  }

  /**
   * Arm the referee for this round's room — M39 Part P (§39.6b.3, §39.6b.3b).
   *
   * **Solo**: one outlaw against the pack `installChaseWorld` built,
   * `roomSpec(1, false, pack)` — the tail first and the patrols after him,
   * which is `?cops=`'s legal room too — with no count, and the solo bell.
   * **A couch**: every outlaw seat against the pack `sizePack` dealt, or
   * against the human cop alone (`roomSpec(outlaws, true)`); the couch's own
   * bell (q217), and the count **always**, even at two (q223), with the
   * pursuers frozen through it so the only head start is the 20 m. The bell
   * is read here, as `ChaseRun` read its clock at `arm`, so a slider moved
   * mid-round applies from the next one; the cop's hold (q224) is snapshotted
   * by the room at the same moment. The start distances feed the opening deal
   * (D0) — solo, every cop is dealt the one outlaw either way — and a human
   * cop is never dealt, so his room has none.
   *
   * The referee's input is built here around the room's own facts:
   * `outlawFactsPool`'s first `outlaws` entries (entry 0 is the solo face's
   * `outlawFacts`), and every pursuer's facts sized to the room's outlaws.
   */
  private armChaseRoom(): void {
    const outlaws = this.chaseOutlaws;
    const humanCop = this.chaseCopSeat >= 0;
    const couch = this.chaseIsCouch;
    const bell = couch
      ? this.tuning.get('CHASE.couchEscapeSeconds')
      : this.tuning.get('CHASE.escapeSeconds');
    const pursuerFacts = humanCop ? [this.humanCopFacts] : this.pursuers.map((pursuer) => pursuer.facts);
    for (const facts of pursuerFacts) {
      if (facts.distance.length === outlaws) continue;
      facts.distance.length = 0;
      facts.outlawClosing.length = 0;
      for (let k = 0; k < outlaws; k += 1) {
        facts.distance.push(Infinity);
        facts.outlawClosing.push(0);
      }
    }
    for (const facts of this.outlawFactsPool) facts.gaveUp = false;
    this.chaseInput = { outlaws: this.outlawFactsPool.slice(0, outlaws), pursuers: pursuerFacts };
    // The cop's hold (q224) is the couch face's remedy and nobody else's: the
    // solo chase has no start hold — the 20 m is the head start, as it always
    // was (`chase.ts`'s wrapper rule, F4's own note) — so F4's Cop hold is
    // read here for a couch room only, and the solo arm zeroes it (QA r2: a
    // 5 s hold tried at GC used to freeze the solo pack for 5 s after GO).
    // The room reads it only at `arm`, so this is the one place it is set.
    this.chaseRoom.copHoldSeconds = couch ? this.tuning.get('CHASE.copHoldSeconds') : 0;
    this.chaseRoom.arm(roomSpec(outlaws, humanCop, humanCop ? undefined : this.pursuers.length), {
      bellSeconds: bell,
      countdownSeconds: couch ? KNOCKABOUT.countdownSeconds : 0,
      startDistances: humanCop
        ? undefined
        : couch
          ? this.pursuers.map((pursuer) => this.chaseOutlawSeats.map((seat) => {
            const pose = this.seats[seat].currentPose;
            return Math.hypot(pursuer.current.x - pose.x, pursuer.current.z - pose.z);
          }))
          : this.pursuers.map((pursuer) => [pursuer.gap]),
    });
    this.chaseDemandCounts = emptyDemandCounts();
    for (const pursuer of this.pursuers) pursuer.returning = false;
    this.chaseGiveUp.fill(false);
    this.chaseSeatPlaced.fill(false);
  }

  /**
   * Stand the pack where a round begins — M18's `placeCopBehindRider`, for
   * every pursuer since M39 Part P (§39.6b.3 "Roles"; R-12's solo R).
   *
   * **The tail** `CHASE.spawnGapMetres` behind the rider, stopped — behind
   * along the rider's own heading rather than back along the route, because
   * the two agree at a spawn and only the first is defined when this is
   * called from a reset in the middle of one, and resolved against the ground
   * so a spawn on a slope does not bury him or drop him from a height. In a
   * couch room "the rider" is the rearmost outlaw on the grid (§39.6b.3b).
   * **Every patrol** parked at his post, facing along the ring toward the
   * spawn (A-5) — or, when no post could stand for him, in echelon
   * `packSpacingMetres` a rung behind the tail, riding from GO (§2b.1). Solo R
   * runs this too: the room's start re-run, the referee's clocks and bell
   * untouched, as they always were.
   */
  private placePackAtStart(): void {
    if (this.pursuers.length === 0) return;
    this.placingPack = true;
    try {
    // The rider they are behind: seat 0's — the solo face's one outlaw — or
    // a couch room's rearmost.
    const rider = this.rearmostOutlawPose();
    const gap = this.tuning.get('CHASE.spawnGapMetres');
    const spacing = this.tuning.get('CHASE.packSpacingMetres');
    for (const pursuer of this.pursuers) {
      const post = pursuer.post;
      if (post !== null) {
        const placed = this.placePursuer(
          pursuer,
          { position: { x: post.x, y: post.y, z: post.z }, headingY: post.headingY },
          0,
          post.distance,
        );
        if (!placed) continue;
        pursuer.parked = true;
      } else {
        if (!this.placePursuer(pursuer, this.spotBehind(rider, gap + pursuer.index * spacing), 0, -1)) continue;
        pursuer.parked = false;
      }
      pursuer.returning = false;
    }
    this.refreshCopGap();
    } finally {
      this.placingPack = false;
      if (!this.copRiding) this.populationReservations = this.populationReservations
        .filter(value => !value.id.startsWith('cop-'));
    }
  }

  /** `metres` behind a pose along its own heading, on the ground there — `placeCopBehindRider`'s spot. */
  private spotBehind(pose: EucPose, metres: number): Spawn {
    const heading = pose.headingY;
    const x = pose.x - Math.sin(heading) * metres;
    const z = pose.z - Math.cos(heading) * metres;
    const ground = createGroundSample();
    this.terrain.sampleGround(x, z, ground);
    return { position: { x, y: ground.height, z }, headingY: heading };
  }

  /**
   * Put one pursuer somewhere — a start, a tail return or a post return.
   *
   * The body-was-moved bookkeeping every placement shares, M18's and M20.2's:
   * no interpolation streak across the map, a brain cursor found again — the
   * cursor is a windowed search around its last answer, so a body just put
   * somewhere else must be found again, near the route distance the caller
   * chose when it knows one (a folded route's global search can answer the
   * other arm, `CpuRider.place`'s note) — and no swing surviving a relocation.
   * `placed` voids his two-body facts for the referee's next step (M23's rule:
   * a placement is never a bust or a touch).
   */
  private placePursuer(pursuer: Pursuer, spawn: Spawn, speed: number, near: number): boolean {
    if (!pursuer.controller.reset(spawn, speed)) return false;
    this.renderer.resetCopCrashPose(pursuer.index);
    pursuer.controller.writePose(pursuer.current);
    copyPose(pursuer.current, pursuer.previous);
    copyPose(pursuer.current, pursuer.render);
    // A spectator following him is carried with him (QA r2): his camera is
    // snapped onto the new pose — `watch`'s rule for anything that was put
    // somewhere — rather than easing a 100–300 m cut in from a stale heading.
    // Only after the placement, so a refused return never touches his pane.
    for (const seat of this.seats) {
      const target = seat.spectating;
      if (target !== undefined && target !== null && target.kind === 'pursuer' && target.index === pursuer.index) {
        this.watch(seat, target);
      }
    }
    this.writePursuerView(pursuer);
    pursuer.brain.place(pursuer.view, near);
    pursuer.paddle.cancel();
    pursuer.placed = true;
    pursuer.worldPlaced = true;
    pursuer.gap = this.gapFor(pursuer.current);
    return true;
  }

  /**
   * A pursuer's `gap`: straight-line metres to the rider — seat 0's, the
   * solo face's one outlaw, exactly as M18 measured it — or, in a couch room,
   * to the nearest outlaw still standing (the room's own reduction for that
   * cop, §2a.5's `nearestOutlaw`). F3, the QA bridge and a demanded return's
   * `returning` flag read it; the referee is fed its pairwise distances.
   */
  private gapFor(pose: EucPose): number {
    if (!this.chaseIsCouch) {
      const rider = this.seats[0].currentPose;
      const dx = pose.x - rider.x;
      const dz = pose.z - rider.z;
      return Math.sqrt(dx * dx + dz * dz);
    }
    const room = this.chaseRoom;
    const armed = room.phase !== 'idle';
    let nearest = Infinity;
    for (let outlaw = 0; outlaw < this.chaseOutlawSeats.length; outlaw += 1) {
      const rider = this.seats[this.chaseOutlawSeats[outlaw]];
      if (rider === undefined || (armed && room.statusOf(outlaw) !== 'standing')) continue;
      const dx = pose.x - rider.currentPose.x;
      const dz = pose.z - rider.currentPose.z;
      const range = Math.sqrt(dx * dx + dz * dz);
      if (range < nearest) nearest = range;
    }
    return nearest;
  }

  /**
   * The super tracker's regroup — M20.2, the owner's "always knows where you
   * are and goes to find you", and since M39 Part P the **tail's** return
   * alone (q206: only Dorkins uses the 50 m return; a patrol returns to a
   * post). Answers whether he was placed.
   *
   * The referee (`simulation/chase.ts`) has just ruled that the gap sat beyond
   * `CHASE.trackerGapMetres` for the whole hold, which two equal wheels can
   * never honestly close. So the cop is placed back **on the route**,
   * `CHASE.trackerReturnMetres` behind the rider's own projection, facing the
   * rider's direction of travel, arriving at the rider's pace — position is
   * granted, a faster wheel never is, and his own throttle law immediately
   * holds whatever his ceiling allows. On the route rather than straight
   * behind the rider's heading (`placePackAtStart`'s shape), because a
   * mid-ride heading can point across a field or into a block, and the spine
   * is the one line guaranteed to be road.
   *
   * The return distance sits just inside the siren's onset since the chase
   * pass (§31): at 50 m the distance curve puts him at about 8 % of point-
   * blank, so he arrives all but silent and the siren fades in as he closes —
   * found, not spawned on. The M20.2 return beyond the siren's far edge
   * measured as converting into nothing. A cop who is mid-crash drops the
   * demand on the floor; the referee's clocks are held while he is down and
   * for the respite after, and demand again by themselves, by which time he is
   * back on his wheel.
   *
   * **And the spot is judged before the body is moved** (Codex's M31 QA).
   * A reset gives him no approach — the rider's pace on a straight wheel —
   * and a spot chosen by route distance alone can be in a deep hole or two
   * metres short of a bollard row: 89 of 1,997 accepted returns crashed
   * inside two seconds, each buying the rider a respite meant for a baited
   * crash. The planner shows every rung to the brain's `landingAllowance`,
   * walks further back when a rung is refused, and the entry speed is the
   * rider's pace or the spot's allowance, whichever is less.
   *
   * **Two more refusals since Part P** (§2d), each walking the ladder on like
   * a folded rung: a rung within `packSpacingMetres` of another cop (a body
   * never appears on a packmate), and a rung the rider's camera frames —
   * **no body appears where anyone is looking** (§39.6b.3b, the solo face's
   * one pane).
   */
  private regroupTail(pursuer: Pursuer, outlaw: number): boolean {
    // The rider he is regrouping on: the outlaw the demand names — seat 0,
    // the solo face's one outlaw, or that outlaw's seat in a couch room.
    const seat = this.seats[this.chaseOutlawSeats[outlaw] ?? 0];
    if (seat === undefined) return false;
    const spine = this.spine;
    if (spine === null) return false;
    if (pursuer.controller.crashed) return false;

    // The placement is `simulation/copRegroup.ts`'s arithmetic (the chase
    // pass), so the headless bench and the suite stand him exactly where
    // this does. It refuses a route-end-clamped or world-space-folded
    // candidate — a route-distance request is not proof of a safe placement
    // (M20.2's QA: the first browser proof blessed a 1.1 m overlap at the
    // route start) — and the referee simply demands again after another
    // hold; skipping one regroup is fair, materialising inside the bust
    // radius is not.
    // A rider on a side street, a cross street or the alley is on the road the
    // chase allows, and projecting them onto the canonical road would land the
    // cop a block away (M39 QA). **Since the brutal pass he is returned behind
    // the rider on that street** — the loop's own ring, judged by what stands
    // on it (`CpuRider.landingAllowanceOnStreet`) — where M39 skipped the
    // return and a rider who took every side street rode in silence.
    let ring = -1;
    if (this.streetLoops !== null) {
      spine.locate(seat.currentPose.x, seat.currentPose.z, -1, this.spineAt);
      ring = this.streetLoops.alternateRing(seat.currentPose.x, seat.currentPose.z,
        this.spineAt.offRoute, this.spineAt.halfWidth);
    }
    const back = this.tuning.get('CHASE.trackerReturnMetres');
    this.fillOtherCops(pursuer.index);
    this.refreshPane(pursuer.index);
    this.regroupRefusals.spacingMetres = this.tuning.get('CHASE.packSpacingMetres');
    const brain = pursuer.brain;
    const returnLine = ring >= 0 && this.streetLoops !== null ? this.streetLoops.ring(ring) : spine;
    const returnSample = createSpineSample();
    const livingJudge = (distance: number, direction: 1 | -1): number | null => {
      returnLine.sample(distance, returnSample);
      if (!this.populationAllowsSpawn(`cop-${pursuer.index}`, {
        position: { x: returnSample.x, y: returnSample.y, z: returnSample.z },
        headingY: returnSample.headingY + (direction < 0 ? Math.PI : 0),
      })) return null;
      return ring >= 0 ? brain.landingAllowanceOnStreet(ring, distance, direction) : pursuer.landing(distance, direction);
    };
    const candidate = ring >= 0 && this.streetLoops !== null
      ? planRegroup(
        this.streetLoops.ring(ring),
        seat.currentPose,
        back,
        regroupFloor(back, this.chaseRoom.bustRadiusMetres),
        { at: this.spineAt, sample: this.spineSample },
        livingJudge,
        -1,
        this.regroupRefusals,
      )
      : planRegroup(
        spine,
        seat.currentPose,
        back,
        regroupFloor(back, this.chaseRoom.bustRadiusMetres),
        { at: this.spineAt, sample: this.spineSample },
        livingJudge,
        pursuer.brain.quarryDistance,
        this.regroupRefusals,
      );
    if (candidate === null) return false;

    // Position is granted, a faster wheel never is, and neither is a pace
    // the spot cannot carry: the rider's speed (or his own, if he had more),
    // capped by what the landing allows. Told where he was put: a folded
    // route's global search can answer the other arm.
    return this.placePursuer(
      pursuer,
      {
        position: { x: candidate.x, y: candidate.y, z: candidate.z },
        headingY: candidate.headingY,
      },
      Math.min(
        candidate.entrySpeed,
        Math.max(Math.abs(pursuer.current.speed), Math.abs(seat.currentPose.speed)),
      ),
      // A distance on a street ring is not one on the canonical line: the
      // brain finds itself globally there.
      ring >= 0 ? -1 : candidate.distance,
    );
  }

  /**
   * A patrol sent ahead of an outlaw — the brutal pass's roadblock
   * (`copPack.chooseIntercept`). Answers whether he was placed.
   *
   * Parked on the rider's own road ahead of him, off the racing line on the
   * roomier side, facing back at him, where no human pane frames the spot:
   * the q127 re-entry from the front (a parked, visible cop the rider rides
   * toward, woken as the siren starts), placed where the rider is going
   * rather than at a fixed post a third of the ring away. When no spot on his
   * road qualifies, the fixed posts are asked (`returnToPost`); when none of
   * those does either, he keeps riding — skipping a return is fair, appearing
   * in view is not.
   */
  private interceptAhead(pursuer: Pursuer, outlaw: number): boolean {
    const spine = this.spine;
    const field = this.routeField;
    const quarry = this.seats[this.chaseOutlawSeats[outlaw] ?? 0];
    if (spine === null || field === null || quarry === undefined || pursuer.controller.crashed) return false;
    this.fillOtherCops(pursuer.index);
    this.refreshPane(pursuer.index);
    const cone = this.returnCone();
    const far = this.tuning.get('CHASE.patrolReturnMetres');
    const near = this.chaseRoom.bustRadiusMetres + 1;
    const spot = chooseIntercept(
      spine,
      field.blockers,
      this.terrain,
      quarry.currentPose,
      -1,
      this.otherCops,
      (x, z) => framedByAnyPane(x, z, this.panes, cone, far, near),
      pursuer.landing,
      {
        minAheadMetres: CHASE.interceptMinAheadMetres,
        maxAheadMetres: CHASE.interceptMaxAheadMetres,
        minStraightMetres: this.tuning.get('CHASE.patrolWakeMetres') + INTERCEPT_WAKE_MARGIN_METRES,
        postStandoffMetres: this.tuning.get('CHASE.postStandoffMetres'),
        packSpacingMetres: this.tuning.get('CHASE.packSpacingMetres'),
        riderHitRadius: this.tuning.get('CHASE.riderHitRadius'),
        streetMargin: CHASE.streetMargin,
        holdSlope: postHoldSlope(this.tuning.get('TERRAIN.rollingResistanceScale')),
      },
      candidate => this.populationAllowsSpawn(`cop-${pursuer.index}`, {
        position: { x: candidate.x, y: candidate.y, z: candidate.z }, headingY: candidate.headingY }),
    );
    if (spot === null) return this.returnToPost(pursuer, outlaw);
    if (!this.placePursuer(
      pursuer,
      { position: { x: spot.x, y: spot.y, z: spot.z }, headingY: spot.headingY },
      0,
      spot.distance,
    )) return false;
    // A roadblock is for a rider on the move. One standing still (a hider:
    // `CHASE.navSlowQuarrySpeed`, the search's own line) would never reach
    // it, so the patrol put out of view near him rides in to find him.
    pursuer.parked = Math.abs(quarry.currentPose.speed) >= CHASE.navSlowQuarrySpeed;
    return true;
  }

  /**
   * A patrol's return — M39 Part P (§39.6b.3 "Returning"). Answers whether he
   * was placed.
   *
   * His gap or stall clock fired, and a patrol never takes the tail's 50 m
   * return (q206): he goes back to a post and parks there for the next wake.
   * The post is `copPack.choosePostReturn`'s: beyond the tracker line from the
   * rider, behind his travel or further ahead than `patrolReturnMetres`, not
   * occupied by another cop, and outside every human pane's forward cone
   * within `patrolReturnMetres` (a measured line: `tuning.ts` says what it
   * hides down the road and what it leaves across the ring's interior).
   * So a re-entry from the front is always a parked, visible cop the player
   * rides toward, never a rider materialising ahead; and **if no post
   * qualifies he keeps riding**, because skipping a return is fair and
   * appearing in view is not — the referee asks again after its retry. He
   * stands there at rest, which a post was judged for when it was chosen:
   * level with the road, allowed by the landing judge, and no steeper
   * downhill along the heading he parks at than rolling resistance holds
   * (`copPack.postHoldSlope`, QA r2) — so the parked cop stays on his post.
   */
  private returnToPost(pursuer: Pursuer, outlaw: number): boolean {
    const posts = this.patrolPosts;
    // The quarry the demand names: seat 0 solo, his seat in a couch room.
    const quarry = this.seats[this.chaseOutlawSeats[outlaw] ?? 0];
    if (posts === null || quarry === undefined || pursuer.controller.crashed) return false;
    this.fillOtherCops(pursuer.index);
    this.refreshPane(pursuer.index);
    const availablePosts = posts.posts.filter(candidate => candidate === null || this.populationAllowsSpawn(`cop-${pursuer.index}`, {
      position: { x: candidate.x, y: candidate.y, z: candidate.z }, headingY: candidate.headingY }));
    const post = choosePostReturn(availablePosts, quarry.currentPose, this.otherCops, this.panes, {
      trackerGapMetres: this.chaseRoom.trackerGapMetres,
      patrolReturnMetres: this.tuning.get('CHASE.patrolReturnMetres'),
      returnConeRadians: this.returnCone(),
      packSpacingMetres: this.tuning.get('CHASE.packSpacingMetres'),
      nearMetres: this.chaseRoom.bustRadiusMetres + 1,
    });
    if (post === null) return false;
    if (!this.placePursuer(
      pursuer,
      { position: { x: post.x, y: post.y, z: post.z }, headingY: post.headingY },
      0,
      post.distance,
    )) return false;
    pursuer.parked = true;
    return true;
  }

  /** Every cop but `except`, where he stands now — the occupied rung's and post's input. Allocation-free. */
  private fillOtherCops(except: number): void {
    const others = this.otherCops;
    others.length = 0;
    for (const pursuer of this.pursuers) {
      if (pursuer.index === except || !pursuer.worldPlaced) continue;
      const spot = this.otherCopSpots[others.length];
      spot.x = pursuer.current.x;
      spot.z = pursuer.current.z;
      others.push(spot);
    }
  }

  /**
   * The solo face's selected camera, resolved at the fixed step. The chase
   * view sits behind its follow yaw; orbit faces the rider from its current
   * angle (`writeReturnPane`). The bench uses the chase view (§2g).
   *
   * `moving` is the pursuer whose return is being judged: in a couch room a
   * spectator's pane glued to him is left out (`refreshRoomPanes`). The solo
   * face's one pane is the rider's and never follows a cop.
   */
  private refreshPane(moving = -1): void {
    if (this.chaseIsCouch) {
      this.refreshRoomPanes(moving);
      return;
    }
    // The solo face's one pane, written where it always was.
    if (this.panes.length !== 1) {
      this.panes.length = 1;
      this.panes[0] = this.paneSlots[0];
    }
    const seat = this.seats[0];
    const pane = this.panes[0];
    const fov = this.writeReturnPane(seat, seat.currentPose, pane);
    // And its half-angle, as the couch measures every chair's: on a 32:9
    // monitor the solo pane (1.235 rad at speed) is wider than F4's 1.2, and
    // "no body appears where anyone is looking" holds for one player too
    // (§39.6b.3b, P6's measurement). Every 16:9 to 21:9 window is narrower
    // than the cone, so there the rule is F4's value exactly, as the bench's.
    this.widestPaneHalfAngle = this.paneHalfAngle(seat, 0, fov);
    // A view change mid-blend is two panes until it lands (§50).
    const blendSlot = this.blendPaneSlots[0];
    const blendFov = this.writeBlendPane(seat, seat.currentPose, blendSlot);
    if (blendFov > 0) {
      this.panes.push(blendSlot);
      this.widestPaneHalfAngle = Math.max(this.widestPaneHalfAngle, this.paneHalfAngle(seat, 0, blendFov));
    }
  }

  /**
   * Every human pane in a couch room — §39.6b.3b "Returns with several
   * cameras": **no body appears where anyone is looking**.
   *
   * One pane per chair, whatever the chair is doing: a standing outlaw's, a
   * watching outlaw's (his camera stood behind the body he follows, q226) and
   * the human cop's. Each uses the selected view's position, heading and FOV
   * around the pose it frames, as the solo pane does (`writeReturnPane`).
   *
   * Beside it, **the widest horizontal half-angle any pane shows right now**,
   * derived rather than assumed (`paneHalfAngle`): a return refuses on the
   * wider of it and F4's `returnConeRadians`, so a pane wider than the tuned
   * cone (a quadrant on a 21:9 monitor, seat 0's trim at speed) is still
   * honoured, and the slider still moves the cone above it.
   *
   * **Except a pane glued to the body being moved** (`moving`, QA r2): a
   * spectator following that CPU cop is centred on him wherever he is put,
   * so his camera cannot see a body *appear* — it is carried with the body
   * (and snapped there, `placePursuer`). Judged by it, a return would be
   * refused for what lies ahead of the cop he follows (a busted outlaw could
   * hold the tail off his teammates by watching him), or accepted anywhere
   * behind, while the panes that stay put were never asked. So the spot is
   * judged by the panes that stay where they are.
   */
  private refreshRoomPanes(moving = -1): void {
    const panes = this.panes;
    panes.length = 0;
    const views = this.renderer.viewCount;
    let widest = 0;
    for (let index = 0; index < this.seats.length && index < this.paneSlots.length; index += 1) {
      const seat = this.seats[index];
      const target = seat.spectating;
      if (moving >= 0 && target !== undefined && target !== null
        && target.kind === 'pursuer' && target.index === moving) continue;
      const pose = this.followedPose(seat, false);
      const pane = this.paneSlots[index];
      const fov = this.writeReturnPane(seat, pose, pane, index);
      panes.push(pane);
      if (index < views) widest = Math.max(widest, this.paneHalfAngle(seat, index, fov));
      const blendSlot = this.blendPaneSlots[index];
      const blendFov = this.writeBlendPane(seat, pose, blendSlot);
      if (blendFov > 0) {
        panes.push(blendSlot);
        if (index < views) widest = Math.max(widest, this.paneHalfAngle(seat, index, blendFov));
      }
    }
    this.widestPaneHalfAngle = widest;
  }

  /**
   * The selected view, on placeCamera's terms: orbit can look behind the
   * rider, and since 1.3.0 so can Side Tracking, Crossroads, Architecture and
   * Director (§50). A rider-relative view is resolved by the same pure solver
   * `placeCamera` draws with, on the stepped state and the stepped pose, and
   * its pane faces from the camera toward the point it aims at.
   *
   * **The pane is a ground-plane cone, and an aerial view is not a cone.** A
   * camera that looks down steeply enough sees past the ground straight below
   * it — behind its own feet. The conservative answer is to stand the cone's
   * apex further back along its facing, by how far behind the nadir the
   * lowest ray of the lens lands, so that ground falls inside the cone too. A
   * view with no horizontal facing at all (straight down) faces the rider's
   * heading and takes the same setback for half its lens. This approximates
   * what an aerial camera frames; it is not a 3D visibility test.
   */
  private writeReturnPane(
    seat: RiderSeat,
    pose: EucPose,
    pane: { x: number; z: number; headingY: number },
    index = 0,
  ): number {
    const shown = this.viewOnScreen(seat, pose);
    seat.paneMode = shown;
    if (shown === 'orbit') {
      const radius = CAMERA.distanceAtRest * INSPECTION_CAMERA.distanceFactor;
      pane.x = pose.x + Math.sin(seat.orbitAngle) * radius;
      pane.z = pose.z + Math.cos(seat.orbitAngle) * radius;
      pane.headingY = seat.orbitAngle + Math.PI;
      return seat.chase.tuning.fovAtRest;
    }
    if (isCinematicView(shown)) {
      const view = seat.stepView;
      const input = this.readCinematicInput(seat, index, pose, false);
      resolveCinematicView(seat.currentCinematic, input, CINEMATIC_PROFILES[shown], view);
      this.paneFromView(view, pose, seat, pane);
      return view.fov;
    }
    const camera = seat.currentCamera;
    pane.x = pose.x - Math.sin(camera.yaw) * camera.armDistance;
    pane.z = pose.z - Math.cos(camera.yaw) * camera.armDistance;
    pane.headingY = camera.yaw;
    return camera.fov;
  }

  /**
   * The view this seat's blend is leaving, as a second pane, while the blend
   * runs — the camera sweeps from there, so for those 0.4 s a return is
   * judged by both ends (§50). Returns the FOV, or −1 with no blend running.
   */
  private writeBlendPane(
    seat: RiderSeat,
    pose: EucPose,
    pane: { x: number; z: number; headingY: number },
  ): number {
    const blend = seat.cameraBlend;
    if (blend.progress >= 1) return -1;
    const view = seat.stepView;
    view.positionX = pose.x + Math.sin(blend.fromBearing) * blend.fromRadius;
    view.positionY = pose.y + blend.fromHeight;
    view.positionZ = pose.z + Math.cos(blend.fromBearing) * blend.fromRadius;
    view.targetX = pose.x + blend.fromTargetX;
    view.targetY = pose.y + blend.fromTargetY;
    view.targetZ = pose.z + blend.fromTargetZ;
    view.fov = blend.fromFov;
    view.roll = 0;
    this.paneFromView(view, pose, seat, pane);
    return blend.fromFov;
  }

  /** A resolved view as a ground-plane pane, with the aerial setback (`writeReturnPane`). */
  private paneFromView(
    view: ChaseCameraView,
    pose: EucPose,
    seat: RiderSeat,
    pane: { x: number; z: number; headingY: number },
  ): void {
    const dx = view.targetX - view.positionX;
    const dz = view.targetZ - view.positionZ;
    const across = Math.hypot(dx, dz);
    const drop = view.positionY - view.targetY;
    const height = Math.max(0, view.positionY - pose.y);
    // Half the drawn vertical lens, trim and split widening included.
    const halfLens = this.paneVerticalFov(seat, view.fov) / 2;
    let heading: number;
    let lowest: number;
    if (across > CINEMATIC_CAMERA.paneFacingMetres) {
      heading = Math.atan2(dx, dz);
      lowest = Math.atan2(drop, across) + halfLens;
    } else {
      heading = this.viewHeading(seat, pose);
      lowest = Math.PI / 2 + halfLens;
    }
    const pastNadir = Math.min(lowest - Math.PI / 2, CINEMATIC_CAMERA.paneSetbackMaxRadians);
    const setback = pastNadir > 0 ? height * Math.tan(pastNadir) + CINEMATIC_CAMERA.paneSetbackMargin : 0;
    pane.x = view.positionX - Math.sin(heading) * setback;
    pane.z = view.positionZ - Math.cos(heading) * setback;
    pane.headingY = heading;
  }

  /**
   * One pane's horizontal half-angle, radians: `atan(tan(v / 2) × aspect)` —
   * M39 Part P, the measurement §39.6b.7 asks the return cone to rest on.
   *
   * `v` is the vertical angle the renderer will actually draw this pane at:
   * the chase camera's own (plus seat 0's saved trim), or orbit's untrimmed
   * resting FOV (`placeCamera`), then the split's widening — capped —
   * exactly as `GameRenderer.splitFieldOfView` applies it. The aspect is the
   * pane's own rounded bounds (`viewBounds`), so an odd canvas is measured
   * as drawn. `docs/M39_CHASE.md` "P6 — room wiring notes" records what it
   * reads across window shapes.
   */
  private paneHalfAngle(seat: RiderSeat, view: number, fov: number): number {
    const vertical = this.paneVerticalFov(seat, fov);
    const bounds = this.renderer.viewBounds(view);
    const aspect = bounds.height > 0 ? bounds.width / bounds.height : 1;
    return Math.atan(Math.tan(vertical / 2) * aspect);
  }

  /**
   * The vertical angle the renderer draws a pane at: the view's own, plus the
   * host's trim on the views that take it (`fovTrimFor`, the camera's rule),
   * then the split's widening, capped — `GameRenderer.splitFieldOfView`'s
   * arithmetic. One function, so the cone and the camera cannot disagree.
   */
  private paneVerticalFov(seat: RiderSeat, fov: number): number {
    const views = this.renderer.viewCount;
    let vertical = fov + this.fovTrimFor(seat, seat.paneMode);
    if (views >= 2) {
      const gain = paneGridFor(views).rows > 1
        ? this.tuning.get('CAMERA.quadFovGain')
        : this.tuning.get('CAMERA.splitFovGain');
      vertical = Math.min(this.tuning.get('CAMERA.splitFovCap'), vertical * gain);
    }
    return vertical;
  }

  /**
   * The cone a return is refused inside, radians: the wider of F4's
   * `returnConeRadians` and the widest human pane's measured half-angle at
   * the last refresh — seat 0's alone in the solo face, every chair's in a
   * couch room — so the rule holds for every pane shape the game is drawn in
   * (§39.6b.3b). On a 16:9 to 21:9 window every pane is narrower than the
   * tuned 1.2 (P6's measurement), so the answer there is F4's value.
   */
  private returnCone(): number {
    return Math.max(this.tuning.get('CHASE.returnConeRadians'), this.widestPaneHalfAngle);
  }

  /** Fill a pursuer's brain view from his own pose. Allocation-free. */
  private writePursuerView(pursuer: Pursuer): void {
    const view = pursuer.view;
    const pose = pursuer.current;
    view.x = pose.x;
    view.y = pose.y;
    view.z = pose.z;
    view.headingY = pose.headingY;
    view.speed = pose.speed;
    view.grounded = pose.y - pose.groundY <= 1e-6;
    view.crashed = pursuer.controller.crashed;
    view.curbAhead = pursuer.controller.curbHeightAhead;
    view.lateralLimitG = pursuer.controller.lateralLimit;
  }

  /**
   * The nearest standing cop's range to the rider — `copGap`'s reduction:
   * every pursuer not ragdolled, parked ones included (§2a.5's
   * `nearestCopMetres`). Infinity when every cop is down, because a
   * ragdolled officer arrests nobody (A-1) and so is never "close".
   */
  private refreshCopGap(): void {
    let nearest = Infinity;
    for (const pursuer of this.pursuers) {
      if (!pursuer.worldPlaced || pursuer.controller.crashed) continue;
      if (pursuer.gap < nearest) nearest = pursuer.gap;
    }
    this.copGap = nearest;
  }

  /**
   * Is the pack riding this step?
   *
   * The mode, plus the diagnostic — `paddleEquipped`'s shape exactly, and for
   * the same reason: something has to decide when a second rider is in the
   * world, and one expression is what keeps the step, the renderer and the
   * budget from each having their own opinion.
   */
  private get copRiding(): boolean {
    return this.pursuers.length > 0
      && (this.appState.current === 'chase' || this.chaseProbe);
  }

  /**
   * One fixed step of the pack — M18's `stepCop`, for every pursuer since
   * M39 Part P (§39.6b.3, `docs/M39_CHASE.md` §2h).
   *
   * Stepped here, at the fixed rate, from the pose the player's own step just
   * produced, so `advance(n)` reaches the same chase every run. **The order is
   * the bench's** (`src/bench/chaseBench.ts`, the reference composition), so
   * the headless numbers are this step's numbers:
   *
   *   1. every pursuer's body is snapshotted once (`PackBody`), **before any
   *      of them steps** — so no brain sees a packmate a step ahead of
   *      another, and the pack's order changes nothing a brain can read;
   *   2. then per pursuer: the brain with the pack input (the packmates as
   *      moving blockers, `packmateBands`, and his follow line,
   *      `followLine`) → the controller → his own paddle, on his own swing
   *      cooldown and his own one-swing-one-strike latch, with a landed swing
   *      handed to the referee (`recordStrike`) before its step.
   *
   * A parked patrol's brain is not stepped at all and his wheel is stood on
   * neutral; a held pack (`pursuersHeld`, q224) thinks nothing and rides
   * neutral. **No cop-to-cop physics**: cops pass through each other as they
   * always could, and the bands are what keep that from being visible.
   */
  private stepPursuers(stepSeconds: number,prepareOnly=false): void {
    if (!this.copRiding) return;
    const spine = this.spine;
    if (spine === null) return;
    // **The count freezes everybody, the pack included** (q223): nothing
    // thinks and nothing rides until GO, so the outlaws' head start is the
    // 20 m and nothing else. Never true solo (no count).
    if (this.chaseFrozen) return;
    // The rider they are chasing. Seat 0's: the solo face's one outlaw.
    const seat = this.seats[0];
    const room = this.chaseRoom;
    const inChase = this.appState.current === 'chase';
    // **A couch room hunts every outlaw** (§39.6b.3b): each cop's quarry is
    // the one the referee dealt him, and his paddle may reach any outlaw
    // still standing. The probe has no rules, so it rides the solo face.
    const couch = this.chaseIsCouch && inChase;
    // The quarry, and it is null while the rider is down: a cop who kept
    // steering at a crashed rider would ride into them, and the run is either
    // already over or the rider is getting up.
    const chasing = inChase && !seat.controller.crashed;
    const held = room.pursuersHeld;
    // Cop hold is a physical hold, as the countdown is. Neutral intent still
    // integrates gravity and lets the tail roll down a sloping start.
    if (held) return;
    const hitRadius = this.tuning.get('CHASE.riderHitRadius');
    const spacing = this.tuning.get('CHASE.packSpacingMetres');

    // 1. Every body, once, before anybody moves.
    for (const pursuer of this.pursuers) {
      const body = pursuer.body;
      body.distance = pursuer.brain.routeDistance;
      body.lateral = pursuer.brain.lineLateral;
      body.speed = Math.abs(pursuer.current.speed);
      body.standing = pursuer.worldPlaced && !pursuer.controller.crashed;
      body.x = pursuer.current.x;
      body.z = pursuer.current.z;
    }

    // One shared list for the whole pack, independent of which pane is drawn.
    const livingBodies = this.population.actorFootprints();
    // 2. Per pursuer: brain → controller → paddle.
    for (const pursuer of this.pursuers) {
      const { brain, controller } = pursuer;
      if (!pursuer.worldPlaced) continue;
      copyPose(pursuer.current, pursuer.previous);
      this.writePursuerView(pursuer);

      // **Parked binds only inside a round**: the probe (`?chaseprobe=1`) has
      // no rules, so nothing parks and nothing wakes — the pack just rides.
      const parked = pursuer.parked && inChase;
      let intent: ActionSnapshot = NEUTRAL_ACTIONS;
      if (!parked) {
        // The deal is the referee's, never a brain's (q221): whoever it dealt
        // him, handed over with the outlaw's index as the quarry's id (§21.8).
        const outlaw = couch
          ? this.couchQuarryOf(pursuer.index)
          : chasing ? room.quarryOf(pursuer.index) : -1;
        const quarry = outlaw >= 0 ? pursuer.quarry : null;
        if (quarry !== null) {
          const quarrySeat=couch?this.chaseOutlawSeats[outlaw]:0;
          const pose=prepareOnly
            ?this.populationProvisionalPose(`human-${quarrySeat}`)??this.seats[quarrySeat].currentPose
            :this.seats[quarrySeat].currentPose;
          quarry.x = pose.x;
          quarry.y = pose.y;
          quarry.z = pose.z;
          quarry.speed = pose.speed;
          quarry.id = outlaw;
        }
        pursuer.pack.bands = packmateBands(pursuer.index, this.packBodies, spine, pursuer.bands, hitRadius);
        spine.sample(brain.routeDistance, this.pursuerSample);
        pursuer.pack.followLine = followLine(
          pursuer.index, pursuer.role, this.packBodies, this.pursuerSample.halfWidth, spacing, spine,
        );
        // Where the others stand, for the close-quarters search (the brutal
        // pass): a second cop comes round the other side of the block.
        pursuer.pack.mates = packmatePositions(pursuer.index, this.packBodies, pursuer.mates);
        // The brain's intent is read *once* and used twice — the wheel rides it
        // and the paddle swings on it. Calling `step` a second time to ask about
        // the swing would advance a state machine that is only allowed to
        // advance once per fixed step, which is the shape of bug `advance(n)`
        // cannot reproduce.
        pursuer.pack.livingBodies = livingBodies;
        intent = brain.step(stepSeconds, pursuer.view, quarry, pursuer.pack);
      }
      const wantsSwing = intent.swing;
      const swingSide = brain.swingSide;
      if(prepareOnly){
        this.populationRememberPreparedStart(`cop-${pursuer.index}`, controller);
        this.populationPreparedSteps.push(this.populationStepEntry(`cop-${pursuer.index}`,'cop',controller,stepSeconds,intent,
          ()=>{controller.writePose(pursuer.current);this.finishPursuerStep(pursuer,stepSeconds,wantsSwing,swingSide,couch);}));
        continue;
      }
      controller.step(stepSeconds, intent);
      controller.writePose(pursuer.current);

      this.finishPursuerStep(pursuer,stepSeconds,wantsSwing,swingSide,couch);

    }
    if(!prepareOnly)this.refreshCopGap();
  }

  private finishPursuerStep(pursuer:Pursuer,stepSeconds:number,wantsSwing:boolean,
    swingSide:Pursuer['brain']['swingSide'],couch:boolean):void {
    if (pursuer.controller.crashed !== pursuer.view.crashed) this.renderer.resetCopCrashPose(pursuer.index);
    const {paddle}=pursuer,seat=this.seats[0],room=this.chaseRoom;
    // The paddle sees finalized physical targets, never provisional quarry poses.
    const hitRadius=this.tuning.get('CHASE.riderHitRadius');
    let targets:HittableSet=this.riderTarget;
    if(couch)targets=this.aimAtOutlaws(hitRadius);
    else this.riderTarget.place(seat.currentPose.x,seat.currentPose.y,seat.currentPose.z,
      hitRadius,this.appState.current==='chase'&&!seat.controller.crashed);
    pursuer.gap = this.gapFor(pursuer.current);
    // A return he was owed is spent once he is back inside the tracker line
    // by his own riding: F3's `returning` names a cop still out of it.
    if (pursuer.returning && pursuer.gap <= room.trackerGapMetres) pursuer.returning = false;

    // What a hit *means* is this method's answer, and it is the M14 body
    // knock: one soft-body wobble and a shove through
    // `EucController.softKnock`, the fourth and last sanctioned wobble
    // caller. Nothing here reaches `injectWobble`, and a strike never ends a
    // run on its own (§13 q25) — the crash that follows it is the bust.
    const hits = paddle.step(
      stepSeconds,
      {
        x: pursuer.current.x,
        y: pursuer.current.y,
        z: pursuer.current.z,
        // The clean heading, never `headingY + wobbleYaw` — M13's visual
        // ownership rule, and the same argument `stepPaddle` states at length.
        headingY: pursuer.current.headingY,
      },
      pursuer.view.crashed ? false : wantsSwing,
      targets,
      swingSide,
    );

    for (const hit of hits) {
      // The solo quarry wears the bare `rider`; a couch outlaw his seat's
      // `rider-<seat>` (`SEAT_VOLUME_IDS`), which is how the hit names him.
      const victimSeat = couch ? riderVolumeSeat(hit.id) : -1;
      if (couch ? victimSeat < 0 : hit.id !== RIDER_VOLUME_ID) continue;
      // **One swing, one strike** — per cop since Part P, each with his own
      // latch. The cop has swept the rider volume since M18 and spent every
      // step of it, so a swing that stayed in reach delivered two or three
      // body knocks and could pile a parked rider past `wobbleCrashEnergy` on
      // its own; three paddles alongside land more knocks, which is the
      // intended outcome of a mode ruled hard three times (§13 q27, q83,
      // q207), never one knock counted thrice.
      if (pursuer.strikeSwing === paddle.swingCount) continue;
      pursuer.strikeSwing = paddle.swingCount;
      const victim = couch ? this.seats[victimSeat] : seat;
      // Handed to the referee before its step, like `KnockaboutMatch.knockdown`:
      // the crash that follows names this cop (A-7).
      room.recordStrike(pursuer.index, couch ? this.chaseSeatOutlaw[victimSeat] : 0);
      this.audio.hit();
      // **The hard knock, and the cop gets it because the paddle does not know
      // who is holding it** — M26 Phase 3, q75. One weapon, one rule, and
      // deliberately no `CHASE` override on the threshold: the owner has twice
      // ruled that the chase is meant to be hard (§13 q27, q83), and q212
      // keeps the ruling with three paddles — the first landed strike still
      // ends the run.
      if (
        paddle.committed
        && victim.controller.hardKnock(paddle.headTravelX, paddle.headTravelZ)
      ) {
        this.publishPaddleCrashEntry(victim);
        continue;
      }
      victim.controller.softKnock(this.tuning.get('CHASE.strikeSpeedCost'));
    }
  }

  /**
   * The outlaw a CPU cop hunts this step in a couch room, or −1 — the
   * referee's deal (q221), handed over only while that outlaw is standing,
   * upright and still in the world. A cop who kept steering at a downed rider
   * would ride into him, which is the solo face's `chasing` rule per outlaw.
   */
  private couchQuarryOf(pursuer: number): number {
    const outlaw = this.chaseRoom.quarryOf(pursuer);
    if (outlaw < 0) return -1;
    const seatIndex = this.chaseOutlawSeats[outlaw] ?? -1;
    const rider = this.seats[seatIndex];
    if (rider === undefined || rider.controller.crashed || this.chaseSeatOut[seatIndex]) return -1;
    return this.chaseRoom.statusOf(outlaw) === 'standing' ? outlaw : -1;
  }

  /**
   * Every standing outlaw as the pack's paddles may hit them — M39 Part P
   * (§2h: "the paddle against the outlaws' hittable set, never a spectator's
   * hidden rig"). `SeatQuarries` refilled for the pack, each outlaw at the
   * pose this step produced and empty while he is down, the cop's seat and
   * every out-of-the-room chair hidden. Nobody swings on behalf of a seat, so
   * no chair is skipped as the swinger's own.
   */
  private aimAtOutlaws(radius: number): HittableSet {
    for (let seat = 0; seat < COUCH_SEATS; seat += 1) {
      const rider = this.seats[seat];
      const outlaw = this.chaseSeatOutlaw[seat] ?? -1;
      if (rider === undefined || seat >= this.seatCount || outlaw < 0 || this.outOfChaseStrikes(seat)) {
        this.seatQuarries.hide(seat);
        continue;
      }
      const pose = rider.currentPose;
      this.seatQuarries.place(seat, pose.x, pose.y, pose.z, radius, !rider.controller.crashed);
    }
    this.seatQuarries.aimFor(-1);
    return this.seatQuarries;
  }

  /**
   * One fixed step of the chase's rules — M18, over the whole pack since M39
   * Part P.
   *
   * The referee owns every ending; this hands it the facts it needs — the
   * outlaw's, and each pursuer's — steps it once, and then performs what it
   * demanded, exactly as the bench does (`src/bench/chaseBench.ts`). It also
   * spends the results delay, exactly as `stepKnockabout` does.
   */
  private stepChase(stepSeconds: number): void {
    if (this.appState.current !== 'chase') return;
    // The rider the referee is judging. Seat 0's: the solo face's one outlaw.
    const seat = this.seats[0];

    if (this.resultsIn > 0) {
      this.resultsIn -= stepSeconds;
      if (this.resultsIn <= 0) {
        this.resultsIn = 0;
        this.goTo('results');
      }
      return;
    }

    // **An ended round reaches its card even if the delay was taken from it**
    // — q175, fixed for the chase as `stepKnockabout` fixed it for the bout.
    // The solo R zeroes `resultsIn` (a timed run's R restarts the run, and the
    // card belongs to the run thrown away); a chase has no restart to arm, so
    // an R pressed inside the delay left the round `ended`, the room quiet
    // (`ChaseRoom.step` answers an ended round with a quiet step) and nobody
    // on the way to the card. Read off the referee's own phase, so any future
    // path that spends the delay early is covered too. `lastChase` was frozen
    // by `finishChase` on the ending step.
    if (this.chaseRoom.phase === 'ended') {
      this.goTo('results');
      return;
    }

    const spine = this.spine;
    const input = this.chaseInput;
    if (spine === null || input === null) return;

    // **The couch chase's count** (q223): the referee spends it and says the
    // digits and GO; nothing is recorded or decided while it runs, and every
    // seat and cop is held (`chaseFrozen`). Never true solo.
    if (this.chaseRoom.phase === 'countdown') {
      const counted = this.chaseRoom.step(stepSeconds, input);
      for (const event of counted.events) this.handleChaseEvent(event);
      return;
    }

    if (this.chaseIsCouch) {
      this.writeRoomFacts(stepSeconds, spine);
      this.stepChaseRoom(stepSeconds, input);
      return;
    }

    spine.locate(seat.currentPose.x, seat.currentPose.z, -1, this.spineAt);

    const outlaw = this.outlawFacts;
    outlaw.offRoute = this.streetLoops?.offRoute(seat.currentPose.x, seat.currentPose.z, this.spineAt.offRoute)
      ?? this.spineAt.offRoute;
    outlaw.crashed = seat.controller.crashed;
    // A crash respawn moved him further than his wheel could: his touch is void
    // this step (M23's rule, the bench's `movedByReset`).
    outlaw.teleported = movedByReset(seat.previousPose, seat.currentPose, stepSeconds);

    for (const pursuer of this.pursuers) {
      const facts = pursuer.facts;
      const cop = pursuer.current;
      facts.crashed = !pursuer.worldPlaced || pursuer.controller.crashed;
      facts.parked = pursuer.parked;
      facts.speed = Math.abs(cop.speed);
      facts.teleported = pursuer.placed || movedByReset(pursuer.previous, cop, stepSeconds);
      // q221 (3): a deal cannot change while his swing is wound up or live —
      // `windup` or `active`, never `recover` (R-16).
      facts.paddleArmed = pursuer.paddle.phase === 'windup' || pursuer.paddle.phase === 'active';
      facts.distance[0] = pursuer.gap;
      // How fast the rider's own motion is closing on *this* cop, for the touch
      // bust — M24, per pair since Part P. The rider's contribution alone, read
      // off the step's real displacement (which sees airborne travel and wobble
      // weave, where a heading would lie): the rider's move measured against
      // where the cop *ended up* this step, so the cop's own motion contributes
      // nothing — a cop steered into a passing rider scores nothing, however
      // many cops there are. Capped by the rider's own physical speed, the
      // `maxStepSweep` argument one system over: a respawn or reset teleports a
      // pose, and a teleport must read as nothing rather than as a ram.
      facts.outlawClosing[0] = Math.min(
        stepSeconds > 0
          ? (Math.hypot(seat.previousPose.x - cop.x, seat.previousPose.z - cop.z) - pursuer.gap) / stepSeconds
          : 0,
        Math.abs(seat.currentPose.speed),
      );
      pursuer.placed = false;
    }

    const result = this.chaseRoom.step(stepSeconds, input);
    // The demands are this step's and consumed on read; taken after every
    // step so none outlives the step that raised it.
    const demands = this.chaseRoom.takeDemands();
    if (result.ended) {
      this.finishChase();
      return;
    }
    // The director's demands (§39.6b.3), performed after the endings so a run
    // that just finished never regroups a cop onto its results card (M20.2).
    for (let index = 0; index < demands.length; index += 1) this.performDemand(demands[index]);
  }

  /**
   * A couch room's facts for the referee, every outlaw and every pursuer —
   * M39 Part P (§39.6b.3b "The referee", §2h), in the bench's order.
   *
   * Per outlaw (his seat, `chaseOutlawSeats`): off the route by the same
   * `StreetLoops` answer the solo face asks, crashed, teleported (a respawn
   * or a placement since his last step, M23's rule) and his R as *gave up*
   * (q225). Per pursuer, CPU or the human cop alike: crashed, parked, speed,
   * teleported, the paddle armed (R-16), and **the distance and the outlaw's
   * own closing speed to every outlaw** — M24's touch rule per pair, so a cop
   * who steers into a passing outlaw scores nothing whoever holds the slot.
   * Written in place into arrays sized at `arm`; nothing allocates.
   */
  private writeRoomFacts(stepSeconds: number, spine: RouteSpine): void {
    const outlaws = this.chaseOutlawSeats.length;
    for (let outlaw = 0; outlaw < outlaws; outlaw += 1) {
      const seatIndex = this.chaseOutlawSeats[outlaw];
      const rider = this.seats[seatIndex];
      const facts = this.outlawFactsPool[outlaw];
      if (rider === undefined || facts === undefined) continue;
      const pose = rider.currentPose;
      spine.locate(pose.x, pose.z, -1, this.spineAt);
      // Kept for his own home arrow (`chaseLaneFor`), which the solo face
      // reads straight off `spineAt`.
      this.chaseOutlawDistance[outlaw] = this.spineAt.distance;
      facts.offRoute = this.streetLoops?.offRoute(pose.x, pose.z, this.spineAt.offRoute)
        ?? this.spineAt.offRoute;
      facts.crashed = rider.controller.crashed;
      facts.teleported = this.chaseSeatPlaced[seatIndex] || movedByReset(rider.previousPose, pose, stepSeconds);
      facts.gaveUp = this.chaseGiveUp[seatIndex];
    }

    for (const pursuer of this.pursuers) {
      const facts = pursuer.facts;
      const cop = pursuer.current;
      facts.crashed = !pursuer.worldPlaced || pursuer.controller.crashed;
      facts.parked = pursuer.parked;
      facts.speed = Math.abs(cop.speed);
      facts.teleported = pursuer.placed || movedByReset(pursuer.previous, cop, stepSeconds);
      // q221 (3): a deal cannot change while his swing is wound up or live.
      facts.paddleArmed = pursuer.paddle.phase === 'windup' || pursuer.paddle.phase === 'active';
      this.writePairFacts(facts, cop, stepSeconds);
      pursuer.placed = false;
    }

    // **The human cop is the room's pursuer 0** (§2a.1): his seat is his
    // body. No director reads his clocks — he has none — but the bust, the
    // touch and his bearing readout all read these.
    const copSeat = this.chaseCopSeat;
    const cop = this.seats[copSeat];
    if (copSeat >= 0 && cop !== undefined) {
      const facts = this.humanCopFacts;
      facts.crashed = cop.controller.crashed;
      facts.parked = false;
      facts.speed = Math.abs(cop.currentPose.speed);
      facts.teleported = this.chaseSeatPlaced[copSeat] || movedByReset(cop.previousPose, cop.currentPose, stepSeconds);
      facts.paddleArmed = cop.paddle.phase === 'windup' || cop.paddle.phase === 'active';
      this.writePairFacts(facts, cop.currentPose, stepSeconds);
    }
  }

  /**
   * One cop's distance and every outlaw's own closing speed on him — the
   * solo face's per-pair arithmetic (`stepChase`), for each outlaw of the
   * room: the outlaw's move measured against where the cop *ended up* this
   * step, so the cop's own motion contributes nothing, capped by the outlaw's
   * own speed so a teleport reads as nothing rather than as a ram (M24).
   */
  private writePairFacts(facts: Pursuer['facts'], cop: EucPose, stepSeconds: number): void {
    for (let outlaw = 0; outlaw < this.chaseOutlawSeats.length; outlaw += 1) {
      const rider = this.seats[this.chaseOutlawSeats[outlaw]];
      if (rider === undefined) continue;
      const dx = cop.x - rider.currentPose.x;
      const dz = cop.z - rider.currentPose.z;
      const range = Math.sqrt(dx * dx + dz * dz);
      facts.distance[outlaw] = range;
      facts.outlawClosing[outlaw] = Math.min(
        stepSeconds > 0
          ? (Math.hypot(rider.previousPose.x - cop.x, rider.previousPose.z - cop.z) - range) / stepSeconds
          : 0,
        Math.abs(rider.currentPose.speed),
      );
    }
  }

  /**
   * Step a couch room once and act on it — M39 Part P (§39.6b.3b), the
   * bench's order: record → decide → sweep inside the referee, then this
   * step's endings (the touch's knock, the crash beat that ends in a
   * spectator), then the round's end, then the director's demands. The
   * latches the referee has now read (every R as *gave up*, every placement)
   * are spent, whatever it made of them.
   */
  private stepChaseRoom(stepSeconds: number, input: ChaseRoomInput): void {
    const result = this.chaseRoom.step(stepSeconds, input);
    const demands = this.chaseRoom.takeDemands();
    this.chaseGiveUp.fill(false);
    this.chaseSeatPlaced.fill(false);
    for (const event of result.events) this.handleChaseEvent(event);
    this.stepChaseWatchers(stepSeconds);
    if (result.ended) {
      this.finishChase();
      return;
    }
    for (let index = 0; index < demands.length; index += 1) this.performDemand(demands[index]);
  }

  /**
   * A count digit, GO, or an outlaw going out — M39 Part P (§39.6b.3b).
   *
   * **The count and GO are the race's and the bout's cues** (`raceCount`,
   * `raceGo`), one per event for the room, and **GO is the fourth
   * menu-boundary door** (`handleRaceEvent`, `handleMatchEvent`): every
   * one-shot latched through the freeze is dropped (a hop or a swing that
   * fired on the first live step would be a jump-start nobody pressed for),
   * every paddle reseeded, the contact history and any held one-foot dwell
   * cleared. GO is the boundary for one-shots and the room's one cue.
   *
   * **An outlaw going out** keeps his pane and plays his crash beat as the
   * solo face's card delay does (`CHASE.resultsDelaySeconds`), and then his
   * rig leaves the world (`stepChaseWatchers`). A touch lands as the body
   * knock the solo face gives it at the card (M24): the ram *feels* like
   * hitting a person rather than a tripwire.
   */
  private handleChaseEvent(event: ChaseEvent): void {
    if (event.kind === 'count') {
      this.audio.raceCount();
      return;
    }
    if (event.kind === 'go') {
      this.router.clearPending();
      for (const seat of this.seats) seat.paddle.cancel();
      this.clearContactHistory();
      this.cancelOneFootPoses();
      this.audio.raceGo();
      return;
    }
    if (event.kind !== 'out' || !this.chaseIsCouch) return;
    const seatIndex = this.chaseOutlawSeats[event.outlaw] ?? -1;
    const rider = this.seats[seatIndex];
    if (rider === undefined) return;
    if (event.status === 'touched') {
      this.audio.hit();
      rider.controller.softKnock(this.tuning.get('CHASE.strikeSpeedCost'));
    }
    // Read off the frozen table, as the card's delay is: how long a crash
    // beat plays is not a thing anybody tunes by feel at a gate.
    this.chaseOutBeat[seatIndex] = CHASE.resultsDelaySeconds;
  }

  /**
   * The busted outlaws, once a step — M39 Part P (§39.6b.3b "Busted, then
   * watching", q216, q226).
   *
   * A crash beat that has played out takes his rig out of the world: hidden,
   * out of contact (`outOfChaseContact`), out of every strike set
   * (`outOfChaseStrikes`, `aimAtOutlaws`) and so out of every reserve's worst
   * case by construction, his swing cancelled, and his wheel parked where it
   * lies and no longer stepped (`standStill`, `stepSeat`). His pane turns to
   * the nearest standing outlaw. And a pane already watching somebody who has
   * gone down moves on by itself — to the nearest standing outlaw, else the
   * cop — **when that rider's rig leaves the world**, not before: the bust a
   * spectator was watching plays out on his pane exactly as it does on the
   * busted rider's own (QA r2), and then nobody is left watching an empty spot.
   *
   * Two passes, so the hand-on lands on the hide step whatever the seat
   * order: first every beat runs and the seats whose beat ran out leave the
   * world, then every watching pane that can no longer keep its body — the
   * seats just hidden among them — is handed on.
   */
  private stepChaseWatchers(stepSeconds: number): void {
    for (let seatIndex = 0; seatIndex < this.seats.length; seatIndex += 1) {
      if (this.chaseOutBeat[seatIndex] < 0 || this.chaseSeatOut[seatIndex]) continue;
      this.chaseOutBeat[seatIndex] -= stepSeconds;
      if (this.chaseOutBeat[seatIndex] > 0) continue;
      const seat = this.seats[seatIndex];
      this.chaseOutBeat[seatIndex] = -1;
      this.chaseSeatOut[seatIndex] = true;
      seat.rig.group.visible = false;
      // **And his wheel leaves with it** (QA r1): parked where it lies,
      // stopped and upright, and stepped no more (`stepSeat`), so it
      // cannot get itself up on the controller's auto-recover, chirp,
      // roll on, spray or feed his own pane's speedo and the room's bed.
      this.standStill(seat, seatIndex);
      seat.paddle.cancel();
      seat.cameraMode = 'chase';
      // Nobody yet: the hand-on pass below deals his pane its first body.
      seat.spectating = null;
    }
    for (let seatIndex = 0; seatIndex < this.seats.length; seatIndex += 1) {
      const seat = this.seats[seatIndex];
      if (this.chaseSeatOut[seatIndex] && !this.watchable(seat.spectating ?? null)) {
        this.watch(seat, this.nearestWatchTarget(seatIndex));
      }
    }
  }

  /**
   * Can a watching pane keep following this? — an outlaw still in the world
   * (standing, or busted with his crash beat still playing: the watcher sees
   * the bust he was watching, and is handed on when the rig leaves, QA r2),
   * the human cop's seat, or a CPU cop of this world's pack (down or not: he
   * gets up, and a camera that left a fallen cop would be a jump the watcher
   * did not ask for). Null is "nobody", which is never watchable. A body
   * going down is still never *chosen* — `nearestWatchTarget` and the camera
   * press take standing outlaws only.
   */
  private watchable(target: SpectateTarget | null): boolean {
    if (target === null) return false;
    if (target.kind === 'pursuer') return target.index < this.pursuers.length;
    if (target.index === this.chaseCopSeat) return this.seats[target.index] !== undefined;
    const outlaw = this.chaseSeatOutlaw[target.index] ?? -1;
    return outlaw >= 0 && !this.chaseSeatOut[target.index]
      && (this.chaseRoom.statusOf(outlaw) === 'standing' || this.chaseOutBeat[target.index] >= 0);
  }

  /**
   * Who a pane starts watching — q226's default: **the nearest standing
   * outlaw** (by straight line from where the watcher went down), else the
   * cop — the human cop's seat, or the nearest standing CPU cop — else
   * nobody, which is the moment the round has ended anyway.
   */
  private nearestWatchTarget(self: number): SpectateTarget | null {
    const from = this.seats[self]?.currentPose;
    if (from === undefined) return null;
    let best: SpectateTarget | null = null;
    let bestRange = Infinity;
    for (let outlaw = 0; outlaw < this.chaseOutlawSeats.length; outlaw += 1) {
      const seatIndex = this.chaseOutlawSeats[outlaw];
      if (seatIndex === self || this.chaseSeatOut[seatIndex]) continue;
      if (this.chaseRoom.statusOf(outlaw) !== 'standing') continue;
      const pose = this.seats[seatIndex]?.currentPose;
      if (pose === undefined) continue;
      const range = Math.hypot(pose.x - from.x, pose.z - from.z);
      if (range < bestRange) {
        bestRange = range;
        best = { kind: 'seat', index: seatIndex };
      }
    }
    if (best !== null) return best;
    if (this.seats[this.chaseCopSeat] !== undefined) return { kind: 'seat', index: this.chaseCopSeat };
    for (const pursuer of this.pursuers) {
      if (pursuer.controller.crashed) continue;
      const range = Math.hypot(pursuer.current.x - from.x, pursuer.current.z - from.z);
      if (range < bestRange) {
        bestRange = range;
        best = { kind: 'pursuer', index: pursuer.index };
      }
    }
    return best;
  }

  /**
   * The camera-cycle press of a watching outlaw — q226: the next standing
   * body, outlaws first by seat, the cop last (`nextSpectateTarget`). With one
   * body left to watch the press does nothing. A press, never a step, so the
   * small lists it builds are not a hot allocation.
   */
  private cycleSpectate(seat: RiderSeat, index: number): void {
    const standingOutlawSeats: number[] = [];
    for (let outlaw = 0; outlaw < this.chaseOutlawSeats.length; outlaw += 1) {
      const seatIndex = this.chaseOutlawSeats[outlaw];
      if (this.chaseSeatOut[seatIndex] || this.chaseRoom.statusOf(outlaw) !== 'standing') continue;
      standingOutlawSeats.push(seatIndex);
    }
    const standingPursuers = this.pursuers
      .filter((pursuer) => !pursuer.controller.crashed)
      .map((pursuer) => pursuer.index);
    const current = seat.spectating ?? null;
    const next = nextSpectateTarget(current, index, standingOutlawSeats, this.chaseCopSeat, standingPursuers);
    if (next === null) return;
    // A cycle of one answers the body already watched (QA r1): the press
    // moves nowhere, so it is a no-op rather than a camera snap that throws
    // away the lag, arm, field of view and bank the pane has built up.
    if (current !== null && next.kind === current.kind && next.index === current.index) return;
    this.watch(seat, next);
  }

  /**
   * Point one watching pane at a body — the seat's own `ChaseCamera`, snapped
   * onto the new pose rather than eased across the map to it, which is
   * `syncCamera`'s rule for anything that was *put* somewhere. No new camera
   * and no new pass (§39.6b.3b): the view slot draws that body's drawn pose.
   */
  private watch(seat: RiderSeat, target: SpectateTarget | null): void {
    seat.spectating = target;
    const pose = this.followedPose(seat, false);
    seat.chase.reset(this.readChaseInput(seat, pose));
    seat.chase.writeState(seat.currentCamera);
    copyChaseCameraState(seat.currentCamera, seat.previousCamera);
    copyChaseCameraState(seat.currentCamera, seat.renderCamera);
    // A new body: no yaw, phase or blend of the last one's carries over (§50).
    this.snapSeatView(seat, pose);
  }

  /**
   * The pose a seat's camera frames — its own rider, or the body a watching
   * outlaw follows (q226): another seat's pose or a CPU cop's. `render` picks
   * the interpolated pose the frame draws, otherwise the fixed step's.
   */
  private followedPose(seat: RiderSeat, render: boolean): EucPose {
    const target = seat.spectating;
    if (target !== undefined && target !== null) {
      if (target.kind === 'seat') {
        const other = this.seats[target.index];
        if (other !== undefined) return render ? other.renderPose : other.currentPose;
      } else {
        const pursuer = this.pursuers[target.index];
        if (pursuer !== undefined) return render ? pursuer.render : pursuer.current;
      }
    }
    return render ? seat.renderPose : seat.currentPose;
  }

  /** `followedPose`'s body one step earlier, by the same fallbacks (1.3.1). */
  private followedPreviousPose(seat: RiderSeat): EucPose {
    const target = seat.spectating;
    if (target !== undefined && target !== null) {
      if (target.kind === 'seat') {
        const other = this.seats[target.index];
        if (other !== undefined) return other.previousPose;
      } else {
        const pursuer = this.pursuers[target.index];
        if (pursuer !== undefined) return pursuer.previous;
      }
    }
    return seat.previousPose;
  }

  /**
   * The rig a seat's pane is about — `followedPose`'s body as a rig (OD-3,
   * perf item "riders" 2026-10-17): the seat's own, another seat's when a
   * watching outlaw follows it, or null when he follows a CPU cop (who is no
   * seat rig). Same fallbacks as `followedPose`, so the two cannot disagree.
   */
  private followedRig(seat: RiderSeat): RidingRig | null {
    const target = seat.spectating;
    if (target !== undefined && target !== null) {
      if (target.kind === 'seat') {
        const other = this.seats[target.index];
        if (other !== undefined) return other.rig;
      } else if (this.pursuers[target.index] !== undefined) {
        return null;
      }
    }
    return seat.rig;
  }

  /** How far down the body `followedPose` names is sitting: 0 for a pursuer, who never does. */
  private followedSit(seat: RiderSeat): number {
    const target = seat.spectating;
    if (target !== undefined && target !== null) {
      if (target.kind === 'seat') {
        const other = this.seats[target.index];
        if (other !== undefined) return other.currentShares.sit;
      } else if (this.pursuers[target.index] !== undefined) {
        return 0;
      }
    }
    return seat.currentShares.sit;
  }

  /**
   * Put every chair back in the world — the round is over or being re-armed.
   * Rigs shown, nobody watching, no beat running, no latch pending. Called at
   * every chase entrance and on the way out of a couch chase (`enterState`),
   * so a hidden rig cannot follow its rider into the next mode.
   */
  private releaseChaseSeats(): void {
    for (let index = 0; index < this.seats.length; index += 1) {
      const seat = this.seats[index];
      if (this.chaseSeatOut[index]) {
        seat.rig.group.visible = true;
        seat.spectating = null;
        this.syncCamera(seat);
      } else if (seat.spectating !== undefined && seat.spectating !== null) {
        seat.spectating = null;
        this.syncCamera(seat);
      }
    }
    this.chaseSeatOut.fill(false);
    this.chaseOutBeat.fill(-1);
    this.chaseGiveUp.fill(false);
    this.chaseSeatPlaced.fill(false);
  }

  /**
   * Is this seat's input muted in a couch chase? — a busted outlaw (his pane
   * is watching, q216) or the cop seat while the room holds the cop after GO
   * (q224). Never true solo, and never for an outlaw who escaped at the bell.
   */
  private chaseSeatMuted(index: number): boolean {
    if (!this.couchChaseLive) return false;
    const room = this.chaseRoom;
    if (index === this.chaseCopSeat) return room.pursuersHeld;
    const outlaw = this.chaseSeatOutlaw[index] ?? -1;
    if (outlaw < 0 || room.phase === 'idle') return false;
    const status = room.statusOf(outlaw);
    return status !== 'standing' && status !== 'escaped';
  }

  /**
   * The cop's R when he is down — q225: **rights him where he lies**, stopped
   * and upright on the ground under him. Not a reset to anywhere: no
   * director, no return, never a teleport (§39.6b.3b "The human cop"). The
   * rider's half of `resetRiderTo` — the poses, the camera snap, the HUD
   * dwell, the swing — without its world half (the mix, the particles, the
   * pack), which belong to a respawn and not to a man getting up. His two-body
   * facts are void for the referee's next step (`chaseSeatPlaced`).
   */
  private rightInPlace(seat: RiderSeat, index: number): boolean {
    if (!this.standStill(seat, index)) return false;
    seat.paddle.cancel();
    this.syncCamera(seat);
    seat.hudModel.reset();
    this.chaseSeatPlaced[index] = true;
    return true;
  }

  /**
   * A rider stopped where he lies — upright, still, on the ground under him,
   * his input edges and his voice's crash book cleared (`resetRider`, so no
   * recovery chirp can follow). Never a teleport. The shared half of the cop's
   * R (`rightInPlace`) and of a busted outlaw's hide (`stepChaseWatchers`,
   * QA r1). The controller's spawn rebinds to the spot, which is harmless:
   * every chase entrance re-stands each seat on an explicit grid spawn
   * (`placeChaseGrid`).
   */
  private standStill(seat: RiderSeat, index: number): boolean {
    const pose = seat.currentPose;
    const ground = createGroundSample();
    this.terrain.sampleGround(pose.x, pose.z, ground);
    // The reset clears the 360s' calm offset, so it is taken off the heading too.
    const headingY = seat.controller.headingLessFullSpins;
    if (!seat.controller.reset({ position: { x: pose.x, y: ground.height, z: pose.z }, headingY })) return false;
    this.clearOneFootPose(seat);
    this.syncSeatPose(seat);
    seat.lastThrottle = seat.askedThrottle = 0;
    seat.lastSteer = seat.askedSteer = 0;
    seat.wasCrashed = false;
    seat.lastStumbles = 0;
    this.audio.resetRider(index);
    return true;
  }

  /**
   * Do what the referee asked — M39 Part P (§2h), the bench's dispatch.
   *
   * - **`tail-return`** — the tail's regroup (`regroupTail`), refusals and all.
   * - **`post-return`** — a patrol back to a qualifying post, parked.
   * - **`patrol-wake`** — unparked, and his brain found where he stands (near
   *   his post's route distance). His way to the rider is `StreetLoops`' short
   *   way round the ring, with its seam wrap and hysteresis unchanged — the
   *   brain's own pursuit of the quarry it was just dealt; nothing about his
   *   pursuit is new (§39.6b.3 "Waking").
   * - **`re-deal`** — nothing: the new quarry is read from `quarryOf` on the
   *   next step. Counted for F3 and the specs.
   *
   * A return that cannot be placed is simply not placed: the referee has
   * already wound his clocks back by the retry and asks again.
   */
  private performDemand(demand: ChaseDemand): void {
    const pursuer = this.pursuers[demand.pursuer];
    if (pursuer === undefined) return;
    const counts = this.chaseDemandCounts;
    switch (demand.kind) {
      case 're-deal':
        counts.reDeals += 1;
        return;
      case 'patrol-wake':
        if (demand.cause === 'proximity') counts.proximityWakes += 1;
        else counts.quietWakes += 1;
        pursuer.parked = false;
        pursuer.returning = false;
        this.writePursuerView(pursuer);
        pursuer.brain.place(pursuer.view, pursuer.post?.distance ?? -1);
        return;
      case 'tail-return':
        if (this.regroupTail(pursuer, demand.outlaw)) {
          counts.tailReturns += 1;
          pursuer.returning = false;
        } else {
          counts.refusedReturns += 1;
          pursuer.returning = true;
        }
        return;
      case 'post-return':
        if (this.returnToPost(pursuer, demand.outlaw)) {
          counts.postReturns += 1;
          pursuer.returning = false;
        } else {
          counts.refusedReturns += 1;
          pursuer.returning = true;
        }
        return;
      case 'intercept':
        // Ahead on his road, else a post, else he keeps riding (`interceptAhead`).
        if (this.interceptAhead(pursuer, demand.outlaw)) {
          counts.roadblocks += 1;
          pursuer.returning = false;
        } else {
          counts.refusedReturns += 1;
          pursuer.returning = true;
        }
        return;
    }
  }

  /**
   * The pack for F3 — M39 Part P (§39.6b.3 "Diagnostics"): each pursuer's
   * role, state, gap and cap reason, and where the posts came from. Filled in
   * place into slot-owned rows, on the overlay's rule that a visible panel
   * does not allocate a fresh report every refresh; the referee's `state`
   * (which does allocate) is read once per refresh, a few times a second, and
   * only while F3 is open. Null with no pack.
   */
  private debugChaseContext(): DebugContext['chase'] {
    if (this.pursuers.length === 0 && !(this.chaseIsCouch && this.chaseCopSeat >= 0)) return null;
    const room = this.chaseRoom;
    const referee = room.phase === 'idle' ? null : room.state.pursuers;
    const rows = this.debugChaseRows;
    rows.length = 0;
    for (const pursuer of this.pursuers) {
      const row = this.debugChaseRowPool[pursuer.index];
      row.role = pursuer.role;
      row.state = this.pursuerPhaseWord(pursuer, referee?.[pursuer.index]?.phase ?? null);
      row.gap = pursuer.gap;
      row.cap = pursuer.parked && this.appState.current === 'chase' ? '—' : pursuer.brain.capReason;
      rows.push(row);
    }
    // **F3 names the slot's holder** (§39.6b.3b "Claiming the slot"): a seat
    // holding Officer Dorkins is the room's pursuer 0, listed as his chair
    // where the CPU pack's rows would be — no director, so no cap and no
    // return — while a CPU slot is its tail and patrols as above.
    const copSeat = this.chaseCopSeat;
    const cop = this.seats[copSeat];
    if (this.chaseIsCouch && copSeat >= 0 && cop !== undefined && rows.length < this.debugChaseRowPool.length) {
      const row = this.debugChaseRowPool[rows.length];
      row.role = `P${copSeat + 1} (seat)`;
      row.state = cop.controller.crashed ? 'down' : referee?.[0]?.phase ?? 'riding';
      row.gap = this.gapFor(cop.currentPose);
      row.cap = '—';
      rows.push(row);
    }
    const context = this.debugChase;
    context.posts = this.patrolPosts?.source ?? 'none';
    context.probe = this.copsProbe ?? null;
    return context;
  }

  /**
   * The couch room for the QA bridge — M39 Part P. Read once per snapshot
   * (the referee's `state` allocates, which a bridge read may). The pane
   * half-angles are measured fresh here, from the same arithmetic a return
   * refuses on (`paneHalfAngle`), so a spec can read what every pane shows.
   */
  private chaseRoomSnapshot(): ChaseRoomSnapshot {
    const room = this.chaseRoom;
    const armed = room.phase !== 'idle';
    const state = armed ? room.state : null;
    const views = Math.min(this.renderer.viewCount, this.seats.length);
    const halfAngles: number[] = [];
    for (let view = 0; view < views; view += 1) {
      // The selected view's own lens since 1.3.0 (§50), as a return reads it.
      const seat = this.seats[view];
      const fov = this.writeReturnPane(seat, this.followedPose(seat, false), this.snapshotPane, view);
      halfAngles.push(this.paneHalfAngle(seat, view, fov));
    }
    if (this.chaseIsCouch) this.refreshRoomPanes();
    return {
      couch: this.chaseIsCouch,
      phase: room.phase,
      countdown: state?.countdown ?? 0,
      bellSeconds: state?.bellSeconds ?? 0,
      outlawSeats: [...this.chaseOutlawSeats],
      copSeat: this.chaseCopSeat,
      pack: this.pursuers.length,
      pursuersHeld: room.pursuersHeld,
      standing: state?.standing ?? this.chaseOutlawSeats.length,
      outlaws: this.chaseOutlawSeats.map((seat, outlaw) => ({
        seat,
        status: state?.outlaws[outlaw]?.status ?? 'standing',
        by: state?.outlaws[outlaw]?.by ?? -1,
        survived: state?.outlaws[outlaw]?.survived ?? 0,
        place: state?.outlaws[outlaw]?.place ?? 0,
        nearestCopMetres: state?.outlaws[outlaw]?.nearestCopMetres ?? Infinity,
      })),
      busts: state?.pursuers.map((pursuer) => pursuer.busts) ?? [],
      out: this.seats.map((_seat, index) => this.chaseSeatOut[index] === true),
      spectating: this.seats.map((seat) => seat.spectating ?? null),
      paneHalfAngles: halfAngles,
      returnCone: this.returnCone(),
    };
  }

  /**
   * A pursuer's state in F3's and the QA bridge's words (§39.6b.3
   * "Diagnostics": parked / waking / chasing / returning) — the referee's
   * phase while a round is armed, `returning` while a return it demanded is
   * still owed; outside a round (the probe, the title's world) `riding`, or
   * `parked` for a patrol standing at his post.
   */
  private pursuerPhaseWord(pursuer: Pursuer, referee: PursuerPhase | null): ChasePursuerSnapshot['phase'] {
    if (referee === null) return pursuer.parked && !this.chaseProbe ? 'parked' : 'riding';
    if (referee !== 'parked' && pursuer.returning) return 'returning';
    return referee;
  }

  /**
   * The solo outlaw's ending in M18's words — the room's status mapped the
   * way `ChaseRun.state` maps it (§2a.6), so the QA bridge, the card and the
   * records keep one vocabulary. `gaveUp` is a couch-only ending (q225) and
   * never set solo.
   */
  private chaseOutcome(): { readonly phase: ChasePhase; readonly outcome: ChaseOutcome } {
    const room = this.chaseRoom;
    if (room.phase === 'running' || room.phase === 'countdown') return { phase: 'running', outcome: 'none' };
    if (room.phase !== 'ended') return { phase: 'idle', outcome: 'none' };
    const status = room.statusOf(0);
    return {
      phase: status === 'escaped' ? 'escaped' : 'busted',
      outcome: status === 'standing' || status === 'gaveUp' ? 'none' : status,
    };
  }

  /** The clock ran out, or it did not. Score it, offer it, and show the card. */
  private finishChase(): void {
    // **A couch round is the room's card, and nothing is filed** (§39.6b.3b
    // "Sound, HUD, card, records"): the card is frozen from the referee's
    // result, every outlaw's touch has already landed as its own knock on its
    // own step (`handleChaseEvent`), and the card waits the same delay.
    if (this.chaseIsCouch) {
      this.freezeChaseRoomCard();
      this.resultsIn = CHASE.resultsDelaySeconds;
      return;
    }
    const { outcome } = this.chaseOutcome();
    // The touch bust lands as a body knock — M24. The referee decided the run;
    // this is what the ram *feels* like: the strike's own thud and stagger, so
    // riding into him reads as hitting a person rather than a tripwire. The
    // same public `softKnock` the paddle strike spends, so the wobble-caller
    // census is untouched, and the ride is already over before the wobble can
    // cost anything.
    if (outcome === 'touched') {
      this.audio.hit();
      this.seats[0].controller.softKnock(this.tuning.get('CHASE.strikeSpeedCost'));
    }
    // Seconds standing: the bell for an escape, the ending step otherwise —
    // `ChaseRun`'s `escapeSeconds − remaining`, off the room's own clock.
    const survived = this.chaseRoom.elapsed;
    this.lastChase = {
      survived,
      escaped: outcome === 'escaped',
      outcome,
    };
    this.lastChaseWasRecord = false;

    // A probe session rides a world — or, since `?cops=` joined `probing`, a
    // pack — nobody else can ride, so no best is filed from one. The chase
    // probe is deliberately absent from `probing` — it changes no world — but
    // a *hazard* or *target* probe changes this one.
    //
    // **And nothing is filed from a couch** — `couchSession`, the one
    // predicate all four record sites ask (§39.6b.3b "Records"). A couch round
    // never reaches this line (it returns above with its card), and the
    // question is asked here anyway so the rule is read where a record is
    // written rather than inferred from a branch.
    if (!this.probing && !this.couchSession) {
      const candidate: ChaseRecord = {
        levelId: this.recordWorldId,
        seconds: survived,
        escaped: outcome === 'escaped',
        setAt: new Date().toISOString(),
        // **Filed by the force it was ridden against** (q208): the rule's
        // pack at one human, three. A three-cop best neither evicts nor is
        // compared with the one-cop bests every save before Part P holds.
        force: SOLO_CHASE_FORCE,
      };
      this.lastChaseWasRecord = this.chaseRecords.submit(candidate);
    }

    // Read off the frozen table rather than the store, like the timed run's own
    // delay: how long a card waits is not a thing anybody tunes by feel at a
    // gate, and only registered paths may be read through `LiveTuning`.
    this.resultsIn = CHASE.resultsDelaySeconds;
  }

  /**
   * Freeze a couch round's card — M39 Part P (§39.6b.3b, q222).
   *
   * **Everything on it is the referee's**: the headline from `swept` and
   * `escaped`, every outlaw's shared place (q86), how long he stood and how
   * he went, the cop's busts summed over the slot — whoever held it, which
   * `ChaseCardCop.seat` names (q227: "Officer Dorkins (P3)" or the CPU). Game
   * adds only what it alone knows: whose seat each outlaw is and who is
   * wearing it (the name is each seat's "You", q222, q68), and the route
   * seed. The words are `ui/chaseRoomCard.ts`'s. `lastChase` is set beside
   * it so `resultsMode` reads a chase; nothing about it is a record.
   */
  private freezeChaseRoomCard(): void {
    const state = this.chaseRoom.state;
    const result = state.result;
    const outlaws: ChaseCardOutlaw[] = this.chaseOutlawSeats.map((seatIndex, outlaw) => {
      const ended = result?.outlaws[outlaw];
      const live = state.outlaws[outlaw];
      const rider = this.seats[seatIndex];
      return {
        seat: seatIndex,
        name: characterSpec(rider?.character ?? DEFAULT_CHARACTER).name,
        status: ended?.status ?? live?.status ?? 'standing',
        survived: ended?.survived ?? live?.survived ?? 0,
        place: ended?.place ?? live?.place ?? 0,
      };
    });
    let busts = 0;
    for (const pursuer of result?.pursuers ?? state.pursuers) busts += pursuer.busts;
    const cop: ChaseCardCop = { seat: this.chaseCopSeat, busts };
    this.lastChaseRoom = {
      seconds: result?.seconds ?? state.elapsed,
      bellSeconds: result?.bellSeconds ?? state.bellSeconds,
      swept: result?.swept ?? false,
      escaped: result?.escaped ?? 0,
      outlaws,
      cop,
      seed: this.levelId === 'generated' ? this.seed : '',
    };
    this.lastChase = {
      survived: this.chaseRoom.elapsed,
      escaped: (result?.escaped ?? 0) > 0,
      outcome: 'none',
    };
    this.lastChaseWasRecord = false;
  }

  /**
   * A finished chase, as words — M18.
   *
   * Three outcomes and three headings, because the player already knows which
   * one happened and a card that hedged would be describing something else.
   * The rows are the two facts worth having: how long they lasted, and what the
   * best on this route is — against the pack this run was ridden against
   * (q208). Formatting is upstream, like every number that reaches this screen.
   */
  private buildChaseResults(run: { survived: number; escaped: boolean; outcome: string }): ResultsView {
    const best = this.probing ? null : this.chaseRecords.best(this.recordWorldId, SOLO_CHASE_FORCE);
    // The score to beat is the one standing *before* this run, so on a record
    // run the comparison comes off the run rather than off the store.
    const previous = this.lastChaseWasRecord ? null : best;
    const notes: string[] = [];
    if (this.levelId === 'generated') notes.push(`Route seed ${this.seed}`);
    if (this.probing) notes.push('Diagnostic run — personal best not saved');
    else if (!this.chaseRecords.persistent) {
      notes.push('This browser is not keeping personal bests');
    }
    // q213: the one-cop best survives in storage and is never compared — one
    // line says it is there, and nothing else does. A probe reads no record.
    // The words are `ui/chaseRoomCard.ts`'s (`oneCopBestNote`), after the
    // diagnostic and persistence notes and before the outcome's.
    // Read from Classic's book whatever is ridden: they were all set with it.
    const oneCop = oneCopBestNote(this.probing ? null : this.bests.classic.chase.best(this.recordWorldId, 1));
    if (oneCop !== null) notes.push(oneCop);
    const otherChase = this.otherSteeringBest((books) => {
      const row = books.chase.best(this.recordWorldId, SOLO_CHASE_FORCE);
      return row === null ? null : `${formatRunTime(row.seconds)}${row.escaped ? ', escaped' : ''}`;
    });
    if (otherChase !== null) notes.push(otherChase);
    if (run.outcome === 'strayed') notes.push('You left the route and the clock ran out on it');
    // An officer, not a name: with three identical rigs on the road (q211) the
    // rule is the point, not which of them it was (§39.6b.3 "Sound, HUD,
    // card"). Written once, in `ui/chaseRoomCard.ts`.
    if (run.outcome === 'touched') notes.push(CHASE_TOUCH_NOTE);

    const heading = run.escaped
      ? (this.lastChaseWasRecord ? 'Escaped — new record' : 'Escaped')
      : run.outcome === 'strayed' ? 'Out of bounds' : 'Busted';

    return {
      heading,
      isRecord: this.lastChaseWasRecord,
      totalCaption: 'This run',
      bestCaption: 'Best',
      total: formatRunTime(run.survived),
      best: previous === null ? '—' : formatRunTime(previous.seconds),
      deltaToBest: previous === null || Math.abs(previous.seconds - run.survived) < 0.005
        ? ''
        : `${run.survived > previous.seconds ? '+' : ''}${(run.survived - previous.seconds).toFixed(2)}`,
      ahead: previous !== null && run.survived > previous.seconds,
      table: { caption: 'Chase summary', label: 'Result', value: 'Time', delta: '' },
      rows: [
        {
          label: run.escaped ? 'Survived' : 'Lasted',
          time: formatRunTime(run.survived),
          delta: '',
          ahead: false,
        },
        {
          label: 'Best on this route',
          time: previous === null ? '—' : formatRunTime(previous.seconds),
          delta: '',
          ahead: false,
        },
      ],
      notes,
    };
  }

  /**
   * Turn a finished track day into the words on the results card — M23.
   *
   * **The headline number is the best lap**, not the session: a track day is
   * not a race and the afternoon's total means nothing, which is exactly what
   * §23.6 settles by making the record the best lap. Everything else is the
   * story — how many laps, how many counted, and what the three sectors would
   * add up to if a rider ever put their best three together, which is the one
   * number that tells a rider there is more in it.
   *
   * The rows are the best lap's own sectors against the record that was
   * standing when the session began — `lastTrackDayPreviousSplits`, captured
   * at the entrance for `lastResultPreviousSplits`'s reason: by now the store
   * holds this session's lap and comparing it with itself prints a column of
   * zeroes under a summary that correctly reads seconds faster.
   */
  private buildTrackDayResults(session: TrackDaySessionResult): ResultsView {
    const best = session.bestLapSeconds;
    const previous = session.previousBest;
    const previousSplits = this.lastTrackDayPreviousSplits;

    const rows: ResultsRow[] = [];
    // Index zero is the line the lap started from, whose split is zero by
    // construction. A row reading `0:00.00` teaches the player nothing — the
    // same skip the timed run's card makes, one mode later.
    for (let index = 1; index < session.bestLapSplits.length; index += 1) {
      const delta = index < previousSplits.length
        ? session.bestLapSplits[index] - previousSplits[index]
        : null;
      rows.push({
        label: session.labels[index] ?? `Sector ${index}`,
        time: formatRunTime(session.bestLapSplits[index]),
        delta: delta === null ? '' : formatDelta(delta),
        ahead: delta === null || Math.round(delta * 100) < 0,
      });
    }

    const notes: string[] = [];
    notes.push(session.lapsCounted === session.lapsRidden
      ? `${lapCount(session.lapsCounted)} counted`
      : `${lapCount(session.lapsCounted)} counted of ${session.lapsRidden}`);
    // **Only when it is actually quicker than the best lap.** A rider who put
    // every sector together on one lap has an ideal lap equal to it, and
    // printing "there is 0.00 in it" would be furniture.
    if (
      session.idealLapSeconds !== null
      && best !== null
      && best - session.idealLapSeconds >= 0.01
    ) {
      notes.push(`Best sectors together ${formatRunTime(session.idealLapSeconds)}`);
    }
    notes.push(
      `Top speed ${formatSpeedPair(session.topSpeed, this.options.current.speedUnit)}`,
    );
    if (session.crashes > 0) {
      notes.push(session.crashes === 1 ? 'One crash' : `${session.crashes} crashes`);
    }
    if (this.probing) {
      notes.push('Diagnostic session — best lap and replay not saved');
    } else {
      if (this.lastTrackDayGhostDropped) notes.push('Replay not saved — storage full');
      if (!this.records.persistent) {
        notes.push('This browser will not save times after you close the tab');
      }
    }
    const otherLap = this.otherSteeringLap();
    if (otherLap !== null) notes.push(otherLap);

    const delta = best !== null && previous !== null ? best - previous : null;

    return {
      // **The heading comes from what the store did**, never from the
      // referee's own `beatRecord` — the two are computed by layers that may
      // not import each other, and they disagreed once already at a margin of
      // exactly one hundredth of a second. Reporting the store's answer means a
      // future drift costs a wrong field on a snapshot rather than a
      // celebration over a lap the player will not find next session.
      heading: this.lastTrackDayWasRecord
        ? 'New best lap'
        : best === null ? 'No lap set' : 'Session complete',
      isRecord: this.lastTrackDayWasRecord,
      // **The afternoon's best lap, not "this run".** A track day has no run
      // to report — it has laps — and the number beside it is the record the
      // player arrived with rather than a best they are still chasing.
      totalCaption: 'Best lap',
      bestCaption: 'Record',
      total: best === null ? '—' : formatRunTime(best),
      best: previous === null ? '—' : formatRunTime(previous),
      deltaToBest: delta === null || Math.round(delta * 100) === 0 ? '' : formatDelta(delta),
      ahead: delta !== null && Math.round(delta * 100) < 0,
      // Sectors, not checkpoints, and measured against the record the session
      // *arrived* with — which is what `lastTrackDayPreviousSplits` is and why
      // the column cannot honestly say "vs best" on a card whose own best is
      // the lap in front of it.
      table: { caption: 'Best lap sectors', label: 'Sector', value: 'Time', delta: 'vs record' },
      rows,
      // **The afternoon's trick events, not the best lap's** — M36 §36.6. The
      // table above is one lap, because a record is; this is the session,
      // because "the afternoon's events" is what §36.6 says it counts, void
      // laps included. One group and no name: a lap session is seat 0's.
      tricks: [tricksCounts('', session.tricks)],
      notes,
    };
  }

  /**
   * The record that is comparable with the world under the wheel.
   *
   * `?hazardprobe=` deliberately replaces a generated route's placed hazards
   * while retaining its ordinary level id: it is a diagnostic, not another
   * seed. That also means a time or ghost from either version is not evidence
   * about the other one. Keep the records store completely outside a probe
   * run — no reference loaded, no replay shown, and no result written — rather
   * than letting one id silently name two timed courses.
   */
  private recordForCurrentWorld(): RouteRecord | null {
    return this.probing ? null : this.records.best(this.recordWorldId);
  }

  /** The other steering's best time or lap on this world, for the card's small line. */
  private otherSteeringLap(): string | null {
    return this.otherSteeringBest((books) => {
      const row = books.laps.best(this.recordWorldId);
      return row === null ? null : formatRunTime(row.totalSeconds);
    });
  }

  /** The engine-independent key every record, ghost and run id uses. Not
   * `levelPlan.id`, whose prepared form hashes floats (`populationWorld.ts`). */
  private get recordWorldId(): string {
    return recordWorldIdOf(this.levelPlan);
  }

  /**
   * Point the run and the ghost at the stored personal best for this level.
   *
   * Done at the start of every attempt rather than once at boot, because a
   * record set on the previous attempt is the one the next attempt should be
   * racing — the ghost a player wants is the one that just beat them.
   */
  private loadRecordReference(): void {
    const best = this.recordForCurrentWorld();
    this.challenge.setReference(
      best === null ? null : { totalSeconds: best.totalSeconds, splits: best.splits },
    );
    // A ghost that fails to decode costs the replay and nothing else — the
    // time still stands and the deltas still work. `records.ts` already
    // refuses to store an undecodable one, so this is the second line of the
    // same defence rather than the first.
    this.ghostPlayer = new GhostPlayer(best?.ghost ? decodeGhost(best.ghost) : null);
  }

  /**
   * Is the rider carrying a paddle at all? — M14.
   *
   * **The one seam between the weapon and the mode**, and it is deliberately a
   * single expression rather than a check scattered through the step. The
   * paddle is wielder-agnostic by construction, so *something* has to decide
   * who is holding one, and the plan's answer is that the mode decides. Until
   * the Knockabout mode itself lands, the honest reading of "is a paddle in
   * play" is "does this world have anything to swing at" — and when the cop
   * arrives with the chase direction, this is the expression that grows a
   * second clause rather than the step growing a second concept.
   *
   * It also gates the touch button and the drawn paddle, so all three answers
   * come from one place and cannot disagree.
   */
  get paddleEquipped(): boolean {
    // The mode, plus the diagnostic. `?targetprobe=` exists so the owner can
    // ride the phase-2 and phase-1 gates in the same session — "does a target
    // read far enough ahead" and "does throwing the paddle at nothing feel like
    // swinging something" — and both need a paddle in hand outside the mode.
    //
    // **And the cop seat of a couch chase** — M39 Part P (§39.6b.3b, R-11).
    // Since the chase gave one seat a paddle and the others none, this getter
    // is "does *any* seat carry one" — the touch button's question, which a
    // phone never asks of a couch — and every per-seat reader goes through
    // `paddleEquippedFor`.
    return this.appState.current === 'knockabout' || this.targetProbe !== undefined
      || this.couchCopArmed;
  }

  /**
   * Is *this* seat carrying a paddle? — M39 Part P (§39.6b.3b, R-11, §13 q28).
   *
   * `paddleEquipped` stopped being one answer for the room the day a seat
   * could be the cop: in a couch chase the cop seat swings and the outlaws do
   * not (a symmetric paddle is fine at 1v1 and indefensible at 3v1). Every
   * other mode is every seat alike, exactly as before, so Knockabout and the
   * target probe read the Game-wide answer unchanged. The swing's legality,
   * its step, the drawn paddle and the QA bridge all ask here, so the four
   * cannot disagree about who is armed.
   */
  paddleEquippedFor(seat: number): boolean {
    if (this.couchChaseLive) return seat === this.chaseCopSeat;
    return this.paddleEquipped;
  }

  /** A couch chase is on screen and a seat holds the cop: the one seat with a paddle (R-11). */
  private get couchCopArmed(): boolean {
    return this.couchChaseLive && this.chaseCopSeat >= 0;
  }

  /**
   * Is a couch chase being ridden? — M39 Part P. The room was armed for a
   * couch and the app is in the ride (a pause, the settings screen and the
   * results card are not riding, and ask their own questions).
   */
  private get couchChaseLive(): boolean {
    return this.chaseIsCouch && this.appState.current === 'chase';
  }

  /**
   * Is this a couch session? — **the one predicate every record site asks**,
   * M39 Part P (§39.6b.3b "Records", §2h).
   *
   * Nothing a couch rides is filed: not a Knockabout run, not a race's laps,
   * not a Trick Run score, not a chase. Four modes learned that rule one at a
   * time and each wrote its own seat-count test (`seatCount > 1`,
   * `seatCount >= 2`, `seats !== 1`); this names it once so the fifth mode
   * asks rather than rediscovers it. Two or more seats, because a seat is a
   * rider in the world and one rider is the solo game.
   */
  get couchSession(): boolean {
    return this.seatCount >= 2;
  }

  /**
   * Is rider-to-rider contact being resolved this step? — M26 Phase 1 (§26.3).
   *
   * **`paddleEquipped`'s exact model, and for its exact reason.** Something has
   * to decide whether contact exists, and the moment that decision is spelled
   * out in more than one place the step, a future mode and a future diagnostic
   * can each hold a different opinion — which is how a mechanic ends up on in
   * the simulation and off in the HUD. One expression, read by the step and
   * reported on `snapshot()`, so the two cannot disagree.
   *
   * Two clauses, and both are load-bearing:
   *
   *   - **`seatCount >= 2`** is what keeps single player byte-identical.
   *     There is no pair to test with one rider, and this is the clause that
   *     says so rather than leaving `seats[1]` to be undefined somewhere
   *     downstream. It read `=== 2` from M26 until M27 Phase 1, deliberately,
   *     because "a third seat is three pairs and a different question" and
   *     answering it wrongly-but-quietly would have been worse than not
   *     answering it. **M27 answers it**: every unordered pair of seats is
   *     resolved, each with its own cooldown, which is the same mechanic at
   *     its real N rather than a second one. Contact is unconditional couch
   *     behaviour (the toggle was removed on the owner's M26 ride), so a room
   *     of four bumps exactly as a room of two does.
   *   - **`contactEnabled`** is the session's own answer, default on, and the
   *     thing Phase 2's join-panel toggle writes.
   */
  /**
   * Is the grid still held? — M27 Phase 3 (q96).
   *
   * One expression, read by the step and reported on `snapshot()`, on
   * `contactLive`'s exact argument below: the moment "are we frozen" is
   * spelled out in two places, the step and the HUD can hold different
   * opinions about whether the race has started.
   */
  get raceFrozen(): boolean {
    return this.race.state.phase === 'countdown';
  }

  /**
   * Is the bout still held? — M37 §37.4 (q170), `raceFrozen`'s sibling.
   *
   * **A separate getter rather than a widened `raceFrozen`**, because the two
   * freezes are not the same freeze. A race countdown neutralises *intent* and
   * keeps integrating: the grid is flat, and a rider handed neutral input on
   * it stays put. A Knockabout ring is stood wherever the world's spawn is,
   * and Phase 2 measured what neutral input does on a slope — a pavement
   * descent steeper than about 2 % rolls away on its own, 2.8 m in three
   * seconds at 10 % (`scratchpad` §4). So this one stops the step instead of
   * emptying it, and the race keeps the semantics it shipped with.
   *
   * `match.phase`, not `match.state.phase`: read once per seat per step.
   */
  get matchFrozen(): boolean {
    return this.match.phase === 'countdown';
  }

  /**
   * Either count, for the things that behave the same under both.
   *
   * One expression on `raceFrozen`'s own argument: the moment "has this room
   * been released yet" is spelled out twice, the step and the HUD can hold
   * different opinions about it.
   */
  get startFrozen(): boolean {
    return this.raceFrozen || this.matchFrozen || this.chaseFrozen;
  }

  /**
   * Is the couch chase's count still holding the room? — M39 Part P (q223),
   * `matchFrozen`'s sibling and frozen the same way: the step is stopped,
   * not emptied, because the grid is laid out at the town's spawn and a
   * spine can start on a slope — neutral input would let a rider roll off
   * his slot before GO. The pursuers are held with everybody (`stepPursuers`
   * returns on it), so the outlaws' only head start is the 20 m.
   *
   * Never true solo: the solo face arms with no count.
   */
  get chaseFrozen(): boolean {
    return this.appState.current === 'chase' && this.chaseRoom.phase === 'countdown';
  }

  get contactLive(): boolean {
    return this.seatCount >= 2 && this.contactEnabled;
  }

  /**
   * Turn contact on or off for this session — **the QA bridge and nothing
   * else in this phase**.
   *
   * `spawnSecondRider`'s discipline exactly: no URL parameter, no menu, no
   * option, on purpose. The player-facing control is the join panel's toggle
   * in Phase 2; until then this exists so a spec can prove the flag is a real
   * gate rather than a constant, which is the only way the `contactEnabled`
   * half of `contactLive` can be mutation-checked at all.
   */
  /**
   * Choose what this couch session is for — M26 Phase 5, q78.
   *
   * **The string is refused rather than trusted.** It arrives from a `<select>`
   * whose options are markup, and a stale one — an option for a ride that was
   * renamed, or a race added to the template before it was added to the state
   * machine — would otherwise reach `goTo` as a mode nobody built. `isCouchRide`
   * is the one place that answers what a couch may be started into, and it
   * lives beside the list the panel is drawn from.
   */
  setCouchRide(ride: string): void {
    this.pausedView.invalidate('bridge');
    if (!isCouchRide(ride)) return;
    // Leaving the chase on the join panel re-deals the cop card first (q215):
    // the wheel only offers him on the chase, so no other ride may keep him.
    this.dealRosterFor(ride);
    // **No width refusal since M37** (§37.1). This line read
    // `if (this.rideBlockedForSeats(ride)) return;` — the door agreeing with
    // the greyed button, on `switchCouchRide`'s rule that the two must refuse
    // on identical terms. They still do: the join panel blocks nothing now, so
    // the control is live and so is the press.
    this.couchRide = ride;
    this.updateCouchPanel();
    this.updateIdlePane();
  }

  /**
   * Change what a couch session is for, without going back to the title — the
   * owner's 2026-08-27 ride, extended to the results card by his 2026-08-28 one.
   *
   * **`startCouch` from the middle of a session, minus the parts that are
   * about sitting down.** The claims stay, the seats stay, the guest keeps the
   * rider they picked; what changes is the mode entrance, which is the same one
   * the join panel takes and never a `goTo` past it — Knockabout stands the
   * discs back up and arms the referee by seat count, and reaching around that
   * would be a match with no rules attached to it.
   *
   * **Two screens, because those are the two places a couch stops riding.** A
   * pause is the middle of a session and the results card is the end of a
   * match, and the owner met the second one the way a player does: *"the end
   * screen after finishing knockabout currently makes u return to main menu if
   * u wanna switch modes (to freeride); no good."* Sending two people through
   * the title to stop keeping score is the same journey the pause menu's own
   * switch was built to delete.
   *
   * **Refused for anything that is not a couch session** — two, three or four
   * since M37 (§37.1) — so a single player who somehow reached this string
   * gets nothing rather than a seat count the referee was not armed for. Both
   * screens only draw the control for a couch, and this is the door agreeing
   * with the screen rather than trusting it.
   *
   * **Refused when it would change nothing**, which is not merely tidy: the
   * chooser is a report, both buttons are live, and pressing the one already
   * lit would otherwise reset both riders to the spawn — a control that
   * teleports you for saying what is already true. What "carry on" *means*
   * differs by screen, so each one leaves the way its own primary action does:
   * a pause resumes, and a finished match rides another one.
   */
  switchCouchRide(ride: string): void {
    this.pausedView.invalidate('bridge');
    if (!isCouchRide(ride) || this.pendingRoute !== null) return;
    // **Any couch, not a full one** — M27 Phase 1. The test read
    // `!== COUCH_SEATS` while a couch was always exactly two seats, so it was
    // simultaneously "this is a couch" and "this couch is full"; the day the
    // constant moved to four it became a switch that only worked for rooms of
    // exactly four people. What it always meant is `seatCount >= 2` — which
    // since M39 Part P has a name (`couchSession`).
    if (!this.couchSession) return;
    // **And the width refusal that used to sit here is gone** — M37 §37.1.
    // It read `if (this.rideBlockedForSeats(ride)) return;`, because
    // Knockabout was a two-seat fight until its four-player rules were opened
    // (q94). They are opened: two, three and four are all legal here. The
    // world-capability refusal below is a different question and stays.
    const from = this.couchRideOnScreen();
    if (from === null) return;
    if (ride === from) {
      // Already what it is: leave the way the screen's own primary action
      // leaves, so the button under the finger still does the obvious thing.
      if (this.appState.current === 'paused') this.appState.resumeRide();
      else if (from === 'race') this.enterTrackDay();
      else if (from === 'trickRun') this.enterTrickRun();
      else if (from === 'chase') this.enterChase();
      else this.enterKnockabout();
      return;
    }
    // A mode press requests a playable session. Keep the room on this card
    // while a compatible course is generated; commit the mode only on success.
    if (ride === 'knockabout' && this.couchBlockReason() !== null) {
      this.newRouteHere('knockabout');
      return;
    }
    // **The chase's venue rule, on the same terms** — M39 Part P (§39.6b.3b):
    // the town or a fresh route. Neither card may open the routes panel (it is
    // not their successor), so a room asking for the chase from BelVar or
    // Switchback is given a fresh route and the chase on it, the mode
    // committed only when the route has built (`rideLoadedWorld`).
    if (ride === 'chase' && !this.chaseAvailable) {
      this.newRouteHere('chase');
      return;
    }
    // **The cop is re-dealt before anything is written** — q215, M26's
    // refusal-before-write rule: leaving the chase gives the seat holding
    // Officer Dorkins a playable rider now, ahead of the ride, the world and
    // the referee, so no other mode ever begins with a cop seated in it.
    this.dealRosterFor(ride);
    this.couchRide = ride;
    if (ride === 'trickRun') {
      // **The same door every other control takes** — M38 §38.6. Trick Run is
      // the second couch ride that changes the world (the park is where it is
      // ridden), which is why this cannot be a `goTo`: the room asked for a
      // score and a score has a venue.
      this.enterTrickRun();
      return;
    }
    if (ride === 'race') {
      // **The same door the join panel takes** — `enterTrackDay` swaps to the
      // circuit, arms the referee by seat count and lays out the grid. Racing
      // is the one couch ride that changes the world, which is why it cannot
      // be a `goTo`: the room asked for a race and a race has a venue.
      this.enterTrackDay();
      return;
    }
    if (ride === 'knockabout') {
      // `enterKnockabout` arms the referee and stands both riders at their own
      // slots itself, which is the whole of what this branch needs — and since
      // 2026-08-28 the order matters twice over, because the armed match is
      // what widens those slots (`slotSpacing`).
      this.enterKnockabout();
      return;
    }
    if (ride === 'chase') {
      // **The same door the join panel takes** — M39 Part P. `enterChase`
      // deals the room, sizes the pack, stands every seat on the room's start
      // and counts; a `goTo` would be a chase with no referee. Reached here
      // with the wheel as it stands (q215), so the slot is the CPU's until a
      // room picks Dorkins on the join panel.
      this.enterChase();
      return;
    }
    // **The state first, then the riders.** `enterState('freeRide')` is what
    // abandons the match, and the match is what says how far apart two riders
    // are stood — so resetting before the transition would leave a free ride
    // starting on the duel's spacing. Both calls are inside one turn of the
    // loop, so nothing is drawn in between.
    this.goTo('freeRide');
    this.resetSeats();
  }

  /**
   * Which couch ride the screen in front of the player is showing, or null.
   *
   * **The ride, never `couchRide`.** That field is the join panel's *intent* —
   * what the next Start will begin — and a control that reported it would be
   * describing a decision rather than a session. They agree everywhere
   * production can reach, which is exactly why the difference has to be written
   * down rather than discovered: any path that puts two seats into a mode
   * without going through the panel makes the control lie.
   *
   * A pause knows the ride it is a pause of, which `AppState` already remembers
   * for the Resume button. A results card knows the mode whose numbers are on
   * it, and `resultsMode` is the one place that answers that for all of its
   * readers; a couch match is a Knockabout run, which is what `Ride it again`
   * has meant on that card since M26 Phase 5's QA repair. Every other state
   * has no such control and gets `null`, so a bridge call or a stray key
   * cannot switch a mode from the title.
   */
  private couchRideOnScreen(): CouchRide | null {
    const current = this.appState.current;
    if (current === 'paused') {
      // **A paused race is `trackDay` on the state machine and `race` to the
      // room** — M27 Phase 3, and the referee's own phase is what tells them
      // apart. `isCouchRide('trackDay')` is false and should stay false: the
      // state is a *row*, and a race is a session shape riding on it.
      if (this.appState.rideReturn === 'trackDay') {
        return this.race.state.phase === 'idle' ? null : 'race';
      }
      // **`trickRun` is the one row whose state and couch ride are spelled
      // the same** — M38. `isCouchRide('trickRun')` is true, so the line below
      // already answers it; this comment exists because the line above it
      // says the opposite about `trackDay` and the asymmetry is deliberate.
      return isCouchRide(this.appState.rideReturn) ? this.appState.rideReturn : null;
    }
    if (current !== 'results') return null;
    const mode = this.resultsMode();
    if (mode === 'race') return 'race';
    if (mode === 'trickRun') return 'trickRun';
    // A couch chase's card is the chase's (M39 Part P); a solo chase's is not
    // a couch card, and a solo player never reaches the switch (`couchSession`).
    if (mode === 'chase') return 'chase';
    return mode === 'match' ? 'knockabout' : null;
  }

  /**
   * Turn rider-to-rider contact on or off for this session.
   *
   * **No control writes this any more** — the owner's 2026-08-27 ride retired
   * the join panel's toggle (*"remove it and keep it always on"*), and q81's
   * reset in `openCouch` is what now guarantees the answer rather than merely
   * defaulting it. It stays public because `contactLive` is two clauses and
   * this is the only door that can move the second one: without it the
   * `contactEnabled` half is a constant, and a constant cannot be
   * mutation-checked (§26.3's own note on this gate).
   */
  setContactEnabled(enabled: boolean): void {
    this.pausedView.invalidate('bridge');
    this.contactEnabled = enabled;
    // **The panel is redrawn from the flag, never from its own control** — the
    // rule survives the control that motivated it (M26 Phase 2). Cheap and
    // idempotent, `updateCouchAvailable`'s rule.
    this.updateCouchPanel();
  }

  /**
   * Is this session riding a world a diagnostic changed?
   *
   * **One expression, and that is the point.** `?hazardprobe=` and
   * `?targetprobe=` both change the course *without changing its id*, so a
   * personal best set on one would be filed against a world nobody else can
   * ride, and a ghost recorded on one would replay through geometry that is not
   * there. Three call sites refuse records on this basis, and before M14 each
   * of them named the hazard probe directly — which meant adding a second probe
   * silently reopened the loophole in all three at once. Anything similar
   * joins this getter rather than the call sites.
   *
   * **`?mph=` joined at M30 Phase 0** for the same reason one layer down: it
   * changes the *wheel* without changing the level id, and a record has no
   * tuning fingerprint, so a best set on an overridden wheel filed against the
   * shipped 65 mph one would be a cheat by accident (§30.2 fact 8).
   *
   * **`?cops=` joined at M39 Part P** (R-14): it changes the *pack* without
   * changing the level id, and a chase best is filed by the force it was
   * ridden against (q208) — a one-cop A/B run filed as a three-cop best would
   * be the same accident one mode over.
   */
  private get probing(): boolean {
    return this.hazardProbe !== undefined
      || this.targetProbe !== undefined
      || this.topSpeedMph !== undefined
      || this.copsProbe !== undefined;
  }

  /**
   * Has this seat's paddle got anybody to reach at all? — M26 Phase 3,
   * widened to the whole couch by M37 (§37.3).
   *
   * **One clause, because the other one is the caller's.** `paddleEquipped` is
   * what keeps couch free ride free of paddles (q82) and the chase free of a
   * rider carrying one (§13 q28), and `stepPaddle` returns on it before
   * reaching here. A second copy of that test read well and was unfalsifiable:
   * deleting it changed no behaviour and failed no spec, which is a guard that
   * has stopped being one (M25 Phase 5's lesson, in the milder direction).
   *
   * `spendRiderStrikes` used to be the second caller (M26 Phase 5's QA
   * repair). It is not any more, and that is deliberate: a pending hit now
   * carries the victim it was recorded against (§37.3's "address both ends"),
   * so nothing downstream re-derives one — which is what made the old shape
   * unable to say anything but "the other seat".
   *
   * What is left is `contactLive`'s own clause, now with `contactLive`'s own
   * answer: **`>= 2`**, because q94 is reopened and three seats are six
   * directed pairs rather than a different question (§37.1). One rider has
   * nobody to swing at and is the clause that says so, rather than leaving
   * `seats[1]` to be undefined somewhere downstream.
   *
   * This stays the one-clause room test. In a couch chase the cop is a seat
   * (M39 Part P, §39.6b.3b, q215) and the one seat with a paddle; he is never
   * a victim (q73), and a chair the chase has taken out is not there to be
   * hit — both are removed from the set inside `aimAt` (`outOfChaseStrikes`),
   * not here.
   */
  private strikeableOpponents(index: number): boolean {
    return this.seatCount >= 2 && index < this.seatCount;
  }

  /**
   * Point the shared hittable set at everybody this seat may hit — M26 Phase 3,
   * one volume per opponent since M37 (§37.3).
   *
   * Each quarry is placed from `aimPoses`, never from a live pose: that field's
   * comment prices the half-step of advantage the live pose would hand to
   * whoever sits later in the loop. At three and four that argument is not
   * merely preserved but load-bearing — one consistent set of opponent poses is
   * what §37.3's "record against one consistent set of facts" *means*.
   *
   * **Not live while they are down.** `RiderTarget`'s own argument, and it
   * applies twice as hard between people on a couch: swinging at somebody lying
   * on the ground is unpleasant to watch, and the hard knock would refuse it
   * anyway inside the recovery window (q79). Emptying that seat's volume is the
   * honest version of that — no sound, no hit, nothing to explain. A chair
   * nobody is sitting in is emptied for the same reason and by the same call.
   *
   * The swinger's own volume is not emptied; `SeatQuarries` skips it, so the
   * set stays correct for whoever aims next.
   */
  private aimAt(index: number): HittableSet {
    for (let seat = 0; seat < COUCH_SEATS; seat += 1) {
      const opponent = this.seats[seat];
      // **Nobody the chase has taken out of the world** — M39 Part P
      // (§39.6b.3b): the cop's own seat is never a victim (q73), and an outlaw
      // who is down for good is out of every strike set from the step he went
      // down, his hidden rig after it included.
      if (opponent === undefined || seat >= this.seatCount || this.outOfChaseStrikes(seat)) {
        this.seatQuarries.hide(seat);
        continue;
      }
      const aim = this.aimPoses[seat];
      this.seatQuarries.place(
        seat,
        aim.x,
        aim.y,
        aim.z,
        // **One radius, and it is misfiled rather than mischosen.** `CHASE` asked
        // "how big is a rider" first and wrote the answer down; `CONTACT.radius-
        // Metres` is already derived from it (§26.3), and a second constant here
        // would be the same question answered twice. The group name is a residual
        // of the chase getting there first.
        this.tuning.get('CHASE.riderHitRadius'),
        !opponent.controller.crashed,
      );
    }
    this.seatQuarries.aimFor(index);
    // The discs are level furniture in a chase: the cop's paddle is for
    // outlaws, and a disc knocked over by a swing at a person would be a
    // Knockabout event in a mode that keeps no discs (§39.6b.3b).
    this.seatHittables.field = this.couchChaseLive ? null : this.targets;
    this.seatHittables.rider = this.seatQuarries;
    return this.seatHittables;
  }

  /**
   * Is this chair out of every strike set in a couch chase? — M39 Part P
   * (§39.6b.3b, q73, q216). The cop's seat is never a victim, and an outlaw
   * whose round is over — busted, gave up, strayed, or hidden and watching —
   * is not there to be hit. False outside an armed couch room.
   */
  private outOfChaseStrikes(seat: number): boolean {
    if (!this.chaseIsCouch || this.chaseRoom.phase === 'idle') return false;
    if (seat === this.chaseCopSeat || this.chaseSeatOut[seat]) return true;
    const outlaw = this.chaseSeatOutlaw[seat] ?? -1;
    return outlaw >= 0 && this.chaseRoom.statusOf(outlaw) !== 'standing';
  }

  /**
   * Is this chair outside rider-to-rider contact in a couch chase? — M39
   * Part P (§39.6b.3b, q73). The cop seat is, as the CPU cop always was:
   * touching him is the outlaw's bust on the outlaw's own closing speed, so a
   * shove on top would be the contact rule deciding a chase rule. So is a
   * watching outlaw, whose rig has left the world. `contactLive` stays the
   * couch's unconditional answer for everybody else.
   */
  private outOfChaseContact(seat: number): boolean {
    if (!this.chaseIsCouch || this.chaseRoom.phase === 'idle') return false;
    return seat === this.chaseCopSeat || this.chaseSeatOut[seat] === true;
  }

  /** Can a swing start on this step? Legality, exactly as `canAcceptHop` is. */
  private canAcceptSwing(seat: RiderSeat, index: number): boolean {
    return this.paddleEquippedFor(index) && !seat.paddle.swinging && !seat.controller.crashed;
  }

  /**
   * One fixed step of the swing — M14.
   *
   * Fed the pose this step just produced, at the fixed rate, so a hit is
   * reproducible under `advance(n)`.
   *
   * **`pose.headingY`, never `headingY + wobbleYaw`.** The clean heading lives
   * on the rider root and the wobble yaw on the machine child, deliberately and
   * by M13's visual-ownership rule. Swinging on the wobbled heading would make
   * the hit test disagree with the drawn paddle exactly while the player is
   * wobbling — the worst moment for the two to part company, and the one a
   * chase-camera screenshot is least able to show.
   */
  private stepPaddle(
    seat: RiderSeat,
    index: number,
    stepSeconds: number,
    swingRequested: boolean,
  ): void {
    if (!this.paddleEquippedFor(index)) return;

    // A crashed rider keeps hold of the paddle — the owner's call, and it
    // matches the wheel's own spin-out flourish — but they are not swinging it.
    // The ragdoll carries the mesh because the renderer attaches it to a hand
    // group, which needs nothing from here.
    if (seat.controller.crashed) {
      if (seat.paddle.swinging) seat.paddle.cancel();
      return;
    }

    const pose = seat.currentPose;
    // **What this paddle may reach** — M26 Phase 3. The discs always; the rider
    // on the other half of the screen whenever there is one. Written as one set
    // rather than two queries because `Paddle.step` advances a state machine
    // that is only allowed to advance once per fixed step — asking it a second
    // question would be asking it to swing twice.
    const opponents = this.strikeableOpponents(index);
    const hits = seat.paddle.step(
      stepSeconds,
      { x: pose.x, y: pose.y, z: pose.z, headingY: pose.headingY },
      swingRequested,
      opponents ? this.aimAt(index) : this.targets,
    );

    // The whoosh goes with the press that was actually granted, not with the
    // press the player made: a request refused because a swing was already
    // running is buffered rather than consumed, and a whoosh on it would be a
    // sound with no motion under it.
    // Heard whoever swung — M25 Phase 5, q66. See the one-shot note in
    // `stepSeat` for what stopped being singular and what did not.
    if (swingRequested) this.audio.swing();

    // `renderer.stepTargets` used to be here. It is the tick's now (M25 Phase
    // 2) — a shared pool's clock, beside `stepParticles`, for the reasons
    // spelled out at its new home in `step`.

    for (const hit of hits) {
      // **A person is not a disc**, and the id is what tells them apart — M26
      // Phase 3. Since M37 the id also says *which* person: `SEAT_VOLUME_IDS`
      // is why the three namespaces (discs, seats, the cop's quarry) cannot
      // collide, and `riderVolumeSeat` is −1 for everything that is not a seat.
      const victim = riderVolumeSeat(hit.id);
      if (victim >= 0) {
        // **One swing, one strike — per victim** (§37.3). The sweep reports a
        // rider on every active step its head stays within reach, and a disc's
        // own answer to that — leaving the set once struck — is not available
        // for somebody who is still standing there. Each victim has their own
        // entry, so one swing may reach a second rider on this step or on a
        // later active one (q171) and can still never hit the same rider twice.
        // See `RiderSeat.lastRiderStrikeSwings`.
        if (seat.lastRiderStrikeSwings[victim] === seat.paddle.swingCount) continue;
        seat.lastRiderStrikeSwings[victim] = seat.paddle.swingCount;
        // **Found here, spent after every seat has moved** — M26 Phase 5's QA
        // repair. `strikes` prices what applying it on this line cost: a crash
        // spent mid-loop cancels another seat's in-flight swing, and a strike
        // spent before its victim's own step can land on a pose they have
        // already teleported away from. The latch above still belongs here,
        // because "has this swing already been counted" is a fact about this
        // paddle and nothing later can recover it.
        //
        // The paddle's own facts travel with the hit rather than being read
        // again at spend time: `committed` and the head travel describe the
        // arc that landed *this* step, and by the time the batch is resolved
        // the same paddle has not moved but a second swing's worth of reasoning
        // about it would be a second reading of one event (§37.3).
        this.strikes.record(
          index,
          victim,
          seat.paddle.swingCount,
          seat.paddle.committed,
          seat.paddle.headTravelX,
          seat.paddle.headTravelZ,
        );
        continue;
      }
      // `strike` is the authority on whether this scored: it returns false for
      // a target already down, so a second swing at a fallen one costs nothing
      // and scores nothing (§13 q21) without this loop having to remember.
      if (!this.targets.strike(hit.id)) continue;
      // **Whoever knocked it down owns it** — M26 Phase 4, q76. `strike` is
      // already the authority on whether this scored, so the credit hangs off
      // its `true` and a second swing at a fallen disc credits nobody.
      this.match.disc(index);
      // Seen and heard whoever swung — one mix, every rider's events (q66).
      this.renderer.strikeTarget(hit.id);
      this.audio.hit();
      // Presentation, through the suspension the pedal strike already kicks.
      // Nothing here reaches `injectWobble`, under the owner's standing rule.
      seat.controller.jolt(this.tuning.get('PADDLE.hitJolt'));
      seat.controller.shedSpeed(this.tuning.get('PADDLE.hitSpeedCost'));
    }

    // **The body knock — the second way a target goes down.** The owner's
    // 2026-08-12 ride found paddle-only scoring more exacting than the mode is
    // about, and chose contact over a wider swing: riding into a target counts
    // as a knockout, and it costs the rider a bush — `softKnock` is one
    // soft-body wobble plus a speed cost, never a crash. Same downstream as a
    // paddle hit, so the HUD, the fall, the flare, the sound and the finish
    // check cannot tell the two ways apart. Gated on `paddleEquipped` with the
    // rest of this method: in free ride and the timed run the targets stay
    // level furniture the wheel passes straight through.
    //
    // **And in a couch chase**, where the cop is the one seat with a paddle
    // (M39 Part P): riding into a disc there scores for no referee, so the
    // disc stays furniture for him as for everybody else.
    if (this.couchChaseLive) return;
    const knockRadius = this.tuning.get('TARGET.bodyKnockRadius');
    if (knockRadius <= 0) return;
    const previous = seat.previousPose;
    this.targets.eachBodyNear(
      Math.min(previous.x, pose.x) - knockRadius,
      Math.min(previous.y, pose.y),
      Math.min(previous.z, pose.z) - knockRadius,
      Math.max(previous.x, pose.x) + knockRadius,
      Math.max(previous.y, pose.y) + TARGET.bodyKnockHeight,
      Math.max(previous.z, pose.z) + knockRadius,
      (volume) => {
        // `eachBodyNear` is only the grid broadphase. The exact proxy is the
        // visible rigid object: a thin post-and-arm capsule ending in the
        // round pad. Sweep from the previous fixed-step pose so a fast pass
        // cannot cross the post between two samples. The paddle never sees
        // this shape — its `HittableSet.eachNear` remains disc-only.
        if (!sweptBodyHitsTarget(
          previous.x,
          previous.z,
          pose.x,
          pose.z,
          knockRadius,
          volume,
        )) return;
        if (!this.targets.strike(volume.id)) return;
        // Ridden into rather than swung at, and it still belongs to whoever did
        // it — the two ways a disc goes down have been the same downstream
        // since M14 and the credit is no exception.
        this.match.disc(index);
        // The paddle hit above says why; this one can fire several times in
        // a step, which is what the cue ring's headroom is sized against.
        this.renderer.strikeTarget(volume.id);
        this.audio.hit();
        seat.controller.softKnock(this.tuning.get('TARGET.bodyKnockSpeedCost'));
      },
    );
  }

  /**
   * One fixed step of the timed run.
   *
   * **The results delay is ticked outside the `challenge` guard**, because it
   * has to keep running after the run has ended and the state is on its way to
   * `results`. Driven by simulation seconds like everything else in this file,
   * so `advance(n)` reaches the results screen on the same step every run.
   */
  private stepChallenge(stepSeconds: number): void {
    // Whose ride the clock is timing. Seat 0's in stage 1.
    const seat = this.seats[0];
    // **The countdown runs only in `challenge`, and the guard is load-bearing.**
    //
    // It was written outside this check so it would survive the run ending —
    // which it does not need to, because `challenge` is the state the run ends
    // *in*. What that version actually did was keep counting behind the
    // settings screen, which also simulates: the timer expired while the panel
    // was up, `goTo('results')` was refused because `settings` does not list
    // `results` as a successor, and `resultsIn` had already been zeroed. The
    // player came back to a finished run with no results screen, no way to
    // reach one, and their splits gone. A pause is safe by accident (a paused
    // game runs no steps at all); settings was not.
    if (this.appState.current !== 'challenge') return;

    if (this.resultsIn > 0) {
      this.resultsIn -= stepSeconds;
      if (this.resultsIn <= 0) {
        this.resultsIn = 0;
        this.goTo('results');
        return;
      }
    }

    const pose = seat.currentPose;
    const events = this.challenge.step(stepSeconds, {
      // The contact patch, which is what the rig is positioned at and what the
      // gate volumes stand on. A centre-of-mass point would sit a metre up and
      // still be inside a gate, so this would not have failed loudly.
      x: pose.x,
      y: pose.y,
      z: pose.z,
      speed: pose.speed,
      landed: seat.controller.touchedDown,
      // The controller's own verdict, not a threshold applied out here. See
      // `EucController.scoredLandingQuality`.
      landingClean: seat.controller.scoredLandingQuality === 'clean',
      crashed: seat.controller.crashed,
    });

    const state = this.challenge.state;
    // **A finished run has passed everything, not nothing.** `nextIndex` is
    // `-1` once there is no gate left to seek, and handing that straight to the
    // renderer repainted every gate on the course back to the "still ahead"
    // colour on the exact frame the player crossed the line — so the 1.4 s they
    // spend watching their own finish, and then the whole results screen behind
    // it, showed a course they had apparently not ridden.
    this.renderer.setCheckpointProgress(
      state.phase === 'finished' ? state.total : state.nextIndex,
    );
    this.renderer.stepCheckpoints(stepSeconds);

    if (state.phase === 'running' && !this.probing) {
      this.ghostRecorder.record(state.elapsed, {
        x: pose.x,
        y: pose.y,
        z: pose.z,
        groundY: pose.groundY,
        headingY: pose.headingY,
        rollAngle: pose.rollAngle,
        speed: pose.speed,
        crouch: pose.crouch,
      });
    }

    for (const event of events) this.handleChallengeEvent(event);
  }

  /** A gate was crossed. Flare it, show the split, and finish if it was the last. */
  private handleChallengeEvent(event: ChallengeEvent): void {
    this.renderer.flareCheckpoint(event.routeIndex);

    if (event.kind === 'split') {
      this.pendingSplit = { label: event.label, delta: event.totalDelta };
    } else if (event.kind === 'finish') {
      // **No split for the finish.** The delta it would show is the same
      // number the results screen is about to present in much larger type, and
      // a 2.6 s HUD cue that the dialog interrupts after 1.4 s is a cue that
      // exists only to be cut off.
      this.pendingSplit = null;
      this.finishRun();
    }
  }

  /**
   * The finish gate has been crossed. Save what deserves saving and queue the
   * results screen.
   *
   * The ordering here is the whole method: the record is submitted *before* the
   * results view is built, so the heading the player reads is a report of what
   * the store actually did rather than a second, independent prediction of it.
   * Those two disagreed once already during this milestone, at a margin of
   * exactly one hundredth of a second, and the symptom was the worst kind —
   * "New record" over a time that was silently never saved.
   */
  private finishRun(): void {
    const result = this.challenge.result();
    if (result === null) return;

    this.lastResult = result;

    // Read before `submit` replaces it. See `lastResultPreviousSplits`.
    const previous = this.recordForCurrentWorld();
    this.lastResultPreviousSplits = previous !== null
      && previous.splits.length === result.splits.length
      ? previous.splits
      : [];

    // The probe changes the timed course without changing its level id. Saving
    // this result would let its ghost replay against the ordinary route (or
    // vice versa), the same identity failure the generated-r2 content revision
    // exists to prevent. The result screen still reports the run, but the
    // records store and ghost codec never see it.
    if (this.probing) {
      this.lastResultWasRecord = false;
      this.lastResultGhostDropped = false;
      this.ghostRecorder.reset();
      this.resultsIn = CHALLENGE.resultsDelaySeconds;
      return;
    }

    const track = this.ghostRecorder.finish(this.recordWorldId, result.totalSeconds);
    const candidate: RouteRecord = {
      levelId: this.recordWorldId,
      totalSeconds: result.totalSeconds,
      splits: result.splits,
      // Wall time, and the only wall time in the whole feature. It is a label
      // on a saved record and reaches no clock the simulation reads, which is
      // why `records.ts` refuses to produce it and takes it from here instead.
      setAt: new Date().toISOString(),
      ghost: track === null ? null : encodeGhost(track),
    };

    this.lastResultWasRecord = this.records.submit(candidate);
    // A record that was kept but whose ghost was shed to fit the storage quota.
    // Worth one quiet line on the results screen and nothing more: the player
    // still has their time, and a warning they cannot act on would be noise.
    const stored = this.recordForCurrentWorld();
    this.lastResultGhostDropped = this.lastResultWasRecord
      && candidate.ghost !== null
      && (stored === null || stored.ghost === null);

    this.resultsIn = CHALLENGE.resultsDelaySeconds;
  }

  /**
   * Turn a finished run into the words on the results panel.
   *
   * Every number here goes through `hudModel.ts`'s formatters, which is what
   * stops the clock in the corner of the frame and the total on this panel
   * disagreeing about what the same instant looked like.
   *
   * **The heading comes from `lastResultWasRecord` — what the store did — and
   * not from `result.beatRecord`.** The two are computed by different layers
   * that may not import each other, and they disagreed once already during
   * this milestone. Reporting the store's answer means a future drift produces
   * a wrong field on a snapshot rather than a celebration over a time the
   * player will not find next session.
   */
  private buildResultsView(): ResultsView {
    // Knockabout first, because a Knockabout run leaves `lastResult` untouched
    // and would otherwise be shown the previous timed run's numbers — the exact
    // "one frame of the last run" failure the panel is filled before it is
    // shown to avoid, arriving through a different door.
    // **The fifth record, and it is tested first** — M26 Phase 4. A couch match
    // leaves every other record untouched, and it is the most specific thing
    // this screen can be showing: a Knockabout run with two people in it.
    //
    // **The precedence itself moved to `resultsMode`** at that phase's QA
    // repair, and the local reads below are what let each branch hand its
    // builder a value the compiler already knows is there. They cannot
    // disagree with the mode: they are the same four fields it just tested,
    // read in the same synchronous breath.
    const raceCard = this.lastRace;
    const match = this.lastMatch;
    const knockabout = this.lastKnockabout;
    const chase = this.lastChase;
    const trackDay = this.lastTrackDay;
    const mode = this.resultsMode();
    if (mode === 'race' && raceCard !== null) return this.buildRaceResults(raceCard);
    if (mode === 'match' && match !== null) return this.buildMatchResults(match);
    if (mode === 'knockabout' && knockabout !== null) {
      return this.buildKnockaboutResults(knockabout);
    }
    // And the chase after it, on the same argument again: a chase leaves both
    // of the other two untouched. The five are mutually exclusive because a
    // ride is one mode, and each entrance clears the other four's last result.
    // A couch round's card is the room's (q222), one card over every pane.
    if (mode === 'chase' && chase !== null) {
      return this.lastChaseRoom !== null
        ? chaseRoomResults(this.lastChaseRoom)
        : this.buildChaseResults(chase);
    }
    // And Track Day after those, on the same argument a fourth time.
    if (mode === 'trackDay' && trackDay !== null) return this.buildTrackDayResults(trackDay);
    // And the Trick Run after those, on the same argument a fifth time.
    const trickRun = this.lastTrickRun;
    if (mode === 'trickRun' && trickRun !== null) return this.buildTrickRunResults(trickRun);

    const result = this.lastResult;
    if (result === null) {
      return {
        heading: 'Run complete',
        isRecord: false,
        totalCaption: 'This run',
        bestCaption: 'Best',
        total: formatRunTime(0),
        best: '—',
        deltaToBest: '',
        ahead: false,
        table: SPLITS_TABLE,
        rows: [],
        notes: [],
      };
    }

    const isRecord = this.lastResultWasRecord;
    // The time to compare against is the one that was standing *before* this
    // run, not the one now in the store — which, on a record run, is this run.
    const previous = result.previousBest;
    const previousSplits = this.lastResultPreviousSplits;

    const rows: ResultsRow[] = [];
    // Index 0 is the start gate, whose split is zero by construction. A row
    // reading `0:00.00` is a row that teaches the player nothing.
    for (let index = 1; index < result.splits.length; index += 1) {
      // No previous table, or one that did not line up, means no per-leg
      // comparison at all — never a comparison against zero, which would print
      // the whole elapsed time as a loss on every row.
      const delta = index < previousSplits.length
        ? result.splits[index] - previousSplits[index]
        : null;
      rows.push({
        label: result.labels[index] ?? `Checkpoint ${index}`,
        time: formatRunTime(result.splits[index]),
        delta: delta === null ? '' : formatDelta(delta),
        // Rounded to the hundredth that is actually printed, matching
        // `hudModel.ts`'s rule: a delta that displays as `0.00` must not be
        // coloured as though the player gained something invisible.
        ahead: delta === null || Math.round(delta * 100) < 0,
      });
    }

    // **Shown, and scored at zero** (`docs/PLANS.md` §10, M10 decision 1). The
    // information is here for a player who wants it; the run is ranked on time
    // alone, so nothing below can make a slower lap beat a faster one.
    const notes: string[] = [
      `Top speed ${formatSpeedPair(result.topSpeed, this.options.current.speedUnit)}`,
    ];
    if (result.landings > 0) {
      notes.push(`Clean landings ${result.cleanLandings} of ${result.landings}`);
    }
    if (result.crashes > 0) {
      notes.push(result.crashes === 1 ? 'One crash' : `${result.crashes} crashes`);
    }
    // **Which route this time is a time on** (M12 Phase 4). A personal best is
    // filed against the seed and is only comparable against the same ground, so
    // a results screen that did not name the route would be showing a number
    // the player cannot place a week later — and cannot send to anybody who
    // wants to beat it.
    if (this.levelId === 'generated') notes.push(`Route seed ${this.seed}`);
    if (this.probing) {
      notes.push('Diagnostic run — personal best and replay not saved');
    } else {
      // One quiet line, once, and never a recurring warning. The player has
      // their time; the replay is what did not fit.
      if (this.lastResultGhostDropped) notes.push('Replay not saved — storage full');
      if (!this.records.persistent) {
        notes.push('This browser will not save times after you close the tab');
      }
    }
    const otherLap = this.otherSteeringLap();
    if (otherLap !== null) notes.push(otherLap);

    return {
      heading: isRecord ? 'New record' : 'Run complete',
      isRecord,
      totalCaption: 'This run',
      bestCaption: 'Best',
      table: SPLITS_TABLE,
      total: formatRunTime(result.totalSeconds),
      best: previous === null ? '—' : formatRunTime(previous),
      deltaToBest: previous === null ? '' : formatDelta(result.totalSeconds - previous),
      // Same rounded rule as the rows and as the HUD lane. Three definitions of
      // "ahead" in one milestone is how the record predicate went wrong twice.
      ahead: previous === null || Math.round((result.totalSeconds - previous) * 100) < 0,
      rows,
      notes,
    };
  }

  // ---------------------------------------------------------------------------
  // Fresh routes — the seed becomes interface (M12 Phase 4)
  // ---------------------------------------------------------------------------

  /**
   * Open the fresh-route panel, with the field already saying something true.
   *
   * Three arrivals, three different right answers. Riding a generated route
   * already: the field holds its seed, so "share this" and "ride it again" are
   * both one glance away. Arriving after a link whose seed did not build: the
   * field holds the seed that failed and the line still says why, because the
   * player's next move is almost certainly to edit one character of it. Coming
   * from the slice with nothing to say: an empty field and no message, rather
   * than a stale one from a previous visit.
   */
  private openRoutes(purpose: RoutePurpose = 'ride'): boolean {
    // **Nothing is written for a panel that cannot open** — the repair pass.
    // `routes` is not a successor of every state that reaches this (§37.8 item
    // 2's mutation-free refusal), and the purpose and the status line below
    // are both real state: a refused open used to leave them set for whenever
    // the panel next appeared for some other reason. Asked before the first
    // write, and reported to the caller so an entrance can stay silent rather
    // than announce a fix on a screen nobody will see.
    if (this.appState.current !== 'routes' && !this.appState.canGoTo('routes')) return false;
    this.setRoutePurpose(purpose);
    if (this.appState.current !== 'routes' && !this.goTo('routes')) return false;

    if (this.levelId === 'generated') {
      this.menus.setSeed(this.seed);
      this.setRouteStatus({ kind: 'ready', seed: this.seed });
    } else if (this.routeStatus.kind === 'no-route') {
      this.menus.setSeed(this.routeStatus.seed);
      this.setRouteStatus(this.routeStatus);
    } else {
      this.menus.setSeed('');
      this.setRouteStatus({ kind: 'idle' });
    }
    return true;
  }

  /** Leave the route chooser without allowing deferred work to follow us. */
  private closeRoutes(): void {
    if (this.pendingRoute !== null) {
      this.pendingRoute = null;
      this.pendingRouteFrames = 0;
      this.dropRouteCover();
      // Cancelling a proposed replacement restores the truth about the world
      // already behind the panel. A generated world is still ready to ride;
      // the city has no seed to report.
      if (this.levelId === 'generated') {
        this.menus.setSeed(this.seed);
        this.setRouteStatus({ kind: 'ready', seed: this.seed });
      } else {
        this.setRouteStatus({ kind: 'idle' });
      }
    }
    this.setRoutePurpose('ride');
    this.goTo('title');
  }

  /**
   * The player asked for a seed's route.
   *
   * **A seed that is already loaded is not rebuilt**, and that is a
   * correctness statement rather than an optimisation: the same seed is the
   * same world by construction (`generateRoute.ts` — a seed produces a
   * deep-equal plan on every run), so rebuilding it would spend a second
   * proving something the generator guarantees. It also means the second ride
   * of a route, which is the one the exit question is about, starts instantly.
   */
  private requestFreshRoute(typed: string, timed: boolean): void {
    if (this.pendingRoute !== null) return;

    // An explicit Time trial click changes the destination. The generic Ride
    // button (and Enter/gamepad confirm on the field) preserve Knockabout or
    // Police Chase when that is what sent the player through this prerequisite
    // screen. Losing either purpose here makes the first attempt silently
    // become Free Ride while a second title-screen attempt appears to work.
    const destination: RouteDestination = timed
      ? 'challenge'
      : this.routePurpose === 'knockabout'
        ? 'knockabout'
        : this.routePurpose === 'chase' ? 'chase' : 'freeRide';

    const seed = normaliseSeed(typed);
    if (seed.length === 0) {
      this.setRouteStatus({ kind: 'blank' });
      return;
    }

    if (this.levelId === 'generated' && seed === this.seed) {
      this.menus.setSeed(seed);
      this.rideLoadedWorld(destination);
      return;
    }

    this.menus.setSeed(seed);
    this.beginRouteWork({ kind: 'seed', seed, destination }, { kind: 'building', seed });
  }

  /**
   * Hand the player a route without making them think of a word.
   *
   * **This is the affordance the owner's q6 answer explicitly allows to skip a
   * failing seed** — *"choosing a different seed is not the repair master §6.4
   * forbids"* — and it is also the only way a gamepad reaches a route at all,
   * because a pad cannot type. Both of those make it worth having; neither
   * would justify letting it substitute a world for a seed the player named.
   */
  private surpriseSeed(): void {
    if (this.pendingRoute !== null) return;
    const destination: RouteArrival = this.routePurpose === 'knockabout'
      ? 'knockabout'
      : this.routePurpose === 'chase' ? 'chase' : 'choose';
    this.beginRouteWork(
      { kind: 'surprise', destination },
      { kind: 'building', seed: 'a fresh route' },
    );
  }

  /**
   * A brand-new route, from wherever the player already is — M20.
   *
   * The owner's report is that Cop Chase always starts on the same course and
   * that the way to a different one — title → Fresh route → generate → quit →
   * re-enter the mode — is *"convoluted"* enough that casual players never
   * discover other courses exist. This is that whole journey as one press, from
   * the pause menu or the results card.
   *
   * **It rides the mode the player was already in**, which is the part that
   * makes it worth having: a player being chased who wants a change of scene
   * gets a new course *and a chase on it*, not a free ride they then have to
   * leave. `retry`'s own rule, one screen over.
   *
   * **`routes` is deliberately not entered on the way through**, and that is
   * the one recorded decision this touches. `app/appState.ts` says the route
   * chooser is unreachable from a pause because "swapping the world underneath
   * a ride would mean disposing the ground a rider is standing on". That
   * reasoning is honoured rather than overruled: nothing is swapped underneath
   * anybody. The player is paused or reading results — neither is a live ride —
   * `installLevel` resets the rider onto the new spawn as part of the swap, and
   * the mode is entered afterwards through its ordinary entrance. The edges
   * used (`paused → chase`, `results → chase`, and so on) all already existed.
   */
  private newRouteHere(destination: RouteDestination | null = this.rideDestination()): void {
    // A second press while the first is building. `beginRouteWork` would
    // overwrite the pending work and the button is disabled anyway; refusing
    // here is what makes that true of the QA bridge and the gamepad too.
    if (this.pendingRoute !== null) return;

    if (destination === null) return;
    this.menus.setNewRouteStage('building');
    this.beginRouteWork(
      { kind: 'surprise', destination },
      // The fresh-route panel is not on screen, so this status is for the world
      // line and the QA bridge rather than for a player. The words the player
      // reads are the button's own (`Menus.setNewRouteStage`).
      { kind: 'building', seed: 'a fresh route' },
    );
  }

  /**
   * Which mode a `New route` press should land in — M20.
   *
   * Three arrivals and one rule: **the mode the player is in the middle of.**
   * From a pause that is the ride the pause is a pause *of*, which `AppState`
   * already remembers for the Resume button. From the results card it is the
   * mode whose result is on screen, read exactly the way `onRetryChallenge`
   * reads it — each entrance clears the other two's last result, so at most one
   * of them is non-null.
   *
   * `null` is "not somewhere this button exists", which is every other state.
   * It cannot normally be reached, because the control is only on those two
   * cards; it is here so that a bridge call or a stray key cannot start a world
   * swap from the title.
   */
  private rideDestination(): RouteDestination | null {
    const current = this.appState.current;
    if (current === 'paused') {
      const ride = this.appState.rideReturn;
      return ride === 'challenge' || ride === 'knockabout' || ride === 'chase'
        ? ride
        // A paused Trick Run lands here and gets `freeRide`, for the reason
        // written against the results card below: no generated route hosts one.
        : 'freeRide';
    }
    if (current !== 'results') return null;
    // Read through `resultsMode` since M26 Phase 5's QA repair — see there for
    // what a third hand-written copy of this precedence cost. A couch match is
    // a Knockabout run and takes its world swap, which keeps both seats and
    // arms a fresh match on the new route.
    const mode = this.resultsMode();
    if (mode === 'match' || mode === 'knockabout') return 'knockabout';
    if (mode === 'chase') return 'chase';
    // **A race cannot follow a fresh route either, and for the track day's
    // reason one line down**: a generated course carries no lap, so a race on
    // one could never start. The room gets the new place with nothing keeping
    // score on it, which is what New route asked for.
    if (mode === 'race') return 'freeRide';
    // **A track day cannot follow a fresh route, so New route means free ride
    // here.** A generated course is point-to-point by construction (§13 q6) and
    // carries no lap for the referee to judge, so resuming the mode on one
    // would be offering a session that could never start. Free ride is what the
    // player actually asked for — a new place — with nothing pretending to keep
    // score on it.
    if (mode === 'trackDay') return 'freeRide';
    // **And a Trick Run cannot follow one either** — M38 §38.6. The offer
    // roster is a short list of hand-built parks and a generated route is not
    // on it, so resuming the mode there would be offering a session that could
    // never arm. The run is abandoned and nothing is filed (§38.3).
    if (mode === 'trickRun') return 'freeRide';
    return 'challenge';
  }

  /**
   * Ride at one of the hand-built places — M36 Phase 5, and `rideTheCity`'s
   * replacement.
   *
   * That method put the slice back and returned to the title, because "the
   * city" was the only venue a player could ask for by name. Three changes,
   * each of which is the same fact said about places rather than about one
   * place:
   *
   * **The venue crosses as a plain string and is refused here.** `isVenueId`
   * is `isCouchRide`'s twin and this is the door it guards: a `data-venue`
   * edited in the markup, or a stale bridge call, must not reach `createLevel`
   * as a key that is not a builder. `proving` and `generated` are refused by
   * the same line — the first is an instrument and the second is a seed, and
   * neither is a place the chooser offers.
   *
   * **It does not navigate.** A world swap behind an open panel is what the
   * rider chooser has always done, and it is the right shape for the same
   * reason: the player is choosing, so the thing they are choosing should be
   * on screen while they choose it. `Back` is what leaves, and from the join
   * panel there is nowhere to be sent *to* — `routes` is not reachable from
   * `couchJoin` by any control, and a `goTo('title')` there would drop every
   * seat the room had claimed.
   *
   * **The route purpose is not reset**, unlike the method this replaces. A
   * Chase or Knockabout detour through this panel carries its mode in
   * `routePurpose` (M18), and the venue row is hidden for exactly those two
   * purposes — so the only presses that can arrive here are ride-purpose ones
   * and clearing the field could only ever lose a choice.
   *
   * Same-venue presses are refused rather than rebuilt: the chooser already
   * disables the loaded one, and a door that agreed to rebuild the ground a
   * rider is standing on for no change is a door a bridge call can use to
   * reset a session. The probes and `?mph=` are replayed exactly as
   * `enterTrackDay` replays them — a diagnostic session asking for a venue
   * must get the venue it has been riding, not a different build of it.
   */
  /**
   * The title's place cards (2026-10-22; four cards since the owner's 1.4.0
   * ride): ride the town the game opens on, Wheelhouse Wharf or Foundry Yard
   * (`TITLE_STAGES`) in one press. The place is installed first if it is not
   * the one loaded — behind the world cover, as `chooseTrackDay` does — and
   * then this is exactly Start ride. Any other string is refused: a stale or
   * forged card does nothing rather than build a world the title does not
   * offer.
   */
  private startPlaceRide(place: string): void {
    if (this.appState.current !== 'title' || this.pendingRoute !== null) return;
    const stage = isTitleStage(place) ? place : null;
    if (stage === null && place !== 'town') return;
    const loaded = stage !== null ? this.levelId === stage
      : this.levelId === DEFAULT_LEVEL && this.seed === DEFAULT_SEED;
    if (!loaded) {
      if (this.coverWorldSwap('Heading somewhere new', () => this.startPlaceRide(place))) return;
      if (stage !== null) {
        this.installLevel(stage, '',
          createLevel(stage, DEFAULT_SEED, this.hazardProbe, this.targetProbe, this.topSpeedMph));
      } else {
        const outcome = requestRoute(DEFAULT_SEED, this.hazardProbe, this.targetProbe, this.topSpeedMph);
        if (!outcome.ok) return;
        this.installLevel('generated', outcome.seed, outcome.plan);
        this.menus.setSeed(outcome.seed);
      }
    }
    this.goTo('freeRide');
  }

  private pickVenue(venue: string): void {
    if (this.pendingRoute !== null) return;
    if (!isVenueId(venue)) return;
    if (venue === this.levelId) return;
    if (this.coverWorldSwap('Heading somewhere new', () => this.pickVenue(venue))) return;
    this.installLevel(
      venue,
      '',
      createLevel(venue, DEFAULT_SEED, this.hazardProbe, this.targetProbe, this.topSpeedMph),
    );
    // **The panel says the press landed.** `idle` here was the one successful
    // press on this panel that left the line blank, and the next control a
    // player reached for was `Ride this route` — which refused them about a
    // seed they had never been asked for, one press after a question about
    // places. The venue crosses as an id and `ui/menus.ts` finds the words;
    // this file knows which place it installed and nothing about how it is
    // spoken of.
    this.setRouteStatus({ kind: 'venue-ready', venue });
  }

  /**
   * Copy the address that reproduces this world.
   *
   * The URL rather than the bare seed, because a link is what actually travels:
   * a friend taps it and is riding, with no explanation of what a seed is or
   * where to type it. The seed is still in the URL and still on screen for
   * anyone who wants to read it out instead.
   *
   * The clipboard API is permission-gated and absent on insecure origins, so
   * the failure is handled by *showing the link* rather than by apologising —
   * on a phone in standalone mode there is no address bar to fall back to,
   * which is precisely the case this button exists for.
   */
  private copyWorldLink(): void {
    // The *shareable* link (M40): from a file page, `worldLink` is a path on
    // the player's own disk, and it would be shown in the failure line too.
    const link = this.shareLink();
    const clipboard = navigator.clipboard;
    if (clipboard === undefined) {
      this.setRouteStatus({ kind: 'copy-failed', link });
      return;
    }
    clipboard.writeText(link).then(
      () => this.setRouteStatus({ kind: 'copied' }),
      () => this.setRouteStatus({ kind: 'copy-failed', link }),
    );
  }

  /** Arm the deferred build. See `pendingRoute` for why it is deferred. */
  private beginRouteWork(
    work: { readonly kind: 'seed'; readonly seed: string; readonly destination: RouteDestination }
      | { readonly kind: 'surprise'; readonly destination: RouteArrival },
    status: RouteStatus,
  ): void {
    this.pendingRoute = work;
    // One frame. A `requestAnimationFrame` callback runs before its own
    // frame's paint, so resolving on the next one would still block before the
    // message reached the screen.
    this.pendingRouteFrames = 1;
    this.setRouteStatus(status);
    // Building and preparing a living-world route takes long enough to need the
    // shared cover; the bridge's synchronous instruments keep the bare line.
    if (this.loadingScreen !== null && !this.synchronousWorldSwap && !this.loadingScreen.busy) {
      this.routeCovered = true;
      this.pendingRouteFrames = ULTRA_SWITCH_PAINT_FRAMES;
      this.raiseWorldCover('Building a fresh route');
    }
  }

  /**
   * Build the route the player asked for, on the frame after they asked.
   *
   * The refusal path is the one that matters and it does exactly nothing to the
   * world: no level is installed, no state changes, the panel stays where it
   * is, and the line says which seed failed. `level/levels.ts:requestRoute`
   * throws the generator's slice fallback away before it can get this far.
   */
  private resolveFreshRoute(): void {
    if (!this.routeCovered) { this.resolveFreshRouteWork(); return; }
    this.routeCovered = false;
    this.executingSessionLoad = true;
    try {
      this.resolveFreshRouteWork();
      this.warmThenSettle(() => { this.worldSettleFrames = ULTRA_SWITCH_SETTLE_FRAMES; });
      this.loadingScreen?.stage('Preparing the first view', 2, 3);
    } catch (error) {
      this.loadingScreen?.fail('The new place could not be prepared. Please reload and try again.', error);
    } finally { this.executingSessionLoad = false; }
  }

  private resolveFreshRouteWork(): void {
    const work = this.pendingRoute;
    this.pendingRoute = null;
    if (work === null) return;

    if (work.kind === 'surprise') {
      let needsRoom = false;
      // Four tries covers a one-in-360 failure rate to about one chance in
      // sixteen billion, and the loop is bounded rather than "until it works"
      // because an unbounded retry is how a rejection budget becomes a hang.
      for (let attempt = 0; attempt < 4; attempt += 1) {
        const seed = routeSeedFrom(Math.floor(Math.random() * ROUTE_SEED_SPACE));
        if (seed === this.seed) continue;
        const outcome = requestRoute(seed, this.hazardProbe, this.targetProbe, this.topSpeedMph);
        if (!outcome.ok) continue;
        // Surprise me is allowed to choose another seed, and Knockabout asked
        // specifically for things to hit. A legal target-free generated world
        // remains legal everywhere else; it is merely not this request's answer.
        if (work.destination === 'knockabout' && (outcome.plan.targets?.length ?? 0) === 0) {
          continue;
        }
        // **And the chase asks for a through line** — M20, and it is the same
        // argument one line up rather than a new one. A generated plan that
        // states no spine is a legal world everywhere else and cannot host a
        // chase (§13 q26); before this, `New route` from inside Cop Chase could
        // land on one and `enterChase` would bounce the player out to the
        // fresh-route panel — the exact journey this button exists to delete.
        // Built and thrown away: `installLevel` builds the real one, and a
        // Dijkstra over a few dozen sockets is nothing beside generating the
        // route it is checking.
        if (work.destination === 'chase' && RouteSpine.fromPlan(outcome.plan) === null) {
          continue;
        }
        // Validate the whole group against the candidate BEFORE replacing the
        // current world. Otherwise a valid route could still strand a room on
        // its pause/results card after enterKnockabout refuses its pack.
        if (work.destination === 'knockabout') {
          const pack = this.groupPackFor(`${outcome.seed}|fit`, outcome.plan);
          if (pack !== null && !pack.ok) {
            needsRoom = true;
            continue;
          }
        }
        this.installLevel('generated', outcome.seed, outcome.plan);
        this.menus.setSeed(outcome.seed);
        this.menus.setNewRouteStage('idle');
        if (work.destination === 'choose') {
          this.setRouteStatus({ kind: 'ready', seed: outcome.seed });
        } else {
          this.rideLoadedWorld(work.destination);
        }
        return;
      }
      // Every attempt refused. The world is untouched, which is the important
      // half; the other half is saying so on whichever surface asked, because
      // the pause and results cards have no status line of their own.
      this.menus.setNewRouteStage('failed');
      this.setRouteStatus(
        work.destination === 'knockabout'
          ? needsRoom ? { kind: 'needs-room', count: this.seatCount } : { kind: 'needs-targets' }
          : work.destination === 'chase' ? { kind: 'needs-route' }
            : { kind: 'blank' },
      );
      return;
    }

    const outcome = requestRoute(work.seed, this.hazardProbe, this.targetProbe, this.topSpeedMph);
    if (!outcome.ok) {
      this.setRouteStatus({ kind: 'no-route', seed: work.seed });
      return;
    }

    this.installLevel('generated', outcome.seed, outcome.plan);
    this.setRouteStatus({ kind: 'ready', seed: outcome.seed });
    this.rideLoadedWorld(work.destination);
  }

  /** Start the mode the player chose before (or on) the route panel. */
  private rideLoadedWorld(destination: RouteDestination): void {
    // The deferred half of a couch door (`switchCouchRide`): the cop is
    // re-dealt before the ride is written, as the door itself would have.
    if (this.couchSession && isCouchRide(destination)) {
      this.dealRosterFor(destination);
      this.couchRide = destination;
    }
    if (destination === 'challenge') this.startChallenge();
    else if (destination === 'knockabout') this.enterKnockabout();
    else if (destination === 'chase') this.enterChase();
    else this.goTo('freeRide');
  }

  /**
   * Install a world. **The only path that swaps one.**
   *
   * Five things are built from a `LevelPlan` and all five are rebuilt here, in
   * the order the dependencies run: the renderer's meshes (which disposes what
   * it replaces), the terrain sampler, the controller that reads it, and the
   * referee that reads the plan's checkpoints. The camera's occlusion probe
   * needs no rebuild because it reads `this.terrain` at call time rather than
   * holding it.
   *
   * `applyTuning()` is not an afterthought: a fresh `EucController` starts on
   * the module's own defaults, and the live tuning values — including whatever
   * the developer panel has overridden — live in `LiveTuning`, not in the
   * controller. Skipping it would make a world swap silently reset the ride.
   *
   * A generated plan's record key is `generated-r6-<seed>~living-r1`, bests
   * are filed under `recordWorldIdOf(plan)`, and a stored ghost refuses to load
   * against a different id (`app/records.ts:coerceGhost`). `recordForCurrentWorld` closes
   * the diagnostic exception: `?hazardprobe=` changes the course without
   * changing that id, so a probe session neither loads nor saves a record.
   */
  private installLevel(levelId: LevelId, seed: string, plan: LevelPlan): void {
    const living = preparePopulationWorld(plan);
    plan = living.level;
    // A timed run belongs to the world that is leaving. Ending it here rather
    // than letting `enterState` notice keeps the abandonment attached to the
    // cause, and means the ghost recorder is never carrying samples taken on
    // ground that no longer exists.
    if (this.challenge.state.phase !== 'idle') this.challenge.abandon();
    // And a lap session belongs to the circuit that is leaving, for exactly
    // that reason. `enterTrackDay` calls this before it arms, so the abandon
    // here is of whatever the *previous* world was doing.
    if (this.trackDay.state.phase !== 'idle') this.trackDay.abandon();
    // And a race belongs to the circuit it was run on, for the same reason.
    this.race.abandon();
    this.lastRace = null;
    // **And the Trick Run's attempt, before the new world runs** — M38 §38.3.
    // The referee holds no geometry, so this is an abandonment rather than a
    // rebuild: the score was about a place, and the place is being replaced.
    this.abandonTrickRun();
    // The match's world is the discs and the two riders in it, and both are
    // being replaced.
    this.abandonMatch();
    this.pendingLapFlash = null;
    this.lastTrackDay = null;
    this.lastTrackDayWasRecord = false;
    this.lastTrackDayGhostDropped = false;
    this.lastTrackDayPreviousSplits = [];
    this.ghostRecorder.reset();
    this.ghostPlayer = new GhostPlayer(null);
    this.renderer.setGhostVisible(false);
    this.resultsIn = 0;
    this.pendingSplit = null;
    this.lastResult = null;
    this.lastResultPreviousSplits = [];

    this.levelId = levelId;
    this.seed = seed;
    this.levelPlan = plan;
    this.arriveForTricks();
    // M47: the new world's roster for the tier and the seats as they are now;
    // a layer that was waiting on the old world is simply this one.
    this.preparedPopulation = living.population;
    this.populationPlan = this.densityRoster();
    this.populationBefore.clear(); this.populationProbed.clear();
    this.populationReservations = []; this.populationContacts = [];
    // M39 W1: the tier's intent only, because the `setLevel` below builds
    // whatever it says — and afterwards the words, because an envelope
    // refusal is a fact about *this* world and a new world can earn or lose
    // Ultra on its own. Both do nothing for a player who never asked for it.
    this.applyRenderTier('world');
    this.renderer.setLevel(plan, this.presentationOverride, this.preparedPopulation);
    this.renderer.setPopulation(this.populationPlan);
    if (this.appliedUltraWanted) this.publishQualityState();
    this.terrain = new PlanTerrainSampler(plan);
    this.population = new PopulationSimulation(this.populationPlan, this.terrain);
    this.populationPlacementProbe = new EucController(this.terrain);
    this.populationPhysicalCertificates = new PopulationPhysicalCertificates(RIDER_CONTACT, createPose());
    if (this.populationPlan.actors.length > 0) this.populationPhysicalCertificates.warm();
    this.populationPhysicalEpochOpen = false;
    this.populationSerialHistory.clear(); this.populationBoundaryTeleports = new Set();
    this.populationAnticipation.clear();
    this.populationOwnerComponents.clear();
    this.populationPlacementControllers.clear();
    // Rebuilt with the world, like the sampler and the referee above them, and
    // for the same reason: a hazard field outliving its plan would put the last
    // route's potholes in this one's road — or its bushes in this one's plaza.
    // **One pair for every seat since Phase 2**, which is where §25.5's "both
    // riders rustle the same bush" stops being a sentence and becomes the
    // object graph; both classes are immutable, so nothing is shared that
    // anyone can write to.
    this.hazards = new HazardField(plan.hazards ?? []);
    this.softBodies = new SoftBodyField(plan.softBodies ?? []);
    this.installLaunchPads(plan, this.preparedPopulation);
    // **Every seat's controller, not the player's** — M25 Phase 1 (§25.5).
    // A loop rather than one assignment because the reason above is a reason
    // about worlds, not about who is riding: a second seat left holding the
    // previous plan's controller would ride the last route's hazards through
    // this one's road, which is precisely the bug this rebuild prevents for
    // seat 0.
    //
    // Each seat is rebuilt at **its own** slot in the new world, not at the
    // plan's spawn: seats stacked on one point is what a naive loop would
    // produce, and `resetSeats` below is what actually stands them there.
    for (let index = 0; index < this.seats.length; index += 1) {
      this.seats[index].controller = this.buildSeatController(index);
      // A fresh controller is born sober; the seat's character is not — M29
      // S2 / S4. The style is re-read off the roster for whoever is still
      // sitting here, so a *Fresh route* neither sobers a drunk seat nor
      // leaves a sober one holding a style from a controller that no longer
      // exists.
      this.seats[index].controller.setRideStyle(this.rideStyleFromStore(this.seats[index].character));
      // A fresh controller counts stumbles from zero; the seat's edge must too
      // — M29 Phase 4. (The edge also re-baselines on a count that fell, so
      // this is the stated rule rather than the only defence.)
      this.seats[index].lastStumbles = 0;
    }
    this.challenge = new ChallengeRun(recordWorldIdOf(plan), plan.checkpoints);
    this.trackDay = new TrackDayRun(recordWorldIdOf(plan), plan.checkpoints, plan.lap ?? null);
    // **The race's referee is rebuilt with the world too** — M27 Phase 3, on
    // the line above's exact argument: a referee holding the last circuit's
    // envelope would judge this one's laps against a ring that is not here.
    this.race = new RaceRun(plan.checkpoints, plan.lap ?? null);
    this.targets = new TargetField(plan.targets ?? []);

    // **The chase's world half, rebuilt with everything else and for the same
    // reason** — a spine or a cop outliving its plan would follow the last
    // route's road through this one's buildings. `fromPlan` returns null on a
    // world that states no through line, and that null is what the mode's
    // entrance refuses on (§13 q26); building the cop only when it does not is
    // what keeps the hand-authored city's title screen free of a rig and a
    // controller nobody is going to use.
    this.installChaseWorld(plan);
    // The paddle survives the swap because it holds no world, but a swing in
    // progress does not: the rider it belonged to is standing somewhere else
    // now, and `cancel` also throws away the previous head position so the
    // first sweep in the new world cannot be a spear across it. **Every seat's**
    // — a swing left running on seat 1 is the same spear.
    for (const seat of this.seats) seat.paddle.cancel();

    // **Every seat's camera learns the new geometry** — M25 Phase 3. The probe
    // closes over `this.terrain`, which the block above replaced, so a camera
    // left holding the old closure would pull its arm in against a building
    // that is no longer there. One loop, the same one the constructor uses.
    this.wireSeatCameras();

    this.applyTuning();
    this.menus.setChallengeAvailable(this.challenge.available);
    this.renderer.setCheckpointProgress(this.challenge.state.nextIndex);
    // Puts **every** rider at their own slot in the new world and clears every
    // trace of the old one they could still be carrying — smeared
    // interpolation, sparks in the air, a tyre still roaring over a surface
    // that is gone. `New route` from the pause card comes through here, so
    // this is what keeps a couch session together across a world swap.
    this.resetSeats();
    this.audio.replaceAmbienceWorld(plan.id, [...environmentAudioEmitters(plan),
      ...populationAudioEmitters(this.populationPlan)]);
    this.publishWorld();
    this.syncWorldUrl();
  }

  /**
   * Swap the rider — M14.5, and the sibling of `installLevel` above.
   *
   * **A sibling, not a case of it.** A character is orthogonal to a world: the
   * plan, the sampler, the controller, the referee, the records and the level
   * id are all untouched, and none of them may learn that a rider changed. What
   * this replaces is exactly two objects — the player's rig and the ghost's —
   * because the two riders are different geometry rather than a recolour, and a
   * rig that kept both and toggled visibility would charge the frame for a
   * character nobody is riding.
   *
   * The order is the one `Renderer.setLevel` established and it is load-bearing
   * at both ends. **Remove before dispose**, or the scene keeps a node whose
   * geometry has been freed and `resources().sceneObjects` climbs by a whole
   * rig every swap. **The pose sync after add**, or the next frame draws the
   * new rig at the origin while the chase camera eases across the map after it
   * — the same smear `Game.syncPoses` exists to prevent after a teleport.
   *
   * The status light is re-stated for the same reason `installLevel` replays
   * `applyTuning`: a fresh rig starts on its own defaults, and the wheel would
   * otherwise go dark mid-warning.
   */
  private installCharacter(id: CharacterId): void {
    // **The player's own seat, and deliberately not a loop over seats** —
    // unlike `installLevel` above. A world is everyone's; a character is one
    // rider's. `id` comes from `GameOptions.character`, which is the *player's*
    // saved choice, and §25.5 Phase 5 is explicit that seat 1's pick is session
    // state that never reaches the options record. A loop here would dress both
    // riders as whoever seat 0 last chose, which is the one thing q68 forbids.
    const seat = this.seats[0];
    this.installedCharacter = id;
    this.dressSeat(seat, id);
    this.renderer.setCharacter(id);
    // The camera half of what used to be a `syncPoses()` here. Split at M25
    // Phase 2 because that call looped **every** seat, so a rider who did
    // nothing had their interpolation history collapsed and jumped a frame —
    // exactly what `syncSeatPose`'s own note says it was extracted to stop.
    // The two lines below `dressSeat` moved past `setCharacter`, which is
    // provably free: that method touches only the ghost rig.
    //
    // **Not for a pane that is watching somebody else** — M39 Part P, QA r3.
    // A busted host's camera follows another body (`followedPose`), and a
    // re-dress moves nobody it follows; `syncCamera` would snap it onto his
    // own parked wheel and ease it back across the map on the next step.
    if (seat.spectating === undefined || seat.spectating === null) this.syncCamera(seat);

    // **q68, held after the fact and not only at the join panel.** The rule is
    // that two riders on one screen are never the same character, and the
    // chooser is reachable from the title while a world is live — so a player
    // can pick the very rider sitting beside them. Their choice wins, and
    // whoever else was wearing it moves.
    for (const other of this.seats) {
      if (other === seat || other.character !== id) continue;
      // **Away from everybody**, not merely away from the rider that displaced
      // them: at four seats the first free character may already be on the
      // rider two panes over, and moving into them would trade one collision
      // for another. The list is re-read each time round because the loop is
      // itself changing it.
      const moved = this.characterBeside(this.seatedCharacters());
      this.dressSeat(other, moved);
      // **The session field moves with the geometry**, which is `dressSeat`'s
      // own rule (`seat.character` is written beside the rig) applied one level
      // up: `guestCharacters` is what the panel draws and what a re-entry
      // re-spawns from, so a guest re-dressed here and remembered as somebody
      // else would come back wearing the wrong rider.
      this.setGuestCharacter(this.seats.indexOf(other), moved);
    }
  }

  /**
   * Put one seat in a different character's geometry — M25 Phase 2.
   *
   * `installCharacter`'s body, made addressable so the q68 re-dress above can
   * use the same path the player's own swap does rather than a second copy of
   * it. Everything load-bearing about the order is stated on that method:
   * remove before dispose, sync after add, status last.
   *
   * The pose sync here is **this seat's only** — a character swap moves nobody
   * else, so nobody else's interpolation may be collapsed.
   */
  private dressSeat(seat: RiderSeat, id: CharacterId): void {
    // **A rig out of the world stays out of it** — M39 Part P, QA r3. The
    // one reason a seat's rig is hidden is a couch chase outlaw who is out
    // (`stepChaseWatchers`), and `releaseChaseSeats` is the one door back. A
    // re-dress (Settings' reset from the pause card, q68's repair of a guest
    // wearing the host's new rider) changes who he is, never whether he is
    // there: a fresh rig is born visible, and would stand his parked body
    // back in the world mid-round.
    const shown = seat.rig.group.visible;
    this.renderer.scene.remove(seat.rig.group);
    seat.rig.dispose();
    seat.rig = rigFor(id);
    seat.rig.group.visible = shown;
    // A new rig is born with both boots on its pedals; the seat's one-foot
    // state is zeroed to match rather than pushed into it — M36 §36.5. A
    // re-dress happens from a menu, and a foot half-out from before it would
    // otherwise be lerped back on the first frame of the new geometry.
    this.clearOneFootPose(seat);
    // Written beside the rig, never anywhere else, so the id and the geometry
    // cannot drift — the rule `installedCharacter` has followed since M14.5.
    seat.character = id;
    // **And the ride style beside both** — M29 (`docs/PLANS.md` §29.4 S2).
    // A swap rebuilds the rig and keeps the controller, so a style installed
    // when a rider was chosen would stay on the wheel when the rider changed
    // — the one place a leak into a sober seat could come from, closed by
    // the same writer that changes the character. Roster data, never an
    // option: `rideStyleFor` is the only source — read through the store,
    // because a re-dress that installed the shipped record threw away every
    // F4 override the seat was riding on (the QA pass's finding 5).
    seat.controller.setRideStyle(this.rideStyleFromStore(id));
    // `setRideStyle` zeroes the controller's stumble count when the style
    // changes kind, so the seat's edge starts over with it — M29 Phase 4.
    seat.lastStumbles = seat.controller.stumbleCount;
    this.renderer.scene.add(seat.rig.group);
    this.syncSeatPose(seat);
    seat.rig.applyStatus(
      seat.currentPose.alert,
      this.simTimeSeconds,
      1 - seat.currentPose.recoverBlend,
    );
  }

  /** Tell the menus which world is loaded. */
  private publishWorld(): void {
    this.menus.setWorld({
      world: this.levelId,
      seed: this.seed,
      home: this.levelId === DEFAULT_LEVEL && this.seed === DEFAULT_SEED,
      // **The plan's own fact, not a list of which venues lap** — M36 Phase 5.
      // Two sentences on the menus name a venue, and both are naming where the
      // Track Day button would take you, which is `enterTrackDay`'s question
      // and is answered by this field there as well. A screen that kept its own
      // list of lapping venues would be the branch invariant 2 forbids and a
      // second thing to edit the day a sixth producer closes a ring.
      lap: this.levelPlan.lap !== undefined,
    });
  }

  /**
   * Keep the address bar honest about which world is on screen.
   *
   * **This is what makes a route shareable**, and it is why the query parameter
   * `levels.ts` calls a diagnostic is now also the product: the player never
   * has to be taught what a seed is or where to put it, because the thing they
   * already know how to send — a link — carries it.
   *
   * `replaceState` rather than `pushState`, because choosing a world is not a
   * navigation and Back should leave the game rather than walk a player
   * backwards through every route they tried. Every other parameter is
   * preserved: `?debug=1` and `?panel=1` are how the capture tools drive the
   * game, and silently dropping them would break a screenshot run in a way
   * nothing would report.
   */
  private syncWorldUrl(): void {
    if (typeof window === 'undefined' || !window.history) return;
    window.history.replaceState(null, '', this.worldLink());
  }

  /** What "Copy link" shares: never a `file:` path (`app/shareLink.ts`). */
  private shareLink(): string {
    return shareableWorldLink(this.worldLink(), PROVENANCE.homepageUrl);
  }

  /** The address that reproduces the loaded world. */
  private worldLink(): string {
    const url = new URL(window.location.href);
    if (this.levelId === 'slice') {
      url.searchParams.set('level', 'slice');
      url.searchParams.delete('seed');
    } else if (this.levelId === 'generated') {
      url.searchParams.set('level', 'generated');
      url.searchParams.set('seed', this.seed);
    } else {
      url.searchParams.set('level', this.levelId);
      url.searchParams.delete('seed');
    }
    return url.toString();
  }

  /** One writer for the fresh-route line, so the bridge cannot disagree with it. */
  private setRouteStatus(status: RouteStatus): void {
    this.routeStatus = status;
    this.menus.setRouteStatus(status);
  }

  /** One writer for the route chooser's purpose, like its tagged status. */
  private setRoutePurpose(purpose: RoutePurpose): void {
    this.routePurpose = purpose;
    this.menus.setRoutePurpose(purpose);
  }

  // ---------------------------------------------------------------------------
  // Audio, on the QA bridge (M8)
  // ---------------------------------------------------------------------------

  /**
   * Build the audio graph now.
   *
   * **Only legitimate from a real user gesture.** A Playwright key press is a
   * trusted event, so a spec calls this immediately after one rather than
   * hoping the engine's own gesture listener fired first — the difference
   * being that the spec then knows exactly which frame the context came alive
   * on, which is what makes a resource count before and after it meaningful.
   */
  armAudio(): void {
    this.audio.arm();
  }

  /**
   * Player volumes, 0..1.
   *
   * **Routed through the options store from M9**, rather than straight into
   * the audio engine as at M8. There is exactly one place a volume lives now,
   * and anything that wrote past it would be silently undone the next time any
   * option changed — which is a bug that would only ever appear as "mute
   * sometimes stops working", minutes later, with nothing to connect it to.
   */
  setVolumes(volumes: Partial<BusVolumes>): void {
    this.options.set({
      ...(volumes.master === undefined ? {} : { volumeMaster: volumes.master }),
      ...(volumes.sfx === undefined ? {} : { volumeSfx: volumes.sfx }),
      ...(volumes.ui === undefined ? {} : { volumeUi: volumes.ui }),
      ...(volumes.music === undefined ? {} : { volumeMusic: volumes.music }),
    });
  }

  setMuted(muted: boolean): void {
    this.options.set({ muted });
  }

  /** The audio model and context state alone, without assembling a snapshot. */
  audioSnapshot(): AudioSnapshot {
    return this.audio.snapshot();
  }

  /**
   * RMS of what is actually leaving the master bus.
   *
   * The one measurement that separates "the model is right" from "the game is
   * making a sound". It reads the audio clock, so a caller has to let real
   * milliseconds pass after changing the mix — unlike everything else on this
   * bridge, which is driven by `advance`.
   */
  audioLevel(): number {
    return this.audio.outputLevel();
  }

  /**
   * The output's spectrum, as plain arrays a page evaluation can carry back.
   *
   * **This is how the owner's "no annoying sounds" rule is enforced rather than
   * merely asserted.** Every other audio measurement on this bridge reads the
   * model; this one reads what the speakers are given, which is the only place
   * a fatiguing shape can be seen. The M8 rework was driven by a spectrum of
   * the running game, and `tests/m8.spec.ts` keeps taking one.
   */
  audioSpectrum(): { binHz: number; db: number[] } | null {
    const spectrum = this.audio.outputSpectrum();
    if (!spectrum) return null;
    return { binHz: spectrum.binHz, db: Array.from(spectrum.db) };
  }

  /**
   * GPU object counts, for leak audits.
   *
   * These must plateau across repeated restarts. There is nothing to restart
   * yet, so at M1 the claim this supports is narrower: opening and closing the
   * diagnostics, resizing, and advancing must not grow them.
   */
  resources(): ResourceCounts {
    const memory = this.renderer.renderer.info.memory;
    const programs = this.renderer.renderer.info.programs?.length ?? 0;
    let sceneObjects = 0;
    let lights = 0;
    this.renderer.scene.traverse((object) => {
      sceneObjects += 1;
      if ((object as { isLight?: boolean }).isLight === true) lights += 1;
    });
    return {
      geometries: memory.geometries,
      textures: memory.textures,
      programs,
      sceneObjects,
      lights,
    };
  }

  /** Open a fresh measurement window. */
  profileBegin(): void {
    this.profiler.begin();
  }

  /** Read the window. Percentiles of our own code only — never a frame rate. */
  profile(): ProfileReport {
    return this.profiler.report();
  }

  setOverlayVisible(visible: boolean): void {
    this.overlay.setVisible(visible);
  }

  setTuningPanelVisible(visible: boolean): void {
    this.panel.setVisible(visible);
  }

  dispose(): void {
    this.pendingSessionState = null;
    this.pendingWorldSwap = null;
    this.coverWarm = 'disposed';
    // The tiny boot entry owns the shared screen until pagehide, including
    // errors after a partially prepared Game has already been disposed.
    this.populationAnticipation.clear();
    this.populationOwnerComponents.clear();
    this.loop.dispose();
    this.keyboard.dispose();
    // **Before the pad layer, and it has to be** — M25 Phase 4. Disposing the
    // pad forgets every pad it was reading, which is exactly the signal a
    // claimed pad *dying* sends; a game being torn down must not answer that
    // by pausing itself and opening a claim window on a screen that is going
    // away. Forgetting the claims first makes the teardown say nothing.
    this.router.clearClaims();
    this.gamepad.dispose();
    this.touch.dispose();
    this.touchControls.dispose();
    this.coarsePointer?.removeEventListener('change', this.onPointerKindChange);
    this.finePointer?.removeEventListener('change', this.onPointerKindChange);
    this.reducedMotion?.removeEventListener('change', this.onReducedMotionChange);
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
    this.audio.dispose();
    this.stopTuningListener();
    this.stopOptionsListener();
    this.stopStateListener();
    this.overlay.dispose();
    this.panel.dispose();
    for (const seat of this.seats) this.unmountSeatHud(seat);
    // Invariant 10: every element this layer creates has an explicit disposal
    // path. `unmountSeatHud` re-reads the layout above, so this runs after the
    // loop rather than inside it.
    this.idlePane?.dispose();
    this.idlePane = null;
    this.menus.dispose();
    this.appState.dispose();
    this.options.dispose();
    for (const books of Object.values(this.bests)) books.laps.dispose();
    this.contextNotice.dispose();
    this.tuning.dispose();
    // Every seat's rig, because invariant 10 is a claim about every geometry
    // and material this class ever built — one loop now rather than a second
    // line somebody has to remember when Phase 2 makes a seat 1.
    for (const seat of this.seats) seat.rig.dispose();
    this.renderer.dispose();
  }

  // ---------------------------------------------------------------------------
  // Loop callbacks
  // ---------------------------------------------------------------------------

  private readonly beforeFrame = (nowMs: number): void => {
    // Wall-clock frame length, for the one thing that has to keep moving while
    // nothing is being simulated: the audio fade to silence. Clamped with the
    // same `max(0, …)` the loop clamps its own boundary with, and ceilinged so
    // that returning from a five-minute tab switch is one frame of fade rather
    // than a jump.
    this.frameSeconds = this.lastFrameMs < 0
      ? 0
      : Math.min(0.25, Math.max(0, nowMs - this.lastFrameMs) / 1000);
    this.lastFrameMs = nowMs;
    // M42 (Builder D): the frame-rate counter, one boolean per frame while off.
    // Before the resize early return below, so it counts every real frame.
    if (this.options.current.showFps) {
      this.fpsMeter.sample(nowMs);
      this.seats[0]?.hud?.setFrameRate(this.fpsMeter.text);
    }
    // 1.2.0: which frame rate limits are worth offering on this display. The
    // menus keep the highest rate seen and write the DOM only when that adds a
    // limit, so this is a comparison per frame.
    const displayHz = this.loop.displayHz();
    if (displayHz !== null) this.menus.setDisplayRate(displayHz);

    // The pad is polled here rather than in `step`, and it has to be: a paused
    // or title-screen loop runs no steps at all, and a pad that only reported
    // while simulating could not press Start to unpause. It is also the wrong
    // clock for a device — the Gamepad API describes the present moment, not
    // a fixed step. Two clocks go in because the pad serves two consumers on
    // different clocks: ride presses are stamped for `ActionState`, whose
    // buffer expiry compares against the simulation clock, while menu-repeat
    // pacing runs in the player's time — and the pause menu is exactly the
    // place the simulation clock is frozen, which is where repeats died.
    //
    // A quality switch across Ultra steps first (M39's loading notice): its
    // busy state is still up when this frame's poll reads a pad button held
    // through the switch's freeze, so that press is refused, not queued.
    if (this.pendingQuality !== null || this.qualitySettleFrames > 0) this.stepQualitySwitch();
    if (this.pendingSessionState !== null || this.sessionSettleFrames > 0) this.stepSessionLoad();
    if (this.pendingWorldSwap !== null || this.worldSettleFrames > 0) this.stepWorldSwap();
    this.gamepad.poll(this.simTimeSeconds, nowMs / 1000);
    if (this.padSetup !== null) {
      // The browser's own reading: from the source it would learn what was taught before.
      this.padSetup.feed(navigator.getGamepads(), this.frameSeconds);
      this.menus.drawPadSetup();
    }
    if (this.padSource.strangers !== this.strangersSeen) {
      this.strangersSeen = this.padSource.strangers;
      this.updateGamepadStatus();
    }
    // The final poll is still gated, so a button held through a load cannot
    // activate the newly shown menu. Release only after it has been consumed.
    if (this.finishLoadingAfterPoll) this.finishLoading();

    // A route the player asked for on the previous frame (M12 Phase 4). Here
    // rather than in `step`, because it must run whether or not the loop is
    // simulating and exactly once per real frame — and because building a
    // world inside the fixed step would charge a second of generation to the
    // simulation clock and be replayed as dropped steps.
    if (this.pendingRoute !== null) {
      if (this.pendingRouteFrames > 0) {
        if (--this.pendingRouteFrames === 0 && this.routeCovered) this.loadingScreen?.stage('Building the place', 1, 3);
      } else this.resolveFreshRoute();
    }

    // Cheap and idempotent; see GameRenderer.resize. Polling here is what makes
    // the first sizing self-healing when boot lands before layout, and it
    // covers container and pixel-ratio changes without a listener for each.
    const change = this.renderer.resize();
    // A CSS-pixel layout change re-aims every camera (`applyViewAspects`) even
    // when the drawing buffer keeps its size — a ratio below 1 can floor a
    // one-pixel change away — so it releases a held paused view by itself.
    if (change.layoutChanged) this.pausedView.invalidate('layout');
    if (!change.layoutChanged) return;

    this.layoutChanges += 1;
    // A window dragged narrower stops being able to hold two halves — the
    // "re-evaluated on resize" half of the entrance predicate (§25.5 Phase 5).
    // It is deliberately not a reason to end a session already under way: the
    // players can see their own halves, and taking the game away from them
    // because a window lost forty pixels would be the rule outranking them.
    this.updateCouchAvailable();
    // The full input reset contract (master starter 8.2): a layout or
    // orientation change clears keyboard-held, gamepad, and analog state as
    // well as buffered one-shots, then re-anchors the clock. An earlier pass
    // kept held keys here on the theory that a desktop resize loses no keyup;
    // the M10 QA pass showed the other side of that trade — a throttle held
    // through an orientation change kept accelerating a rider the player could
    // no longer see framed correctly. A key still physically down re-expresses
    // itself on its next repeat, so the transient clear costs nothing real.
    // Scripted QA-bridge values survive; they are not a device.
    //
    // **Every seat's, since M25 Phase 4.** The window moved under both
    // players' hands, so the contract that held for the player holds for each
    // rider; the router is what turns "the player's input" into "every seat's"
    // without this line having to know how many there are.
    this.router.clearDevices();
    // The devices' held Hop went with them, so the pose it was driving is
    // cancelled here too — M36 §36.5. A scripted hold survives this door by
    // the rule above, and re-qualifies off a fresh dwell if it is still held.
    this.cancelOneFootPoses();
    // **The touchscreen needs more than its action state cleared**, and this is
    // the case that motivated the whole rule: a rotation moves every control
    // out from under the hand using it, the `pointerup` that would have
    // released them may never arrive, the origin a ride-stick drag was measured
    // from now describes a screen that no longer exists, and the stick is still
    // drawn at a coordinate that may now be off the bottom of the window.
    // `TouchControls.reset` is the pair — the fingers and everything drawn
    // because of them.
    this.touchControls.reset();
    this.loop.resetTime();
  };

  private readonly step = (stepSeconds: number): void => {
    // Any simulation step — the loop's, `advance()`'s, or one run from
    // outside the loop — can move what a held paused view shows.
    this.pausedView.invalidate('step');
    // A suspended Trick Run freezes the rider as well as its referee. Settings
    // normally animates the background world; letting that integrate a paused
    // flight loses its touchdown and grants free travel/recovery off the clock.
    // Keep the rule at the session boundary, outside physics and trick detection.
    if (this.trickRun.phase === 'running' && this.appState.current !== 'trickRun') return;
    this.tick += 1;
    this.simTimeSeconds += stepSeconds;
    // The audio model is advanced once per render frame, by however much
    // simulation happened since the last one. See `audioStepSeconds`.
    this.audioStepSeconds += stepSeconds;
    this.hudStepSeconds += stepSeconds;

    // **Ride input exists only in a ride** (M9). The title screen and the
    // settings screen both keep simulating so the world stays alive behind the
    // card, and without this gate a key pressed while reading the controls
    // would ride the wheel off into the distance behind the menu — with the
    // player unable to see it happen. `AppState` answers this once, for every
    // state, and a unit test asserts that exactly one state says yes.
    const riding = this.appState.acceptsRideInput;
    // **Every seat, in index order** — M25 Phase 2. The order is fixed rather
    // than incidental: two riders stepped in a different order on two runs
    // would take the same shared scratch state in a different sequence, and
    // `advance(n)` has to reach the same world every run for any of the browser
    // suite's assertions to mean anything.
    //
    // A reset step integrates nothing and, for seat 0, aborts the whole tick —
    // the single-seat semantics preserved exactly (see `stepSeat`). A *later*
    // seat's reset does not: it is one rider respawning, and stopping the cop,
    // the referees and the camera because somebody else pressed `R` would make
    // the second player able to stall the first player's world.
    // M42: a pad mode change that arrived mid-epoch lands here, between steps.
    if (this.launchPadModePending) this.applyLaunchPadMode();
    // M47: a live roster swap held by a seated body is tried again here, between steps.
    if (this.densityCandidate !== null && this.population.clockSeconds >= this.densityRetryAtSeconds) this.reconcileDensityRoster();
    this.beginPopulationStep(stepSeconds);
    let worldReset = false;
    // **And whether *any* seat respawned, which is a different question** — M26
    // Phase 1's QA repair. `worldReset` is seat 0's alone by design, because a
    // guest pressing `R` must not stall the player's cop, referees and camera;
    // but "somebody teleported this tick" is a fact about the world, and the
    // pair test below is the first thing that needed it. Enumerated rather than
    // inferred from `worldReset`, which is M25's own lesson about per-seat
    // contracts said one milestone later.
    let seatReset = false;
    this.pauseAsked = false;
    this.muteAsked = false;
    // **Where everybody is, before anybody moves** — M26 Phase 3. One swing per
    // seat is judged against this and not against the loop's own progress; the
    // field's own comment prices what that is worth.
    for (let index = 0; index < this.seats.length && index < this.aimPoses.length; index += 1) {
      const pose = this.seats[index].currentPose;
      const aim = this.aimPoses[index];
      aim.x = pose.x;
      aim.y = pose.y;
      aim.z = pose.z;
    }
    this.contactResetThisStep.fill(false);
    for (let index = 0; index < this.seats.length; index += 1) {
      const wasReset = this.stepSeat(this.seats[index], index, stepSeconds, riding);
      // **Per seat as well as aggregated** — M27 Phase 3. `seatReset` answers
      // "did anybody teleport", which is what contact and the strike buffer
      // need; a race referee needs to know *which* seat, because `R` is
      // self-harm and voids exactly one rider's lap (§27.3).
      // **Latched, not overwritten.** Seat 0's reset short-circuits this tick
      // at `worldReset` below — *before* the referees run — so writing the
      // flag afresh every step threw it away on the one seat it never reached:
      // the host pressed `R`, the race never heard about it, and the lap they
      // should have lost was banked (the 2026-09-01 audit). Latched here and
      // cleared by the reader (`raceInputs`), so a reset survives exactly as
      // long as it takes the referee to be told, and no longer.
      if (wasReset) this.seatResetThisStep[index] = true;
      // **And the strike batch's own copy** — M37 §37.3. Deliberately not a
      // second reader of the flag above: `raceInputs` consumes and clears that
      // one, so a resolver sharing it would race the race referee for the fact.
      // Drained by `spendRiderStrikes` on every step, hit or no hit.
      if (wasReset) this.strikeResetThisStep[index] = true;
      if (wasReset) seatReset = true;
      if (wasReset) this.contactResetThisStep[index] = true;
      if (wasReset && index === 0) worldReset = true;
    }
    if(this.populationPlan.actors.length>0){
      // Brains see the statically legal provisional quarry once; physical
      // controllers, contacts and effects are committed as one shared epoch.
      if(!worldReset){this.stepPursuers(stepSeconds,true);this.populationPursuersPrepared=true;}
      this.resolvePopulationPreparedSteps();
      for(const prepared of this.populationPreparedSteps)if(prepared.kind==='human')prepared.finish();
    }
    // **Any seat, once** — M25 Phase 4. Before the `worldReset` return rather
    // than after it, which is what keeps the single-seat semantics byte for
    // byte: seat 0 pressing R and Start on the same tick paused *and* reset
    // when both fired inside the claim loop, and nothing runs between the loop
    // ending and this, so one seat reaches exactly the game it always did.
    //
    // `M` is the keyboard shortcut for the settings screen's mute toggle
    // rather than a separate session flag, which is what `docs/PLANS.md` §4.7
    // said would happen when M9's faders landed: the key stays, and the state
    // it flips is the saved one.
    // Trick Run must consume this tick's physics/contact facts before pausing.
    // Otherwise a pause on takeoff or touchdown drops that one-shot forever.
    if (this.pauseAsked && this.appState.current !== 'trickRun') this.goTo('paused');
    if (this.muteAsked) this.options.set({ muted: !this.options.current.muted });

    // **The pair, once, after both seats have stepped** — M26 Phase 1 (§26.3).
    //
    // Here rather than inside `stepSeat` for the reason the cop and the
    // referees are here: a contact is a fact about *two* riders, and a slice
    // that runs per seat would ask the question twice from two different
    // worlds — seat 0's against a seat 1 that had not moved yet, then seat 1's
    // against a seat 0 that had. One test, on the poses this step just
    // produced, so `advance(n)` reaches the same contact every run.
    //
    // **Above the `worldReset` return, and the QA repair moved it here.** It
    // sat below, on the reasoning that a respawn teleports a pose and a
    // teleport must read as nothing rather than as a ram — which was the right
    // rule attached to the wrong gate, because `worldReset` is seat 0's alone
    // and a *guest* respawning fell straight through it onto whoever was
    // standing at their spawn. The rule is now carried by `seatReset`, which
    // names every seat; and the call sits above the return so that seat 0's own
    // respawn — which never reaches this line otherwise — still clears the
    // pair's edge instead of leaving a cooldown armed across the teleport.
    // Contact is the only thing here that keeps state *between* steps, so it is
    // the only one that has to hear about a step it must not resolve.
    // **The swings first, then the collision.** Both are resolved here for the
    // same reason and under the same teleport rule (M26 Phase 5's QA repair),
    // and the order between them is the order the two things happened in: a
    // paddle that found somebody was already in flight when the step began and
    // is judged against `aimPoses`, while a contact is two riders ending the
    // step in the same place. A ram that crashes a rider first would turn the
    // swing already on its way into a shove, which is the ordering reading
    // backwards.
    // The strikes take their teleport facts per seat off their own latch
    // (§37.3); contact takes the aggregate as its gate and forgets only the
    // teleported seats' pairs (`contactResetThisStep`, 1.4.0).
    this.spendRiderStrikes();
    this.stepContact(stepSeconds, seatReset);

    // **And the Trick Run's own record-and-step, above the return** — M38
    // §38.4, on `spendRiderStrikes`' hoist and `decideMatchAfterStrikes`'
    // exactly. Every seat's facts are recorded and the room's referee is
    // stepped once, whatever seat 0 did with `R`: a shared deadline that
    // skipped a tick because the host respawned would be a clock three guests
    // could not see stop, and awards held over to the next step are awards
    // banked in somebody else's step.
    //
    // **Here rather than beside `stepTrackDay` fifty lines below** for that
    // reason and for the other one §38.4 names: the crash this method's
    // contact pass may have just established has to be visible before any
    // landing banks, so the referee is fed after `stepContact` and never
    // before it.
    this.stepTrickRun(stepSeconds);
    // The deadline wins a same-tick pause: a completed run already shows results.
    if (this.pauseAsked && this.appState.current === 'trickRun') this.goTo('paused');

    // **And the decision the credit above it just earned** — M37 §37.3's
    // "seat 0's `worldReset` return cannot defer an unrelated winning exchange
    // to next tick", repaired after the Stage A verifiers demonstrated it.
    //
    // Hoisting `spendRiderStrikes` was only half of it: the credit reached the
    // referee above the return and the referee itself was stepped fifty lines
    // below it, so a knockdown recorded on a tick the host respawned on sat on
    // the board for one extra step and collected whatever landed in that step
    // — a bystander's `R` turning seat 1's outright win into a draw with
    // seat 3 (`tests/m37.spec.ts`, "seat 0 pressing R cannot defer the winning
    // step"). Stage A is what made it reachable: the old aggregate void
    // dropped the whole batch when any seat reset, so no credit could exist on
    // a tick whose referee never ran.
    //
    // The decision only, never the clocks: `stepKnockabout(stepSeconds)`
    // itself must stay below, because a reset step integrates nothing and
    // ageing `knockaboutSeconds` or the results delay on it would be this
    // method's own rule read backwards.
    if (worldReset) {
      // A rider's R does not rewind shared people/traffic or discard the
      // destination reservation just committed by its placement callback.
      this.finishPopulationStep();
      this.decideMatchAfterStrikes();
      return;
    }

    // **One particle system, one advance, whatever the seat count.** The
    // emitters inside the seat step run per rider and hand this shared pool
    // per-seat arguments; this is the pool's own clock, so it belongs to the
    // tick. It moved out of the seat slice at M25 Phase 1, past the audio
    // one-shots and the swing — neither of which touches `sparks` or `dust`,
    // so the move is an address change and not a frame of difference.
    this.renderer.stepParticles(stepSeconds);

    // **And the knock-downs beside it, hoisted at M25 Phase 2.** A struck
    // target's fall is a shared pool's animation, exactly as the particles
    // are, and it spent its whole life inside `stepPaddle` — per seat, gated
    // on `paddleEquipped` and on that rider not being crashed. Two
    // paddle-carrying seats would therefore have run every fall at double
    // rate, and one crashed rider would have stopped a fall the other rider
    // was watching.
    //
    // The move is a deliberate one-frame change and Phase 1's zero-change gate
    // is why it waited: a target now begins toppling on the step it was
    // struck rather than on the next one, and it keeps toppling through the
    // striker's own crash. Both readings are the better ones — the fall is the
    // *target's*, not the swinger's — and neither is something a scoring rule
    // can see, because `TargetField.strike` decides what counts and is
    // untouched.
    this.renderer.stepTargets(stepSeconds);

    // The pack, and then the chase's rules — M18, stepped here for the reason
    // everything above is: they are fed the pose this step just produced, at
    // the fixed rate, so `advance(n)` reaches the same chase every run. They
    // ride before the referee looks, so the gaps the busts are judged on are
    // this step's gaps rather than the last one's. Below seat 0's `worldReset`
    // return, as the cop always was: a reset step integrates nothing.
    if(this.populationPursuersPrepared){
      for(const prepared of this.populationPreparedSteps)if(prepared.kind==='cop')prepared.finish();
      this.refreshCopGap();
    }else this.stepPursuers(stepSeconds);
    this.finishPopulationStep();

    // The Knockabout run — M14, stepped beside the timed one and never inside
    // it: the two are alternatives, and a mode that had to check whether the
    // other was running would be two modes wearing one state.
    this.stepKnockabout(stepSeconds);
    this.stepChase(stepSeconds);

    // The timed run, stepped here and nowhere else (M10). It is fed the pose
    // that this step just produced, at the same fixed rate as everything else,
    // which is what makes a split time reproducible under `advance(n)` — and a
    // split time that is not reproducible is a personal best nobody can trust.
    this.stepChallenge(stepSeconds);
    this.stepTrackDay(stepSeconds);

    // Every seat's camera reacts to the state that step just produced, and is
    // stepped at the same fixed rate for the same reason the controller is: so
    // that `advance(n)` reaches a named camera state deterministically.
    //
    // **Here rather than inside `stepSeat`**, and the difference is a real
    // one: `stepSeat` returns early on a respawn, and a camera that skipped
    // its step on that tick would interpolate from a state one step stale
    // while the rider it follows had already been collapsed onto the spawn.
    // `resetRiderTo` collapses the camera too, so this loop is what puts it
    // back in step with the rider on the very next tick.
    const orbitRate = this.tuning.get('INSPECTION_CAMERA.orbitRate');
    for (let index = 0; index < this.seats.length; index += 1) {
      const seat = this.seats[index];
      copyChaseCameraState(seat.currentCamera, seat.previousCamera);
      // A watching outlaw's camera follows the body he is watching (M39 Part
      // P, q226): the same camera on another seat's pose, no new pass.
      const pose = this.followedPose(seat, false);
      seat.chase.step(stepSeconds, this.readChaseInput(seat, pose));
      seat.chase.writeState(seat.currentCamera);

      // Diagnostic orbit. Also stepped rather than driven from wall time, so a
      // frozen inspection capture lands on the angle that was asked for.
      seat.previousOrbitAngle = seat.orbitAngle;
      seat.orbitAngle += orbitRate * stepSeconds;

      // The rider-relative views (1.3.0, §50), after the native chase so they
      // can ride its airborne lag. Only the shown view is stepped; a change
      // of shown view snaps the new one and starts the local blend.
      this.stepSeatView(seat, index, pose, stepSeconds);
    }
  };

  /**
   * One fixed step of a seat's rider-relative view — 1.3.0 (§50).
   *
   * The shown view is the selected one, except that First-Person and Action
   * hand the pane to the native chase's crash framing while the rider is down
   * (the choice is not touched, so the view comes back on the way up). A
   * change of shown view — a press, a crash, a recovery — snaps the cinematic
   * solver onto the new view (Director's orbit starting at its base angle) and
   * blends locally from whatever was last drawn; into or out of First-Person
   * it cuts, because a blend from the eye passes through the rider's head.
   */
  private stepSeatView(seat: RiderSeat, index: number, pose: EucPose, stepSeconds: number): void {
    const shown = this.shownViewFor(seat, pose);
    copyCinematicState(seat.currentCinematic, seat.previousCinematic);
    if (shown !== seat.shownMode) {
      const before = seat.shownMode;
      seat.shownMode = shown;
      if (isCinematicView(shown)) {
        const input = this.readCinematicInput(seat, index, pose, false);
        seat.cinematic.reset(input, shown, true);
        seat.cinematic.writeState(seat.currentCinematic);
        copyCinematicState(seat.currentCinematic, seat.previousCinematic);
      }
      // A body *put* somewhere this step — a crash recovery at the last safe
      // spot — cuts like any other placement (1.3.1): a blend would sweep in
      // from where the crash was framed, metres or a street away.
      const placed = movedByReset(this.followedPreviousPose(seat), pose, stepSeconds);
      if (seat.drawnValid && !placed && before !== 'firstPerson' && shown !== 'firstPerson') {
        // Where the new view stands round the rider, so a wide swing is given
        // the time to be a move rather than a whip.
        const toBearing = isCinematicView(shown) ? seat.currentCinematic.yaw
          : shown === 'orbit' ? seat.orbitAngle : seat.currentCamera.yaw + Math.PI;
        beginCameraBlend(seat.cameraBlend, seat.drawnView, seat.drawnAt, toBearing);
      } else {
        endCameraBlend(seat.cameraBlend);
      }
    } else if (isCinematicView(shown)) {
      seat.cinematic.step(stepSeconds, this.readCinematicInput(seat, index, pose, false));
      seat.cinematic.writeState(seat.currentCinematic);
    }
    stepCameraBlend(seat.cameraBlend, stepSeconds);
  }

  /** The view a seat draws for a pose: its choice, or the chase's crash framing (`shownMode`). */
  private shownViewFor(seat: RiderSeat, pose: EucPose): CameraMode {
    const selected = seat.cameraMode;
    return isCinematicView(selected)
      && CINEMATIC_PROFILES[selected].crashFallback
      && pose.crashBlend > 1e-6
      ? 'chase'
      : selected;
  }

  /**
   * The view a pane draws *now*, for `placeCamera` and the return pane
   * (§50). Chase and Inspect need no stepped state, so a choice of either
   * shows at once — as a press always has, and as a diagnostic that writes
   * `cameraMode` directly expects. A rider-relative view shows once the fixed
   * step has snapped its solver (`shownMode`); until then the pane keeps
   * what it had.
   */
  private viewOnScreen(seat: RiderSeat, pose: EucPose): CameraMode {
    const live = this.shownViewFor(seat, pose);
    return isCinematicView(live) && live !== seat.shownMode ? seat.shownMode : live;
  }

  /**
   * Snap a seat's rider-relative view onto a pose — every path that snaps
   * the chase camera (`syncCamera`, `watch`) calls this beside it (§50). No
   * blend survives a placement and nothing eases across the map: the shown
   * view is re-decided for the new pose, and a cinematic one is snapped with
   * its side and Director's phase kept, because the player's view did not
   * change — only the place, or the body, it frames.
   */
  private snapSeatView(seat: RiderSeat, pose: EucPose): void {
    endCameraBlend(seat.cameraBlend);
    const shown = this.shownViewFor(seat, pose);
    const entering = shown !== seat.shownMode;
    seat.shownMode = shown;
    if (!isCinematicView(shown)) return;
    const index = Math.max(0, this.seats.indexOf(seat));
    seat.cinematic.reset(this.readCinematicInput(seat, index, pose, false), shown, entering);
    seat.cinematic.writeState(seat.currentCinematic);
    copyCinematicState(seat.currentCinematic, seat.previousCinematic);
    copyCinematicState(seat.currentCinematic, seat.renderCinematic);
  }

  /**
   * Fill this seat's cinematic input from a pose. Allocation-free. `render`
   * reads the drawn chase lag rather than the stepped one, so the view rises
   * through a jump on the same interpolation the rider does.
   */
  private readCinematicInput(seat: RiderSeat, index: number, pose: EucPose, render: boolean): CinematicInput {
    const input = seat.cinematicInput;
    input.x = pose.x;
    input.y = pose.y;
    input.z = pose.z;
    // The calm heading, as in `readChaseInput`.
    const heading = this.viewHeading(seat, pose);
    input.headingY = heading;
    input.speed = pose.speed;
    input.groundPitch = pose.groundPitch;
    const lag = render ? seat.renderCamera : seat.currentCamera;
    input.drop = Math.max(0, lag.heightLag + lag.dip);
    input.sit = this.followedSit(seat);
    // The seat's own pane, never the window: a half or a quadrant is the
    // narrow pane NYC's portrait rule is about. A chair with no pane of its
    // own yet (the join panel) reads the first view's.
    const views = this.renderer.viewCount;
    const bounds = this.renderer.viewBounds(index < views ? index : 0);
    input.aspect = bounds.height > 0 ? bounds.width / bounds.height : 16 / 9;
    // Which side the room's other riders are on (critic re-review, §50): a
    // side view stands on the other one. Signed along the side the solver
    // calls +1 — (cos h, −sin h) — and weighted by nearness.
    let crowd = 0;
    const reach = CINEMATIC_CAMERA.crowdMetres;
    for (let other = 0; other < this.seats.length; other += 1) {
      if (other === index) continue;
      const them = render ? this.seats[other].renderPose : this.seats[other].currentPose;
      const dx = them.x - pose.x;
      const dz = them.z - pose.z;
      const range = Math.hypot(dx, dz);
      if (range > reach || range < 1e-3) continue;
      const lateral = (dx * Math.cos(heading) - dz * Math.sin(heading)) / range;
      crowd += lateral * (1 - range / reach);
    }
    input.crowd = crowd;
    return input;
  }

  /**
   * One fixed step of one seat — M25 Phase 1 (docs/PLANS.md §25.5).
   *
   * Sample this seat's intent, claim its one-shots, integrate its
   * controller, dispatch the contact effects and audio events that step
   * produced, and swing its paddle. **Moved here verbatim from `step`**:
   * every comment below is the one that was written where the line used to
   * be, because the phase's gate is that nothing changed but the address.
   *
   * Two things deliberately stayed outside, and both are the tick's rather
   * than a rider's. The **clocks** (`tick`, `simTimeSeconds`,
   * `audioStepSeconds`, `hudStepSeconds`) advance once per step, so a
   * second seat must never touch them — running the audio accumulator per
   * seat would age the mix at twice the rate, invisibly, on the day Phase 2
   * lands. The **particle pool's own advance** left with them: the emitters
   * here are per seat and hand a shared pool per-seat arguments, but
   * `stepParticles` is that pool's clock.
   *
   * Two couplings that read as "this belongs to the cop" and do not:
   * `copyPose` at the top of the integration is what `stepChase` later
   * differences against the cop to get the M24 touch bust's closing speed,
   * and `chase.landingImpulse` must reach the camera in the same step as
   * the landing that caused it (the note on that line says why).
   *
   * **Returns whether this was a reset step**, which integrates nothing. For
   * seat 0 the caller then abandons the whole tick — the cop, the referees and
   * the camera all stand still for a step, which is the single-seat semantics
   * preserved exactly. For any later seat it is one rider respawning and the
   * world carries on; `step` says why.
   *
   * **What is per seat here and what is not** — M25 Phase 2. Everything the
   * method reaches through `seat.` is that rider's and always was. Everything
   * it reaches through `this.` is one of four things, and the phase's job was
   * to make each one deliberate:
   *
   *   - **Shared clocks**, read only: `simTimeSeconds`. Both riders see the
   *     same instant in the same tick, which is the point of a fixed step.
   *     The accumulating clocks (`tick`, `audioStepSeconds`, `hudStepSeconds`)
   *     and the particle pool's advance are outside this method entirely,
   *     because run per seat they would age at twice the rate — invisibly.
   *   - **Shared world**, correct as-is: the terrain through the controller,
   *     `targets` (whose `strike` is idempotent, so two riders racing for one
   *     target is safe), and `strikePoint`, a scratch vector written and read
   *     inside one statement pair with the seats stepped one at a time.
   *   - **Singular consumers** — at Phase 2 the camera, the HUD flag and the
   *     audio mix, all gated on `ownsTheFrame(seat)`. **Phase 3 gave the
   *     first two to the seat**, so the camera dip and the prompt edge are
   *     now simply addressed and the guard is gone from both. What still
   *     runs for `ownsTheFrame` only is the mix — one `RideAudioInput`, one
   *     selected crash voice, and q66's both-riders answer is Phase 5.
   *   - **Global one-shots** — `pause` and `muteAudio` are claimed here and
   *     *acted on* once per tick in `step`, however many seats pressed them
   *     (M25 Phase 4, §25.9's any-seat-once). `cameraCycle` and the rider
   *     half of `reset` are strictly per seat, because a second player's
   *     respawn teleporting the first, or their view swinging the other
   *     half of the screen, is not a design question. The referee half of
   *     `reset` stays the world's, and a couch session runs no referee at
   *     all.
   */
  private stepSeat(
    seat: RiderSeat,
    index: number,
    stepSeconds: number,
    riding: boolean,
  ): boolean {
    // **Frozen until GO** — M27 Phase 3 (§27.3, q96). Every seat's intent is
    // replaced with neutral *at the composition root*, so nothing reaches
    // `EucController`: the controller learns no mode, no phase and no seat
    // count, and the ride stays bit-identical (invariant 5's spirit). It is
    // the same substitution a paused game already makes, pointed at a
    // different question.
    // **Either count** since M37 (§37.4): `startFrozen` is the race's freeze
    // or the bout's, and what they share is that no rider has been released.
    const held = riding && !this.startFrozen;
    // **A couch chase mutes two kinds of seat** — M39 Part P (§39.6b.3b): a
    // busted outlaw's pane is watching, so every input but the camera's is
    // dead (q216, q226); and the cop seat's input is discarded while the room
    // holds him after GO (q224). His physics is held below, on the CPU pack's
    // terms in `stepPursuers`. Never true solo.
    const muted = held && this.chaseSeatMuted(index);
    const sampledActions = held && !muted
      ? seat.source.sample(this.simTimeSeconds)
      : NEUTRAL_ACTIONS;

    // Claim one-shots exactly once each, before the controller reads the step:
    // a hop buffered on the previous frame belongs to this step, not the next.
    let didReset = false;
    let hopForController = false;
    let swingForPaddle = false;
    // The one-shots are frozen with the axes, or a hop pressed on "2" would be
    // buffered through the count and spent on the first racing step. What
    // happens to a press *made* during the freeze is the fourth door's answer
    // (`handleRaceEvent`, and `handleMatchEvent` beside it), not this loop's.
    //
    // **Except pause and mute while a *bout* is held** — M37 §37.4, which
    // requires input polling, any-seat pause/mute and disconnect handling to
    // stay live through the match countdown.
    //
    // **`matchFrozen`, not `startFrozen`** — the repair pass. Stage B asked
    // this of either count, which also made a *race* countdown pausable by any
    // seat: a shipped mode's behaviour changed inside a match milestone, on a
    // §37.4 sentence written about the bout, with no spec pinning what it
    // replaced and no owner gate. The race's freeze is byte-identical again
    // (`a seat cannot pause the race's own countdown` pins it), and whether
    // the wider rule is wanted is a question for the owner rather than a side
    // effect of this one.
    //
    // Not while *paused* or in a menu, which is the third state this ternary
    // has always had: `riding` is false there, the menu owns the pad, and a
    // pause claimed by a seat on the pause screen would eat the press the card
    // is waiting for.
    //
    // **And while the chase counts** — M39 Part P (q223): the couch chase's
    // count is a bout's freeze, and a room held for three seconds may still
    // pause and mute exactly as a room held by a bout may.
    const oneShots = held
      ? PRESSED_ACTIONS
      : (riding && (this.matchFrozen || this.chaseFrozen) ? FROZEN_PRESSED_ACTIONS : NO_ACTIONS);
    for (const action of oneShots) {
      // The latch is a buffer, not merely an edge detector. Legality belongs
      // to the controller, so an early Space press stays pending while the
      // wheel is airborne and is claimed on the first grounded step that can
      // actually begin another compression — unless the wheel is still on
      // the way *up*, where the press is the M24 spin jump and is delivered
      // now, or one more press makes that jump a 360. The controller owns all
      // three answers; the 360's is asked only while a press waits, because it
      // looks along the flight.
      if (action === 'hop'
        && !seat.controller.canAcceptHop
        && !seat.controller.canAcceptSpin
        && !(sampledActions.hop && seat.controller.canAcceptFullSpin)) continue;
      // The same contract for the swing, and the same reasoning: a press
      // thrown during the recovery of the last swing stays latched and is
      // claimed on the first step that can begin another one, so a player
      // swinging at two targets in quick succession is early rather than
      // ignored. Past the action buffer it lapses, which is what stops a
      // forgotten press firing at a target half a route later.
      if (action === 'swing' && !this.canAcceptSwing(seat, index)) continue;
      if (!seat.source.consume(action, this.simTimeSeconds)) continue;
      seat.consumed[action] += 1;
      // A muted chase seat claims its presses and drops them (the latch would
      // otherwise fire on the first live step); the camera, pause and mute
      // stay his.
      if (muted && action !== 'cameraCycle' && action !== 'pause' && action !== 'muteAudio') continue;
      if (action === 'hop') hopForController = true;
      if (action === 'swing') swingForPaddle = true;
      // **R by role in a couch chase** — M39 Part P (q225, R-12). An
      // outlaw's R is his bust, recorded as *gave up* and credited to nobody:
      // a teleport out from under a cop is the one escape the mode cannot
      // allow, so nothing moves him — the press is latched here and handed to
      // the referee by `stepChase` (above seat 0's `worldReset` return, which
      // is why it is a latch and not an act). The cop's R does nothing while
      // he stands and rights him where he lies when he is down: no director,
      // no return, never a teleport (§39.6b.3b "The human cop"). Neither
      // spends the results delay, so an ended round can no longer be
      // stranded by an R (q175) in a couch at all.
      if (action === 'reset' && this.couchChaseLive) {
        if (index === this.chaseCopSeat) {
          if (seat.controller.crashed) {
            didReset = this.rightInPlace(seat, index);
          }
        } else if ((this.chaseSeatOutlaw[index] ?? -1) >= 0) {
          this.chaseGiveUp[index] = true;
        }
        continue;
      }
      if (action === 'reset') {
        // A lap session resets to the start line's run-up exactly as a timed
        // run does, and for the reason below: `TrackDayRun.restart` throws the
        // lap in progress away, so a rider nine hundred metres round cannot
        // teleport to eighteen metres short of the line and close it.
        //
        // **Whoever pressed it, and only them** — M25 Phase 2. Both branches
        // were seat 0's while seat 0 was the only seat; a second player's
        // respawn teleporting the first is not something a later phase gets to
        // decide, so the rider half is addressed here and the referee half
        // below is not (a couch session runs no referee at all).
        const timed = this.challenge.state.phase !== 'idle'
          || this.trackDay.state.phase !== 'idle';
        const placed = timed ? this.resetChallengeRider(seat) : this.resetRider(seat);
        if (!placed) continue;
        // **During a timed run, `R` restarts the run rather than merely moving
        // the rider.** It is also the anti-exploit: the slice's route is a loop
        // that closes back into the plaza, so any teleport near the finish
        // that left the clock running would
        // teleport a rider two minutes in to within seconds of the line. See
        // `ChallengeRun.restart`, which is a no-op outside a run so free ride's
        // own `R` cannot arm one.
        // A time trial's `R` is the next run, so a steering chosen in the pause
        // starts here. A lap session keeps the one its laps were ridden with.
        if (this.challenge.state.phase !== 'idle' && this.options.current.steering !== this.steering) {
          this.takeSteering();
          this.loadRecordReference();
        }
        this.challenge.restart();
        this.trackDay.restart();
        this.ghostRecorder.reset();
        this.pendingSplit = null;
        this.pendingLapFlash = null;
        this.resultsIn = 0;
        didReset = true;
      }
      // A watching outlaw's camera press moves his pane to the next standing
      // body instead of cycling the view (q226, `nextSpectateTarget`).
      if (action === 'cameraCycle') {
        if (this.chaseIsCouch && this.chaseSeatOut[index]) this.cycleSpectate(seat, index);
        else this.cycleCamera(seat);
      }
      // **The two global one-shots are collected, not fired** — M25 Phase 4
      // (§25.9's any-seat-once). Every seat still *claims* its own latch here,
      // because a latch left pending would fire on the next tick instead; what
      // moved is the acting, to one place after every seat has stepped. Two
      // players hitting Start together must pause once, and `muteAudio` is the
      // one that made this non-optional: it is a toggle, so two claims in one
      // tick silenced and un-silenced the game and looked like a dead key.
      if (action === 'trickList') this.toggleTrickList(seat);
      if (action === 'pause') this.pauseAsked = true;
      if (action === 'muteAudio') this.muteAsked = true;
    }

    // The reset step integrates nothing. `resetRider` has already collapsed
    // the poses and the camera onto the reset target; letting the rest of this step
    // run would apply the actions sampled above — a throttle still held when
    // R lands — *within the same step*, and "reset" would mean "almost the
    // target, moving slightly". Held input deliberately survives the reset and
    // takes effect from the next step: a rider holding W through a reset
    // expects to pull away again, not to have to re-press.
    if (didReset) {
      // **A step that integrates nothing observes nothing** — M36 §36.6. The
      // slot would otherwise still be holding the previous step's edges, and a
      // touchdown handed to an observer on the step after a respawn is exactly
      // the fabrication the section forbids. What is written instead is the
      // one thing that did happen: this rider was put somewhere, so whatever
      // flight they were in the middle of is discarded earning nothing.
      const reset = this.trickPool[index];
      if (reset !== undefined) {
        clearTrickFacts(reset);
        reset.flightIndex = seat.controller.flightIndex;
        reset.reset = true;
      }
      this.seatTeleported[index] = false;
      // The rider is standing somewhere new and the pose has already been
      // collapsed onto it, so the contact patch is that spot — never the one
      // they pressed R from, which is the fabrication §36.6 forbids.
      this.seatContactX[index] = seat.currentPose.x;
      this.seatContactZ[index] = seat.currentPose.z;
      return true;
    }

    // **The bout's count stops the step rather than emptying it** — M37 §37.4
    // (q170), and this is the whole freeze: everything below integrates the
    // rider, and none of it runs.
    //
    // **Neutral input is not a freeze.** The longitudinal model applies
    // `−g·sin(slope)` whatever the snapshot says, and the only thing holding a
    // parked wheel is the surface's rolling resistance — so on pavement
    // (0.35 m/s²) anything past about a 2 % descent rolls away on its own, and
    // Phase 2 measured 0.63 m of drift in three seconds at 5 % and 2.80 m at
    // 10 % (`groupSpawn.test.ts` asserts that creep so it cannot quietly stop
    // being true). A race grid is flat and a Knockabout ring is wherever the
    // world's spawn is, which is why the race's substitution is left exactly
    // as it shipped and this is a different mechanism rather than a wider one.
    //
    // What is skipped, and what §37.4 asks for: the controller (no movement,
    // no creep), the one-foot pose (no trick intent), the trick facts, the
    // landing and kerb one-shots, `stepPaddle` (no swing, no paddle motion,
    // no target credit) and this seat's HUD dwell. What is *not* skipped is
    // above this line: the pad is still polled, pause and mute are still
    // claimed, and a controller that disconnects still pauses the room through
    // the router's own rules.
    //
    // Contact is the step's, not the seat's, and is held in `Game.step`.
    //
    // `false`, because nothing teleported: a frozen step is not a reset step,
    // and the caller's `wasReset` must not latch one.
    if (this.matchFrozen) {
      this.countdownHeldSteps += 1;
      // **And the teleport latch is spent here**, the way the race's freeze
      // spends it by stepping through the block below — the repair pass's
      // second nit. Placing the pack sets `seatTeleported`, and a latch carried
      // over the whole hold would be delivered as `facts.reset` on the first
      // *live* step after GO, which is a §36.6 fact about a frame that did not
      // teleport anybody. Nothing is in flight at a bout's start, so this
      // changes no trick outcome; what it changes is that the two freezes now
      // agree.
      this.seatTeleported[index] = false;
      return false;
    }
    // **And the couch chase's count, the same way** — M39 Part P (q223). A
    // separate branch rather than a widened `matchFrozen` so the bout's own
    // held-step count stays the bout's (`countdownHeldSteps`).
    if (this.chaseFrozen) {
      this.seatTeleported[index] = false;
      return false;
    }
    // The human cop shares the CPU pack's physical hold after GO (q224).
    // Keep the one-shot loop above live for pause/mute, but do not let neutral
    // input roll him downhill while the outlaws take their head start.
    if (this.couchChaseLive && index === this.chaseCopSeat && this.chaseRoom.pursuersHeld) {
      this.seatTeleported[index] = false;
      return false;
    }
    // **A busted outlaw's chair is out of the world** — M39 Part P QA r1
    // (§39.6b.3b "Busted, then watching", q216). Once his crash beat has
    // played, his rig is hidden and his wheel parked (`stepChaseWatchers`);
    // stepping it on would let the controller's auto-recover stand an
    // invisible body up, play the recovery cue and roll it on, feeding the
    // spray, the sparks and the crash voice. The one-shots above are still
    // claimed — the camera press is his spectator's cycle, pause and mute stay
    // his — and nothing below runs. `false`: nothing teleported.
    if (this.chaseIsCouch && this.chaseSeatOut[index]) {
      this.seatTeleported[index] = false;
      return false;
    }

    // Present a hop edge only on the step that legally claimed it. The sampled
    // action can remain true while its latch waits in the buffer; handing that
    // level to the controller would make an illegal airborne press look held.
    const asked: ActionSnapshot = sampledActions.hop === hopForController
      ? sampledActions
      : { ...sampledActions, hop: hopForController };
    const hand = seat.source.sampleHand?.() ?? { x: asked.steer, y: asked.throttle, gas: 0, brake: 0 };
    const steered = seat.natural.before(hand, sampledActions !== NEUTRAL_ACTIONS,
      seat.shownMode === 'firstPerson', hopForController, stepSeconds);
    const actions: ActionSnapshot = steered === null ? asked : { ...asked, ...steered };

    seat.lastThrottle = actions.throttle;
    seat.lastSteer = actions.steer;
    seat.askedThrottle = asked.throttle;
    seat.askedSteer = asked.steer;

    copyPose(seat.currentPose, seat.previousPose);
    if(this.populationPlan.actors.length>0){
      this.populationRememberPreparedStart(`human-${index}`, seat.controller);
      this.populationPreparedSteps.push(this.populationStepEntry(`human-${index}`,'human',seat.controller,stepSeconds,actions,
        ()=>{seat.controller.writePose(seat.currentPose);
          this.finishSeatStep(seat,index,stepSeconds,actions,swingForPaddle);}));
      return false;
    }
    seat.controller.step(stepSeconds, actions);
    seat.controller.writePose(seat.currentPose);

    this.finishSeatStep(seat,index,stepSeconds,actions,swingForPaddle);
    return false;
  }

  /** Presentation, trick and paddle effects read only finalized physics. */
  private finishSeatStep(seat:RiderSeat,index:number,stepSeconds:number,
    actions:ActionSnapshot,swingForPaddle:boolean):void {
    // The glass is always the first seat's. A thumb that slid from HOP to CHARGE
    // in the air holds only CHARGE once the wheel is down and no hop is waiting.
    if (index === 0 && seat.controller.canAcceptHop
      && !this.actionState.isPending('hop', this.simTimeSeconds)) this.touch.settled();
    seat.natural.after(seat.controller, seat.currentPose, actions.crouch,
      seat.controller.touchedDown ? seat.controller.lastLandingImpact : 0, stepSeconds);
    // -- M36's one-foot air pose, stepped beside the physics and never inside it
    //
    // Straight after the step, from the *presented* snapshot's held level —
    // the one built above, so the countdown's neutral substitution and the
    // pause's `riding = false` reach it for free — and from the controller's
    // own air facts. `actions.hopHeld` is on the snapshot the controller was
    // just handed and the controller does not read it; `app/oneFootPose.test.ts`
    // digests two rides that differ in nothing else and finds them identical,
    // which is §36.5's physical-equality contract as a number. The history
    // pair is the same shape as the poses': the frame lerps between them.
    seat.previousOneFoot = seat.currentOneFoot;
    stepOneFootFromController(
      seat.oneFoot,
      seat.controller,
      seat.currentPose.recoverBlend,
      stepSeconds,
      actions.hopHeld,
      // Either count, for the same reason `held` reads both — though a bout's
      // count never reaches this line at all, because `matchFrozen` returned
      // above it. Written as the shared fact rather than the race's so the two
      // cannot drift apart the day a third freeze exists.
      this.startFrozen,
    );
    // Riding one-footed, sitting and the held air poses (§52), from the same
    // held levels. **One may sit whenever one is really riding**, in every mode
    // and at any speed: it is how some people ride. A look only, so a hop from
    // the seat is the full charged hop.
    const calm = seat.currentPose.recoverBlend >= 1 && seat.controller.steady;
    const hopHeld = actions.hopHeld && !this.startFrozen;
    const chargeHeld = actions.crouch && !this.startFrozen;
    seat.groundFoot.step(seat.controller, hopHeld, calm, stepSeconds);
    seat.airPoser.maySit = this.appState.acceptsRideInput && !this.startFrozen;
    seat.airPoser.handFull = this.paddleEquippedFor(index);
    mixPoseShares(seat.currentShares, seat.currentShares, 1, seat.previousShares);
    seat.airPoser.step(seat.controller, chargeHeld, hopHeld, seat.oneFoot.state === 'posing', calm, stepSeconds);
    mixPoseShares(seat.airPoser.shares, seat.airPoser.shares, 1, seat.currentShares);
    seat.currentOneFoot = Math.max(seat.oneFoot.oneFoot, seat.groundFoot.share);
    this.noteFlight(seat, index);

    // -- M36's trick facts, assembled once and read by whichever referee owns
    //    this session (§36.6)
    //
    // **Here, and after the pose**, because one of the ten facts is the
    // pose's: `oneFootQualified` is §36.5's measured visible qualification and
    // it has to be this step's, not last step's. Eight of the rest are the
    // controller's own single-step getters, read rather than snapshotted for
    // the reason stated on them — `snapshot()` allocates and this runs 120
    // times a second per seat — and the tenth is this loop's own teleport.
    //
    // Nothing is *decided* here. The composition root's whole job in §36.6 is
    // to state what happened; which of it counts is the session's question and
    // is answered in `simulation/` — which is why a free ride produces the
    // same facts as a track day and earns nothing for them.
    const facts = this.trickPool[index];
    if (facts !== undefined) {
      facts.flightIndex = seat.controller.flightIndex;
      facts.tookOff = seat.controller.tookOff;
      facts.hopped = seat.controller.hopped;
      // **Gated on the edge, never on `tookOff`.** `lastHopCharge` survives its
      // launch, so on a ledge drop it is a stale number from a hop taken a
      // hundred metres back — the one trap wave 1 measured and wrote down.
      facts.hopCharge = seat.controller.hopped ? seat.controller.lastHopCharge : 0;
      facts.spinCompleted = seat.controller.spinCompleted;
      facts.halfTurns = seat.controller.spinHalfTurns;
      facts.heldPose = seat.airPoser.flown(seat.controller.flightIndex);
      facts.oneFootQualified = oneFootQualifiedThisFlight(
        seat.oneFoot,
        seat.controller.flightIndex,
      );
      facts.touchedDown = seat.controller.touchedDown;
      facts.landingQuality = seat.controller.scoredLandingQuality;
      facts.crashed = seat.controller.crashed;
      // The bridge teleport, the world swap and the re-dress, spent here — see
      // `seatTeleported`. The quick reset has its own door above and does not
      // reach this line at all.
      facts.reset = this.seatTeleported[index] ?? false;
      this.seatTeleported[index] = false;
    }

    // -- M38 q189's launch feature: the last grounded contact patch ----------
    //
    // **Latched after the facts, and only while the wheel is down.** On the
    // step `tookOff` is true `groundClearance` is already positive, so this
    // branch does not run and the pair still holds the previous step's XZ —
    // which is the patch the flight launched from. `groundClearance` is the
    // controller's own `y - groundY` and is an exact zero while grounded (its
    // getter says so), so this is the same predicate the pose-level
    // `airborne` derivation uses and cannot disagree with it.
    //
    // It decides nothing here: `stepTrickRun` asks `trickZoneAt` what is under
    // it, and outside a run nothing reads it at all.
    if (seat.controller.groundClearance <= 0) {
      this.seatContactX[index] = seat.currentPose.x;
      this.seatContactZ[index] = seat.currentPose.z;
    }

    // -- M5's two contact events --------------------------------------------
    //
    // Read through the controller's getters rather than a snapshot, which
    // allocates; and spent here in the fixed step rather than in the render
    // frame, so `advance(n)` reaches the same camera dip and the same particle
    // field every run. That determinism is what makes a frozen capture of a
    // landing mean anything.
    //
    // **Before the camera is stepped, not after.** The camera writes its state
    // at the end of its own step, so an impulse applied afterwards would not
    // reach the snapshot until the following step — one frame of the landing
    // happening and nothing moving, and a dip that appears to rise before it
    // falls, which is exactly the oscillation the dip is not allowed to have.
    if (seat.controller.touchedDown) {
      const impact = seat.controller.lastLandingImpact;
      // **This seat's own camera dips, and only it** — M25 Phase 3. At Phase 2
      // this was `ownsTheFrame(seat)` guarding one shared camera, because a
      // second rider's landing shoving the player's view down is the plainest
      // possible way for two riders to stop being independent. The guard is
      // gone rather than relaxed: every seat has a camera now, so the impulse
      // is simply addressed and the two halves dip on their own landings.
      seat.chase.landingImpulse(impact);
      this.renderer.emitLandingParticles(
        seat.currentPose.x,
        seat.currentPose.y,
        seat.currentPose.z,
        seat.controller.currentSurface,
        impact / EUC.landingImpactReference,
      );
      // **Every rider's landing is heard** — M25 Phase 5, q66. One mix, but the
      // events in it belong to whoever produced them: a guest thumping down
      // beside you and making no sound is the plainest way for a couch session
      // to feel like one player and a decoration.
      this.audio.landing(impact / EUC.landingImpactReference, seat.controller.currentSurface);
    }
    const strike = seat.controller.pedalStrikeDepth;
    if (strike !== 0) {
      const side = strike > 0 ? 1 : -1;
      pedalEdgeWorld(seat.currentPose, side, this.strikePoint);
      this.renderer.emitSparks(
        index,
        this.strikePoint.x,
        this.strikePoint.y,
        this.strikePoint.z,
        Math.abs(strike),
        side,
        seat.currentPose.headingY,
        stepSeconds,
      );
    }
    // -- M13's third contact effect, and the only continuous one -------------
    //
    // Dispatched from the same place and in the same step as the two above,
    // for the same reason: a rate spent on the render frame would throw a
    // different sheet of water on every machine, and `advance(n)` has to reach
    // the same field every run.
    //
    // Grounded is derived from the pose exactly as `readChaseInput` derives it,
    // rather than from a second boolean that could disagree — a wheel in flight
    // over a puddle is not in the puddle, which is the same rule that lets a
    // hop clear a pothole with no hop-specific code.
    //
    // **`index` is which rider is throwing it** — M25 Phase 2. The pool, the
    // rate and the draw call stay shared; the *owed fraction* is per rider,
    // and it had to be, because this call fires on every step whether the
    // wheel is in water or not and a dry rider zeroes the debt. One shared
    // remainder plus a second seat would have deleted the spray outright.
    this.renderer.emitSurfaceSpray(
      index,
      seat.currentPose.y - seat.currentPose.groundY <= 1e-6,
      seat.currentPose.x,
      seat.currentPose.y,
      seat.currentPose.z,
      seat.controller.currentSurface,
      seat.currentPose.speed,
      seat.currentPose.headingY,
      stepSeconds,
    );

    // -- M8's four one-shots, dispatched from the same place, for the same
    // reason: a single-step edge seen from the render frame is a coin toss,
    // and `advance(n)` has to reach the same sounds every run.
    //
    // The pedal scrape is deliberately absent — it is continuous while the
    // pedal is down, so it is a voice driven from the pose below rather than
    // an event, exactly as its spark stream is.
    //
    // **Every rider's one-shots, and the mix is still one mix** — M25 Phase 5,
    // q66's answer. Phase 2 guarded these on `ownsTheFrame` because an ungated
    // second seat would have taken sound *away* from the player: one impact
    // retrigger window shared between two riders, and an eight-cue pool with
    // no headroom for two. Both are now paid for rather than avoided — the
    // retrigger window is per rider (`AudioDirector.riderBook`) and the pool
    // is sixteen — so the guards are gone rather than relaxed.
    //
    // What stays singular is what is genuinely the world's: the continuous
    // tyre-and-wind bed follows seat 0 and nobody else, because a focus that
    // followed the faster rider would chatter every time their speeds crossed
    // (§25.9).
    if (seat.controller.tookOff) {
      // A launch-pad takeoff (M42) plays the same cue at charge 0, where the
      // stale `lastHopCharge` would replay some earlier hop's charge; and it
      // leaves a new player's hop hint alone — the pad threw them, they did
      // not hop. No new sound (q235).
      const padLaunched = seat.controller.padLaunched;
      if (padLaunched) this.launchPadLaunches += 1;
      this.audio.hop(padLaunched ? 0 : seat.controller.lastHopCharge);
      // The *prompt* edge is this seat's too, so a guest learning to hop
      // retires their own hint and nobody else's.
      if (!padLaunched) seat.hoppedSinceHudUpdate = true;
    }
    const collision = seat.controller.obstacleImpact;
    // **A rider on the ground does not report kerb strikes**, and that rule is
    // the director's, per rider, since the Phase 5 QA repair — so this call is
    // unconditional again, exactly as it was before the phase. The order
    // matters and is deliberate: the strike is dispatched *before* the crash
    // edge below, so the wall that put a rider down is still heard on the step
    // it happened, and only their slide afterwards is silent.
    if (collision > 0) this.audio.impact(collision, index);
    if (seat.controller.crashed !== seat.wasCrashed) {
      seat.rig.resetCrashPose();
      // **Both ends, per seat** — one edge detector rather than one per seat
      // plus a spare in the audio layer. The start is a crash in this rider's
      // own voice (q66), which q68's distinct-characters rule is what makes
      // unambiguous: two riders on one screen are never the same character, so
      // a fall you hear is a fall you can place. The end is the recovery
      // chirp, and it is addressed for the same reason.
      //
      // It also moved the chirp from the render clock onto the fixed step,
      // which is strictly better and matches every other one-shot here:
      // `advance(n)` reaches the same sounds every run.
      if (seat.controller.crashed) {
        this.audio.crash(seat.currentPose.speed, crashVoiceFor(seat.character), index);
      } else {
        // **And the end, since the Phase 5 QA repair.** The director used to
        // watch for this itself, from the falling edge of the shared
        // `RideAudioInput.crashed` — which is seat 0's, so a guest who crashed
        // and picked themselves up got no recovery chirp at all. The edge is
        // already detected here, per seat, for the crash's *start*; both ends
        // of it belong at the same detector rather than one here and one in a
        // layer that cannot count riders.
        this.audio.recovered(index);
      }
      seat.wasCrashed = seat.controller.crashed;
    }
    // **The stumble's edge, per seat, at the same detector** — M29 Phase 4
    // (q112). Only a seat riding the Drunken Master ever moves this count, so
    // the cue carries no voice: whoever stumbled is the Drunkard. A rising
    // edge fires; a count that went *down* is a rebuilt or reset controller
    // (`reset`, `setRideStyle` across a re-dress, `installLevel`) and is
    // taken as the new baseline without a sound, so a fresh zero never fires
    // and a stumble counted on the step after one is not missed.
    const stumbles = seat.controller.stumbleCount;
    if (stumbles !== seat.lastStumbles) {
      if (stumbles > seat.lastStumbles) this.audio.stumble(index);
      seat.lastStumbles = stumbles;
    }

    // The swing, stepped here and nowhere else (M14), for the reason the timed
    // run below is: it is fed the pose this step just produced, at the fixed
    // rate, so a hit is reproducible under `advance(n)`.
    this.stepPaddle(seat, index, stepSeconds, swingForPaddle);

  }

  /**
   * Is this the seat the world's singular things are following? — M25
   * Phase 2, narrowed at Phase 3.
   *
   * **Most of its sites did not change meaning — they went away.** The
   * predicate existed so that Phase 3 would have one name to find, and what
   * it found was that a second rider's landing dipping the player's camera,
   * and a second rider's hop retiring the player's prompt, were both symptoms
   * of there being one camera and one prompt. Each seat has both now, so
   * those two sites are addressed rather than guarded.
   *
   * What is left is what is genuinely the world's or the player's:
   *
   *   - the **continuous audio bed** — one `RideAudioInput`, fed from this
   *     seat's speed, load and surface. Phase 5 took the *one-shots* off this
   *     predicate (q66: every rider's events are heard, each crash in its own
   *     character's voice) and deliberately left the bed on it: a focus that
   *     followed the faster rider would chatter every time the two crossed;
   *   - the **saved options record** — `seenPrompts` and the FOV trim answer
   *     for the person whose browser this is, never for a guest;
   *   - the **cop, the particle field and the referees**, which a couch
   *     session does not run at all.
   */
  private ownsTheFrame(seat: RiderSeat): boolean {
    return seat === this.seats[0];
  }

  /**
   * Resolve one rider-to-rider contact — M26 Phase 1 (§26.3).
   *
   * The composition root's whole share of the mechanic: read the live tuning,
   * hand the pure pair the two bodies this step produced, and spend whatever
   * it returns on each side's own controller. `simulation/contact.ts` knows
   * nothing about seats and `EucController.bump` knows nothing about who hit
   * it; this is the only place that knows both, which is what keeps the
   * options firewall and invariant 1 intact by construction.
   *
   * **Velocity is derived from the pose the same way `bump` folds it back**,
   * from signed speed along the clean heading. The clean heading and never
   * `headingY + wobbleYaw`: the wobble lives on the machine child by M13's
   * visual-ownership rule, and a contact resolved on the wobbled heading would
   * shove two riders along an axis their bodies are not travelling on.
   *
   * A crashed rider, or one inside the recovery invulnerability window, is
   * refused by `bump` itself rather than here — a contact is a fact about two
   * positions, and what a rider *does* with one is the controller's answer.
   * The edge is therefore spent even when both sides refuse it, which is the
   * right reading: the pair met, and it is one meeting.
   */
  /**
   * This step's facts about every chair, for the resolver — M37 §37.3.
   *
   * Filled in place into `strikeParticipants` and handed straight on, so the
   * resolver reads one consistent set of eligibility facts for the whole batch
   * rather than asking each controller again per hit.
   *
   * `immune` comes off the controller's snapshot because that is the only
   * public reader of the recovery window (`EucController.invulnerableTimer` is
   * private, and `hardKnock` refuses on exactly `crashing || invulnerable > 0`).
   * The snapshot allocates, which is why this is built only on a step where a
   * paddle actually landed on somebody — rare, unlike the recording above it.
   * Re-deriving the window from `crashTime` and a recovery constant instead
   * would be a second definition of the rule the controller already owns, and
   * the two would drift.
   */
  private strikeFacts(): readonly StrikeParticipant[] {
    for (let seat = 0; seat < this.strikeParticipants.length; seat += 1) {
      const facts = this.strikeParticipants[seat];
      const rider = this.seats[seat];
      // **Present is "in this bout", not "a chair exists"**: the participant
      // list is fixed when the room starts riding (§37.3), and `seatCount` is
      // what says who is in it.
      facts.present = rider !== undefined && seat < this.seatCount;
      if (!facts.present || rider === undefined) {
        facts.down = false;
        facts.immune = false;
        facts.reset = false;
        facts.headingY = 0;
        continue;
      }
      facts.down = rider.controller.crashed;
      facts.immune = rider.controller.snapshot().invulnerable > 0;
      facts.reset = this.strikeResetThisStep[seat];
      // Read only by the resolver's degenerate fallback — two paddles from
      // exactly opposite sides cancel, and the victim is still owed a fall.
      facts.headingY = rider.currentPose.headingY;
    }
    return this.strikeParticipants;
  }

  /**
   * Spend the rider strikes this tick found — M26 Phase 5's QA repair,
   * resolved as one addressed batch since M37 (§37.3, q173).
   *
   * Once, after every seat has stepped, beside `stepContact` and for its
   * reason: a paddle landing on a person is a fact about *two* riders, and
   * `strikes` prices what resolving it inside the seat loop cost.
   *
   * **Teleport hygiene is per participant now** (§37.3). It used to be one
   * line — any seat resetting voided every strike the tick had found — and that
   * was justified by the room being two people wide: every strike was aimed at
   * the other one, and a seat that resets has its own swing cancelled by
   * `resetRiderTo`, so the two sets were the same set. At three and four they
   * are not, and voiding the lot would let one rider's respawn cancel a fight
   * happening thirty metres away. The batch refuses the hits either of whose
   * ends moved and keeps the rest, which is the same rule at its real N.
   *
   * **Which end is refused *here* is the victim's.** `stepSeat` returns on
   * `didReset` above the line that steps the paddle, so a seat that respawns
   * records nothing on that step and its swing is already cancelled — the
   * resolver's `attacker-reset` refusal is a defensive guard for a caller that
   * does record one, not a path this composition root can reach. The victim
   * side is the one that fires, because the attacker swept a pose the victim
   * had already left.
   *
   * **Nothing here decides anything.** Who is credited, who is merely shoved,
   * which way the victim falls and whether the fall happens at all are
   * `StrikeBatch.resolve`'s answers, taken from the facts above; this method
   * applies them in the order §37.3 fixes — one hard knock per victim, then the
   * credits it earned, then the shoves. That split is what keeps the seat-order
   * bias out: `hardKnock` refuses a rider who is already crashing, so two
   * committed paddles arriving on one victim used to pay whoever this loop
   * visited first and nothing at all to the other (q173's worked case).
   *
   * **Seat order used to decide the scoreboard in one case, and no longer
   * decides anything** — §26.10 q86, answered 2026-08-28. Every knockdown
   * handed over here reaches the referee before `stepKnockabout` steps it, and
   * the referee records here and decides there, so a lead nobody holds alone is
   * a draw at two riders and at four.
   *
   * **The one residual, and it is bounded by the controller rather than by a
   * guard here.** The sweep asked `aimAt` whether the victim was standing, and
   * a seat-step passes before the answer is spent — so a rider who crashes on a
   * hazard inside that window was struck after going down. The batch refuses
   * that hit outright (`victim-down`), which is the same outcome the controller
   * already produced — `softKnock` returns on `crashed`, `hardKnock` on
   * `crashing` — minus the hit cue that used to play for a strike nothing came
   * of.
   */
  private spendRiderStrikes(): void {
    // Resolve before draining, and drain whatever happens, above every early
    // return: a hit left in the batch is one that lands on the next tick's
    // world, which is the bug this method exists to stop rather than a smaller
    // version of it. The reset latch is this step's too and goes with it.
    const resolution = this.strikes.recorded === 0 && this.strikes.overflowed === 0
      ? null
      : this.strikes.resolve(this.strikeFacts());
    this.strikes.clear();
    this.strikeResetThisStep.fill(false);
    if (resolution === null) return;

    // **Twelve directed pairs is the whole of a four-seat step**, so this
    // cannot happen — and §37.3 asks for it not to happen *silently* if it
    // ever does. Once per session: a room dropping strikes every tick would
    // bury the evidence of what caused it.
    if (resolution.overflowed > 0 && !this.strikeOverflowReported) {
      this.strikeOverflowReported = true;
      console.error(
        `EUC: ${resolution.overflowed} rider strike(s) did not fit the batch `
        + `(capacity ${this.strikes.capacity}) — see Game.strikes (M37 §37.3).`,
      );
    }

    for (const outcome of resolution.victims) {
      const victim = this.seats[outcome.victim];
      if (victim === undefined) continue;
      // **One physical crash per victim, however many paddles arrived** (q173),
      // in a direction the resolver derived from the attackers' own head travel
      // — the normalised sum, which is the one answer no seat order can bias.
      // `hardKnock` reads the sign of the lateral projection, so a unit vector
      // is the honest length: a fall that leaned harder because three people
      // swung would be a physical quantity nobody chose.
      const direction = outcome.crashDirection;
      const down = direction !== null && victim.controller.hardKnock(direction.x, direction.z);
      if (down) this.publishPaddleCrashEntry(victim);
      // **The referee is handed the fact and detects nothing** (§26.5). Only a
      // strike that actually put somebody down is a knockdown, and when one
      // did, *every* attacker whose committed paddle was in that batch earns it
      // (q173). A shove is not a knockdown and never was.
      if (down) for (const attacker of outcome.credited) this.match.knockdown(attacker);
      // **The human cop's landed swing, handed to the chase's referee** — M39
      // Part P (§39.6b.3b, R-11). He is the one paddle in a couch chase and
      // the room's pursuer 0, so a strike that reached an outlaw — a hard
      // knock or a shove alike — is recorded before the room's step, as the
      // CPU pack's are (`stepPursuers`), and the crash that follows inside
      // the credit window is his bust (A-7). Nothing here decides it.
      if (this.chaseIsCouch && (outcome.credited.length > 0 || outcome.shoves.length > 0)) {
        const outlaw = this.chaseSeatOutlaw[outcome.victim] ?? -1;
        if (outlaw >= 0) this.chaseRoom.recordStrike(0, outlaw);
      }
      for (let i = 0; i < outcome.shoves.length; i += 1) {
        // The same cost the cop's strike has spent since M18, and misfiled in
        // the same way `riderHitRadius` is: it is what a paddle takes off a
        // rider, and the chase was simply the first mode to need the number.
        // A no-op on somebody who is already crashing, which is the right
        // reading of a shove that arrives beside a fall.
        victim.controller.softKnock(this.tuning.get('CHASE.strikeSpeedCost'));
      }
      // **One cue per strike that landed**, as before: a hit is heard whoever
      // threw it (q66), and the count here is the count of paddles that reached
      // this rider. Hits the batch refused — a victim already down, either end
      // teleporting — are the cases where nothing physical happens, and they
      // now make no sound either.
      for (let i = 0; i < outcome.credited.length + outcome.shoves.length; i += 1) {
        this.audio.hit();
      }
    }
  }

  /** Paddle strikes happen after the seats wrote their poses for this tick. */
  private publishPaddleCrashEntry(seat: RiderSeat): void {
    seat.rig.resetCrashPose();
    seat.controller.writePose(seat.currentPose);
    seat.natural.knockedDown(seat.currentPose);
    // Keep the previous upright scalar pose for the short handover, but seed
    // its inactive block now: it must never contain zeros or another crash.
    seat.previousPose.ragdoll.set(seat.currentPose.ragdoll);
    seat.previousPose.ragdollJointPoles.set(seat.currentPose.ragdollJointPoles);
  }

  private stepContact(stepSeconds: number, seatReset: boolean): void {
    // **A pair that is not being resolved has no history** — the QA repair's
    // one rule, in the one place that knows when that is true.
    //
    // `ContactPair` runs its own cooldown down on every step it is handed,
    // merged or apart, so a pair that is finished with each other goes clear on
    // its own — but it cannot do that on a step nobody hands it. So every
    // reason to skip the test is also a reason to forget: contact switched off,
    // the guest sent home, or a rider teleported this tick. Each of those
    // leaves a cooldown armed across a discontinuity, and the symptom is always
    // the *next* session's first bump going missing rather than anything
    // visible in the session that caused it.
    //
    // **`clear` matters more since 2026-08-27, not less.** The separation used
    // to erase the timer, so a stale cooldown needed a gap in the calls to
    // survive at all; now an ordinary parting keeps it, and this line is the
    // only thing between one session's collision and the next one's first
    // bump.
    // **And a bout that has not been released** — M37 §37.4. Nobody has moved,
    // so there is nothing to resolve; and a count is exactly the discontinuity
    // this early return exists for, because the pack was teleported into place
    // on the step the bout was armed. Clearing on every frozen step is also
    // what makes the contact half of GO's clear a statement rather than a
    // hope: by the time the room is released the map is already empty.
    // **And the chase's count**, on the bout's own argument (M39 Part P, q223).
    if (!this.contactLive || this.matchFrozen || this.chaseFrozen) {
      this.clearContactHistory();
      return;
    }
    // **A teleport forgets the teleported seats, not the room** (1.4.0, QA
    // R2-COUCH1-CLEAR). The pairs a respawn is in are a discontinuity; two
    // riders who stayed put and are still leaning on each other are not, and
    // clearing them too re-charged them on every `R` a third seat pressed.
    if (seatReset) {
      this.contactRoom.forgetResets(this.contactResetThisStep);
      return;
    }

    // **Read through `LiveTuning`, never `CONTACT` directly** — see
    // `contactTuning`. The four F4 sliders exist for the Phase 2 ride gate and
    // reach the ride through exactly these four lines.
    const tuning = this.contactTuning;
    tuning.radiusMetres = this.tuning.get('CONTACT.radiusMetres');
    tuning.cooldownSeconds = this.tuning.get('CONTACT.cooldownSeconds');
    tuning.separationSpeed = this.tuning.get('CONTACT.separationSpeed');
    tuning.speedCost = this.tuning.get('CONTACT.speedCost');

    // Every seat's body written once, before any pair is resolved — the
    // `aimPoses` rule, for the same reason. A body filled inside the pair loop
    // would be written from a pose a previous pair's separation had already
    // moved, so the third pair would be judged against a world the first two
    // had edited and the exchange would depend on pair order.
    const seats = this.seats.length;
    for (let index = 0; index < seats; index += 1) {
      writeContactBody(this.seats[index].currentPose, this.contactBodies[index]);
    }

    // **Every unordered pair, and the pushes accumulate** — M27 Phase 1. Three
    // riders meeting at a corner are three pairs, and each one is entitled to
    // its own separation. The cop seat and a watching outlaw are outside
    // contact in a couch chase (M39 Part P, q73), and a pair that is not
    // resolved has no history. `ContactRoom` owns the loop since 1.4.0, with
    // the per-seat charge clock (q72 at three and four seats) and the
    // skatepark's come-back and placement rules.
    const riders = this.contactRiders;
    riders.length = seats;
    for (let index = 0; index < seats; index += 1) riders[index] = this.seats[index].controller;
    // The room walks the first `riders.length` bodies: the pool is sized
    // from `COUCH_SEATS`, the riders from the seats present.
    this.contactRoom.step(stepSeconds, this.contactBodies, riders, tuning, this.contactExcluded,
      this.terrain.restartsAtRest());
  }

  /**
   * Forget every pair's cooldown and merged state — the discontinuity door.
   *
   * **Every pair, not merely the ones that met this step**: the whole point is
   * that a cooldown must not survive a discontinuity, and a pair the loop
   * never reached is a pair whose timer nothing ran down.
   *
   * Two callers, both saying the same thing in different words: `stepContact`
   * whenever it is about to skip the test, and `handleMatchEvent`'s GO, where
   * §37.4 asks for the history to be cleared beside the queued one-shots and
   * the paddles so that nothing a held count arranged survives the release.
   */
  private clearContactHistory(): void {
    this.contactRoom.clear();
  }

  /**
   * Fill this seat's camera input from a pose. Allocation-free.
   *
   * **The struct is the seat's own since M25 Phase 3.** One shared scratch was
   * correct while every caller filled it and consumed it inside a single
   * statement; the split frame has two callers per frame that want the value
   * to survive a `resolveChaseView`, and an invariant that has to hold for
   * every future caller is worth two objects a session to delete.
   */
  private readChaseInput(seat: RiderSeat, pose: EucPose): ChaseCameraInput {
    const input = seat.chaseInput;
    input.x = pose.x;
    input.y = pose.y;
    input.z = pose.z;
    // Without the turn a 360 has made: the rider spins in front of a calm
    // camera. A 180 is not in `calmTurn`, so there it swings round as ever.
    input.headingY = pose.headingY - pose.calmTurn + pose.eyeTurn;
    input.rollAngle = pose.rollAngle;
    input.speed = pose.speed;
    input.groundY = pose.groundY;
    // A pose whose contact patch is above the ground beneath it is a pose in
    // flight. Derived rather than carried as a boolean because a boolean does
    // not interpolate, and this is read from the interpolated pose too.
    input.airborne = pose.y - pose.groundY > 1e-6;
    // Derived from the crash blend for the same reason `airborne` is derived
    // from the height: a boolean does not interpolate, and this is read from
    // the interpolated pose on the render frame as well as from the stepped one.
    input.crashed = pose.crashBlend > 1e-6;
    // The thrown body, for the crash focus (1.3.1): the ragdoll's pelvis while
    // the rig is handed to it, the wheel otherwise (the pose contract says a
    // zero blend must not read the ragdoll block).
    if (pose.ragdollBlend > 0) {
      const ragdoll = pose.ragdoll;
      input.bodyX = ragdoll[RD_PELVIS * 3];
      input.bodyY = ragdoll[RD_PELVIS * 3 + 1];
      input.bodyZ = ragdoll[RD_PELVIS * 3 + 2];
    } else {
      input.bodyX = pose.x;
      input.bodyY = pose.y;
      input.bodyZ = pose.z;
    }
    return input;
  }

  private observeWildlifeRider(previous:EucPose,current:EucPose,presented:EucPose):void {
    const index=this.wildlifeRiders.length;
    const observation=this.wildlifeRiderPool[index]??(this.wildlifeRiderPool[index]={x:0,y:0,z:0,velocityX:0,velocityZ:0});
    observation.x=presented.x;observation.y=presented.y;observation.z=presented.z;
    // Endpoint travel includes actual wobble, aerial direction and contact;
    // a reset/placement never invents a very fast approach. No frame history.
    const dt=this.loop.stepSeconds,continuous=!movedByReset(previous,current,dt);
    observation.velocityX=continuous?(current.x-previous.x)/dt:0;
    observation.velocityZ=continuous?(current.z-previous.z)/dt:0;
    this.wildlifeRiders.push(observation);
  }

  private readonly render = (alpha: number, synthetic = false): void => {
    // The cover hides the canvas while a new view's programs link.
    if (this.coverWarm === 'running') return;
    // **Every seat: interpolate it and draw it** — M25 Phase 2. `renderSeat`
    // was already seat-pure at Phase 1 (its only two reaches outside the seat
    // are the mode's paddle flag and the simulation clock, both read-only and
    // both the same for everyone), so drawing a second rider is this loop and
    // nothing else. Posing the rigs is done for every seat *before* the
    // passes below, because both rigs are in the one scene and both are drawn
    // by both passes — a rig posed inside the pass loop would be posed twice
    // per frame for no gain.
    for (let index = 0; index < this.seats.length; index += 1) this.renderSeat(this.seats[index], index, alpha);
    const seat = this.seats[0];

    // Seat 0's interpolated pose, for the things that are still genuinely
    // singular below: the cop, the audio mix and the ghost. Everything that
    // split at Phase 3 reads its own seat's pose inside the pass loop.
    const pose = seat.renderPose;

    // **The pack, at the same interpolated moment as the player** — M18's cop,
    // every pursuer since M39 Part P. Each is a live rider stepped at the fixed
    // rate, so drawing him at his stepped pose would leave him juddering beside
    // a player who is smooth, and at 65 mph one step is a quarter of a metre.
    // `setCopVisible` is the single writer of the second-rider slot, so showing
    // the pack hides the ghost by construction; it shows exactly the trims this
    // world's pack holds (the tail's is `cop-rider`, the patrols' `cop2-`,
    // `cop3-`), so the frame draws what exists and nothing else.
    if (this.copRiding) {
      this.renderer.setCopVisible(true, this.pursuers.length);
      for (const pursuer of this.pursuers) {
        this.renderer.setPackmateVisible(pursuer.index, pursuer.worldPlaced);
        if (!pursuer.worldPlaced) continue;
        lerpPose(pursuer.previous, pursuer.current, alpha, pursuer.render);
        pursuer.paddle.writeHeadFor(pursuer.render, pursuer.head);
        this.renderer.applyPackmate(
          pursuer.index,
          pursuer.render,
          pursuer.head,
          pursuer.paddle.angle,
          pursuer.paddle.armCommitment,
        );
      }
    } else if (this.renderer.secondRiderShown === 'cop') {
      this.renderer.setCopVisible(false);
    }

    // **One mix, still seat 0's.** q66's answer — every one-shot and warning
    // for both riders — is Phase 5's plumbing, and it is plumbing rather than
    // a gate: the engine has one `RideAudioInput` and one selected crash
    // voice. Phase 3 splits the picture, not the sound.
    this.updateAudio(pose);
    this.updateGhost();

    // Both HUDs, before the passes, because the DOM is drawn by the browser
    // over the whole canvas rather than inside either half's scissor box.
    // The step clock is read once and cleared once (see `updateHud`).
    // The couch room, read once for every pane's lane and the room card —
    // M39 Part P. Its `state` allocates, which a drawn frame may do once.
    this.chaseFrameState = this.chaseIsCouch && this.chaseRoom.phase !== 'idle'
      ? this.chaseRoom.state
      : null;
    const hudSeconds = this.hudStepSeconds;
    this.hudStepSeconds = 0;
    for (let view = 0; view < this.seats.length; view += 1) {
      this.updateHud(this.seats[view], view, hudSeconds);
    }
    // **The room's card is a HUD lane too, and it changes while nobody sits
    // down** — M27 Phase 4. It was written only on a layout change and a state
    // transition, which is right for "who is on the couch" and wrong for a
    // standings board: the positions move every lap and nothing about the
    // seats moves with them. `IdlePane.setCard` diffs the composed text, so a
    // frame that changes nothing writes no DOM. The couch chase's card reads
    // the room this frame already read (`chaseFrameState`), not a second one.
    this.updateIdlePane(this.chaseFrameState);

    // **The frame, one pass per seat** — M25 Phase 3 (docs/PLANS.md §25.5).
    //
    // Clear once, then draw each half. The three things moved between the
    // passes are the three singular objects each half needs pointed at its own
    // rider: the shadow cascade (one directional light, one depth target), the
    // surround plane (one mesh, which is what stops the world running out
    // under a rider who has ridden far from the origin), and the camera. None
    // of them is duplicated — there is one world, and each pass is a different
    // window onto it.
    //
    // The order inside is load-bearing: the shadow map is re-rendered inside
    // `renderView`, so the focus has to move *before* the pass rather than
    // after it, or each half would be lit for the rider drawn before it.
    this.wildlifeRiders.length = 0;
    for (const rider of this.seats) this.observeWildlifeRider(rider.previousPose,rider.currentPose,rider.renderPose);
    if (this.copRiding) for (const pursuer of this.pursuers) {
      if (pursuer.worldPlaced) this.observeWildlifeRider(pursuer.previous,pursuer.current,pursuer.render);
    }
    this.renderer.updateStreetLife(this.simTimeSeconds, this.reducedMotion?.matches ?? false, this.wildlifeRiders);
    const populationPrevious = this.populationPresentationPrevious, populationCurrent = this.populationPresentationCurrent;
    this.population.writePresentationEndpoints(populationPrevious, populationCurrent);
    this.renderer.updatePopulation(populationPrevious, populationCurrent, alpha);
    // The plan whose `populationAudioEmitters` `installLevel` handed the ambience (PERF-WHARF, 2026-10-23).
    updatePopulationAudio(this.audio, populationPrevious, populationCurrent, alpha, this.populationPlan);
    // Traffic horns (2026-10-21): read-only presented rows and the presented
    // riders above (seats first, then placed cops). The seat count is load-
    // bearing: seats are the ears and the only riders honked at; a placed CPU
    // cop is waited for in silence (2026-10-22).
    this.audio.updateTrafficHorns(populationCurrent.clockSeconds, populationCurrent.actors,
      this.wildlifeRiders, this.seats.length, this.seats[0].renderPose.headingY);
    // M42 (Builder D): the question barks, on this frame's own `hudSeconds`.
    this.updateBarks(hudSeconds, populationPrevious.actors, populationCurrent.actors, alpha);
    // **The held paused view** (performance pass 2026-10-17, `pausedView.ts`).
    // A settled player pause: the canvas keeps the picture it last presented
    // (WebGL presents only after a clear/draw or a resize). Everything above
    // ran; only GPU submission is skipped. Barks are DOM: re-project them as
    // the pane loop below would, against the cameras the last drawn frame
    // placed. Anything new that animates the paused canvas must invalidate
    // the gate or make the frame non-holdable (`admitPausedView`).
    if (!this.admitPausedView(synthetic)) {
      const views = this.renderer.viewCount;
      for (let view = 0; view < views && view < this.seats.length; view += 1) this.presentBarks(view);
      return;
    }
    this.renderer.beginFrame();
    // **One pass per *view*, not per seat.** The two are the same number from
    // the first frame anybody is riding; on the join panel the split follows
    // the claims (`viewSeats`), so a chair nobody has taken has a rider posed
    // in the world and no window of its own — and asking the renderer for a
    // view it does not have is an exception, not a blank pane.
    const views = this.renderer.viewCount;
    // OD-3 (perf item "riders", 2026-10-17): the renderer trims every other
    // seat rider's limb shadows per pane, so it reads who is seated each
    // frame — allocation-free while nobody sits down or swaps.
    this.renderer.syncSeatRigs(this.seats);
    for (let view = 0; view < views && view < this.seats.length; view += 1) {
      const drawn = this.seats[view];
      // The pose this pane is looking at: the seat's own rider, or the body a
      // watching outlaw follows (M39 Part P, q226) — his view slot draws that
      // seat's drawn pose, so the shadow and the ground follow it too.
      const at = this.followedPose(drawn, true);
      this.renderer.setShadowFocus(at.x, at.y, at.z);
      this.terrainView.setSurroundCentre(at.x, at.z);
      this.placeCamera(drawn, view, alpha);
      // First-Person draws from inside the followed rider's helmet: that
      // pane, and only that pane, leaves his head out (§50). Not while a blend
      // runs — none does into or out of First-Person, which cuts.
      this.renderer.setPaneEyeRig(view, drawn.shownMode === 'firstPerson' ? this.followedRig(drawn) : null);
      // The rider this pane is about keeps its whole shadow (OD-3): its own,
      // or the body a watching outlaw follows — the one `at` just framed.
      this.renderer.setPaneSubject(view, this.followedRig(drawn));
      this.renderer.renderView(view);
      // M42 (Builder D): project this pane's bubble and candidate now that its
      // camera matrices are fresh.
      this.presentBarks(view);
    }
  };

  /**
   * Describe this frame to the held paused view and ask whether to submit it.
   *
   * **Holdable** only in the player's `paused` state (the one ride-reachable
   * state with `simulates: false`), with the loop not running, on a real
   * frame, with nothing in flight: no lost context or hidden page, no loading
   * cover, no quality, session or world swap or route pending or settling,
   * not under Ultra (a shader failure demotes at the next `beginFrame` and
   * must not wait behind a hold), no armed perf-quad probe, and no rig still
   * settling (`anyRigSettling`). A QA-frozen ride (`loop.setRunning(false)`
   * in a riding state) is never holdable: specs depend on it drawing. The
   * surface fields are attributes, never a layout read.
   */
  private admitPausedView(synthetic: boolean): boolean {
    if (this.levelPlan !== this.pausedViewPlan) {
      this.pausedViewPlan = this.levelPlan;
      this.pausedView.invalidate('world');
    }
    if (this.population !== this.pausedViewPopulation) {
      this.pausedViewPopulation = this.population;
      this.pausedView.invalidate('population');
    }
    if (this.options.current !== this.pausedViewOptions) {
      this.pausedViewOptions = this.options.current;
      this.pausedView.invalidate('options');
    }
    const frame = this.pausedViewFrame;
    const three = this.renderer.renderer;
    frame.holdable = !synthetic && this.appState.current === 'paused' && !this.loop.isRunning()
      && !this.contextLost && !this.pageHidden && this.loadingScreen?.busy !== true
      && !this.finishLoadingAfterPoll
      && this.pendingQuality === null && this.qualitySettleFrames === 0
      && this.pendingSessionState === null && this.sessionSettleFrames === 0
      && this.pendingWorldSwap === null && this.worldSettleFrames === 0 && this.pendingRoute === null
      && this.renderer.effectiveTier() !== 'ultra' && !this.renderer.perfQuadArmed
      && !this.anyRigSettling();
    frame.bufferWidth = three.domElement.width;
    frame.bufferHeight = three.domElement.height;
    frame.pixelRatio = three.getPixelRatio();
    frame.views = this.renderer.viewCount;
    frame.seats = this.seats.length;
    return this.pausedView.admit(frame);
  }

  /**
   * Is any rig this frame posed still settling (`RidingRig.settling`)? The
   * held paused view's one exception to "a paused frame's inputs are frozen"
   * (performance pass 2026-10-17, review repair): the paddle carry is put
   * down by 1/12 per `apply` call, not on the simulation clock, and a
   * Knockabout pause or a couch-chase pause of the cop seat takes the paddle
   * out of the hand. Holding after the settle frames alone froze the right
   * arm part-way down (48 mm at the grip when stopped) while every baseline
   * frame went on to put it down. Every seat's rig — posed in `renderSeat`
   * before this runs — and every shown trim of the pack, whose head is never
   * null, so only the falling flag can set theirs. Asked only of a frame that
   * is otherwise holdable (the `&&` above), and allocation-free.
   */
  private anyRigSettling(): boolean {
    for (let index = 0; index < this.seats.length; index += 1) {
      if (this.seats[index].rig.settling) return true;
    }
    return this.renderer.packSettling;
  }

  /**
   * One drawn frame of one seat — M25 Phase 1 (docs/PLANS.md §25.5).
   *
   * Interpolate this seat's two most recent poses into its render pose, put
   * its paddle where that interpolated pose says, and draw its rig there.
   * Moved from `render` at M25 Phase 1.
   *
   * Returns nothing and leaves `seat.renderPose` filled, because the frame's
   * own work downstream reads it: since Phase 3 the shadow cascade, the
   * surround plane and the camera are re-pointed at **this seat's** pose
   * before this seat's pass, and the audio mix still reads seat 0's.
   *
   * **The interpolation is `lerpPose`'s, and must not be written out by hand
   * again.** That helper (`simulation/EucController.ts`, and the cop's path
   * since M18) walks `POSE_SCALARS`, which is *derived* from every numeric key
   * of a fresh pose. Until 2026-08-23 this method interpolated the player with
   * a hand-written block that named 43 of the type's 45 scalars, and the two
   * it did not name were `attack` and `carveStance` — added at M23, both
   * consumed by `RidingRig.apply`, and therefore frozen at their spawn value
   * of zero for every frame the player has ever been drawn in. The cop wore
   * both stances from the day he shipped; the player wore neither, and nothing
   * failed, because an enumeration that stops covering a struct is silent by
   * construction. One derived writer for both riders is the fix, and keeping
   * it derived is the part that matters.
   *
   * Order inside is load-bearing three times over and each note says why:
   * interpolate before the head is written, write the head before the stance
   * is solved, solve the stance before the status light is stated.
   */
  private renderSeat(seat: RiderSeat, index: number, alpha: number): void {
    // Interpolating between the two most recent states is the other half of a
    // fixed-step loop; without it the view stutters whenever the display
    // cadence and the step rate disagree, which is almost always.
    //
    // One helper, shared with the cop, and derived from the type rather than
    // enumerated: see the note above this method for what the hand-written
    // block it replaced had been quietly leaving out since M23.
    const pose = seat.renderPose;
    lerpPose(seat.previousPose, seat.currentPose, alpha, pose);

    // The swing, recorded before the stance is solved so the arm is posed on
    // this frame's angle rather than the last one's. The head is recomputed at
    // the *interpolated* pose: the hit test swept through a fixed-step head, and
    // drawing that one would leave the paddle up to a quarter of a metre behind
    // its own rider at 65 mph.
    // Per seat since M39 Part P (R-11): in a couch chase only the cop's rig
    // carries one.
    if (this.paddleEquippedFor(index)) {
      seat.paddle.writeHeadFor(pose, seat.paddleHead);
      seat.rig.applySwing(seat.paddleHead, seat.paddle.angle, seat.paddle.armCommitment);
    } else {
      seat.rig.applySwing(null, 0, 0);
    }
    // The one-foot air pose (M36 §36.5), recorded on the rig **before** the
    // stance is solved and for the swing's reason: `apply` is what folds it
    // into the leg, and a call after it would pose the foot a frame late.
    // Interpolated like every other render-only channel, from the pair the
    // fixed step keeps, so the gesture moves at the display's cadence rather
    // than stepping at the simulation's.
    seat.rig.setTrickPose(
      lerp(seat.previousOneFoot, seat.currentOneFoot, alpha),
      seat.oneFoot.side,
    );
    seat.rig.setAirPoses(
      mixPoseShares(seat.previousShares, seat.currentShares, alpha, seat.renderShares),
      this.simTimeSeconds + alpha * this.loop.stepSeconds,
    );
    // The tyre over a step's nose and the parked body out of a face (1.4.0
    // ride fixes): asked of the *interpolated* pose, recorded on the rig
    // before the stance is solved, for the trick pose's reason. Presentation
    // only — nothing it answers reaches a controller.
    this.applyNearSolids(seat, pose, this.simTimeSeconds + alpha * this.loop.stepSeconds);
    seat.rig.apply(pose);

    // The machine's own status light (M6). Driven from the simulation clock
    // rather than wall time, so `advance(n)` reaches the same pulse every run.
    // The third argument is the power-on flare after a crash recovery: full
    // at the instant the rider is restored, gone as the recovery blend
    // finishes. It replaced the recovery chirp the owner silenced.
    seat.rig.applyStatus(pose.alert, this.simTimeSeconds, 1 - pose.recoverBlend);
  }

  /**
   * The HUD and the first-ride prompt, once per drawn frame.
   *
   * Driven from the **simulation** clock rather than wall time, like almost
   * everything else in this file: it makes `advance(n)` reach the same warning
   * dwell and the same prompt every run, which is what lets a browser spec
   * assert anything about either. It also means the HUD holds its state behind
   * a pause instead of ageing while nobody is riding.
   *
   * Reading the *interpolated* pose rather than the controller's snapshot is
   * deliberate: `snapshot()` allocates a large object and this runs sixty
   * times a second, while the pose is already here and already interpolated —
   * so the speed the player reads matches the speed they are watching rather
   * than the last fixed step's.
   */
  private updateHud(seat: RiderSeat, index: number, hudSeconds: number): void {
    // **One HUD per seat since M25 Phase 3.** Everything below that was
    // `this.seats[0]` is now the seat that was asked for; everything that
    // reaches a *referee* is unchanged and shared, because a run, a lap, a
    // score and a chase are the world's rather than a rider's.
    //
    // `hudSeconds` is passed in rather than read off the field, and that is
    // the one thing about this method a second seat could have broken
    // silently: `hudStepSeconds` is an accumulator advanced once per fixed
    // step and zeroed by its consumer. Left as a field read, the first seat
    // would have consumed the whole interval and every later seat would have
    // been handed a dt of zero — the prompt timeout would never fire for the
    // guest, and nothing would have failed.
    const pose = seat.renderPose;
    const riding = this.appState.acceptsRideInput;

    const run = this.challenge.state;
    const lap = this.trackDay.state;
    // **Once into a local** — Phase 1's carried performance note (M37). The
    // card was built three times per pane per frame to read three fields off
    // it, and `places` is O(N²) in the room; `MatchState` is a fresh frozen
    // object on every getter read, so the three reads were three of them.
    const matchState = this.match.state;
    const view = this.viewHeading(seat, pose);
    seat.hudView = seat.hudModel.update(this.simTimeSeconds, {
      speed: pose.speed,
      powerStage: seat.controller.powerWarning,
      tiltBack: pose.tiltBack,
      offCourse: seat.controller.offRoute,
      crashed: pose.crashBlend > 1e-6,
      // The lane draws itself only while a run is live. `idle` is free ride,
      // where the reserved lane stays empty exactly as it has since M9.
      challenge: run.phase === 'idle' ? undefined : {
        phase: run.phase,
        elapsed: run.elapsed,
        nextLabel: run.nextLabel,
        passed: run.passed,
        total: run.total,
        directionRadians: this.directionToCheckpoint(run.nextIndex, pose, view),
        // Handed over raw. `hudModel.ts` owns the quantisation, so the armed
        // phase gets the distance too — it was composed here first and only
        // used while running, which lost it in the one phase it was written
        // for. See `ChallengeState.distanceToNext`.
        distanceMetres: run.distanceToNext,
        // Consumed here rather than read: a crossing is one step's edge, and
        // leaving it set would re-arm the model's dwell on every frame.
        split: this.takePendingSplit(),
      },
      // The score lane, on the same terms — M14. Absent outside the mode, so
      // "not in Knockabout" and "in Knockabout having hit nothing yet" are
      // different things: the first draws no lane and the second draws `0 / 17`,
      // which is what a player starting a run wants to see.
      knockabout: this.appState.current === 'knockabout'
        ? { struck: this.targets.struckCount, total: this.targets.count }
        : undefined,
      // **The race grid's count, gated on the referee's own phase** — M27
      // Phase 3, and on the match lane's argument one line down: a countdown
      // only exists inside a race, and asking the app state instead would put
      // it on screen through a pause (M23's lap-lane lesson) or leave it there
      // after the mode switch walked out.
      //
      // Absent, not zeroed: a race that has already started draws nothing, and
      // zero is the moment the room is released.
      //
      // **And the bout's count, through the same field** — M37 §37.4. One
      // announcing HUD for the room is already how this works
      // (`announcesCountdown: index === 0`, and `ui/hud.ts` strips the live
      // region from every other pane), so a second countdown element would be
      // a second voice for a room that already has one. The two counts cannot
      // overlap: a race and a match are different app states.
      //
      // **And the couch chase's count, through the same field** — M39 Part P
      // (q223): one count element, one announcing pane, for the third room
      // that counts. Never present solo.
      countdown: this.race.state.phase === 'countdown'
        ? this.race.state.countdown
        : (matchState.phase === 'countdown'
          ? matchState.countdown
          : (this.chaseFrozen ? this.chaseFrameState?.countdown : undefined)),
      // **The standings, in this seat's own pane** — M27 Phase 4 (§27.4), and
      // gated on the referee's own phase for M23's lap-lane reason: a player
      // pauses *to read a number*, and a lane keyed on the app state would
      // blank the moment they did.
      //
      // An idle referee draws nothing, which is every ride but a race.
      race: this.race.state.phase === 'idle'
        ? undefined
        : (() => {
          const rider = this.race.state.riders[index];
          if (rider === undefined) return undefined;
          return {
            position: rider.position,
            seats: this.race.state.riders.length,
            lap: Math.max(1, rider.lap),
            laps: this.race.state.laps,
            gapSeconds: rider.gapSeconds,
            finished: rider.finished,
          };
        })(),
      // **The match, in both halves, this seat's first** — M26 Phase 5, q80.
      // Gated on the referee's own phase rather than on the app state, which
      // is `AGENTS.md`'s rule and here it is also the shorter expression: a
      // running match only exists inside the mode, and an idle one is the
      // single-player run the lane above is already drawing.
      //
      // **And the rows a wide room reads instead** — M37 §37.5. The names are
      // handed over only at three and four, and their *presence* is what turns
      // the lane from M26's `You – them` fold into a list: a room of two is
      // handed no names and draws exactly what it drew before this milestone.
      // The roster name is resolved here because `Game` is the only thing that
      // knows who is in a chair; the words around it belong to `ui/hudModel.ts`
      // (M12 Phase 4's rule).
      match: matchState.phase === 'idle'
        ? undefined
        : {
          seat: index,
          target: matchState.target,
          scores: matchState.scores,
          riders: matchState.seats >= 3 ? this.matchRosterNames(matchState.seats) : undefined,
          phase: matchState.phase,
          winner: matchState.winner,
        },
      // The chase lane, sharing that corner — M18. Absent outside the mode on
      // the same terms, and it carries the two cues the player cannot see for
      // themselves: whether the boundary's clock is running, and whether the
      // cop is inside the radius where a crash would end the run.
      // Read through the referee's allocation-free accessors (`state` would
      // build the whole room once per seat per frame). `copClose` is *any*
      // standing cop inside the bust radius (§39.6b.3 "Sound, HUD, card").
      chase: this.appState.current === 'chase'
        ? (this.chaseIsCouch
          ? this.couchChaseLane(index, pose, view)
          : {
            remaining: this.chaseRoom.phase === 'idle'
              ? this.tuning.get('CHASE.escapeSeconds')
              : this.chaseRoom.remaining,
            straying: this.chaseRoom.phase !== 'idle' && this.chaseRoom.strayClockOf(0) > 0,
            copClose: this.copGap <= this.chaseRoom.bustRadiusMetres,
            // The two facts §4.4 asked for. The grace comes off the referee, so
            // the number on screen is the clock the rule is actually keeping
            // rather than a copy of it maintained here.
            strayGrace: Math.max(
              0,
              this.chaseRoom.strayGraceSeconds
                - (this.chaseRoom.phase === 'idle' ? 0 : this.chaseRoom.strayClockOf(0)),
            ),
            homeRadians: this.directionToRoute(pose, view),
          })
        : undefined,
      // **The cop seat's lane** — M39 Part P (§39.6b.3b "The human cop",
      // q220): the clock, his busts, and one arrow and one number to the
      // nearest standing outlaw. Mutually exclusive with `chase` by seat role.
      chaseCop: this.appState.current === 'chase' && this.chaseIsCouch && index === this.chaseCopSeat
        ? this.copLane(pose, view)
        : undefined,
      // The lap lane — M23. It shares the run lane with the timed run and the
      // two can never both be present: they are different app states, and
      // `hudModel.ts` prefers this one when it is.
      // **Gated on the referee's phase, not on the app state**, which is what
      // the timed run's lane does one field up and for the reason a pause
      // exists: a player who paused to read their lap time must not have the
      // number they paused to read disappear. The gates stay lit through the
      // same pause (`enterState`), so a lane that vanished would leave the
      // lines on screen with no clock beside them.
      trackDay: lap.phase !== 'idle'
        ? {
          phase: lap.phase,
          lap: lap.lap,
          elapsed: lap.elapsed,
          valid: lap.valid,
          // **The time to beat, decided here rather than on screen.** It is
          // whichever of the stored record and this afternoon's best is
          // quicker, which is normally the same number — a lap that beats the
          // record replaces it immediately — and is not on the first lap of a
          // session on a world whose record was set by somebody else's browser
          // and then cleared. A lane that reasoned about which of two to show
          // would be a second opinion about what the player is racing.
          bestLapSeconds: lap.bestLapSeconds === null
            ? lap.recordSeconds
            : lap.recordSeconds === null
              ? lap.bestLapSeconds
              : Math.min(lap.bestLapSeconds, lap.recordSeconds),
          lastLapSeconds: lap.lastLapSeconds,
          nextLabel: lap.nextLabel,
          directionRadians: this.directionToCheckpoint(lap.nextIndex, pose, view),
          distanceMetres: lap.distanceToNext,
          // Consumed rather than read, exactly as the timed run's split is: a
          // crossing is one step's edge, and leaving it set would re-arm the
          // model's dwell on every frame for as long as the player rode.
          split: this.takePendingLapFlash(),
        }
        : undefined,
      // The Trick Run's lane — M38 §38.6, and **keyed on the referee's phase**
      // exactly as the two above are: a player who paused to read their score
      // must not have the number they paused to read disappear, and the pause
      // is also what freezes the award cue, because the cue's clock is the
      // run's own step count rather than wall time.
      trickRun: this.trickRunHud(index),
      // Read off the controller rather than derived from `pose.speed` — M20.
      // The cutout's thresholds are live-tunable and the controller owns them;
      // a HUD that recomputed the ratio would be a second opinion about when
      // the wheel is in trouble, and it would disagree the first time anybody
      // touched F4.
      overspeed: seat.controller.overspeed,
    });

    const prompt = seat.onboarding.update(this.simTimeSeconds, hudSeconds, {
      riding,
      throttle: seat.askedThrottle,
      steer: seat.askedSteer,
      speed: pose.speed,
      hopped: seat.hoppedSinceHudUpdate,
      crashed: pose.crashBlend > 1e-6,
      // **This seat's device, not the machine's** — M25 Phase 4. See
      // `promptDeviceFor`: the guest holding the keyboard must not be told to
      // press A because the player beside them picked up a pad.
      device: this.promptDeviceFor(index),
      natural: seat.natural.on,
    });
    seat.hoppedSinceHudUpdate = false;
    seat.hudPrompt = prompt.prompt;
    // **Only seat 0's progress is ever written down.** A guest's prompts are
    // session state (§25.5), and the saved record answers for the person whose
    // browser this is. `takeSeenChanged` is consume-on-read, so seat 1's flag
    // is deliberately left unread rather than read and discarded — nothing
    // else looks at it, and a future reader should find it still set.
    if (this.ownsTheFrame(seat)) this.persistSeenPrompts();

    if (seat.hud?.visible === true) {
      seat.hud.update(seat.hudView, prompt.text);
      // The view this seat just chose, for a moment after the press (§50).
      seat.hud.setCameraNotice(this.simTimeSeconds < seat.cameraNoticeUntil
        ? CAMERA_VIEW_LABELS[seat.cameraMode] : '');
    }
    this.updateTrickGlass(seat, index, hudSeconds, prompt.text);
  }

  /**
   * Place the ghost for one drawn frame, or hide it.
   *
   * On the **render** frame rather than in the step, unlike everything else
   * this milestone added, and the difference is the point: the ghost changes
   * nothing about the game. It is not simulated, nothing can collide with it,
   * and no rule reads its position — so stepping it would buy determinism
   * nobody needs and spend it at 120 Hz instead of 60. The run clock it is
   * sampled at *is* deterministic, which is what makes a frozen capture of the
   * ghost reproducible anyway.
   *
   * `sample()` returns false before the recorded run started and after it
   * ended, and both are cases where the honest thing on screen is nothing at
   * all — a ghost frozen at the finish line, watched by the rider it just beat,
   * is the annoyance rule almost word for word.
   */
  private updateGhost(): void {
    const state = this.appState.current;
    if ((state !== 'challenge' && state !== 'trackDay') || !this.ghostPlayer.hasTrack) {
      this.renderer.setGhostVisible(false);
      return;
    }

    // **The lap ghost is the same recording read at a different clock, and
    // that is the whole of §23.6's "one genuine delta".** A time-trial ghost is
    // sampled at run seconds and plays once; a lap ghost is sampled at *lap*
    // seconds, so it restarts on the line beside the player and every flying
    // lap is raced side by side against the stored best. There is no second
    // representation, no seek, and no state — the referee's lap clock going
    // back to zero is the restart.
    const running = state === 'trackDay' ? this.trackDay.state : this.challenge.state;
    if (
      running.phase !== 'running'
      || !this.ghostPlayer.sample(running.elapsed, this.ghostSample)
    ) {
      this.renderer.setGhostVisible(false);
      return;
    }

    this.renderer.setGhostVisible(true);
    this.renderer.applyGhost(this.ghostSample);
  }

  /** Take the latched split, leaving nothing behind. See `pendingSplit`. */
  private takePendingSplit(): { label: string; delta: number | null } | null {
    const split = this.pendingSplit;
    this.pendingSplit = null;
    return split;
  }

  /** The same, for the lap lane. See `pendingLapFlash`. */
  private takePendingLapFlash(): LapFlash | null {
    const flash = this.pendingLapFlash;
    this.pendingLapFlash = null;
    return flash;
  }

  /**
   * Hand the ride to the audio layer, once per drawn frame.
   *
   * Continuous state here and events in `step`, which is the same split the
   * particles and the camera already use and for the same reason: an event is
   * a single step's edge and would be missed at frame rate, while a gain is a
   * quantity nobody can hear updating faster than they can see.
   *
   * Filled in place into the engine's own preallocated input. Sixty objects a
   * second is exactly the shape of garbage the pose comments above exist to
   * avoid.
   */
  private updateAudio(pose: EucPose): void {
    // **One mix, and two different questions asked of the seats** — M25 Phase
    // 5, q66. The continuous bed is seat 0's: the motor, the tyre, the wind and
    // the scrape are what *this* wheel is doing, and a bed that followed
    // whichever rider was faster would chatter every time their speeds crossed
    // (§25.9). The *warnings* are everybody's, two fields below, because a
    // guest riding into tilt-back with no beep is being told nothing.
    const seat = this.seats[0];
    const input = this.audio.input;
    input.speed = pose.speed;
    // What the player is *asking* for, not what the wheel achieved. A throttle
    // held into a hill is the sound of working hard even before the speed
    // answers, and that lead is most of why the motor feels connected. Taken
    // from the last step rather than sampled again here, because `sample()`
    // allocates and the step has already paid for it.
    input.throttle = seat.lastThrottle;
    input.load = seat.controller.powerLoad;
    input.powerStage = loudestWarning(this.warningStates());
    // M20. The same number the HUD glyph blinks at, from the same getter on the
    // same frame — the two cues are one warning on two channels, and a player
    // riding muted has to be told exactly what a player with sound is told.
    // The nearest *upright* seat's since M25 Phase 5 (`app/riderMix.ts`).
    input.overspeed = nearestCutout(this.warningStates());
    input.surface = seat.controller.currentSurface;
    input.grounded = pose.y - pose.groundY <= 1e-6;
    // **Three clocks, and each one is the only correct answer to its case.**
    //
    //   - Simulation happened: advance by exactly that much. Deterministic, so
    //     `advance(n)` reaches the same beep count and duck level every run.
    //   - Paused or context-lost: nothing is being simulated and never will be
    //     until the player acts, so advance by wall time — that fade to silence
    //     has to complete, and driven from a step clock that has stopped it
    //     would freeze half-way and hum behind the pause card forever.
    //   - Otherwise (the QA bridge has frozen the loop and is not advancing):
    //     hold. The ride is not changing, so neither should its sound, and a
    //     model that drifted on wall time between two `advance` calls would
    //     make every level a spec measures depend on how long the automation
    //     protocol happened to take.
    // **Any state that is not a ride is silent** (M9), not merely a pause.
    // The world keeps simulating behind the title and settings cards so the
    // scene stays alive, and before M9 that meant a wheel humming at the
    // player from behind the menu they had not left yet. A rider who is not
    // riding makes no sound.
    const halted = !this.appState.acceptsRideInput || this.contextLost;
    const dt = this.audioStepSeconds > 0
      ? this.audioStepSeconds
      : halted ? this.frameSeconds : 0;
    input.suspensionSpeed = dt > 0
      ? (pose.suspensionOffset - this.lastSuspensionOffset) / dt
      : 0;
    this.lastSuspensionOffset = pose.suspensionOffset;
    input.scrape = Math.abs(pose.pedalStrike);
    input.crashed = pose.crashBlend > 1e-6;
    // The siren's whole feed (M18): a distance while the pursuit is live,
    // Infinity the moment it is not — the director owes escape, bust, and
    // quit no separate treatment because they all arrive as the same fact.
    // The probe (`?chaseprobe=1`) has no rules and no pursuit, and stays
    // silent through the same expression. Closing speed is the range's own
    // derivative, clamped against the teleports a reset can produce.
    //
    // **One bed, fed by the room's nearest riding pair** (M39 Part P, §2a.5):
    // `sirenRangeMetres` is the nearest standing, *unparked* cop to the
    // standing rider — never any one cop's own gap (§21.9's trap), and never
    // a patrol asleep at his post (R-19): he joins the bed the step he wakes.
    // A second and third siren are not built; three sirens on a handset are
    // the thing the annoyance bar removes rather than tunes (§39.6b.3).
    const pursuing = this.appState.current === 'chase'
      && this.chaseRoom.phase === 'running';
    const sirenRange = this.chaseRoom.sirenRangeMetres;
    if (pursuing && Number.isFinite(sirenRange)) {
      input.copRangeMetres = sirenRange;
      input.copClosingSpeed = dt > 0 && Number.isFinite(this.lastSirenGap)
        ? clamp((this.lastSirenGap - sirenRange) / dt, -15, 15)
        : 0;
      this.lastSirenGap = sirenRange;
    } else {
      input.copRangeMetres = Number.POSITIVE_INFINITY;
      input.copClosingSpeed = 0;
      this.lastSirenGap = Number.POSITIVE_INFINITY;
    }
    // The two states that genuinely have no sound — named explicitly rather
    // than derived from "the loop is not running", which is also true of a
    // loop the QA bridge froze in order to *listen* to something.
    input.idle = halted;

    // One presented listener for the shared world, before any pane draws.
    // A QA-frozen ride holds its sound; menus, lost contexts and hidden tabs
    // use the same quiet gates as the existing audio lifecycle.
    this.audio.setAmbienceListener(pose.x, pose.y, pose.z, !halted && !this.pageHidden);
    this.audio.update(dt);
    this.audioStepSeconds = 0;
  }

  /**
   * Every seat, as the two warning questions need them — M25 Phase 5.
   *
   * **The warnings are the one part of the mix that is not seat 0's** (q66):
   * a silent tilt-back for the guest would be unfair in the most concrete way
   * this game has, because the beep is how a rider knows to back off before
   * the wheel decides for them. One director, one ladder, one beep — fed the
   * worst answer among the riders rather than duplicated per seat, which is
   * §25.5's "without doubling the continuous director" taken literally.
   *
   * The arithmetic itself is `app/riderMix.ts`, so that "a rider on the ground
   * is not warned about" has a headless home; this is only the adapter from
   * the seats to it. A generator rather than an array because it runs on every
   * drawn frame and the answer is consumed immediately.
   */
  private *warningStates(): Generator<RiderWarningState> {
    for (const seat of this.seats) {
      yield {
        crashed: seat.controller.crashed,
        powerWarning: seat.controller.powerWarning,
        overspeed: seat.controller.overspeed,
      };
    }
  }

  /**
   * Place the camera for one drawn frame.
   *
   * The chase camera's numbers were all decided in `step`; this interpolates
   * them and turns the result into a transform. The only three.js-specific
   * decision here is the bank, and it is worth stating precisely because it is
   * the kind of sign a world-space test agrees with while being wrong
   * (`docs/LESSONS_LEARNED.md`).
   *
   * `rotateZ` turns about the camera's own +Z, which points *backwards* along
   * the view. A positive rotation about it takes the camera's up axis toward
   * screen-LEFT, so tilting the up axis toward screen-right — which is what
   * leaning into a right-hand corner looks like from behind — is a negative
   * rotation. `tests/m3.spec.ts` proves the resulting screen tilt rather than
   * trusting this paragraph.
   */
  private placeCamera(seat: RiderSeat, view: number, alpha: number): void {
    const camera = this.renderer.cameraFor(view);
    const pose = this.followedPose(seat, true);
    const resolved = seat.chaseView;
    const shown = this.viewOnScreen(seat, pose);

    if (shown === 'orbit') {
      const angle = seat.previousOrbitAngle
        + (seat.orbitAngle - seat.previousOrbitAngle) * alpha;
      const radius = CAMERA.distanceAtRest * INSPECTION_CAMERA.distanceFactor;
      resolved.positionX = pose.x + Math.sin(angle) * radius;
      resolved.positionY = pose.y + WHEEL.shellHeight * INSPECTION_CAMERA.heightFactor;
      resolved.positionZ = pose.z + Math.cos(angle) * radius;
      resolved.targetX = pose.x;
      resolved.targetY = pose.y + RIDER.hipHeight * INSPECTION_CAMERA.targetHeightFactor;
      resolved.targetZ = pose.z;
      // The diagnostic view holds the resting field of view: a speed-eased FOV
      // would make an inspection capture depend on how fast the rider happened
      // to be going when it was taken.
      resolved.fov = seat.chase.tuning.fovAtRest;
      resolved.roll = 0;
    } else if (isCinematicView(shown)) {
      // 1.3.0 (§50): the same pure resolver the fixed step's pane uses, on the
      // interpolated state and the drawn pose, then one ray along the drawn
      // arm — the frame between a clear step and a blocked one is safe too.
      lerpCinematicState(seat.previousCinematic, seat.currentCinematic, alpha, seat.renderCinematic);
      const input = this.readCinematicInput(seat, view, pose, true);
      const profile = CINEMATIC_PROFILES[shown];
      resolveCinematicView(seat.renderCinematic, input, profile, resolved);
      seat.cinematic.constrain(input, profile, resolved);
    } else {
      lerpChaseCameraState(seat.previousCamera, seat.currentCamera, alpha, seat.renderCamera);
      resolveChaseView(
        seat.renderCamera,
        this.readChaseInput(seat, pose),
        seat.chase.tuning,
        resolved,
      );
    }

    // A view change eases locally around the rider, from what was drawn last.
    const weight = cameraBlendWeight(seat.cameraBlend, alpha);
    if (weight < 1) applyCameraBlend(seat.cameraBlend, weight, pose, resolved);

    camera.position.set(resolved.positionX, resolved.positionY, resolved.positionZ);
    camera.up.set(0, 1, 0);
    camera.lookAt(resolved.targetX, resolved.targetY, resolved.targetZ);
    if (resolved.roll !== 0) camera.rotateZ(-resolved.roll);
    // The player's field-of-view trim is applied here rather than inside the
    // camera, and that is the options firewall being kept at the last possible
    // moment: `chaseCamera.ts` eases between two authored angles and knows
    // nothing about a preference. A trim moves both ends together, so the
    // speed ease survives at every setting.
    // **The player's trim, and only seat 0's.** `fieldOfViewTrimRadians` is a
    // saved option, so it answers for the person whose browser this is; a
    // guest's half takes the untrimmed angle. The renderer applies the split
    // widening on top of whatever arrives, so the trim still moves both ends
    // of the speed ease together (see `GameRenderer.splitFieldOfView`).
    // 1.3.0: every gameplay view takes it; Inspect never has (`fovTrimFor`).
    this.renderer.setFieldOfView(view, resolved.fov + this.fovTrimFor(seat, shown));

    const drawn = seat.drawnView;
    drawn.positionX = resolved.positionX;
    drawn.positionY = resolved.positionY;
    drawn.positionZ = resolved.positionZ;
    drawn.targetX = resolved.targetX;
    drawn.targetY = resolved.targetY;
    drawn.targetZ = resolved.targetZ;
    drawn.fov = resolved.fov;
    drawn.roll = resolved.roll;
    seat.drawnAt.x = pose.x;
    seat.drawnAt.y = pose.y;
    seat.drawnAt.z = pose.z;
    seat.drawnValid = true;
  }

  /**
   * The host's saved FOV trim, for this seat's view, radians — one rule for
   * the drawn camera and the return cone (§50): seat 0's preference reaches
   * every gameplay view on seat 0's pane; Inspect, the fixed-lens diagnostic,
   * and every guest pane take none.
   */
  private fovTrimFor(seat: RiderSeat, shown: CameraMode): number {
    return shown !== 'orbit' && this.ownsTheFrame(seat) ? this.fieldOfViewTrimRadians : 0;
  }

  private readonly onFrameSampled = (sample: FrameSample): void => {
    this.profiler.record(sample);

    // Gate on visibility at the call site, not inside the widget: the cost
    // being avoided is assembling this report, not writing it to the DOM
    // (master starter 16.2).
    const nowMs = performance.now();
    if (!this.overlay.shouldRefresh(nowMs)) return;

    const context = this.debugContext;
    const info = this.renderer.renderer.info;
    const viewport = this.renderer.viewport();

    context.tick = this.tick;
    context.simTimeSeconds = this.simTimeSeconds;
    context.loop = this.loop.stats();
    context.actions = this.seats[0].source.sample(this.simTimeSeconds);
    context.euc = this.seats[0].controller.snapshot();
    // The diagnostic reads seat 0 — the overlay is one panel about one rider,
    // and F3 during a couch session is the owner debugging his own half.
    // 1.3.0 (§50): the selected view by name and id, and what is drawn when
    // that differs (First-Person and Action defer to the crash framing).
    const host = this.seats[0];
    context.cameraMode = host.shownMode === host.cameraMode
      ? `${CAMERA_VIEW_LABELS[host.cameraMode]} (${host.cameraMode})`
      : `${CAMERA_VIEW_LABELS[host.cameraMode]} (${host.cameraMode}) → drawing ${host.shownMode}`;
    const drawnView = host.drawnView;
    context.cameraView = `${MS_VIEW(drawnView.positionX)}, ${MS_VIEW(drawnView.positionY)}, `
      + `${MS_VIEW(drawnView.positionZ)} → ${MS_VIEW(drawnView.targetX)}, ${MS_VIEW(drawnView.targetY)}, `
      + `${MS_VIEW(drawnView.targetZ)}  fov ${MS_VIEW(drawnView.fov)} rad`;
    context.cameraDistance = this.seats[0].currentCamera.armDistance;
    context.cameraFov = this.seats[0].currentCamera.fov;
    context.cameraLookAhead = this.seats[0].currentCamera.lookAhead;
    context.cameraBank = this.seats[0].currentCamera.bank;
    // How far the camera is currently behind the rider's heading. The thing
    // the yaw-lag constants actually control, in the units they are set in.
    context.cameraYawLag = wrapAngle(
      this.seats[0].currentPose.headingY - this.seats[0].currentCamera.yaw,
    );
    context.viewportWidth = viewport.width;
    context.viewportHeight = viewport.height;
    context.pixelRatio = viewport.pixelRatio;
    context.drawCalls = info.render.calls;
    context.triangles = info.render.triangles;
    context.geometries = info.memory.geometries;
    context.textures = info.memory.textures;
    context.programs = info.programs?.length ?? 0;
    context.profile = this.profiler.report();
    context.tuningOverrides = this.tuning.overrideCount();
    context.audio = this.audio.snapshot();
    context.chase = this.debugChaseContext();

    this.overlay.update(context, nowMs);
  };

  // ---------------------------------------------------------------------------

  /**
   * Quick reset — `R`, for one rider.
   *
   * Puts that rider back at their own slot in the world, stopped and upright,
   * and clears the interpolation history so the frame after a reset does not
   * draw a rig smeared between where they were and where they now are.
   *
   * **Addressed since M25 Phase 2.** It was seat 0's by construction while
   * seat 0 was the only seat; the moment a second rider could press `R` it had
   * to name whose reset it is, or one player's respawn would teleport the
   * other. Since Phase 3 the camera snap and the HUD's dwell timers went with
   * the rider — each seat has both — and what stays seat 0's inside
   * `resetRiderTo` is what is genuinely the *world's*: the particle field, the
   * mix, and where the cop stands.
   */
  private resetRider(seat: RiderSeat = this.seats[0]): boolean {
    return this.resetRiderTo(this.spawnForSeat(this.seats.indexOf(seat)), seat);
  }

  /** Stand every rider at their own slot — a world swap, not a respawn. */
  private resetSeats(): void {
    this.placeSeatGroup(this.seats.map((seat, index) => ({ seat, spawn: this.spawnForSeat(index) })));
  }

  /**
   * Stand a group of seats on destinations its producer already spaced — one
   * batch, MI-2 (2026-10-03).
   *
   * Seats never veto seats (`populationPhysicalPlacementClear`), so a refusal
   * here is an NPC or a CPU cop really standing on the slot. The refusal is
   * honoured rather than dropped: that rider takes the nearest free place
   * beside or behind the slot (`spawnSlot`'s veto search), no nearer the rest
   * of the group than the room's spacing, and failing even that is stood up
   * and stopped where they are, so a mode is not armed with them still
   * moving or down. Only an actor touching them there as well leaves them as
   * they were — that last reset is checked like every other.
   *
   * A destination an earlier seat of the batch already took (two vetoed slot
   * searches can meet) moves the later seat the same way; when nothing near
   * is free it still goes there, as `spawnSlot`'s own last resort would.
   */
  private placeSeatGroup(entries: readonly { readonly seat: RiderSeat; readonly spawn: Spawn }[]): void {
    const destinations = entries.map(entry => entry.spawn);
    entries.forEach((entry, k) => {
      const taken = destinations.slice(0, k).some(spawn => Math.hypot(spawn.position.x - entry.spawn.position.x,
        spawn.position.z - entry.spawn.position.z) < SLOT_MIN_SEPARATION_METRES);
      if (!taken && this.resetRiderTo(entry.spawn, entry.seat)) return;
      const id = `human-${this.seats.indexOf(entry.seat)}`;
      const others = [...destinations.filter((_, j) => j !== k).map(spawn => spawn.position),
        ...this.seats.filter(seat => !entries.some(value => value.seat === seat)).map(seat => seat.currentPose)];
      const spacing = this.slotSpacing;
      const near = spawnSlot(entry.spawn, 1, this.terrain, spacing, candidate =>
        others.every(other => Math.hypot(candidate.position.x - other.x, candidate.position.z - other.z) >= spacing - 1e-6)
        && this.populationAllowsSpawn(id, candidate));
      if (near !== entry.spawn && this.resetRiderTo(near, entry.seat)) { destinations[k] = near; return; }
      if (taken && this.resetRiderTo(entry.spawn, entry.seat)) return;
      const here = entry.seat.currentPose;
      destinations[k] = { position: { x: here.x, y: here.y, z: here.z }, headingY: here.headingY };
      this.resetRiderTo(destinations[k], entry.seat);
    });
  }

  /**
   * Put a timed attempt a short, derived run-up behind its start line.
   *
   * The first M10 pass sent every retry back to the level spawn, which happens
   * to be fifty metres from the slice's start. That is level authoring leaking
   * into retry cost. A generated course already owns the position and heading
   * of its start checkpoint, so deriving the run-up from that checkpoint keeps
   * retries quick on every producer without adding a slice-specific spawn.
   *
   * **The run-up is a spawn like any other, so it gets slots like any other**
   * — M25 Phase 2. The derived pose is the *base*, and `spawnSlot` puts each
   * seat beside it exactly as it does at the level spawn. Without that, this
   * branch and the plain reset beside it would disagree on the same key press:
   * `R` outside a run gives every rider their own slot, and `R` inside one
   * would stack them on a single point — the overlap the whole contract exists
   * to prevent. Seat 0's slot is the derived pose unchanged, so a
   * single-player retry lands exactly where it always has.
   */
  private resetChallengeRider(seat: RiderSeat = this.seats[0]): boolean {
    const start = this.levelPlan.checkpoints.find((checkpoint) => checkpoint.kind === 'start');
    if (start === undefined) {
      return this.resetRider(seat);
    }

    const x = start.centre.x - Math.sin(start.headingY) * CHALLENGE.startRunupMetres;
    const z = start.centre.z - Math.cos(start.headingY) * CHALLENGE.startRunupMetres;
    const ground = createGroundSample();
    this.terrain.sampleGround(x, z, ground);
    const runup = { position: { x, y: ground.height, z }, headingY: start.headingY };
    return this.resetRiderTo(
      spawnSlot(runup, this.seats.indexOf(seat), this.terrain, this.slotSpacing),
      seat,
    );
  }

  /**
   * Common half of the ordinary reset and the challenge run-up reset.
   *
   * Split at M25 Phase 2 and re-cut at Phase 3. The first two parts are
   * **this rider's** and run for whoever asked: the controller and the poses,
   * then the camera snap and the HUD's dwell timers, which moved up from the
   * frame's half when each seat got its own of both. What is left below the
   * early return is genuinely the **world's** — one particle field, one mix,
   * one cop — and runs only for the seat the world is following.
   */
  private resetRiderTo(spawn: LevelPlan['spawn'], seat: RiderSeat = this.seats[0]): boolean {
    if (!seat.controller.reset(spawn)) return false;
    // Feet first, then the pose sync that writes the rig — M36 §36.5. A rider
    // put back at a spawn is not mid-gesture, and `controller.reset` has just
    // ended whatever flight the latch remembered.
    this.clearOneFootPose(seat);
    this.syncSeatPose(seat);
    seat.lastThrottle = seat.askedThrottle = 0;
    seat.lastSteer = seat.askedSteer = 0;
    seat.wasCrashed = false;
    // `controller.reset` zeroed its stumble count; the seat's edge follows it
    // so the first stumble of the new run is a rise from zero — M29 Phase 4.
    seat.lastStumbles = 0;
    // A teleport, so the swing goes with the rider who was making it and the
    // previous head position is thrown away — M14. The unconditional distance
    // guard inside `Paddle` is the primary defence and does not depend on this
    // line; this is the half that does not depend on a threshold being right.
    // The two teleports it cannot cover are the automatic crash respawn, which
    // fires inside the controller on a timer with no signal out, and a reset
    // step, which returns from `step` before anything after it runs.
    seat.paddle.cancel();

    // -- This seat's own half of the screen — M25 Phase 3 --------------------
    //
    // Above the early return since Phase 3, and the move is the whole point of
    // the phase: a camera and a set of HUD dwell timers belong to the rider
    // who respawned. Left below it, a guest pressing `R` would keep the view
    // they had a moment ago and ease across the world after a rider who was
    // already standing at the spawn — and on a world swap, seat 1 would arrive
    // in a new level with a camera still resolving against the old one.
    this.syncCamera(seat);
    seat.orbitAngle = 0;
    seat.previousOrbitAngle = 0;
    // A rider back at the reset target is not still being warned about the
    // hill they were climbing, and is not still off the route they were off.
    // **This seat's dwell timers, not every seat's** — clearing the other
    // half's warning because somebody else respawned would hide a tilt-back
    // the moment a guest pressed `R`.
    seat.hudModel.reset();
    // And this rider's one-shot bookkeeping, which is per rider for the same
    // reason the dwell timers are — M25 Phase 5's QA repair. **Above the early
    // return, and it has to be**: `audio.reset()` below clears the whole mix
    // and runs only for seat 0, so a guest reset mid-ragdoll would otherwise
    // keep a crash flag nothing will ever clear and go silent against walls
    // for the rest of the session. Silent rather than a recovery chirp: a
    // rider put back at the spawn stopped having a crash, they did not survive
    // one.
    this.audio.resetRider(this.seats.indexOf(seat));

    // -- The world's half, and only for the seat the world is following ------
    if (seat !== this.seats[0]) return true;

    // Sparks and dust are consequences of a ride that no longer happened.
    // Leaving them would hang a burst of them in the air at a place the rider
    // is no longer standing, which is the visual equivalent of the smeared rig
    // `syncPoses` exists to prevent.
    this.renderer.clearParticles();
    // And the audible equivalent: a tyre still roaring over gravel, a landing
    // thump still decaying, above a rider who is now standing still at the
    // spawn on pavement.
    this.audio.reset();
    this.lastSuspensionOffset = 0;
    // And the pack goes back where a round begins — M18's cop behind whoever
    // he is chasing, the patrols back at their posts (M39 Part P, R-12's solo
    // R: the room's start re-run, its clocks and bell untouched). After
    // `syncPoses`, because it reads the rider's freshly written pose to decide
    // where "behind" is.
    this.placePackAtStart();
    return true;
  }

  /**
   * The way this seat's picture looks: every arrow drawn on it is measured from here, so "up"
   * on the glass stays up on the stick. Natural's camera turns ahead of the wheel (`eyeTurn`,
   * 0 with Classic); in first person the picture is the wheel's own.
   */
  private viewHeading(seat: RiderSeat, pose: EucPose): number {
    return pose.headingY - pose.calmTurn + (seat.shownMode === 'firstPerson' ? 0 : pose.eyeTurn);
  }

  /** Eight-way HUD bearing, derived from the active plan checkpoint. */
  private directionToCheckpoint(routeIndex: number, pose: EucPose, view: number): number {
    if (routeIndex < 0) return Number.NaN;
    const checkpoint = this.levelPlan.checkpoints.find(
      (candidate) => candidate.routeIndex === routeIndex,
    );
    if (checkpoint === undefined) return Number.NaN;
    return wrapAngle(
      Math.atan2(checkpoint.centre.x - pose.x, checkpoint.centre.z - pose.z) - view,
    );
  }

  /**
   * Which way the route is, relative to where the picture looks — M20, §4.4.
   *
   * `directionToCheckpoint`'s sibling, and it aims at a *line* rather than at a
   * point: the nearest place on the spine, which is where a rider who has
   * wandered onto the grass actually wants to go. Aiming at the next checkpoint
   * instead would send a rider who overshot a bend forward past the corner they
   * fell off, across whatever is between.
   *
   * **It reuses `spineAt` rather than locating again.** `stepChase` fills that
   * struct on the same step from the same pose, so this is one `sample` call on
   * a distance that is already known — and using a second, differently-windowed
   * `locate` here would risk the arrow pointing at the *other* road where a
   * generated route crosses itself, while the rule that ends the run measured
   * the one the rider is on.
   *
   * `NaN` when there is no spine, which `formatDirection` draws as no arrow at
   * all. A wrong arrow is worse than none: it is the one part of this banner a
   * player will follow without thinking.
   */
  private directionToRoute(pose: EucPose, view: number): number {
    return this.directionToRouteAt(pose, this.spineAt.distance, view);
  }

  /**
   * `directionToRoute` from a route distance the caller already located —
   * M39 Part P: each couch outlaw's own, kept by `writeRoomFacts` from the
   * same `locate` the referee's off-route fact came from, so his arrow points
   * at the road the rule is measuring him against.
   */
  private directionToRouteAt(pose: EucPose, distance: number, view: number): number {
    const spine = this.spine;
    if (spine === null) return Number.NaN;
    spine.sample(distance, this.spineSample);
    const dx = this.spineSample.x - pose.x;
    const dz = this.spineSample.z - pose.z;
    // Standing on the line is the one case with no bearing to give. It cannot
    // happen while the banner is up — it is 30 m away by definition — but the
    // struct is shared and a caller from anywhere else would get `atan2(0, 0)`.
    if (dx * dx + dz * dz < 1e-6) return Number.NaN;
    return wrapAngle(Math.atan2(dx, dz) - view);
  }

  /**
   * One outlaw's chase lane in a couch room — M39 Part P (§39.6b.3b "Sound,
   * HUD, card", q216). **That seat's facts, not seat 0's**: his clock is the
   * room's, but "he is right behind you" is *his* nearest standing cop
   * (`nearestCopMetres`, parked patrols included, §2a.5), the stray banner and
   * its grace are his own clock, and the home arrow points from where he is
   * to the road he is measured against. Once he is out, the lane turns
   * spectator (`ChaseSpectatorHudInput`): how and when he went, and how many
   * of the room are still standing. Undefined for the cop's seat, whose lane
   * is `copLane`.
   */
  private couchChaseLane(index: number, pose: EucPose, view: number): HudInput['chase'] {
    const outlaw = this.chaseSeatOutlaw[index] ?? -1;
    if (outlaw < 0) return undefined;
    const room = this.chaseRoom;
    const armed = room.phase !== 'idle';
    const status: OutlawStatus = armed ? room.statusOf(outlaw) : 'standing';
    const standing = status === 'standing';
    const strayed = armed && standing ? room.strayClockOf(outlaw) : 0;
    const watching = spectatorStatus(status);
    const state = this.chaseFrameState;
    return {
      remaining: armed ? room.remaining : this.tuning.get('CHASE.couchEscapeSeconds'),
      straying: strayed > 0,
      copClose: standing && room.nearestCopMetres(outlaw) <= room.bustRadiusMetres,
      strayGrace: Math.max(0, room.strayGraceSeconds - strayed),
      homeRadians: this.directionToRouteAt(pose, this.chaseOutlawDistance[outlaw] ?? 0, view),
      spectator: watching === null
        ? undefined
        : {
          status: watching,
          endedAt: state?.outlaws[outlaw]?.endedAt ?? room.elapsed,
          standing: state?.standing ?? 0,
          outlaws: this.chaseOutlawSeats.length,
        },
    };
  }

  /**
   * The cop seat's lane — M39 Part P (§39.6b.3b "The human cop", q220): the
   * room's clock, his busts *n* of *N*, and **one arrow and one number to the
   * nearest standing outlaw** — `copPack.bearingTo` from the pose his pane is
   * drawn at to that outlaw's, the same straight-line arithmetic the siren
   * reads on the other side. No readout outside a running round or with
   * nobody standing (non-finite, which `ui/hudModel.ts` draws as nothing).
   */
  private copLane(pose: EucPose, view: number): ChaseCopHudInput {
    const room = this.chaseRoom;
    const running = room.phase === 'running';
    let target: EucPose | null = null;
    let nearest = Infinity;
    if (running) {
      for (let outlaw = 0; outlaw < this.chaseOutlawSeats.length; outlaw += 1) {
        const seatIndex = this.chaseOutlawSeats[outlaw];
        const rider = this.seats[seatIndex];
        if (rider === undefined || this.chaseSeatOut[seatIndex] || room.statusOf(outlaw) !== 'standing') continue;
        const range = Math.hypot(rider.renderPose.x - pose.x, rider.renderPose.z - pose.z);
        if (range < nearest) {
          nearest = range;
          target = rider.renderPose;
        }
      }
    }
    const readout = this.copBearing;
    if (target === null) {
      readout.bearing = Number.NaN;
      readout.range = Number.POSITIVE_INFINITY;
    } else {
      bearingTo(pose, target, readout);
      readout.bearing = wrapAngle(readout.bearing + pose.headingY - view);
    }
    return {
      remaining: room.phase === 'idle' ? this.tuning.get('CHASE.couchEscapeSeconds') : room.remaining,
      busts: this.chaseFrameState?.pursuers[0]?.busts ?? 0,
      outlaws: this.chaseOutlawSeats.length,
      bearing: readout.bearing,
      range: readout.range,
    };
  }

  /**
   * Cycle one seat's view — M25 Phase 3.
   *
   * **Per seat, not global** (§25.5). It was ungated at Phase 2 because there
   * was one camera to cycle; with two, a guest pressing V to look at their own
   * wheel must not swing the player's view into an orbit mid-corner.
   */
  /** The view the host saved for new rides (Settings → Default camera). */
  private defaultCameraView(): CameraMode {
    const saved = (this.options.current as { readonly defaultCamera?: unknown }).defaultCamera;
    return isCameraViewId(saved) ? saved : DEFAULT_CAMERA_VIEW;
  }

  private cycleCamera(seat: RiderSeat): void {
    this.selectCameraMode(seat, nextCameraView(seat.cameraMode));
  }

  /**
   * Choose a seat's view — the press, the ride's default and the QA bridge's
   * one door (1.3.0, §50). It only records the choice and names it: the fixed
   * camera loop that follows in the same step is what snaps the view and
   * starts the blend, so a choice is never integrated in a click and a press
   * and its first framed step are one tick.
   */
  private selectCameraMode(seat: RiderSeat, mode: CameraMode, announce = true): void {
    if (seat.cameraMode === mode) return;
    seat.cameraMode = mode;
    seat.cameraNoticeUntil = announce ? this.simTimeSeconds + CINEMATIC_CAMERA.noticeSeconds : -1;
    if (seat === this.seats[0]) this.touchControls.setCameraView(CAMERA_VIEW_LABELS[mode]);
  }

  // ---------------------------------------------------------------------------
  // Application state (M9)
  // ---------------------------------------------------------------------------

  /** Ask for a transition. Refused moves are ignored, as `AppState` documents. */
  private goTo(state: AppStateId): boolean {
    if (!this.executingSessionLoad && this.loadingScreen !== null) {
      if (this.loadingScreen.busy) return false;
      if (state === 'couchJoin' || (state === 'title' && this.multiplayerSession)) {
        this.pendingSessionState = state;
        this.sessionPaintFrames = ULTRA_SWITCH_PAINT_FRAMES;
        const entering = state === 'couchJoin';
        this.menus.setLoadingBusy(true);
        this.loadingScreen.begin('multiplayer', entering ? 'Getting the crew together' : 'Back to your solo ride',
          entering && this.options.current.quality === 'ultra'
            ? 'Ultra will turn off. You can enable it again in single player.'
            : entering ? 'Preparing local multiplayer.' : 'Restoring the single player view.');
        this.loadingScreen.stage(entering ? 'Preparing multiplayer' : 'Preparing single player', 0, 3);
        this.updateRunning();
        return true;
      }
    }
    return this.appState.goTo(state);
  }

  private stepSessionLoad(): void {
    if (this.pendingSessionState !== null) {
      if (this.sessionPaintFrames > 0) { this.sessionPaintFrames -= 1; return; }
      const state = this.pendingSessionState;
      this.pendingSessionState = null;
      this.executingSessionLoad = true;
      try {
        this.loadingScreen?.stage('Preparing riders and views', 1, 3);
        this.appState.goTo(state);
        this.warmThenSettle(() => { this.sessionSettleFrames = ULTRA_SWITCH_SETTLE_FRAMES; });
        this.loadingScreen?.stage('Preparing the first view', 2, 3);
      } catch (error) {
        this.loadingScreen?.fail('Multiplayer could not be prepared. Please reload and try again.', error);
      } finally { this.executingSessionLoad = false; }
      return;
    }
    if (this.sessionSettleFrames > 0 && --this.sessionSettleFrames === 0) this.finishLoadingAfterPoll = true;
  }

  /**
   * Queue a native entrance that is about to replace the world, behind the
   * shared loading cover. True means it was queued (or refused because another
   * load owns the screen) and the caller must return; it is re-run unchanged,
   * with every refusal asked again, once the cover has painted. False means
   * run now: the deferred re-run itself, a bridge call, or no cover at all.
   */
  private coverWorldSwap(heading: string, action: () => void): boolean {
    if (this.executingSessionLoad || this.synchronousWorldSwap || this.loadingScreen === null) return false;
    if (this.loadingScreen.busy || this.pendingWorldSwap !== null) return true;
    this.pendingWorldSwap = action;
    this.worldPaintFrames = ULTRA_SWITCH_PAINT_FRAMES;
    this.raiseWorldCover(heading);
    return true;
  }

  private raiseWorldCover(heading: string): void {
    this.worldCoverUp = true;
    this.menus.setLoadingBusy(true);
    this.loadingScreen?.begin('world', heading, 'Your ride will continue when the new place is ready.');
    this.loadingScreen?.stage('Preparing the new place', 0, 3);
    this.updateRunning();
  }

  private stepWorldSwap(): void {
    const action = this.pendingWorldSwap;
    if (action !== null) {
      // The last paint frame shows the step the coming freeze belongs to.
      if (this.worldPaintFrames > 0) {
        if (--this.worldPaintFrames === 0) this.loadingScreen?.stage('Building the place', 1, 3);
        return;
      }
      this.pendingWorldSwap = null;
      this.executingSessionLoad = true;
      try {
        action();
        this.warmThenSettle(() => { this.worldSettleFrames = ULTRA_SWITCH_SETTLE_FRAMES; });
        this.loadingScreen?.stage('Preparing the first view', 2, 3);
      } catch (error) {
        this.loadingScreen?.fail('The new place could not be prepared. Please reload and try again.', error);
      } finally { this.executingSessionLoad = false; }
      return;
    }
    if (this.worldSettleFrames > 0 && --this.worldSettleFrames === 0) this.finishLoadingAfterPoll = true;
  }

  /**
   * A cover's work has built the new view: link its programs and upload its
   * buffers before the first drawn frame, then run the settle frames (RP-8).
   * Frames are not drawn while the parallel compile runs (`render`), because a
   * draw would block on each link in turn. `warmPrograms` bounds its own wait.
   */
  private warmThenSettle(settle: () => void): void {
    this.coverWarm = 'running';
    void this.renderer.warmPrograms().catch(() => undefined).then(() => {
      if (this.coverWarm !== 'running') return;
      this.coverWarm = 'idle';
      settle();
    });
  }

  /** A covered Fresh route was dropped before it ran: release its cover. */
  private dropRouteCover(): void {
    if (!this.routeCovered) return;
    this.routeCovered = false;
    this.finishLoading();
  }

  /** Run a bridge entrance with the synchronous swap it has always had. */
  private bridgeWorldSwap(action: () => void): void {
    const previous = this.synchronousWorldSwap;
    this.synchronousWorldSwap = true;
    try { action(); } finally { this.synchronousWorldSwap = previous; }
  }

  private finishLoading(): void {
    this.finishLoadingAfterPoll = false;
    this.worldCoverUp = false;
    this.menus.setLoadingBusy(false);
    this.menus.setQualityBusy(null);
    this.keyboard.reset();
    this.router.clearAll();
    this.touchControls.reset();
    this.loop.resetTime();
    this.loadingScreen?.stage('Ready to ride', 3, 3);
    this.loadingScreen?.complete();
    this.menus.recoverFocusAfterLoad();
    this.updateRunning();
    if (this.qualityResumeRunning === false) this.loop.setRunning(false);
    this.qualityResumeRunning = null;
  }

  /**
   * Everything a state change costs, in one place.
   *
   * Driven off the machine's own listener rather than written at each call
   * site, so a state entered from two directions — `settings`, which is
   * reachable from the title and from a pause — cannot be set up two slightly
   * different ways.
   */
  private enterState(state: AppStateId, from: AppStateId = state): void {
    // Every state transition, including paused → Settings → paused inside
    // one task with no frame between (the gate would otherwise see two
    // paused frames in a row).
    this.pausedView.invalidate('state');
    const spec = this.appState.spec;
    // 1.3.0 (§50): **a new ride starts in the host's default camera.** A ride
    // entered from the title, the routes panel or the join panel is a new ride;
    // one resumed from a pause or restarted from the results card is the same
    // ride, and keeps whatever the room cycled to. The host's seat takes the
    // saved choice, and every guest the native chase — the setting is the
    // host's, and a guest never asked for it. The title itself is drawn from
    // the chase, so a quit leaves no aerial view hanging behind the card.
    if (spec.acceptsRideInput && (from === 'title' || from === 'routes' || from === 'couchJoin')) {
      for (let index = 0; index < this.seats.length; index += 1) {
        this.selectCameraMode(this.seats[index], index === 0 ? this.defaultCameraView() : 'chase', false);
      }
      this.arriveForTricks();
    } else if (state === 'title' && from !== 'title') {
      for (const seat of this.seats) this.selectCameraMode(seat, 'chase', false);
    }
    // Leaving the requesting card cancels deferred work. Resume, settings or
    // quit must not be followed by a course swap from a stale mode press.
    if (state !== from && this.pendingRoute !== null) {
      this.pendingRoute = null;
      this.pendingRouteFrames = 0;
      this.dropRouteCover();
      this.menus.setNewRouteStage('idle');
      this.setRouteStatus(this.levelId === 'generated'
        ? { kind: 'ready', seed: this.seed } : { kind: 'idle' });
    }

    // -- The couch session's two boundaries — M25 Phase 5 ---------------------
    //
    // **Both halves are here rather than at the buttons**, which is this
    // method's whole reason for existing: the join panel is reachable from one
    // button and left by four things (Back, Escape, the pad's B, and Start),
    // and a session torn down at three of them is a second rider who survives
    // the fourth.
    //
    // The seat is built on the way *in* to the panel and not on the way out of
    // it, which buys three things at once: the claim machinery has two seats to
    // hand devices to, both players watch the split they are about to ride
    // appear behind the card, and the rider each card names is standing in the
    // world wearing it. The cost is a rig for the length of a menu, and
    // `despawnSecondRider` gives every byte of it back — which invariant 10's
    // plateau test is what proves.
    if (state === 'couchJoin' && from !== 'couchJoin') this.openCouch();
    // Leaving for anywhere that is not the ride. **Four exits keep the guest
    // now** — M26 Phase 5 found the third and the race added the fourth.
    // `freeRide`, `knockabout` and `trackDay` are all exits that *are* the
    // couch session, which is q78 arriving. `routes` is not a ride at all, and it keeps the
    // guest anyway: **the game boots into the slice, which carries no discs**,
    // so the very first couch Knockabout a player asks for is answered by
    // `enterKnockabout` sending them to the routes panel to pick a world that
    // has some. Sending the guest home on that step would make the commonest
    // path through this feature also the one that undoes the join — and the
    // route purpose survives the detour, so choosing a route from there arrives
    // back in Knockabout with both seats still in it.
    //
    // Enumerated rather than written as "not a menu", which reads as the same
    // rule and is not: the pause screen and the results card are menus too, and
    // neither is reachable from here.
    //
    // **`trackDay` is the third couch ride's door, and it was missing** — the
    // owner's 2026-08-31 ride. M27 Phase 3 added the race to `COUCH_RIDES` and
    // gave it the entrance one row along from Knockabout's, but this list was
    // written a milestone earlier and named the two exits that existed then.
    // So choosing Race on the panel armed the referee by seat count, laid the
    // grid out, and then *this line sent every guest home on the way in*: a
    // race for three riders drawn in one view, every device falling through to
    // seat 0. **A list of the exits that are the session has to grow on the
    // day the session gains an exit** — and the reason it went unseen is that
    // the pause card's mode switch reaches the race from `freeRide`, which
    // this rule has always kept, so the ride the owner played first was fine.
    if (
      from === 'couchJoin'
      && state !== 'couchJoin'
      && state !== 'freeRide'
      && state !== 'knockabout'
      && state !== 'trackDay'
      && state !== 'trickRun'
      && state !== 'routes'
      // **And the chase, the day it became a couch ride** — M39 Part P
      // (§39.6b.3b: "both couch-exit lists learn the new ride the day it
      // lands, not at an audit"). `appState.ts`' `couchJoin` successors are
      // the other list.
      && state !== 'chase'
    ) this.closeCouch();
    // And leaving the couch ride itself. Quit lands on `title` from the pause
    // card; the results screen has no couch to come from in stage 1, and a
    // world swap keeps both seats on purpose (`installLevel`).
    if (state === 'title' && this.seats.length > 1) this.closeCouch();
    // **The cop goes back to being nobody's at the title** — q215. A room that
    // shrank to one seat never reaches `closeCouch`, and a host still wearing
    // Officer Dorkins there would carry him into the solo game.
    if (state === 'title') this.dealRosterFor(DEFAULT_COUCH_RIDE);
    // **Leaving a couch chase for anything that is not its pause, its
    // settings or its card** stands the room down and puts every chair back
    // in the world — M39 Part P (§39.6b.3b). The mode entrances abandon the
    // referee themselves; a free ride reached by the couch switch does not,
    // and a watching outlaw's hidden rig must not follow him into it.
    if (
      this.chaseIsCouch
      && state !== 'chase' && state !== 'paused' && state !== 'settings' && state !== 'results'
    ) {
      this.chaseRoom.abandon();
      this.releaseChaseSeats();
      this.chaseIsCouch = false;
    }
    // **The title is where a multiplayer session ends, whatever is left of
    // it** — M39 W1. `closeCouch` above ends a session that still has guests;
    // this ends the one-seat remnant, which PLANS §39.6 keeps multiplayer
    // (and so on High) until exactly this moment, and gives a saved Ultra
    // back. Otherwise, while Ultra is wanted, the two menus that show the
    // tier re-read it on arrival: a renderer that demoted itself mid-ride
    // (a shader that failed to compile is only found at the next frame) is
    // then shown as High before anyone reads a stale "On". Neither arm runs
    // for a player who never asked for Ultra.
    if (state === 'title' && this.multiplayerSession) {
      this.multiplayerSession = multiplayerAfter(this.multiplayerSession, 'title');
      this.applyRenderTier('title');
    } else if ((state === 'title' || state === 'settings') && this.appliedUltraWanted) {
      this.publishQualityState();
    }

    // **The panel and the ride count the split differently** (`viewSeats`), so
    // crossing that boundary is a moment the number can change without a seat
    // being added or taken away. Cheap and idempotent: `setViewCount` returns
    // early when the answer has not moved.
    this.applyViewCount();

    // **Every menu boundary is an input-reset moment** (master §8.2). A key
    // held as Escape lands never delivers its keyup to the game, so without
    // this the rider resumes at full throttle — the blur bug, arriving through
    // a different door. The loop's clock is re-anchored with it, or the time
    // spent reading a settings screen is replayed as simulation.
    if (spec.resetsInput) {
      // `KeyboardInput.reset` first, because it owns the per-key bookkeeping
      // that has to be cleared alongside the semantic state or the two
      // disagree about which keys are down.
      this.keyboard.reset();
      // **And then every seat, since M25 Phase 4.** The keyboard clears the
      // one sink it is pointing at; a menu boundary is the *world* stopping,
      // and a guest's buffered hop is exactly as stale as the player's. Before
      // this, a one-shot latched by seat 1 survived a pause and fired on the
      // first resumed step — the blur bug arriving through a third door, on a
      // rider whose device had not even been the one that opened the menu.
      this.router.clearAll();
      // The one-foot pose is driven by a held level this just cleared, so it
      // is cancelled at the same door — M36 §36.5.
      this.cancelOneFootPoses();
      this.loop.resetTime();
    }

    // **The gates exist only inside the mode that uses them** (M10). Hidden
    // rather than faded in free ride, so they cost nothing at all in the mode
    // the owner's five-minute no-objective test is judged in — and so that a
    // player who never opens the time trial never sees furniture belonging to
    // a mode they did not choose.
    //
    // **A pause keeps them**, for the reason this file already applies to the
    // HUD: a player pausing to work out where the next gate is should not have
    // the gates disappear when they pause. `settings` opened from that pause
    // keeps them too, since it is the same interruption one screen deeper.
    //
    // **Track Day joins on the same terms** — M23. Its gates are the same
    // volumes wearing the same renderer, and the `paused`/`settings` clause has
    // to ask *both* referees or a paused lap loses the lines it is being timed
    // against.
    // **A Trick Run deliberately shows no gates.** Switchback carries a lap
    // and therefore checkpoints, but nothing in this mode is measured against
    // them (§38.3: lap completion does not end the run, there is no
    // per-checkpoint scoring and no penalty for the safe line), so lighting a
    // cascade of markers would be furniture belonging to a mode the player did
    // not choose — M10's own reason for hiding them in free ride.
    const running = this.challenge.state.phase !== 'idle'
      || this.trackDay.state.phase !== 'idle';
    const timing = state === 'challenge'
      || state === 'trackDay'
      || state === 'results'
      || ((state === 'paused' || state === 'settings') && running);
    this.renderer.setCheckpointsVisible(timing);
    // M42: the launch pads are the free-ride world's own — shown and armed in
    // free ride, shown but disarmed behind its pause and Settings (no ride
    // input), shown on the title, hidden and disarmed in every other mode
    // (`app/launchPadMode.ts`).
    this.applyLaunchPadMode();
    if (!timing) this.renderer.setGhostVisible(false);

    // The pit-in control exists only while there is a session to pit out of.
    // **One slot, two sessions, and the words say which** — M23's pit-in and
    // M38's End run. Both are "the only control in the game that ends a ride
    // from a menu", both are drawn only while there is a session to end, and
    // each names its own: a card offering "Pit in and see your best lap" over
    // a trick score would be M26 Phase 6's vocabulary defect on a button.
    this.menus.setEndSessionAvailable(
      this.canEndTrackDaySession() || this.canEndTrickRun(),
      this.canEndTrickRun() ? TRICK_RUN_END_WORDS : TRACK_DAY_END_WORDS,
    );
    // The Retry beside it exists only inside an attempt, for that same reason:
    // "again" means nothing on a pause taken in a mode with no clock.
    this.menus.setRetryRunAvailable(this.canEndTrickRun());

    // **And the couch's mode switch exists only while there is a couch** — the
    // owner's 2026-08-27 ride. Asked of the seat count rather than of how the
    // session was started, because the seat count is what `switchCouchRide`
    // itself refuses on: two ways of asking the same question is how a control
    // ends up drawn for a session its own handler will not serve.
    //
    // **What it reports is the ride on screen, never `couchRide`** —
    // `couchRideOnScreen` is the one place that answers it, for the same reason
    // `switchCouchRide` asks it there: the door and the control must refuse and
    // offer on identical terms, or a button is drawn that its own handler will
    // not serve.
    const switchable = this.couchSession ? this.couchRideOnScreen() : null;
    // A missing prerequisite changes the mode press into a fresh-course
    // request. Keep it reachable by keyboard, pointer and every claimed pad.
    const blocked = NO_RIDES_BLOCKED;
    const blockReason = this.couchBlockReason();
    this.menus.setPauseCouchRide(state === 'paused' ? switchable : null, blocked, blockReason);
    // **And the same control at the end of a match** — the owner's 2026-08-28
    // ride. `couchRideOnScreen` already knows a results card is a Knockabout
    // one, so this is the same two arguments pointed at the other panel rather
    // than a second opinion about when a couch may change its mind.
    this.menus.setResultsCouchRide(state === 'results' ? switchable : null, blocked, blockReason);

    // **Only two states actually end a run, and they are named rather than
    // derived.** `title` is quitting and `freeRide` is choosing the untimed
    // ride; everything else a player can reach from a challenge — `paused`,
    // and `settings` opened from that pause — is somewhere they are coming
    // back from.
    //
    // This was first written as "not a ride state and not paused", which reads
    // as the same rule and is not: `settings` satisfied it, so checking the
    // volume slider mid-run silently threw the run away and resumed into a
    // dead clock. Naming the two exits leaves no third state to be wrong
    // about, and `tests/m10.spec.ts` walks the settings round trip because
    // that is the path that found it.
    // A Knockabout run ends the moment the player leaves it for anything that
    // is not the results screen or a pause — M14. `lastKnockabout` is cleared
    // with it, which is what makes `buildResultsView` and the retry button able
    // to tell which mode they are looking at.
    if (
      state === 'title' || state === 'freeRide' || state === 'challenge'
      || state === 'trackDay' || state === 'trickRun'
    ) {
      this.lastKnockabout = null;
      this.lastKnockaboutWasRecord = false;
      this.knockaboutSeconds = 0;
      // **And the match's record with it**, beside `lastKnockabout`'s and for
      // its reason — M26 Phase 4. Belt and braces, and named as such: every
      // one of the five mode entrances already calls `clearLastResults`, so no
      // spec can falsify this line, and it is kept only because leaving the
      // mode's *other* record here and not this one would be a difference
      // somebody would later have to explain.
      //
      this.lastMatch = null;
      // **And the referee itself, which stopped being redundant on 2026-08-27.**
      //
      // This line was deliberately absent, and the argument for leaving it out
      // was a good one: the referee's lifecycle had four owners — the four mode
      // entrances — and every path out of a match went through one of them on
      // the way back in, so a fifth could only ever be a guard nothing could
      // falsify. The pause menu's mode switch is the path that argument did not
      // have. It leaves Knockabout by `goTo('freeRide')` and never re-enters a
      // mode, so the match stayed **running** in a free ride — and the HUD's
      // score lane is gated on the referee's phase precisely *because* "a
      // running match only exists inside the mode" was true (`buildHudModel`,
      // q80). It was true because there was one way out.
      //
      // Here rather than in `switchCouchRide` because the rule is this block's
      // rule and always was: a run ends when the player leaves it for something
      // that is not results or a pause. The referee is part of the run.
      this.abandonMatch();
    }

    if ((state === 'title' || state === 'freeRide') && this.challenge.state.phase !== 'idle') {
      this.challenge.abandon();
      this.ghostRecorder.reset();
      this.resultsIn = 0;
      this.pendingSplit = null;
    }

    // A track day ends on exactly the two exits a timed run ends on, and for
    // the same reason: `paused` and the `settings` screen behind it are places
    // the player is coming back from, and every other way out is a decision to
    // stop. `results` is not here because a session reaches it by ending
    // itself — `endTrackDaySession` has already frozen the card.
    if ((state === 'title' || state === 'freeRide') && this.trackDay.state.phase !== 'idle') {
      this.trackDay.abandon();
      this.ghostRecorder.reset();
      this.resultsIn = 0;
      this.pendingLapFlash = null;
    }

    // **And a race, on exactly that argument a third time** — M27 Phase 3. The
    // couch's mode switch leaves a race by `goTo('freeRide')` without
    // re-entering a mode, which is the same path that left a match running in
    // a free ride at M26; the referee is part of the run, so it ends where the
    // run does. Everything downstream gates on the referee's own phase, so a
    // race left armed would keep a countdown on screen in a free ride.
    if ((state === 'title' || state === 'freeRide') && this.race.state.phase !== 'idle') {
      this.race.abandon();
      this.resultsIn = 0;
    }

    // **And a Trick Run, on that argument a fourth time** — M38 §38.3. The
    // couch's mode switch and *New route* both leave by `goTo('freeRide')`
    // without re-entering a mode, which is the path that left a match running
    // in a free ride at M26; the referee is part of the run, so it ends where
    // the run does, and the HUD's own lane is gated on its phase precisely
    // because "a running attempt only exists inside the mode" is true.
    // Nothing is filed: leaving is abandoning (§38.3).
    //
    // **Every other ride, not only `freeRide`** — Phase 5's QA repair. The
    // three blocks above name `title` and `freeRide` because the referees they
    // end belong to worlds that a mode change swaps, and `installLevel` is what
    // ends them on that path. A Trick Run is the first mode whose venue another
    // mode *keeps*: Switchback carries a lap, so **Play next → Race** (and the
    // Track Day, Knockabout and time-trial entrances beside it) reach their own
    // referee without calling `installLevel` at all — and the attempt survived
    // into the next session, drawing its lane over the race's own HUD in every
    // pane. Derived from `RIDE_STATES` rather than re-enumerated, so the day a
    // sixth mode is added it is already covered; `paused`, `settings` and
    // `results` are deliberately outside it, because a paused attempt is one
    // the player is coming back to and a card is the run it froze.
    if ((state === 'title' || (isRideState(state) && state !== 'trickRun'))
      && this.trickRun.phase !== 'idle') {
      this.abandonTrickRun();
      this.resultsIn = 0;
    }

    // M47: a roster change that waited for a session (the tier or the seats
    // changed mid-run) is taken once the session is back at the title or in a
    // free ride, after every referee above has stood down.
    if (state === 'title' || state === 'freeRide') {
      this.reconcileDensityRoster();
      // And a steering chosen mid-run, the same way.
      this.takeSteering();
    }

    // The results panel is filled before it is shown, or the player reads one
    // frame of the previous run's numbers.
    if (state === 'results') this.menus.setResults(this.buildResultsView());

    for (const seat of this.seats) seat.hud?.setVisible(spec.showsHud);
    // The idle quadrant is a HUD element in every sense but the seat, so it
    // comes and goes with the rest of them — and it is re-read here rather
    // than only on a layout change, because the ride it names can change
    // without any seat moving (the pause menu's mode switch).
    this.updateIdlePane();
    this.menus.show(menuScreenFor(state));
    // While a menu is up the pad drives the menu, not the wheel. What stays
    // where it is left on a taught one must be seen at rest again first.
    this.padSource.rearm();
    if (state !== 'settings') this.padSetup = null;
    this.gamepad.setMenuMode(spec.showsMenu);
    // And the on-screen controls leave the screen entirely, which also releases
    // whatever was under a thumb when the menu opened.
    this.updateTouchControls();

    // A rider who is not riding has no dwell timers worth keeping, and coming
    // back to the title must not leave a stale warning behind the card.
    // Every seat: leaving the ride is the world's event, not a rider's.
    if (!spec.acceptsRideInput) for (const seat of this.seats) seat.hudModel.reset();

    // After `menus.show`, so the panel it writes into is the one on screen —
    // and unconditionally, because the suppression flag has to be *cleared*
    // on every other screen as reliably as it is set on this one.
    this.updateCouchPanel();
    this.updateRunning();
  }

  /**
   * A gamepad menu intent.
   *
   * Directions act on the menu's real focus order and controls. The Gamepad
   * API produces no DOM keyboard events, so the browser cannot do that job on
   * its own; discarding these intents left a controller able to ride but unable
   * to choose Start Ride or Settings.
   */
  private handleMenuAction(
    action: 'up' | 'down' | 'left' | 'right' | 'confirm' | 'back',
    device: DeviceId,
  ): void {
    if (this.loadingScreen?.busy) return;
    if (!this.appState.showsMenu) return;
    if (this.answersPadSetup(device)) return;

    // **A claim press is not also a button press** — M25 Phase 5, and the pad's
    // half of the rule the keyboard's half is on `Menus.onKeyDown`. Both read
    // the same predicate: while the claim window is open, a device holding no
    // seat is a person sitting down, not a person choosing something.
    //
    // Only `confirm`. A pad with no seat may still walk the panel and may still
    // press B to leave — the guest is a person in the room, and refusing them
    // the Back button until they have sat down would be the panel arguing with
    // somebody who has decided not to play.
    if (action === 'confirm' && this.claimsFirst(device)) return;

    if (action === 'up' || action === 'down' || action === 'left' || action === 'right') {
      this.menus.navigate(action);
      return;
    }

    // What confirm means depends on the control it lands on, and from M12
    // Phase 4 that is no longer always "click it": the fresh-route panel opens
    // with focus in a text field a pad cannot type into. `ui/menus.ts` owns the
    // answer, because it owns the controls.
    if (action === 'confirm') {
      this.menus.confirm();
      return;
    }

    if (action !== 'back') return;
    if (this.menus.closeTracks()) return;
    if (this.menus.closeOnline()) return;
    // About and licences is a Settings subpanel (M40): B steps back to
    // Settings, never out of it, exactly as Escape and its Back button do.
    if (this.menus.closeAbout()) return;
    if (this.menus.closePadSetup()) return;
    if (this.appState.current === 'settings') this.appState.exitSettings();
    // Back leaves the fresh-route panel, exactly as Escape and the Back button
    // do — the pad's third door out, matching the pause menu's.
    else if (this.appState.current === 'routes') this.closeRoutes();
    // And out of the rider chooser, which has exactly one way back for the
    // same reason: a control a device cannot operate is a parity bug.
    else if (this.appState.current === 'riderSelect') this.goTo('title');
    // And out of the two-player join panel — M25 Phase 5's QA repair. Its own
    // comment promised this ("a pad with no seat may still press B to leave")
    // and the branch was never written, so a guest who changed their mind was
    // stuck on the panel with nothing but the mouse. Every openable panel in
    // this game has exactly three doors — its Back button, Escape, and the
    // pad's B — and a missing one is a parity bug rather than a limitation.
    else if (this.appState.current === 'couchJoin') this.goTo('title');
    // `resumeRide()`, not `goTo('freeRide')`. The pad's Back is the third door
    // out of a pause, alongside Escape and the Resume button, and it is the one
    // that was still hard-coded to free ride — so a player who paused a timed
    // run and pressed B lost the run, the clock, and the ghost recording, with
    // no confirmation and nothing on screen to say what had happened.
    else if (this.appState.current === 'paused') this.appState.resumeRide();
  }

  /**
   * Which device's names one seat's first-ride prompts should use — M25
   * Phase 4.
   *
   * **From that seat's own claim when it has one**, because in a couch session
   * the machine-wide answer is wrong for at least one of the two players by
   * construction: with a pad on seat 0 and the keyboard on seat 1, "what has
   * this room been seen using" is `gamepad`, and the guest reading it is
   * looking at a keyboard. A claimed seat knows what is in its player's hands,
   * and nothing else does.
   *
   * Falls back to the machine-wide answer for an unclaimed seat, which is
   * every seat in every single-player session — so this changes nothing until
   * somebody claims something, and `touch` stays reachable exactly where it
   * always was (a touchscreen is never a claimable device, §25.5 Phase 4).
   *
   * The one answer to "which device has this seat", for every line that names
   * a button: `taught` is a controller the player set up, where the words are
   * HOP and CHARGE and never A.
   */
  private promptDeviceFor(index: number): PromptDevice {
    const device = this.router.deviceFor(index);
    if (device === null) {
      return this.promptDevice === 'gamepad' && this.padSource.firstIsTaught ? 'taught' : this.promptDevice;
    }
    const slot = padIndexOf(device);
    if (slot === null) return 'keyboard';
    return this.padSource.isTaught(slot) ? 'taught' : 'gamepad';
  }

  /**
   * Whether this device should be offered on-screen controls at all.
   *
   * Separate from whether they are *showing*, which also depends on what the
   * game is doing. `auto` is two questions because one of them cannot be asked
   * up front: the media query settles a phone and a desktop immediately, and
   * the first real touch settles everything in between — a laptop with a
   * touchscreen, a tablet in a keyboard case, a monitor nobody told us about.
   */
  private get touchWanted(): boolean {
    const mode = this.options.current.touchControls;
    if (mode === 'off') return false;
    if (mode === 'on') return true;
    return (this.coarsePointer?.matches ?? false) || this.touchControls.touchSeen;
  }

  /**
   * Show or hide the on-screen controls, and move the HUD's lanes with them.
   *
   * **The HUD layout follows the controls, not the device.** A player who
   * switches them off on a phone gets the bottom corners back, and a player who
   * forces them on at a desk gets them taken away — either way the speed is
   * never underneath a control that is on screen.
   */
  private updateTouchControls(): void {
    const wanted = this.touchWanted;
    // Only while riding. A menu is a menu on every device: the buttons on it
    // are real buttons, and a throttle floating over the settings list would be
    // a control that does nothing on a screen full of controls that do.
    this.touchControls.setActive(wanted && this.appState.acceptsRideInput);
    // SWING is shown only when the rider is actually carrying a paddle — M14.
    // These controls sit on top of the road the player is reading, which is
    // why even the ones that ship are held back to 0.82 opacity; a fourth
    // circle that does nothing in free ride would be permanent clutter bought
    // for one mode. One expression decides the button, the drawn paddle and
    // the swing legality together, so the three cannot disagree.
    this.touchControls.setSwingVisible(this.paddleEquipped);
    for (const seat of this.seats) seat.hud?.setTouchLayout(wanted);
    // The prompts name the control the player actually has. A touchscreen
    // player told to "hold W" has been told nothing at all — and the pad keeps
    // priority, because somebody holding a pad is using the pad.
    if (!this.gamepad.connected) this.promptDevice = wanted ? 'touch' : 'keyboard';
  }

  /** One writer for the touch section's status line. See `updateGamepadStatus`. */
  private updateTouchStatus(): void {
    const mode = this.options.current.touchControls;
    this.menus.setTouchStatus(
      mode === 'off'
        ? 'disabled'
        : mode === 'on'
          ? 'forced'
          : this.touchWanted
            ? 'shown'
            : 'waiting',
    );
  }

  /**
   * One writer for the controls section's pad status, fed from the current
   * device state rather than from the last transition event.
   *
   * **A seat waiting for a device outranks everything but the off switch** —
   * M25 Phase 4. "Player 2's pad is gone" is the only one of these five a
   * player can be surprised by mid-ride, and reading "gamepad connected"
   * because the *other* pad is still fine would be the game agreeing that
   * nothing had happened. A controller nobody set up (§52) is the whole answer
   * only while no other one works; beside one that does, it is a second sentence.
   */
  private updateGamepadStatus(): void {
    const awaiting = this.router.awaitingSeat;
    const enabled = this.options.current.gamepadEnabled;
    const stranger = this.padSource.strangers > 0, working = this.gamepad.connected;
    this.menus.setStrangers(enabled && stranger, working);
    this.menus.setGamepadStatus(
      !this.options.current.gamepadEnabled
        ? 'disabled'
        : awaiting !== null
          ? 'lost'
          : working
            ? this.taughtRidesSecond() ? 'beside' : stranger ? 'connected-stranger' : 'connected'
            : stranger ? 'unsupported' : 'searching',
      awaiting ?? undefined,
    );
  }

  // ---------------------------------------------------------------------------
  // Any controller — PLANS §52
  // ---------------------------------------------------------------------------

  /** Whether a taught controller is plugged in and a standard one drives the only player instead. */
  private taughtRidesSecond(): boolean {
    if (this.padSource.firstIsTaught || this.router.claimList().some((device) => device !== null)) return false;
    return navigator.getGamepads().some((pad) => pad !== null && pad.connected && this.padSource.isTaught(pad.index));
  }

  /** `again`: the kind of the lesson behind "Set up again". */
  private openPadSetup(again: string | null): void {
    if (!this.options.current.gamepadEnabled) return;
    if (this.appState.current !== 'settings' && !this.goTo('settings')) return;
    const setup = new PadSetup({ taught: INPUT.taughtPad, learn: INPUT.padLearner });
    // One taught through "My controller works, but wrongly" would otherwise never
    // be picked on the first page. The mapping is the third from the end of a kind.
    setup.anyPad = again !== null && again.split('|').at(-3) === 'standard';
    if (!this.menus.openPadSetup(setup)) return;
    this.padSetup = setup;
    // With the claim window open, Enter would take a seat and press nothing.
    this.menus.setSuppressConfirmKeys(false);
  }

  private keepPad(): void {
    const lesson = this.padSetup?.keep() ?? null;
    if (lesson === null || !this.taughtPads.keep(lesson)) return;
    this.usePads();
    // Read once now: until then the source knows no controller, and the line below would say so.
    this.padSource.getGamepads();
    this.menus.closePadSetup();
    this.updateGamepadStatus();
  }

  private usePads(): void {
    this.padSource.setLessons(this.taughtPads.lessons);
    this.menus.setTaughtPads(this.taughtPads.lessons);
  }

  /**
   * Whether a press on this device is an answer to the set-up, and so neither
   * a menu press nor a seat. Only the controller being taught, or all of them
   * while any may be the one: another standard pad keeps B and the menu.
   */
  private answersPadSetup(device: DeviceId): boolean {
    const slot = padIndexOf(device);
    if (this.padSetup === null || slot === null || this.padSetup.say === 'unplugged') return false;
    if (this.padSetup.slot !== null) return this.padSetup.slot === slot;
    if (this.padSetup.anyPad) return true;
    // One taught before is found by its own movement, unless the browser vouches for it.
    return this.padSource.isTaught(slot)
      && navigator.getGamepads().find((pad) => pad?.index === slot)?.mapping !== 'standard';
  }

  // ---------------------------------------------------------------------------
  // Claims — M25 Phase 4 (docs/PLANS.md §25.5)
  // ---------------------------------------------------------------------------

  /**
   * Open the claim window, and make every pad's current buttons stale.
   *
   * The two halves of *fresh press edge after the panel opens* are here in
   * one call because they are one rule: the router refuses claims while the
   * window is shut, and the pad layer refuses to see an already-held button
   * as a press. Either alone would let the button that opened the panel seat
   * a player who has not looked at it yet.
   *
   * Public because Phase 5's join panel and the pause card are what open it;
   * until they exist the QA bridge is the caller, which is what lets Phase 4
   * be proven before the screen that uses it is built.
   */
  beginClaiming(): void {
    this.pausedView.invalidate('bridge');
    this.gamepad.primeAll();
    this.router.openClaims();
  }

  /** Shut the claim window. Claims already made stand; they are session-only. */
  endClaiming(): void {
    this.pausedView.invalidate('bridge');
    this.router.closeClaims();
  }

  /** Every seat's device, indexed by seat. Null for empty *and* for waiting. */
  claimedDevices(): readonly (DeviceId | null)[] {
    return this.router.claimList();
  }

  /** Exchange the claimed devices between seats — the panel's Swap. */
  swapSeatDevices(): boolean {
    this.pausedView.invalidate('bridge');
    return this.router.swap();
  }

  /** Release one seat's device — the panel's Unclaim. */
  unclaimSeat(seat: number): boolean {
    this.pausedView.invalidate('bridge');
    this.requireSeat(seat);
    return this.router.unclaim(seat);
  }

  /** Forget every claim. The end of a couch session, and of `dispose`. */
  clearClaims(): void {
    this.pausedView.invalidate('bridge');
    this.router.clearClaims();
  }

  // ---------------------------------------------------------------------------
  // Two players — M25 Phase 5 (docs/PLANS.md §25.5)
  // ---------------------------------------------------------------------------

  /**
   * Would this device's confirm seat somebody rather than press something?
   *
   * **One predicate, two realisations**, because a confirm becomes a button
   * press in two different places: the pad's goes through `handleMenuAction`,
   * and the keyboard's is produced by the browser itself from a focused
   * `<button>` and can only be stopped by `preventDefault`. Writing the rule
   * twice is how one of them ends up not being updated; writing it once and
   * asking it twice is the version that stays true.
   *
   * And the predicate is the router's own, not a restatement of it: a press is
   * suppressed **exactly when it claims**, so the two can never drift into a
   * press that is swallowed and seats nobody.
   */
  private claimsFirst(device: DeviceId): boolean {
    return this.router.wouldClaim(device);
  }

  /**
   * Whether the title may offer a two-player session, recomputed from scratch.
   *
   * Cheap and idempotent, so every producer of a change simply calls it rather
   * than working out what the answer used to be: a layout change, the pointer
   * kind changing, and the first pad of the session all move it, and none of
   * them should have to know about the others.
   */
  private updateCouchAvailable(): void {
    this.couchAvailable = couchEligible({
      // The canvas's CSS width, not the screen's — it is the thing that gets
      // divided in two, and it is what `beforeFrame` already re-measures.
      viewportWidth: this.renderer.viewport().width,
      finePointer: this.finePointer?.matches ?? false,
      padSeen: this.padEverSeen,
    });
    // One field, two readers — the button and the QA bridge. A predicate
    // evaluated twice is a predicate that can be answered two ways.
    this.menus.setCouchAvailable(this.couchAvailable);
  }

  /**
   * Sit the second rider down and open the claim window — the join panel's
   * arrival, driven from `enterState` rather than from the button.
   *
   * The guest is re-derived here rather than only at boot, because the player
   * may have changed who *they* are since the last visit and q68 says the two
   * riders on one screen are never the same character. `spawnSecondRider`
   * enforces the same rule at its own door, so this is the panel agreeing with
   * the machinery rather than the only thing standing between them.
   */
  private openCouch(): void {
    // **High before anything else happens** — M39 W1 (PLANS §39.6). With a
    // saved Ultra, "entering a couch/multiplayer session uses ordinary High
    // before its first frame", so the session flag rises on the first line,
    // ahead of the guest's rig and the split below; the owner now asks this
    // visit to save High and leave Ultra off after the session ends. Low, Medium and High
    // pass straight through: their ordinary tier does not change here.
    this.multiplayerSession = multiplayerAfter(this.multiplayerSession, 'couch-open');
    this.clearUltraForMultiplayer();
    this.applyRenderTier('couch-open');
    // **Contact goes back on, every time, and that is a decision rather than a
    // consequence** — q81, M26 Phase 2. The owner asked for it about the
    // player: *"contact should reset to on in case players forget it
    // exists… so they're not left wondering later why no contact."* A couch is
    // a place where the person who turned something off is often not the person
    // who came back, and a setting that persists off silently removes a feature
    // from a room that has forgotten it exists. **Do not "improve" this by
    // remembering the setting** — §26.3 and §26.10 both say so, and this is the
    // line they are talking about.
    //
    // Here rather than in `closeCouch` because a session *starts* here: this is
    // the same moment, and the same argument, as the guest being re-derived on
    // the line below rather than only at boot.
    this.setContactEnabled(true);
    // **And the ride goes back to free ride, on the same argument** — M26
    // Phase 5. A session starts here, so what the last one was for is not what
    // this one is for; two people sitting down get the ride with no rules
    // attached, and choosing a fight stays something you do on purpose.
    this.dealRosterFor(DEFAULT_COUCH_RIDE);
    this.couchRide = DEFAULT_COUCH_RIDE;
    // **q68 re-derived for the whole couch** — M27 Phase 1. The player may have
    // changed who *they* are since the last visit, and with four cards the
    // repair is not "move the guest": it is "deal the guests again", because
    // one guest stepping aside can land on another guest.
    const host = this.seats[0].character;
    if (this.guestCharacters.includes(host)) {
      const dealt = guestRoster(host, COUCH_SEATS);
      for (let index = 0; index < this.guestCharacters.length; index += 1) {
        this.guestCharacters[index] = dealt[index];
      }
    }
    if (this.seats.length < 2) this.spawnRider(this.guestCharacterFor(1));
    this.beginClaiming();
    this.growCouch();
    this.updateCouchPanel();
  }

  /**
   * Put out one more chair, if there is room on the couch and a device left to
   * fill it — M27 Phase 1.
   *
   * **The panel offers exactly as many seats as the room can actually fill.**
   * Four cards are drawn whatever happens (`updateCouchPanel` says why), but a
   * *seat* is a rider standing in the world and a pane in the frame, so one is
   * only created when somebody could sit in it. A machine with a keyboard and
   * one pad therefore sees precisely what M25 shipped — two seats, two panes —
   * and a room with three pads sees a third chair appear the moment the second
   * player sits down.
   *
   * Three clauses, and each is refusing a different bad state: past
   * `COUCH_SEATS` is a couch nobody measured, an unclaimed seat already out is
   * the chair this would be duplicating, and no spare device is a chair nobody
   * in the room can take.
   */
  private growCouch(): void {
    if (this.seats.length >= COUCH_SEATS) return;
    if (this.router.claimList().some((device) => device === null)) return;
    if (this.spareDevice() === 'none') return;
    this.spawnRider(this.guestCharacterFor(this.seats.length));
  }

  /**
   * End the couch session: forget the claims, then take the seat away.
   *
   * **Claims first, and the order is load-bearing.** `clearClaims` hands the
   * keyboard back to seat 0 through the router's own repoint; doing it after
   * the seat has gone would mean `removeSeat` doing that work instead, which
   * is a second path to the same state and the one Phase 4's QA pass found
   * broken. One path, taken deliberately.
   */
  private closeCouch(): void {
    this.endClaiming();
    this.clearClaims();
    // **A couch chase ends with the couch** — M39 Part P. The room is stood
    // down and every chair put back in the world before anybody leaves, so a
    // host who was watching when the room broke up is not left hidden in his
    // own solo game.
    if (this.chaseIsCouch) {
      this.chaseRoom.abandon();
      this.releaseChaseSeats();
      this.chaseIsCouch = false;
    }
    // Every guest, not "the" guest: a room that grew to four leaves four rigs
    // and four panes behind, and a loop that ran once would have left two of
    // them standing in a single-player world.
    while (this.seats.length > 1) this.despawnRider();
    // **And the cop with it** — q215: the host goes back to his saved rider
    // and no guest card keeps Officer Dorkins into the next session.
    this.dealRosterFor(DEFAULT_COUCH_RIDE);
    // **The session ends here, after the last guest has gone** — M39 W1. Not
    // before: the frame must be back to one view before ending the session,
    // and the loop above is what takes it there. High stays saved on return.
    this.multiplayerSession = multiplayerAfter(this.multiplayerSession, 'couch-close');
    this.applyRenderTier('couch-close');
    this.updateCouchPanel();
  }

  /**
   * Both seats are held; ride.
   *
   * Refused rather than throwing when they are not, exactly as `AppState.goTo`
   * refuses an illegal transition: the callers are a click and a pad press, and
   * a Start that arrived a frame after a pad went missing deserves to be
   * ignored rather than to end the session with an exception.
   *
   * The seats are reset on the way in so that both riders begin at the spawn
   * the world guarantees, whatever the panel spent its time doing — the
   * promise `spawnSecondRider`'s own note makes about this exact moment.
   */
  private startCouch(): void {
    if (!this.couchReady) return;
    this.endClaiming();
    // **Before the reset, not after.** `resetSeats` stands every seat on its
    // own slot, and standing a rider nobody is steering on a slot only to
    // delete them a line later is work the frame can see.
    this.trimUnclaimedSeats();
    this.resetSeats();
    // **The panel's one branch, and it is a mode entrance rather than a
    // `goTo`** — M26 Phase 5, q78. Knockabout has an entrance for a reason:
    // the discs stand back up, the referee is armed by seat count, and a world
    // with nothing to knock down sends the player to the routes panel instead
    // of into a match with no targets in it. Free ride has none of that and
    // never has.
    //
    // `enterKnockabout` also resets every seat, which this line has just done —
    // idempotent and cheap, and the duplication is preferable to a couch
    // entrance that reaches past the mode's own front door.
    if (this.couchRide === 'knockabout') {
      this.enterKnockabout();
      return;
    }
    // **The race is the same shape one row along** — M27 Phase 3, q78's socket
    // filled. `enterTrackDay` swaps to the circuit, arms the referee by seat
    // count and lays the grid out; reaching past it with a `goTo` would be a
    // race with no rules attached, which is the exact mistake the Knockabout
    // line above exists to avoid.
    if (this.couchRide === 'race') {
      this.enterTrackDay();
      return;
    }
    // **And the fourth ride, on that argument again** — M38 §38.6. A Trick Run
    // brings the park and arms one shared clock for the room; reaching past
    // `enterTrickRun` with a `goTo` would put N riders at the level spawn with
    // nobody keeping score, which is the mistake the two branches above exist
    // to avoid. `startCouch` is the join panel's own door and M27 Phase 5's
    // lesson is that this is the list a new member is most often missing from.
    if (this.couchRide === 'trickRun') {
      this.enterTrickRun();
      return;
    }
    // **And the fifth, the chase** — M39 Part P (§39.6b.3b "The room"). The
    // room is dealt from the rigs the join wheel dressed (the seat wearing
    // Officer Dorkins is the cop), the pack is sized by the rule, every seat
    // is stood on the room's start and the count begins; a `goTo` past
    // `enterChase` would be a chase with nobody keeping it. A world that
    // cannot host one sends the room to the routes panel's `needs-route`
    // line, as the title's entrance does, with every seat kept.
    if (this.couchRide === 'chase') {
      this.enterChase();
      return;
    }
    this.goTo('freeRide');
  }

  /**
   * What is left for an empty seat to be claimed with.
   *
   * **Counted from the devices this machine has and the claims already made**,
   * rather than assumed. The title's entrance is deliberately loose about
   * whether a second device exists (see `app/couch.ts`), so this is where the
   * panel finds out — and a panel that could not say "there is nothing left"
   * would be telling a keyboard-only desktop to press a key that is already
   * spoken for.
   *
   * A pad the player has switched off in the settings screen is not a spare:
   * `padCount` is what the pad layer is *reading*, which is the same thing a
   * claim would need.
   */
  private spareDevice(): CouchSpare {
    const claimed = this.router.claimList();
    const keyboard = this.router.seatFor(KEYBOARD_DEVICE) === null;
    const padsHeld = claimed.filter((device) => device !== null && device !== KEYBOARD_DEVICE).length;
    const pad = this.gamepad.padCount > padsHeld;
    if (keyboard && pad) return 'both';
    if (pad) return 'pad';
    if (keyboard) return 'keyboard';
    return 'none';
  }

  /**
   * Two or more seats are held and nobody is waiting for a controller back.
   * What arms Start.
   *
   * **It counts claims rather than requiring every seat to be full** since
   * M27 Phase 1, and the difference is q95: three players are a session the
   * owner asked for, and a room with a spare pad on the table has an empty
   * chair out (`growCouch`) that nobody is obliged to take. Requiring every
   * *seat* would make Start unreachable for exactly the rooms that have more
   * controllers than people.
   *
   * The awaiting clause is what a dead pad means. A claimed pad that vanishes
   * holds its seat and reopens the window (§25.5 Phase 4), and a room whose
   * fourth player is hunting for batteries is not ready to set off — the same
   * refusal the two-seat rule made by accident, now made on purpose.
   */
  private get couchReady(): boolean {
    if (this.seats.length < 2) return false;
    const claims = this.router.claimList();
    const held = claims.filter((device) => device !== null).length;
    if (held < 2) return false;
    for (let seat = 0; seat < claims.length; seat += 1) {
      if (this.router.isAwaiting(seat)) return false;
    }
    return true;
  }

  /**
   * Take away the chairs nobody sat in, on the way into the ride.
   *
   * **A seat is a pass and a pane**, so an empty one is a quarter of the frame
   * spent on a rider nobody is steering and a quarter of the screen the room
   * cannot see out of. The claims are contiguous from seat 0 by construction
   * (`InputRouter.nextSeatToFill` always fills the lowest free seat), so the
   * unclaimed seats are exactly the ones at the top and dropping them shuffles
   * nobody.
   */
  private trimUnclaimedSeats(): void {
    while (this.seats.length > 1 && this.router.deviceFor(this.seats.length - 1) === null) {
      this.despawnRider();
    }
  }

  /**
   * Step one seat's rider along the roster.
   *
   * **The two cards do the same thing to two different records**, and that
   * difference is the options firewall rather than a special case: seat 0's
   * choice goes into the store, which is the one path that changes a rider and
   * the one path that persists it, and the guest's is written here and nowhere
   * else. Each card steps over the other's pick, so q68 is a property of the
   * control and the panel has no invalid state to recover from.
   */
  private cycleCouchRider(seat: number, delta: 1 | -1): void {
    // **Every other card's pick, not just the one next door** — M27 Phase 1.
    // With four cards the rider to step over is whoever any of the other three
    // is wearing, and a walk that skipped one of them would offer a rider the
    // panel would then have to take away.
    const cards = this.couchCharacters();
    const taken = cards.filter((_, index) => index !== seat);
    // **Officer Dorkins is on the wheel on the chase only, once** — M39 Part
    // P (q215). `cycleSeatCharacter` is `cycleGuest`'s walk with the cop
    // appended last when the room has chosen the chase; `taken` still
    // refuses him to a second card, because q68's distinctness is the
    // roster's rule and he is on the roster now.
    const moved = cycleSeatCharacter(cards[seat] ?? DEFAULT_CHARACTER, taken, delta, this.couchRide);
    if (seat === 0) {
      // **Seat 0's cop is session state, never the options record**: the
      // saved rider is what the player rides alone and what the chooser can
      // offer, and a cop written there would be neither. The rig and the
      // panel move together (§25.5's two places): `hostCop` is the field,
      // `dressSeat` the rig.
      if (moved === 'cop') {
        this.hostCop = true;
        this.dressSeat(this.seats[0], 'cop');
        this.updateCouchPanel();
        return;
      }
      const wasCop = this.hostCop;
      this.hostCop = false;
      if (moved !== this.options.current.character) {
        // Every rider but the cop is playable, and `moved` is not the cop.
        this.options.set({ character: moved as PlayableCharacterId });
      } else if (wasCop) {
        // Back to the saved rider: no option changes, so the rig is put back
        // by hand, with `installCharacter`'s q68 repair of anybody wearing him.
        this.installCharacter(moved);
        this.updateCouchPanel();
      }
      return;
    }
    this.setGuestCharacter(seat, moved);
    // A card may belong to a chair nobody has put out yet (`growCouch`), which
    // is not a reason to refuse the arrow: the choice is remembered and worn
    // the moment that seat is spawned.
    const guest = this.seats[seat];
    if (guest !== undefined) this.dressSeat(guest, moved);
    this.updateCouchPanel();
  }

  /**
   * Who each of the panel's cards is currently showing, seat by seat.
   *
   * **The cards, not the seats** — the panel draws `COUCH_SEATS` of them and
   * only some have riders in the world yet, so this is the list q68 has to be
   * true of on screen. Seat 0 is the options record for the reason
   * `updateCouchPanel` states; the rest are session state.
   */
  /**
   * Who seat 0's card is showing — the options record, or Officer Dorkins
   * while the host holds the cop slot on the chase (q215). The one reader
   * both the panel and the wheel ask, so the card cannot name somebody the
   * rig is not wearing.
   */
  private get hostCharacter(): CharacterId {
    return this.hostCop ? 'cop' : this.options.current.character;
  }

  /**
   * Re-deal the cop for a ride that is not the chase — M39 Part P (q215),
   * **M26's refusal-before-write rule** at every door that leaves the chase:
   * the join panel's chooser, both couch doors (the pause card and the
   * results card), the deferred route build behind them, and the couch's
   * own opening and closing.
   *
   * The whole roster is worked out first and written after, `rosterForRide`
   * doing the dealing: the host goes back to the saved rider he never stopped
   * owning (seat 0's rider is the one that never moves), a guest card holding
   * the cop gets a playable rider nobody else is wearing, and a guest card
   * that took the host's saved rider while he was the cop steps aside for him
   * (q68). Then each change reaches the field and the rig together (§25.5's
   * two places) — and only then does the caller write the ride. Switching
   * *to* the chase leaves the wheel as it stands: the slot is the CPU's until
   * somebody picks him. A no-op whenever no card holds the cop.
   */
  private dealRosterFor(ride: CouchRide): void {
    if (ride === 'chase') return;
    // **What each chair is actually wearing**, the rig over the card where a
    // seat exists (q68 is about who is on screen), so a cop seated by any
    // door is found and re-dealt.
    const cards = this.couchCharacters().map((card, seat) => (
      seat > 0 ? this.seats[seat]?.character ?? card : card
    ));
    if (!cards.includes('cop')) return;
    const start = [...cards];
    if (this.hostCop) start[0] = this.options.current.character;
    const next = rosterForRide(start, ride);
    for (let seat = 1; seat < next.length; seat += 1) {
      if (next.slice(0, seat).includes(next[seat])) {
        next[seat] = guestBeside(next.filter((_, other) => other !== seat));
      }
    }
    if (this.hostCop) {
      this.hostCop = false;
      this.dressSeat(this.seats[0], next[0]);
    }
    for (let seat = 1; seat < next.length && seat < COUCH_SEATS; seat += 1) {
      if (next[seat] === cards[seat]) continue;
      this.setGuestCharacter(seat, next[seat]);
      const guest = this.seats[seat];
      if (guest !== undefined) this.dressSeat(guest, next[seat]);
    }
    this.updateCouchPanel();
  }

  private couchCharacters(): CharacterId[] {
    const cards: CharacterId[] = [this.hostCharacter];
    for (let seat = 1; seat < COUCH_SEATS; seat += 1) cards.push(this.guestCharacterFor(seat));
    return cards;
  }

  /**
   * Draw the join panel from the router and the roster.
   *
   * Called from every producer of a change rather than polled — a claim, a
   * rider step, a state transition — for `updateGamepadStatus`'s reason: one
   * writer, fed from the current state rather than from the last event.
   *
   * **Every seat is described whether or not it exists yet.** The panel's
   * markup is fixed at `COUCH_SEATS` cards, and a view that shrank to match
   * the seat count would leave the later cards showing whatever they said
   * last time — which, on the frame after Back, is "Ready".
   */
  private updateCouchPanel(): void {
    const devices = this.router.claimList();
    const seats: CouchSeatView[] = [];
    for (let index = 0; index < COUCH_SEATS; index += 1) {
      const device = devices[index] ?? null;
      // Asked once and both answers derived from it, so "is it a pad" and
      // "which pad" cannot disagree.
      const pad = device === null ? null : padIndexOf(device);
      seats.push({
        device: device === null ? null : pad === null ? 'keyboard' : 'gamepad',
        // One-based for a player: the browser's pad 0 is the first gamepad.
        padNumber: pad === null ? null : pad + 1,
        awaiting: this.router.isAwaiting(index),
        // **The options record for seat 0, the session field for the guests** —
        // which is the options firewall showing through the panel. It is also
        // the typed answer: `RiderSeat.character` is a `CharacterId`, and the
        // roster the cards cycle contains no cop.
        // Since M39 Part P the cop too, on the chase (q215): seat 0's card
        // reads `hostCharacter`, the options record or the session's cop.
        character: index === 0 ? this.hostCharacter : this.guestCharacterFor(index),
        // **Whether there is a chair here at all** — M27 Phase 1. Four cards
        // are always drawn and a seat exists only when somebody could sit in
        // it (`growCouch`), so the card for a chair that is not out yet says
        // so rather than claiming to be an empty seat waiting for a press.
        seated: index < this.seats.length,
      });
    }
    this.menus.setCouchView({
      seats,
      ready: this.couchReady,
      spare: this.spareDevice(),
      ride: this.couchRide,
      blocked: this.joinBlockedCouchRides(),
      blockReason: this.joinBlockReason(),
    });
    // The keyboard's half of *a claim press is not also a button press*. Asked
    // fresh each time rather than latched, so the flag clears itself the moment
    // the keyboard takes a seat — including when it takes seat 0 and the panel
    // is still open for the guest.
    this.menus.setSuppressConfirmKeys(this.padSetup === null && this.claimsFirst(KEYBOARD_DEVICE));
  }

  /**
   * A device pressed confirm. The router decides whether that means anything.
   *
   * Deliberately not gated on app state here: which screens can seat a player
   * is the *claim window's* answer, and asking it twice — once in the device
   * wiring and once in the router — is how the two come to disagree.
   */
  private claimSeatFor(device: DeviceId): void {
    if (this.loadingScreen?.busy) return;
    if (this.padSetup !== null && (device === KEYBOARD_DEVICE || this.answersPadSetup(device))) return;
    const claimed = this.router.claimPress(device);
    // **Only on the panel, and only after a claim that landed.** A pad
    // rejoining mid-ride comes through here too (§25.5 Phase 4), and a couch
    // that grew a seat because somebody found their controller again would be
    // adding a rider to a running session nobody asked for.
    if (claimed && this.appState.current === 'couchJoin') {
      this.growCouch();
      this.updateCouchPanel();
    }
  }

  /**
   * A pad this layer was reading has stopped being read — unplugged, dropped
   * from the browser's list, or switched off in the settings screen.
   *
   * **The seat is retained, never dissolved** (§25.5 Phase 4). A flat battery
   * is not a decision to leave the game, so the world stops, the status line
   * names the seat that lost its pad, and the claim window reopens so that
   * the same pad or a replacement rejoins by pressing a button. An unclaimed
   * pad leaving is nothing — that is the single-player unplug M9 shipped, and
   * it still just hands the axes back.
   */
  private onPadLost(index: number): void {
    const seat = this.router.noteDeviceLost(padDeviceId(index));
    // `noteDeviceLost` has already run `onClaimsChange`, which is what wrote
    // the status line; nothing more is owed for a pad nobody was holding.
    if (seat === null) return;
    // The lost pad's held Hop is gone; the pose it may have been driving
    // begins its return now rather than on the first step after the claim
    // window closes — M36 §36.5.
    if (seat < this.seats.length) cancelOneFoot(this.seats[seat].oneFoot);
    this.beginClaiming();
    if (this.appState.acceptsRideInput) this.goTo('paused');
  }

  /**
   * One seat's prompt dismiss button, and the seen flag that follows from it.
   *
   * Addressed since M25 Phase 3: each HUD's own button was wired to its own
   * seat at mount, so a guest closing their hint cannot close the player's —
   * and only seat 0's dismissal is written down (`persistSeenPrompts`).
   */
  private dismissPromptFor(seat: RiderSeat): void {
    seat.onboarding.dismiss();
    if (this.ownsTheFrame(seat)) this.persistSeenPrompts();
  }

  /** One flight, told to the name line and to the tricks list as it ends. */
  private noteFlight(seat: RiderSeat, index: number): void {
    const c = seat.controller;
    const listed = index === this.router.keyboardSeat && this.appState.acceptsRideInput;
    if (listed && c.hopped && this.appState.current === 'freeRide') this.trickList.hopped();
    if (!c.touchedDown || c.crashed) return;
    seat.landedTrick = {
      halfTurns: c.spinHalfTurns,
      oneFoot: oneFootQualifiedThisFlight(seat.oneFoot, c.flightIndex),
      held: seat.airPoser.flown(c.flightIndex),
      landing: c.lastLandingQuality,
    };
    if (listed) this.trickList.landed(seat.landedTrick);
  }

  /**
   * The two things free ride says about tricks: the small name of what was
   * just landed, and the list that teaches them. Neither is ever up beside
   * anything else; a name that finds the glass taken is dropped, not kept.
   */
  private updateTrickGlass(seat: RiderSeat, index: number, hudSeconds: number, promptText: string): void {
    const now = this.simTimeSeconds;
    const views = this.renderer.viewCount;
    const landed = seat.landedTrick;
    seat.landedTrick = null;
    const free = this.appState.current === 'freeRide' && !glassBusy(
      seat.hudView, promptText, now < seat.cameraNoticeUntil, seat.hud?.barkShown === true,
    );
    const named = free && views <= TRICK_GLASS.mostOpenPanes;
    if (!named || now >= seat.trickNameUntil) seat.trickName = '';
    if (named && landed !== null) {
      const words = seat.trickLine.words(landed, now);
      if (words !== '') {
        seat.trickName = words;
        seat.trickNameUntil = now + TRICK_LINE.showSeconds;
      }
    }
    seat.hud?.setTrickName(seat.trickName);

    if (index !== this.router.keyboardSeat) {
      seat.hud?.setTrickList(null);
      return;
    }
    this.trickListClear = free ? this.trickListClear + hudSeconds : 0;
    const pane = this.renderer.viewBounds(Math.min(index, views - 1));
    const device = this.promptDeviceFor(index);
    const touch = device === 'touch' || this.touchWanted;
    const pose = seat.renderPose;
    this.trickListView = this.trickList.update(hudSeconds, {
      free: this.trickListClear >= TRICK_GLASS.clearSeconds,
      device,
      buttons: device === 'gamepad'
        ? { hop: 'A', charge: 'LB' }
        : { hop: this.keyFor('hop'), charge: this.keyFor('crouch') },
      curvedWalls: this.firstRamp.curvedWalls,
      ramp: this.trickList.wantsRamp && free
        ? this.firstRamp.way(this.terrain, pose.x, pose.z, this.viewHeading(seat, pose), hudSeconds)
        : null,
      uprightPhone: touch && pane.height > pane.width && pane.width <= TRICK_GLASS.phoneWidth,
      oneLine: views > TRICK_GLASS.mostOpenPanes || pane.height <= TRICK_GLASS.shortPane,
      speed: pose.speed,
    });
    seat.hud?.setTrickList(this.trickListView, device === 'keyboard' ? this.keyFor('trickList') : '');
    if (this.trickList.takeTicksChanged()) this.options.set({ trickTicks: this.trickList.ticks });
  }

  /** The name of the first key an action answers to, or empty. */
  private keyFor(action: BindableAction): string {
    const spec = BINDINGS.find((candidate) => candidate.action === action);
    const code = spec === undefined ? undefined : boundCodes(spec, this.options.current.bindings)[0];
    return code === undefined ? '' : keyLabel(code);
  }

  /** The list's own button, its key, or the pad's select: only from the seat that has it. */
  private toggleTrickList(seat: RiderSeat): void {
    if (seat === this.seats[this.router.keyboardSeat]) this.trickList.toggle();
  }

  /** A new visit to a place: the list opens again, and names are told anew. */
  private arriveForTricks(): void {
    this.firstRamp = new FirstRamp(this.levelPlan);
    this.trickList.arrive(this.firstRamp.here);
    this.trickListClear = 0;
    for (const seat of this.seats) seat.trickLine.reset();
  }

  private persistSeenPrompts(): void {
    // **Seat 0's, always.** Every caller already gates on `ownsTheFrame`; this
    // reads seat 0 directly rather than taking a seat so that there is no way
    // to call it *about* somebody else. A guest's progress through the hints
    // is session state and must never reach the saved record (§25.5).
    const onboarding = this.seats[0].onboarding;
    if (!onboarding.takeSeenChanged()) return;
    this.options.set({ seenPrompts: onboarding.seenPrompts() });
  }

  private handleContextLost(): void {
    this.contextLost = true;
    // A player pause is dropped rather than stacked: after a restore the game
    // should come back on its own, not sit behind a second notice. The state
    // machine refuses the move if there was no ride to pause, which is the
    // right answer at the title screen.
    //
    // **Back to whichever ride was paused.** This said `freeRide` until M10's
    // review: a GPU reset or a laptop waking while the pause card happened to
    // be up would have destroyed a timed run, which is a spectacular thing to
    // lose to an event the player did not cause and cannot avoid.
    if (this.appState.current === 'paused') this.appState.resumeRide();
    this.keyboard.reset();
    // The keyboard's held Hop went with the reset, so the pose it was driving
    // is cancelled with it — M36 §36.5's sixth door. A lost context is the
    // same situation as a blur, arriving through a different event: the level
    // is gone from underneath the pose, and a dwell that kept counting off a
    // key the browser stopped reporting would qualify a gesture nobody held.
    this.cancelOneFootPoses();
    this.contextNotice.show();
    this.updateRunning();
  }

  /**
   * Give the audio thread back while nobody is looking at the page.
   *
   * Distinct from the pause fade, which keeps the graph running and merely
   * silent so that resuming is instantaneous. A hidden tab is not a pause:
   * it can last hours, and holding an audio device open through it is the
   * kind of thing that shows up as a browser-level battery warning rather
   * than as anything the player can hear.
   */
  /**
   * The device's primary pointer changed kind — a tablet leaving its keyboard
   * case, or arriving in one.
   *
   * Worth answering live rather than at boot because the alternative is telling
   * somebody to reload the page, on the one device where reloading loses the
   * ride they were in the middle of.
   */
  private readonly onPointerKindChange = (): void => {
    this.updateTouchControls();
    this.updateTouchStatus();
    // A tablet docked to a keyboard gains a fine pointer without a resize.
    this.updateCouchAvailable();
  };

  /**
   * The player changed `prefers-reduced-motion` while the game was running.
   *
   * Nothing else needs to happen: the target family repaints from the flag, and
   * the brightness step it falls back on is authored to be the whole hit signal
   * on its own (`data/tuning.ts`, `TARGET.struckBrightness`).
   */
  private readonly onReducedMotionChange = (): void => {
    // The target family repaints its materials from the flag.
    this.pausedView.invalidate('reduced-motion');
    this.renderer.setTargetsReducedMotion(this.reducedMotion?.matches ?? false);
    for (const seat of this.seats) seat.natural.still = this.reducedMotion?.matches ?? false;
  };

  private readonly onVisibilityChange = (): void => {
    const hidden = document.visibilityState === 'hidden';
    // A returning tab redraws: nothing assumes the compositor kept a held
    // picture while the page was hidden.
    if (!hidden) this.pausedView.invalidate('visible');
    this.audio.setSuspended(hidden);
    // **A hidden ride is a frozen ride** (M10 QA, F2). The loop used to keep
    // simulating whichever state was live, which meant a timed run's clock
    // advanced while the player could not see it — a fairness defect, not a
    // convenience. The originating state is preserved untouched; only the loop
    // stops, and `setRunning(true)` re-anchors the clock on return so the
    // hidden interval is never replayed as simulation time. The keyboard's own
    // visibility handler has already cleared held input by the time this runs.
    this.pageHidden = hidden;
    this.updateRunning();
    // M42 (Builder D): a returning tab starts the frame-rate counter's window
    // afresh but keeps its readout up (a full `reset()` blinked it out, and
    // moved the touch pill, on every return; the option toggle still resets).
    this.fpsMeter.restartWindow();
  };

  private handleContextRestored(): void {
    // A restored context has a fresh, blank drawing buffer.
    this.pausedView.invalidate('context');
    this.contextLost = false;
    this.contextNotice.hide();
    // Resume is an input-reset moment too, and it also drops any pause press
    // latched while the notice was up — otherwise the restore would instantly
    // re-freeze the game.
    this.keyboard.reset();
    // And the pose with it, on the same terms as the loss above — M36 §36.5.
    this.cancelOneFootPoses();
    this.updateRunning();
  }

  /**
   * The loop runs only when nobody has a reason to stop it. `setRunning`
   * re-anchors the clock on resume itself, so the frozen interval is never
   * replayed as simulation time.
   */
  private updateRunning(): void {
    this.loop.setRunning(this.appState.simulates && !this.contextLost && !this.pageHidden && !this.loadingScreen?.busy);
  }

  /**
   * Collapse both interpolation endpoints onto the controller's state, and
   * snap the camera onto the rider.
   *
   * A reset that left the camera easing would draw several seconds of the
   * rider being chased from wherever they used to be, and a reset that left
   * the previous camera state in the interpolation history would draw one
   * frame smeared across the map.
   */
  private syncPoses(): void {
    for (const seat of this.seats) {
      this.syncSeatPose(seat);
      this.syncCamera(seat);
    }
  }

  /**
   * The rider half, for one seat: collapse the interpolation history onto the
   * controller's current truth and draw it there, so the next frame has no
   * stale endpoint to smear from.
   *
   * **Separated from the camera at M25 Phase 2**, because a second rider made
   * the two halves belong to different people. Collapsing every seat's history
   * because *one* of them respawned would freeze the other's interpolation for
   * a frame — a stutter nobody could explain, on a rider who did nothing.
   */
  private syncSeatPose(seat: RiderSeat): void {
    // Every teleport, reset, respawn and re-dress collapses through here.
    this.pausedView.invalidate('pose');
    seat.rig.resetCrashPose();
    seat.controller.writePose(seat.currentPose);
    seat.natural.reset(seat.controller);
    copyPose(seat.currentPose, seat.previousPose);
    copyPose(seat.currentPose, seat.renderPose);
    // The one-foot pair collapses with the poses and for the same reason —
    // and the rig is told the collapsed value *before* it is posed, the order
    // `renderSeat` keeps (M36 §36.5).
    seat.previousOneFoot = seat.currentOneFoot;
    seat.rig.setTrickPose(seat.currentOneFoot, seat.oneFoot.side);
    mixPoseShares(seat.currentShares, seat.currentShares, 1, seat.previousShares);
    seat.rig.setAirPoses(seat.currentShares, this.simTimeSeconds);
    this.applyNearSolids(seat, seat.renderPose, null);
    seat.rig.apply(seat.renderPose);
  }

  /**
   * Tell one seat's rig what its drawn pose is near (1.4.0 ride fixes,
   * `app/nearSolids.ts`). `drawnAt` is the drawn simulation time, which times
   * the push's ease back off a face — so `advance(n)` draws the same frames
   * every run — or null for a hard reset, which snaps it.
   */
  private applyNearSolids(seat: RiderSeat, pose: EucPose, drawnAt: number | null): void {
    const near = measureNearSolids(this.terrain, pose, this.nearSolids);
    const last = this.nearSolidsDrawnAt.get(seat);
    const seconds = drawnAt === null || last === undefined ? 0 : Math.max(0, drawnAt - last);
    if (drawnAt !== null) this.nearSolidsDrawnAt.set(seat, drawnAt);
    else this.nearSolidsDrawnAt.delete(seat);
    seat.rig.setNearSolids(near.lift, near.faces, near.along, seconds, near.normals);
  }

  /**
   * Both boots back on their pedals, now — M36 §36.5.
   *
   * The hard reset, for the moments a rider is *put* somewhere: a quick
   * reset, a teleport, a world swap, a re-dress. The state, its interpolation
   * pair and the rig's recorded value are all zeroed together so the next
   * frame cannot lerp a foot back from a flight that no longer happened —
   * the same discipline `syncSeatPose` applies to the poses.
   */
  private clearOneFootPose(seat: RiderSeat): void {
    resetOneFoot(seat.oneFoot);
    seat.previousOneFoot = 0;
    seat.currentOneFoot = 0;
    seat.rig.setTrickPose(0, seat.oneFoot.side);
    seat.groundFoot.reset();
    seat.airPoser.reset();
    mixPoseShares(seat.airPoser.shares, seat.airPoser.shares, 1, seat.previousShares);
    mixPoseShares(seat.airPoser.shares, seat.airPoser.shares, 1, seat.currentShares);
    seat.rig.setAirPoses(seat.currentShares, this.simTimeSeconds);
    seat.landedTrick = null;
    // **The two hard resets share one door** — M36 §36.6 riding on §36.5's.
    // Every site that zeroes the pose is a site that *put* the rider
    // somewhere: a quick reset, a teleport, a world swap, a re-dress, a seat's
    // birth. The trick observer's answer to all five is the same as the
    // pose's, so it is latched from the same line rather than from five.
    this.markSeatTeleported(seat);
  }

  /**
   * Remember that this seat was put somewhere — M36 §36.6.
   *
   * Latched rather than acted on, for `seatResetThisStep`'s reason: the
   * teleport happens outside the fixed step (a bridge call, a menu, a world
   * swap), and the referee that has to hear about it is stepped inside one.
   * `stepSeat` spends the flag into the next step's facts and clears it, so a
   * teleport survives exactly as long as it takes to be told, and no longer.
   */
  private markSeatTeleported(seat: RiderSeat): void {
    const index = this.seats.indexOf(seat);
    if (index >= 0 && index < this.seatTeleported.length) this.seatTeleported[index] = true;
  }

  /**
   * Every seat's pose told its level is gone — M36 §36.5.
   *
   * The soft cancel, at the input doors the M25 Phase 4 rule enumerates:
   * blur/visibility, a menu boundary, a layout-changing resize, a lost pad,
   * and race GO. The held level is being cleared underneath the pose by the
   * router; this drops the dwell with it so nothing qualifies off a key the
   * browser stopped reporting, and a foot that is out begins its ordinary
   * return rather than snapping — §36.5 says a cancel *begins recovery*.
   */
  private cancelOneFootPoses(): void {
    for (const seat of this.seats) cancelOneFoot(seat.oneFoot);
  }

  /**
   * Snap one seat's camera onto the rider it follows — M25 Phase 3.
   *
   * Addressed rather than global for the reason the pose sync beside it is:
   * collapsing *every* camera because one rider respawned would freeze the
   * other half's interpolation for a frame, which is a stutter on a rider who
   * did nothing.
   */
  private syncCamera(seat: RiderSeat): void {
    this.pausedView.invalidate('pose');
    seat.chase.reset(this.readChaseInput(seat, seat.currentPose));
    seat.chase.writeState(seat.currentCamera);
    copyChaseCameraState(seat.currentCamera, seat.previousCamera);
    copyChaseCameraState(seat.currentCamera, seat.renderCamera);
    this.snapSeatView(seat, seat.currentPose);
  }

  /**
   * The style a seat of this character rides on *right now* — M29 S2 and S7.
   *
   * The one place in this file that reads `rideStyleFor`, and every writer
   * of a style goes through it: the five births and dressings and the F4
   * re-dress in `applyTuning`. The roster decides who gets a style; the
   * Drunkard's numbers are read off the live store on every call, so a
   * dressing after a slider was moved installs the numbers the panel shows
   * rather than the shipped record — the independent QA pass found the
   * chooser quietly resetting a zeroed weave to 0.03 and a 20 m stumble
   * spacing to 110 on the way back to him. Eleven reads per dressing, and a
   * dressing is rare; `applyTuning` runs on every slider move and would
   * rather do the same eleven than hold a second copy that can go stale.
   */
  private rideStyleFromStore(character: CharacterId): RideStyle {
    return rideStyleFor(character, {
      weaveHeading: this.tuning.get('DRUNK.weaveHeading'),
      weaveRateA: this.tuning.get('DRUNK.weaveRateA'),
      weaveRateB: this.tuning.get('DRUNK.weaveRateB'),
      weaveSpeedFloor: this.tuning.get('DRUNK.weaveSpeedFloor'),
      weaveSpeedFull: this.tuning.get('DRUNK.weaveSpeedFull'),
      weaveFadeRate: this.tuning.get('DRUNK.weaveFadeRate'),
      stumbleEvery: this.tuning.get('DRUNK.stumbleEvery'),
      stumbleSeconds: this.tuning.get('DRUNK.stumbleSeconds'),
      stumbleRate: this.tuning.get('DRUNK.stumbleRate'),
      stumbleRoll: this.tuning.get('DRUNK.stumbleRoll'),
      stumbleYaw: this.tuning.get('DRUNK.stumbleYaw'),
    });
  }

  /**
   * Push the current tuning values into the systems that own them.
   *
   * Called once at construction and on every change, rather than polled every
   * frame — the store notifies, so nothing has to ask.
   */
  private applyTuning(): void {
    // Lighting, camera and Ultra values change the paused picture (F4's
    // panel, `?wobble=`, the bridge's `tuning.set`): release a held view.
    this.pausedView.invalidate('tuning');
    this.renderer.applyLighting({
      exposure: this.tuning.get('LIGHTING.exposure'),
      sunIntensity: this.tuning.get('LIGHTING.sunIntensity'),
      hemisphereIntensity: this.tuning.get('LIGHTING.hemisphereIntensity'),
    });
    // The fifteen live Ultra values (F4's `ULTRA.*`, M39) travel the same
    // road as the lighting above: read here as plain numbers, pushed to the
    // renderer, which owns what they mean. Pushed whatever the tier, so an
    // Ultra switched on later starts from the panel's values rather than the
    // table's; the renderer only acts on them while Ultra is drawing.
    this.renderer.setUltraTuning(readUltraLive((path) => this.tuning.get(path)));
    this.renderer.setUltraPixelBudget(this.tuning.get('ULTRA.pixelBudget'));
    this.renderer.setMaxPixelRatio(this.tuning.get('RENDER.maxPixelRatio'));
    this.loop.setMaxStepsPerFrame(this.tuning.get('SIMULATION.maxStepsPerFrame'));

    this.pushCameraTuning();

    // Developer tuning reaching the controller, exactly as `liveTuning.ts`
    // says it was always meant to from M2. This is not the options firewall
    // being bent: player options are a separate mechanism that stays out of
    // `simulation/` (invariant 5). Pushed on change rather than polled, so the
    // controller reads plain numbers and stays trivially unit-testable.
    const controllerTuning = {
      maxLeanPitch: this.tuning.get('EUC.maxLeanPitch'),
      leanResponseSeconds: this.tuning.get('EUC.leanResponseSeconds'),
      leanRateLimit: this.tuning.get('EUC.leanRateLimit'),
      leanToAccel: this.tuning.get('EUC.leanToAccel'),
      brakeAuthority: this.tuning.get('EUC.brakeAuthority'),
      dragCoefficient: this.tuning.get('EUC.dragCoefficient'),
      rollingResistanceScale: this.tuning.get('TERRAIN.rollingResistanceScale'),
      curbImpactPerMetre: this.tuning.get('TERRAIN.curbImpactPerMetre'),
      // The rate is deliberately absent: only paths registered in
      // `LIVE_TUNABLES` may be read here, and a knob for how fast a correction
      // eases is not one a rider needs. It keeps the value it was built with.
      wallStandoff: this.tuning.get('TERRAIN.wallStandoff'),
      suspensionFrequencyHz: this.tuning.get('TERRAIN.suspensionFrequencyHz'),
      suspensionDamping: this.tuning.get('TERRAIN.suspensionDamping'),
      maxReverseSpeed: this.tuning.get('EUC.maxReverseSpeed'),
      reverseSteerTravelRelative: this.tuning.get('EUC.reverseSteerTravelRelative'),
      yawRateLow: this.tuning.get('EUC.yawRateLow'),
      yawRateHigh: this.tuning.get('EUC.yawRateHigh'),
      carveSpeed: this.tuning.get('EUC.carveSpeed'),
      yawFalloffExponent: this.tuning.get('EUC.yawFalloffExponent'),
      maxLateralG: this.tuning.get('EUC.maxLateralG'),
      // The give at speed (M30 Phase 2). `carveGripFullSpeed` is deliberately
      // absent, for the same reason the lean schedule's two speed anchors are:
      // this map may only carry paths `LIVE_TUNABLES` registers, and that
      // anchor is absolute on purpose so a `?mph=` build cannot move it. It
      // keeps `defaultEucTuning()`'s value.
      carveGripTopG: this.tuning.get('EUC.carveGripTopG'),
      carveGripExponent: this.tuning.get('EUC.carveGripExponent'),
      technicalTurnBonusG: this.tuning.get('EUC.technicalTurnBonusG'),
      technicalTurnFadeSpeed: this.tuning.get('EUC.technicalTurnFadeSpeed'),
      technicalTurnSteerStart: this.tuning.get('EUC.technicalTurnSteerStart'),
      technicalTurnSteerFull: this.tuning.get('EUC.technicalTurnSteerFull'),
      turnTechniqueResponseSeconds: this.tuning.get('EUC.turnTechniqueResponseSeconds'),
      gentleTurnTorsoTwist: this.tuning.get('EUC.gentleTurnTorsoTwist'),
      technicalTurnUpperBodyRollFactor: this.tuning.get(
        'EUC.technicalTurnUpperBodyRollFactor',
      ),
      rollResponseSeconds: this.tuning.get('EUC.rollResponseSeconds'),
      riderUpperBodyRollFactor: this.tuning.get('EUC.riderUpperBodyRollFactor'),
      // The lean schedule's top share, live because the owner's ride decides
      // it (q115). Its two speed anchors — `carveLeanSpeed` and
      // `carveLeanFullSpeed` — are deliberately absent for the reason every
      // other unregistered field is: this map only carries paths that exist in
      // `LIVE_TUNABLES`, and everything it omits keeps the value
      // `defaultEucTuning()` gave the controller. Both anchors are absolute
      // rather than a share of the top speed, so a `?mph=` build must not be
      // able to move them (M30 Phase 3, `docs/PLANS.md` §30.3).
      carveLeanShareTop: this.tuning.get('EUC.carveLeanShareTop'),
      // The settle's three panel constants (M30 Phase 3b). `carveLeanHoldRate`
      // is absent for the same reason as the two speed anchors above: this map
      // may only carry paths `LIVE_TUNABLES` registers — `LiveTuning.get`
      // throws at boot on any other — and the gate's floor is not a number a
      // ride has an opinion about. It keeps `defaultEucTuning()`'s value.
      carveLeanSettleIn: this.tuning.get('EUC.carveLeanSettleIn'),
      carveLeanSettleOut: this.tuning.get('EUC.carveLeanSettleOut'),
      carveLeanSwingRate: this.tuning.get('EUC.carveLeanSwingRate'),
      maxRiderPitch: this.tuning.get('EUC.maxRiderPitch'),
      riderCruisePitchFactor: this.tuning.get('EUC.riderCruisePitchFactor'),
      riderAccelerationPitchGain: this.tuning.get('EUC.riderAccelerationPitchGain'),
      riderPitchResponseSeconds: this.tuning.get('EUC.riderPitchResponseSeconds'),
      wheelPitchFactor: this.tuning.get('EUC.wheelPitchFactor'),
      riderLookIntoTurn: this.tuning.get('EUC.riderLookIntoTurn'),
      riderSlopeLeanFactor: this.tuning.get('EUC.riderSlopeLeanFactor'),
      groundTiltPitchFollow: this.tuning.get('TERRAIN.groundTiltPitchFollow'),
      groundTiltRollFollow: this.tuning.get('TERRAIN.groundTiltRollFollow'),
      hopLaunchSpeed: this.tuning.get('EUC.hopLaunchSpeed'),
      hopCompressSeconds: this.tuning.get('EUC.hopCompressSeconds'),
      hopChargeHeightBonus: this.tuning.get('EUC.hopChargeHeightBonus'),
      airYawFactor: this.tuning.get('EUC.airYawFactor'),
      pedalStrikeDecel: this.tuning.get('EUC.pedalStrikeDecel'),
      landingImpactReference: this.tuning.get('EUC.landingImpactReference'),
      landingSpeedLossPerScore: this.tuning.get('EUC.landingSpeedLossPerScore'),
      wobbleMasterGain: this.tuning.get('EUC.wobbleMasterGain'),
      wobbleDampingAggressive: this.tuning.get('EUC.wobbleDampingAggressive'),
      wobbleDampingSmooth: this.tuning.get('EUC.wobbleDampingSmooth'),
      wobbleFootCorrectionDamping: this.tuning.get('EUC.wobbleFootCorrectionDamping'),
      wobbleMaxYaw: this.tuning.get('EUC.wobbleMaxYaw'),
      wobbleMaxRoll: this.tuning.get('EUC.wobbleMaxRoll'),
      wobbleFrequencyHz: this.tuning.get('EUC.wobbleFrequencyHz'),
      wobbleFrequencyAtCrashHz: this.tuning.get('EUC.wobbleFrequencyAtCrashHz'),
      wobbleSurfaceGain: this.tuning.get('EUC.wobbleSurfaceGain'),
      // The diagnostic probe rides this bridge like everything else, and that
      // is the whole reason it works: `installLevel` builds a *new*
      // `EucController` on every world swap and replays this method onto it, so
      // a switch that wrote to the controller would be lost the moment the
      // player opened a fresh route. Written into the live-tuning store, it
      // survives the swap (M13 Phase 0).
      wobbleProbeMetres: this.tuning.get('EUC.wobbleProbeMetres'),
      wobbleProbeEnergy: this.tuning.get('EUC.wobbleProbeEnergy'),
      hazardShallowEnergy: this.tuning.get('EUC.hazardShallowEnergy'),
      hazardShallowSpeedCost: this.tuning.get('EUC.hazardShallowSpeedCost'),
      hazardDeepEnergy: this.tuning.get('EUC.hazardDeepEnergy'),
      hazardDeepSpeedCost: this.tuning.get('EUC.hazardDeepSpeedCost'),
      hazardCrashSpeed: this.tuning.get('EUC.hazardCrashSpeed'),
      powerComfortSpeed: this.tuning.get('EUC.powerComfortSpeed'),
      // Live since M30 Phase 0 so `?mph=` can scale the whole ladder, as M16
      // did by hand; the pair are one shape and must move together.
      powerLimitSpeed: this.tuning.get('EUC.powerLimitSpeed'),
      powerSlopeLoad: this.tuning.get('EUC.powerSlopeLoad'),
      powerTiltBackLoad: this.tuning.get('EUC.powerTiltBackLoad'),
      tiltBackLeanBack: this.tuning.get('EUC.tiltBackLeanBack'),
      obstacleCrashSpeed: this.tuning.get('EUC.obstacleCrashSpeed'),
      // The max-speed cutout (M20). Live for the reason the ragdoll's switch
      // below is: the owner removed this feature once for being annoying, and
      // the gate is his own ride — so the edge, the ramp and the whole
      // feature's on/off have to move under him without a rebuild.
      overspeedBeepShare: this.tuning.get('EUC.overspeedBeepShare'),
      cutoutSpeedShare: this.tuning.get('EUC.cutoutSpeedShare'),
      cutoutHoldSeconds: this.tuning.get('EUC.cutoutHoldSeconds'),
      cutoutEnabled: this.tuning.get('EUC.cutoutEnabled'),
      crashRecoverSpeedFactor: this.tuning.get('EUC.crashRecoverSpeedFactor'),
      crashRecoverAutoSeconds: this.tuning.get('EUC.crashRecoverAutoSeconds'),
      // The ragdoll's owner A/B switch and the knobs his ride will judge it
      // by (M15). On the store rather than the controller for the diagnostic
      // probe's reason above: `installLevel` builds a fresh controller and
      // replays this method onto it.
      ragdollEnabled: this.tuning.get('EUC.ragdollEnabled'),
      ragdollDamping: this.tuning.get('EUC.ragdollDamping'),
      ragdollFriction: this.tuning.get('EUC.ragdollFriction'),
      ragdollRestitution: this.tuning.get('EUC.ragdollRestitution'),
      ragdollCurlGain: this.tuning.get('EUC.ragdollCurlGain'),
      ragdollLaunchPop: this.tuning.get('EUC.ragdollLaunchPop'),
      crashWheelFlourishSpeed: this.tuning.get('EUC.crashWheelFlourishSpeed'),
      crashWheelSpinRate: this.tuning.get('EUC.crashWheelSpinRate'),
      softBodyDrag: this.tuning.get('EUC.softBodyDrag'),
    };
    // **Every seat, then the cop.** F4 retunes the physics, not a rider: a
    // developer change that reached one controller and not another would put
    // two riders in one world on two different profiles, which is the silent
    // comparison this notification exists to prevent. Dorkins is a second
    // rider rather than a second ride, and so is seat 1 — the same argument
    // the paddle block below makes, and the one thing M25 Phase 1 left as a
    // singleton after claiming this method looped (§25.5).
    for (const seat of this.seats) {
      seat.controller.setTuning(controllerTuning);
      seat.natural.dress(seat.controller);
      // F4's "Pad lift" (M42): human seats only — the cop holds no pads.
      seat.controller.setLaunchPadVerticalSpeed(this.tuning.get('LAUNCH_PAD.verticalSpeed'));
    }
    // **Except his cutout edge** (2026-09-22). The owner tightened the
    // player's cutout and in the same breath called the chase too easy, so the
    // cop's wheel keeps the pre-change edge his brain's ceiling is a margin
    // under (`CHASE.copCutoutSpeedShare`). Spread last so no shared field can
    // put his wheel's edge below the speed his brain rides to.
    // Every cop of the pack alike (§39.6b.3: one brain and one wheel,
    // differing only in role).
    for (const pursuer of this.pursuers) {
      pursuer.controller.setTuning({ ...controllerTuning, ...COP_WHEEL_TUNING });
    }

    // **The Drunkard's numbers, on the same loop** — M29 safeguard S7. The
    // `DRUNK` group's sliders move a *copy* of `DRUNK_STYLE` built off the
    // store, and it reaches every seat and the cop through `rideStyleFor`,
    // which still decides who gets it: a sober row gets `SOBER_STYLE` whatever
    // numbers arrive, so no control on this panel can put a style on a seat.
    // Every seat, then the cop, for the physics push's reason above; and
    // through this method rather than written to a controller, for the
    // probe's reason — `installLevel` rebuilds every controller on a world
    // swap and replays this, so an override survives a fresh route.
    for (const seat of this.seats) {
      seat.controller.setRideStyle(this.rideStyleFromStore(seat.character));
    }
    for (const pursuer of this.pursuers) pursuer.controller.setRideStyle(this.rideStyleFromStore('cop'));

    // The paddle's live subset — M14. Pushed here rather than read through the
    // tuning table inside the swing, on the pattern the controller above uses:
    // the simulation object holds plain numbers, the composition root owns the
    // registry, and a world swap replays this method onto whatever it built.
    // `hitJolt` and `hitSpeedCost` are deliberately absent — those are read at
    // the moment of a hit in `stepPaddle`, which is once in a while rather than
    // 120 times a second, and reading them there keeps the two values that
    // change *what a hit does* next to the code that does it.
    // The chase's live subset — M18, on the paddle's pattern below and for the
    // same reason: the milestone is decided by one owner ride, and a knob that
    // is not pushed here cannot move during it. `installLevel` builds a fresh
    // brain and referee on every world swap and replays this method onto them,
    // so a value written to either directly would vanish on the next route.
    //
    // `spawnGapMetres`, `riderHitRadius`, `strikeSpeedCost` and
    // `resultsDelaySeconds` are deliberately absent: each is read at the moment
    // it is used — a spawn, a strike, a finish — which is once in a while
    // rather than 120 times a second, and reading them there keeps the value
    // beside the code it decides.
    //
    // `CHASE.escapeSeconds` joined that list at M39 Part P: the referee takes
    // its bell at `arm` (`armChaseRoom` reads it there, as `ChaseRun` read its
    // clock), so a slider moved mid-round applies from the next round.
    const room = this.chaseRoom;
    room.bustRadiusMetres = this.tuning.get('CHASE.bustRadiusMetres');
    room.touchBustMetres = this.tuning.get('CHASE.touchBustMetres');
    room.touchBustClosingSpeed = this.tuning.get('CHASE.touchBustClosingSpeed');
    room.strayLimitMetres = this.tuning.get('CHASE.strayLimitMetres');
    room.strayGraceSeconds = this.tuning.get('CHASE.strayGraceSeconds');
    room.trackerGapMetres = this.tuning.get('CHASE.trackerGapMetres');
    room.trackerHoldSeconds = this.tuning.get('CHASE.trackerHoldSeconds');
    // The pressure director's clocks — the chase pass (§31). The stall speed
    // and gap are deliberately not on the panel: a stall is a fact about a
    // wheel going nowhere, not a taste.
    room.trackerQuietGapMetres = this.tuning.get('CHASE.trackerQuietGapMetres');
    room.trackerQuietSeconds = this.tuning.get('CHASE.trackerQuietSeconds');
    room.trackerRespiteSeconds = this.tuning.get('CHASE.trackerRespiteSeconds');
    room.trackerStallSeconds = this.tuning.get('CHASE.trackerStallSeconds');
    // **The pack's three live rules** (M39 Part P, §2h: F4 rows that move
    // nothing teach distrust). The wake range and the deal's hold are read by
    // the referee every step; the cop's hold (q224) is set at the couch arm
    // itself (`armChaseRoom`), and the solo arm zeroes it (QA r2). The
    // deal's close-pursuit hold is the brain's own close-pursuit line, so one
    // slider moves both (q221 (3)). The other four of the eight are read where
    // they are used: the post stand-off at `installChaseWorld` (so it applies
    // from the next world), the return range, the pack spacing and the return
    // cone at each return and each step, and the couch bell at the arm.
    room.patrolWakeMetres = this.tuning.get('CHASE.patrolWakeMetres');
    room.dealHoldSeconds = this.tuning.get('CHASE.dealHoldSeconds');
    room.pursuitNearMetres = this.tuning.get('CHASE.pursuitNearMetres');
    for (const pursuer of this.pursuers) {
      const brain = pursuer.brain;
      brain.skill = this.tuning.get('CHASE.copSkill');
      brain.lookaheadSeconds = this.tuning.get('CHASE.lookaheadSeconds');
      brain.steerGain = this.tuning.get('CHASE.steerGain');
      brain.steerDamping = this.tuning.get('CHASE.steerDamping');
      brain.throttleGain = this.tuning.get('CHASE.throttleGain');
      brain.cutoutMarginShare = this.tuning.get('CHASE.cutoutMarginShare');
      // Catching up against closing in — the chase pass (§31).
      brain.pursuitNearMetres = this.tuning.get('CHASE.pursuitNearMetres');
      brain.pursuitFarMetres = this.tuning.get('CHASE.pursuitFarMetres');
      brain.hotCorneringMargin = this.tuning.get('CHASE.hotCorneringMargin');
      // These are the controller values the high-speed policy reasons about.
      // Push them instead of importing today's frozen defaults in the brain,
      // so its ceiling and drag feedforward move with both riders on F4.
      brain.driveAcceleration = controllerTuning.leanToAccel
        * Math.sin(controllerTuning.maxLeanPitch);
      brain.dragCoefficient = controllerTuning.dragCoefficient;
      // The braking term, derived exactly as the drive term above is: the
      // authority is per unit of `sin(lean)` and the wheel's brake lean is
      // capped by the same *Force lean*, so both sliders reach the brain's
      // braking belief as they reach the wheel's brake (the chase pass's
      // q124; Codex's M31 QA found the first cut taking the sine from the
      // frozen table, so a retuned lean split the two beliefs 1.94×).
      brain.brakeDeceleration = controllerTuning.brakeAuthority
        * Math.sin(controllerTuning.maxLeanPitch);
      // His wheel's edge, not the player's: the same value his controller was
      // handed above, so belief and machine agree (2026-09-22).
      brain.cutoutSpeedShare = COP_WHEEL_TUNING.cutoutSpeedShare;
      // **And the give's whole schedule** (M30 Phase 2's QA repair). It shipped
      // missing, so *Grip at speed* and *Grip rise shape* reached the cop's
      // wheel through `setTuning` above and never reached his belief about a
      // corner — at the slider's floor, the setting the A/B is ridden at, he
      // believed a 90 m bend held 18 % more than it did. Every field
      // `lateralCeilingG` reads travels, not only Phase 2's three, because
      // `maxLateralG` and `carveSpeed` are sliders too. `carveGripFullSpeed` is
      // not on the panel for the reason stated where `controllerTuning` omits
      // it, so the brain takes the same default the controller keeps.
      brain.yawTuning = controllerTuning;
      brain.lateralCeiling = {
        maxLateralG: controllerTuning.maxLateralG,
        carveSpeed: controllerTuning.carveSpeed,
        carveGripTopG: controllerTuning.carveGripTopG,
        carveGripExponent: controllerTuning.carveGripExponent,
        carveGripFullSpeed: EUC.carveGripFullSpeed,
      };
      brain.corneringMargin = this.tuning.get('CHASE.corneringMargin');
      brain.brakeSafety = this.tuning.get('CHASE.brakeSafety');
      brain.hazardClearanceMetres = this.tuning.get('CHASE.hazardClearanceMetres');
      brain.swingRangeMetres = this.tuning.get('CHASE.swingRangeMetres');
      brain.swingCooldownSeconds = this.tuning.get('CHASE.swingCooldownSeconds');
      // The brain predicts the cop paddle's forward contact time from the same
      // live values the paddle below receives. If F4 retunes the weapon, a
      // head-on swing must not keep leading against the defaults.
      brain.paddleReachMetres = this.tuning.get('PADDLE.reach');
      brain.paddleWindupSeconds = this.tuning.get('PADDLE.windupSeconds');
      brain.paddleActiveSeconds = this.tuning.get('PADDLE.activeSeconds');
      brain.fieldRangeMetres = this.tuning.get('CHASE.fieldRangeMetres');
    }

    // **Every seat's paddle**, because F4 retunes the weapon rather than a
    // wielder — the same argument that gives the cop's paddle the identical
    // numbers three lines down. A loop, so a seat 1 that ever carries one is
    // not left swinging the defaults.
    for (const seat of this.seats) {
      seat.paddle.reach = this.tuning.get('PADDLE.reach');
      seat.paddle.headRadius = this.tuning.get('PADDLE.headRadius');
      seat.paddle.windupSeconds = this.tuning.get('PADDLE.windupSeconds');
      seat.paddle.activeSeconds = this.tuning.get('PADDLE.activeSeconds');
      seat.paddle.recoverSeconds = this.tuning.get('PADDLE.recoverSeconds');
      seat.paddle.startAngle = this.tuning.get('PADDLE.startAngle');
      seat.paddle.sweepRadians = this.tuning.get('PADDLE.sweepRadians');
      seat.paddle.hardKnockShare = this.tuning.get('PADDLE.hardKnockShare');
    }
    // The cop's paddle is the same weapon with the same numbers — M18. Two
    // instances because two wielders cannot share one swing state machine, not
    // because the thing they are holding differs.
    //
    // Read off the tuning table rather than off seat 0's paddle, which is what
    // these seven lines used to copy. Same values by construction — the block
    // above sets that paddle from these very entries — and it stops the cop's
    // weapon depending on a *seat* existing, which is the coupling M25 Phase 1
    // would otherwise have written into the one subsystem it must not disturb.
    //
    // Every slot's paddle, not only the live pack's: they are built once and
    // outlive every world, so a `?cops=` world that leaves a slot empty must
    // not leave its weapon on stale numbers for the next world that fills it.
    for (const parts of this.pursuerParts) {
      const paddle = parts.paddle;
      paddle.reach = this.tuning.get('PADDLE.reach');
      paddle.headRadius = this.tuning.get('PADDLE.headRadius');
      paddle.windupSeconds = this.tuning.get('PADDLE.windupSeconds');
      paddle.activeSeconds = this.tuning.get('PADDLE.activeSeconds');
      paddle.recoverSeconds = this.tuning.get('PADDLE.recoverSeconds');
      paddle.startAngle = this.tuning.get('PADDLE.startAngle');
      paddle.sweepRadians = this.tuning.get('PADDLE.sweepRadians');
      paddle.hardKnockShare = this.tuning.get('PADDLE.hardKnockShare');
    }
    // The match's one number, on the same terms: it is what the owner's Phase 5
    // ride is for, and a knob that is not here cannot move during it.
    this.match.matchKnockdowns = this.tuning.get('KNOCKABOUT.matchKnockdowns');
    // **The race's three, on the same terms** — M27 Phase 3. They are what the
    // owner's Phase 5 ride gate is for, and a knob that is not pushed here
    // cannot move during it. Pushed rather than read by the referee for the
    // reason the match's one is: the store belongs to this layer, and a
    // referee that reached into it would be a second reader of a value the F4
    // panel can move underneath it.
    this.race.laps = this.tuning.get('RACE.laps');
    this.race.countdownSeconds = this.tuning.get('RACE.countdownSeconds');
    this.race.finishGraceSeconds = this.tuning.get('RACE.finishGraceSeconds');

    // The audio layer's live subset, pushed the same way. Balance is what M8's
    // exit question is judged on and balance is judged by ear, so the levels
    // that decide it move on F4 while the game is running rather than only in
    // a rebuild. Player volume is a different mechanism entirely and does not
    // come through here (AGENTS.md invariant 5).
    this.audio.setTuning({
      bedTrim: this.tuning.get('AUDIO.bedTrim'),
      motorPolePairs: this.tuning.get('AUDIO.motorPolePairs'),
      motorIdleLevel: this.tuning.get('AUDIO.motorIdleLevel'),
      motorLoadLevel: this.tuning.get('AUDIO.motorLoadLevel'),
      motorSingLevel: this.tuning.get('AUDIO.motorSingLevel'),
      motorAirLevel: this.tuning.get('AUDIO.motorAirLevel'),
      motorLoadBrighten: this.tuning.get('AUDIO.motorLoadBrighten'),
      regenLevel: this.tuning.get('AUDIO.regenLevel'),
      windLevel: this.tuning.get('AUDIO.windLevel'),
      beepLevel: this.tuning.get('AUDIO.beepLevel'),
      tyreLevel: this.tuning.get('AUDIO.tyreLevel'),
      tiltBackLevel: this.tuning.get('AUDIO.tiltBackLevel'),
      duckTiltBack: this.tuning.get('AUDIO.duckTiltBack'),
      swingLevel: this.tuning.get('AUDIO.swingLevel'),
      hitLevel: this.tuning.get('AUDIO.hitLevel'),
      sirenLevel: this.tuning.get('AUDIO.sirenLevel'),
      overspeedLevel: this.tuning.get('AUDIO.overspeedLevel'),
      // Where every speed curve in the bed saturates — the wheel's own top
      // speed, pushed live since M30 Phase 0 so `?mph=` moves it. At the
      // default it equals the frozen constant and nothing changes.
      speedReference: this.tuning.get('AUDIO.speedReference'),
    });

    // Per-surface response, pushed the same way and for the same reason — and
    // to every seat and the cop for the same reason again: tarmac cannot be
    // one thing under one rider and another thing under the rider beside them.
    // Only the paths the registry actually exposes are read — a surface with
    // no slider keeps its frozen default, and asking `LiveTuning` for a path
    // it does not know about is an error rather than a silent zero.
    for (const id of SURFACE_IDS) {
      const overrides: Record<string, number> = {};
      for (const field of ['rollingResistance', 'grip', 'roughnessAmplitude'] as const) {
        const path = `SURFACES.${id}.${field}`;
        if (this.tuning.specFor(path) !== undefined) overrides[field] = this.tuning.get(path);
      }
      if (Object.keys(overrides).length > 0) {
        for (const seat of this.seats) {
          seat.controller.setSurfaceResponse(id, overrides);
        }
        for (const pursuer of this.pursuers) pursuer.controller.setSurfaceResponse(id, overrides);
      }
    }

    // INSPECTION_CAMERA.orbitRate is read in `step` rather than pushed here:
    // it is consumed once per step, so a pushed copy could only ever be stale.
  }

  // ---------------------------------------------------------------------------
  // The render tier — M39 (PLANS §39.6, `docs/M39_ULTRA.md` §6.3 W1)
  // ---------------------------------------------------------------------------

  /**
   * Bring the renderer's tier in line with the requested quality and the
   * session, then tell the menus what is actually drawing. **Idempotent**:
   * every trigger may call it as often as it likes, and a call that finds
   * nothing to change changes nothing.
   *
   * The resolution is `renderTier.ts`'s and is pure; this method only pushes
   * its answer, in an order that never has the renderer doing two things at
   * once:
   *
   *   1. **Leave Ultra first**, when it is no longer wanted: the intent goes
   *      off and `reconcileUltra` tears Ultra down to exact High *before*
   *      `setQuality` is told anything. Ultra is therefore only ever left to,
   *      and entered from, a renderer that is plainly High — a Settings move
   *      from Ultra to Medium is Ultra → High (the teardown) and then the
   *      High → Medium `setQuality` every player already makes, and
   *      `setQuality` never runs under a live Ultra rig.
   *   2. `setQuality`, **only when the ordinary tier changed** — the
   *      `appliedOrdinary` guard. Session boundaries never change it (a couch
   *      under a saved Ultra is High, as solo Ultra's floor is), so they never
   *      re-run it and never quietly repair `applyTuning`'s pixel-ratio reset
   *      for Low and Medium players (q206, recorded, deliberately not fixed).
   *   3. The Ultra intent on, and `reconcileUltra` — except for `boot` and
   *      `world`, which are followed at once by a `setLevel` that builds
   *      whatever the intent says; reconciling first would build twice.
   *   4. Re-read what the renderer did and publish it (`publishQualityState`)
   *      — skipped likewise before a `setLevel`, whose caller publishes after.
   *
   * **The ordinary path touches no Ultra API.** With Ultra neither wanted
   * now nor at the last call, steps 1 and 3 do nothing and step 4 describes
   * the state without asking the renderer. A `boot` call for an ordinary tier
   * returns at once, so an ordinary player's first `setQuality` stays where
   * it always was: in `applyOptions`, after the first `applyTuning`.
   *
   * **Riding state is untouched by any of it** (§7.1 invariant 4): no
   * `installLevel`, no `placeRider`, no tuning write. A tier change replaces
   * renderer-owned resources and nothing else, which is why `terrainView` is
   * a getter now.
   */
  private applyRenderTier(trigger: RenderTierTrigger): void {
    const resolution = resolveRenderTier({ ...this.renderTierFacts(), refused: false });
    if (trigger === 'boot' && !resolution.wantUltra) return;
    const setLevelFollows = trigger === 'boot' || trigger === 'world';

    if (this.appliedUltraWanted && !resolution.wantUltra) {
      this.renderer.setUltraWanted(false, this.ultraKitOverride);
      this.appliedUltraWanted = false;
      // Unconditional, even before a `setLevel`: leaving must complete before
      // `setQuality` below may run. (No world swap changes the intent today —
      // the request and the session are both unchanged across one — so this
      // never costs a second build in practice.)
      this.renderer.reconcileUltra();
    }
    if (resolution.ordinary !== this.appliedOrdinary) {
      this.renderer.setQuality(resolution.ordinary, this.tuning.get('RENDER.maxPixelRatio'));
      this.appliedOrdinary = resolution.ordinary;
    }
    if (resolution.wantUltra) {
      this.renderer.setUltraWanted(true, this.ultraKitOverride);
      this.appliedUltraWanted = true;
      if (!setLevelFollows) this.renderer.reconcileUltra();
    }
    if (!setLevelFollows) this.publishQualityState();
    // M47: the effective ordinary tier picks the living world's roster. `boot`
    // and `world` choose theirs before `setPopulation`; every other moment
    // switches it live or leaves it waiting for the running session.
    if (!setLevelFollows) this.reconcileDensityRoster();
  }

  /** The session facts `resolveRenderTier` needs, minus what only the renderer knows. */
  private renderTierFacts(): Omit<RenderTierInput, 'refused'> {
    return {
      requested: this.options.current.quality,
      multiplayerSession: this.multiplayerSession,
      presentationOverride: this.presentationOverride !== undefined,
    };
  }

  /**
   * What the renderer says about Ultra now — asked only while Ultra is
   * wanted, so an ordinary player's state is described without a call.
   */
  private ultraLiveState(): UltraLiveState {
    if (!this.appliedUltraWanted) return ULTRA_NOT_WANTED;
    return {
      active: this.renderer.effectiveTier() === 'ultra',
      refusal: this.renderer.ultraReport().refusal,
    };
  }

  /**
   * The requested and effective tiers and why they differ, from the facts
   * and the live renderer (`renderTier.ts:qualityStateFor`) — the one state
   * both menu entrances and the QA bridge are shown.
   */
  private qualityStateNow(): QualityStateView {
    return qualityStateFor(this.renderTierFacts(), this.ultraLiveState());
  }

  /** Hand the menus the current tier state — the title toggle and Settings read it. */
  private publishQualityState(): void {
    this.menus.setQualityState(this.qualityStateNow());
  }

  /** `snapshot().quality` — see `GameSnapshot.quality`. Computed live, never cached. */
  private qualitySnapshot(): GameSnapshot['quality'] {
    const state = this.qualityStateNow();
    return {
      requested: state.requested,
      effective: state.effective,
      reason: state.reason,
      suspension: state.suspension,
      multiplayer: this.multiplayerSession,
      ultraOffered: state.ultraOffered,
      recipe: this.renderer.ultraReport().recipe,
    };
  }

  /**
   * The title's Ultra Graphics toggle.
   *
   * Refused while a multiplayer session owns the frame, so a stray press can
   * never overwrite the saved preference there; otherwise on → `ultra`, off →
   * the ordinary tier the player came from this session, or High
   * (`renderTier.ts:ultraToggleTarget`). Written into the store like every
   * other choice, so `applyOptions` makes the change and records the return
   * tier whichever entrance was used — through `requestQuality`, which says
   * "Loading Ultra graphics…" before the switch freezes the game.
   */
  private toggleUltra(): void {
    if (this.qualitySwitchBusy()) return;
    const next = ultraToggleTarget(
      this.options.current.quality,
      this.ultraReturnTier,
      this.multiplayerSession,
    );
    if (next !== null) this.requestQuality(next);
  }

  // ---------------------------------------------------------------------------
  // The loading notice — M39 follow-up (the owner's rides, 2026-09-25)
  // ---------------------------------------------------------------------------

  /**
   * A quality choice from either menu entrance: the title toggle, or Settings'
   * select (which the pause menu opens too).
   *
   * **A choice that switches Ultra on or off waits for its notice.** The
   * switch is `applyRenderTier`'s synchronous `reconcileUltra` — a world, a
   * sky, an environment light, a far map and every Ultra program in one call,
   * a second or more on a desktop and "a couple of secs" on an iPhone — and
   * made inside the press it froze the game before anything could be drawn,
   * so a player saw a dead button and pressed it again. Now the press writes
   * the busy state ("Loading Ultra graphics…", `aria-busy`), the loop draws
   * `ULTRA_SWITCH_PAINT_FRAMES` frames with it on screen, and only then is
   * the option set (`stepQualitySwitch`). **Since the M47 follow-up a change
   * among Low, Medium and High takes the same path** ("Changing graphics…"):
   * it built unwarmed programs and a new roster inside the press, a measured
   * 170–202 ms hitch. Only a choice the session already draws — leaving a
   * saved Ultra a couch session is drawing as High, say — is set at once
   * (`renderTier.ts:qualitySwitchFor`).
   *
   * **While a switch is in flight the choice is refused**, here and in the
   * menus, so mashing cannot queue a second switch behind the first. The QA
   * bridge's `setOptions` does not come through here: a spec that sets a tier
   * directly still gets it synchronously.
   */
  private requestQuality(to: QualityLevel): void {
    if (this.qualitySwitchBusy()) return;
    const from = this.options.current.quality;
    const direction = qualitySwitchFor({ ...this.renderTierFacts(), requested: to }, this.appliedUltraWanted, this.appliedOrdinary);
    if (direction === null) {
      this.options.set({ quality: to });
      return;
    }
    this.pendingQuality = { from, to };
    this.pendingQualityFrames = ULTRA_SWITCH_PAINT_FRAMES;
    this.qualityResumeRunning = this.loop.isRunning();
    this.menus.setQualityBusy({ direction, from, to });
    this.menus.setLoadingBusy(true);
    this.loadingScreen?.begin('quality', qualityBusyWords({ direction, from, to }).notice,
      'Your ride will continue when the new view is ready.');
    this.loadingScreen?.stage('Preparing the graphics change', 0, 3);
    this.updateRunning();
  }

  /** A switch is waiting to run, or has run and its busy state has not cleared. */
  private qualitySwitchBusy(): boolean {
    return this.pendingQuality !== null || this.qualitySettleFrames > 0 || Boolean(this.loadingScreen?.busy);
  }

  /**
   * One frame of a switch's life, from `beforeFrame`: count the paint frames
   * down, then make the change (the freeze), then hold the busy state
   * `ULTRA_SWITCH_SETTLE_FRAMES` frames more so the presses the browser queued
   * behind the freeze are refused, then clear it.
   *
   * The change is made only if it is still the one that was asked for: a
   * reset in between took it away (`cancelQualitySwitch`), and a couch
   * session opened in between owns the frame, where Ultra is never chosen.
   */
  private stepQualitySwitch(): void {
    const work = this.pendingQuality;
    if (work !== null) {
      if (this.pendingQualityFrames > 0) {
        this.pendingQualityFrames -= 1;
        return;
      }
      this.pendingQuality = null;
      try {
        this.loadingScreen?.stage('Building the new graphics', 1, 3);
        if (this.options.current.quality === work.from && !(work.to === 'ultra' && this.multiplayerSession)) {
          this.options.set({ quality: work.to });
        }
        this.warmThenSettle(() => { this.qualitySettleFrames = ULTRA_SWITCH_SETTLE_FRAMES; });
        this.loadingScreen?.stage('Preparing the first view', 2, 3);
      } catch (error) {
        this.loadingScreen?.fail('The graphics change could not finish. Please reload and try again.', error);
      }
      return;
    }
    if (this.qualitySettleFrames === 0) return;
    this.qualitySettleFrames -= 1;
    if (this.qualitySettleFrames === 0) this.finishLoadingAfterPoll = true;
  }

  /** Drop a switch that has not run yet, and its notice. */
  private cancelQualitySwitch(): void {
    if (this.pendingQuality === null) return;
    this.pendingQuality = null;
    this.pendingQualityFrames = 0;
    this.qualitySettleFrames = 0;
    this.menus.setLoadingBusy(false);
    this.menus.setQualityBusy(null);
    this.loadingScreen?.complete();
    this.menus.recoverFocusAfterLoad();
    this.updateRunning();
    if (this.qualityResumeRunning === false) this.loop.setRunning(false);
    this.qualityResumeRunning = null;
  }

  /** Owner policy, 2026-10-03: a multiplayer visit saves High and leaves Ultra
   * off on return. Enforced at both entrances, including direct QA seat adds. */
  private clearUltraForMultiplayer(): void {
    if (this.options.current.quality === 'ultra') this.options.set({ quality: 'high' });
  }

  /**
   * Push the player's options into the systems that answer to them (M9).
   *
   * **This method is the options firewall in practice.** Every line below
   * takes a value out of the options record and hands a *plain number, string,
   * or boolean* to a presentation system. Nothing receives the record, nothing
   * under `simulation/` is called at all, and the controller's own
   * `setTuning` above is untouched by any of it — read the two methods
   * together and the invariant is visible rather than merely asserted
   * (`src/architecture.test.ts` is what makes it enforced).
   *
   * Note what is *absent*: there is no grip, drag, lean, or authority value
   * here, because the ride is not configurable. Two players' wheels behave
   * identically and every tuning conversation stays free of a "with which
   * options?" clause.
   */
  private applyOptions(options: GameOptions): void {
    // Every options change, A → B → A inside one task included (the record
    // identity check in `admitPausedView` cannot see that one).
    this.pausedView.invalidate('options');
    const previous = this.appliedOptions;
    // **Every push below is guarded, and that is not an optimization.**
    //
    // The options record carries the onboarding's seen flags, so it changes
    // during an ordinary ride — the first time a prompt is satisfied. An
    // unguarded `applyOptions` therefore re-installed the key bindings at that
    // moment, and `KeyboardInput.setBindings` clears held state by design,
    // which cut the throttle from under a rider who was holding it. The
    // symptom was a wheel that hesitated once, a few seconds into somebody's
    // first ride, and nothing anywhere to explain it. Guarding by value is
    // what makes "changing one option touches one system" true rather than
    // merely intended.
    if (previous === null || options.quality !== previous.quality) {
      // Quality: resolution and shadow detail. Both are presentation, and the
      // wheel's ride is bit-identical at every setting. (M47: on a generated
      // world the tier also picks the living world's roster —
      // `applyRenderTier` → `reconcileDensityRoster`.)
      //
      // M39: through the render tier rather than straight to `setQuality`,
      // because the request is no longer always what is drawn (a couch
      // session, an override or a refusal draws High under a saved Ultra).
      // For Low, Medium and High it is the same single `setQuality` call this
      // branch always made — including at boot, after the first
      // `applyTuning`, exactly where it always ran. The toggle's return tier
      // is recorded first, from whichever entrance made the change.
      this.ultraReturnTier = returnTierAfter(
        previous === null ? null : previous.quality,
        options.quality,
        this.ultraReturnTier,
      );
      this.applyRenderTier('options');
    }

    if (
      previous === null
      || options.volumeMaster !== previous.volumeMaster
      || options.volumeSfx !== previous.volumeSfx
      || options.volumeUi !== previous.volumeUi
      || options.volumeMusic !== previous.volumeMusic
    ) {
      this.audio.setVolumes({
        master: options.volumeMaster,
        sfx: options.volumeSfx,
        ui: options.volumeUi,
        music: options.volumeMusic,
      });
    }
    if (previous === null || options.muted !== previous.muted) this.audio.setMuted(options.muted);

    // Rebinding is the data swap `input/bindings.ts` was written for at M1.
    if (previous === null || options.bindings !== previous.bindings) {
      this.keyboard.setBindings(resolveBindings(options.bindings));
    }
    if (previous === null || options.gamepadEnabled !== previous.gamepadEnabled) {
      this.gamepad.setEnabled(options.gamepadEnabled);
      // Disabling never fires `onConnectionChange` — the pad is still on the
      // desk — so the status line is refreshed here as well as on transitions,
      // and the `previous === null` arm doubles as the initial fill (M10 QA,
      // F4: the paragraph was blank until the first connection event).
      this.updateGamepadStatus();
    }
    if (previous === null || options.gamepadDeadZone !== previous.gamepadDeadZone) {
      this.gamepad.setDeadZone(options.gamepadDeadZone);
    }
    if (previous !== null && options.steering !== previous.steering && !this.scoredRideShown()) {
      this.takeSteering();
    }

    if (previous === null || options.touchControls !== previous.touchControls) {
      this.updateTouchControls();
      this.updateTouchStatus();
    }
    if (previous === null || options.touchSwapSides !== previous.touchSwapSides) {
      this.touchControls.setSwapSides(options.touchSwapSides);
    }
    if (previous === null || options.touchScale !== previous.touchScale) {
      // Both halves of the size setting, and they have to move together: the
      // drawn control and the travel it takes to reach full lock. See
      // `TouchInput.setScale`.
      this.touchControls.setScale(options.touchScale);
      this.touch.setScale(options.touchScale);
    }

    if (previous === null || options.fieldOfViewTrim !== previous.fieldOfViewTrim) {
      this.fieldOfViewTrimRadians = THREE.MathUtils.degToRad(options.fieldOfViewTrim);
    }
    if (previous === null || options.speedUnit !== previous.speedUnit) {
      // Every seat: which unit is big is a preference about *reading numbers*,
      // and two halves of one screen disagreeing about it would be a bug
      // rather than a courtesy to the guest.
      for (const seat of this.seats) seat.hudModel.setSpeedUnit(options.speedUnit);
    }

    // **Guarded, and the guard is the point.** This record is rewritten
    // mid-ride whenever a first-ride prompt is satisfied (`persistSeenPrompts`),
    // so an unguarded push would tear the rider down and rebuild it on the
    // frame the player first brakes. `previous === null` is the boot case,
    // where the rig was already built wearing this character above — so the
    // swap is skipped and only the audio voice is (re)stated.
    if (previous !== null && options.character !== previous.character) {
      // **Not while the host holds Officer Dorkins** — M39 Part P, QA r3. The
      // cop seat is session state (q215's two places: `hostCop` and the rig
      // move together), and Settings' "Reset everything to defaults" is
      // reachable from the pause card mid-chase: dressing seat 0 here would
      // put the cop seat in a playable rig while `hostCop` and the room's
      // `chaseCopSeat` still said he was the cop. The record changes and the
      // seat does not; `dealRosterFor` dresses seat 0 from the record at the
      // next door that leaves the chase (the title's included), as it would
      // have for a record that changed before he picked the cop.
      if (!this.hostCop) this.installCharacter(options.character);
      // **The join panel is a reader of this record too** — M25 Phase 5. Seat
      // 0's card names whoever the player has chosen, and the one control that
      // changes it goes through the options store rather than writing the card,
      // exactly as the rider chooser does. Written here rather than at that
      // control so the panel cannot be left stale by a *second* way of changing
      // the character arriving later.
      this.updateCouchPanel();
    }
    if (previous === null || options.character !== previous.character) {
      this.audio.setCrashVoice(crashVoiceFor(options.character));
    }
    // M42 (Builder D): the frame-rate counter. A fresh window either way; off
    // empties and hides seat 0's readout, on shows it once the first window
    // closes (`beforeFrame`).
    if (previous === null || options.showFps !== previous.showFps) {
      this.fpsMeter.reset();
      this.seats[0]?.hud?.setFrameRate('');
    }
    // 1.2.0: the frame rate limit caps drawing only (`app/loop.ts`).
    if (previous === null || options.frameRateLimit !== previous.frameRateLimit) {
      this.loop.setFrameCap(frameRateCap(options.frameRateLimit));
      this.fpsMeter.reset();
    }

    // The settings screen is always resynced: it diffs every write against
    // what is already in the DOM, and it is the one consumer that has to be
    // correct even for a change it did not originate — `M` toggling mute has
    // to move the checkbox.
    this.menus.sync(options);
    this.appliedOptions = options;
  }

  /**
   * Camera tuning has one writer, so the F4 panel cannot partially overwrite
   * the camera with a stale record.
   */
  private pushCameraTuning(): void {
    // The split's own numbers, pushed the way the quality ceiling is: the
    // store belongs to this layer and the renderer is told, never asked. Three
    // since M27 Phase 1 — a gain per frame shape, and one cap for both.
    this.renderer.setSplitFieldOfView(
      this.tuning.get('CAMERA.splitFovGain'),
      this.tuning.get('CAMERA.splitFovCap'),
      this.tuning.get('CAMERA.quadFovGain'),
    );
    // **Every seat's camera** — the Phase 1 follow-up's defect one object
    // along. A camera not reached here would silently ignore every F4
    // override, so one half of the screen would keep the shipped arm and
    // field of view while the owner tuned the other.
    for (const seat of this.seats) seat.chase.setTuning({
      distanceAtRest: this.tuning.get('CAMERA.distanceAtRest'),
      distanceAtSpeed: this.tuning.get('CAMERA.distanceAtSpeed'),
      armHeight: this.tuning.get('CAMERA.armHeight'),
      fovAtRest: this.tuning.get('CAMERA.fovAtRest'),
      // The full speed widening stays: it is the strongest speed cue in the
      // game and the owner explicitly retained it when shake was removed.
      fovAtSpeed: this.tuning.get('CAMERA.fovAtSpeed'),
      // The speed both of the above are fully spent at — the wheel's own top
      // speed, pushed live since M30 Phase 0 so `?mph=` frames 65 as 65
      // rather than as 50. At the default it equals the frozen constant.
      speedReference: this.tuning.get('CAMERA.speedReference'),
      lookAheadSeconds: this.tuning.get('CAMERA.lookAheadSeconds'),
      // NATURAL's frame comes round slowly by itself: the chase keeps close to it.
      yawLagAtRest: seat.natural.on ? 0.06 : this.tuning.get('CAMERA.yawLagAtRest'),
      yawLagAtSpeed: seat.natural.on ? 0.06 : this.tuning.get('CAMERA.yawLagAtSpeed'),
      bankFactor: this.tuning.get('CAMERA.bankFactor'),
      airHeightFollow: this.tuning.get('CAMERA.airHeightFollow'),
      landingDipMax: this.tuning.get('CAMERA.landingDipMax'),
      crashDistance: this.tuning.get('CAMERA.crashDistance'),
    });
  }
}

/**
 * Read one numeric query parameter, or `null` if it is absent or unusable.
 *
 * A query string is the least trustworthy input the game takes — it is typed,
 * pasted, and shared — so a missing parameter, a word, an empty value, an
 * infinity and a `NaN` all have to land on the same "as if it were not there"
 * rather than on a tuning value of `NaN`, which would silently poison every
 * step downstream of it. Anything real is clamped into range instead of being
 * rejected, because a player who types 5 into a 0..1 field means "on".
 */
/**
 * Read `?presentation=baseline|enhanced` — M36 Phase 5's diagnostic override.
 *
 * `undefined` for absent, blank, misspelt and every other value, which is the
 * whole grammar: the selector's own answer is the default and a typo in a
 * diagnostic must start the game rather than replace it with an error page
 * (`level/levels.ts:createLevel`'s rule, one parameter along).
 *
 * The rung ids are written out rather than imported as values because the
 * import is type-only: nothing in `app/` should be able to reach into the
 * presentation ladder and *build* a recipe, and the renderer refuses an id it
 * does not know anyway.
 */
function presentationOverrideFrom(search: string): PresentationRecipeId | undefined {
  const raw = new URLSearchParams(search).get('presentation');
  return raw === 'baseline' || raw === 'enhanced' ? raw : undefined;
}

/**
 * `?cops=1|2|3` — the solo pack's A/B size (M39 Part P, §39.6b.3
 * "Diagnostics"), or undefined.
 *
 * Only the whole numbers a solo room can legally field (`1..CHASE.roomSize −
 * 1`, the referee's own `arm` rule) are read; anything else is ignored rather
 * than clamped, on `presentationOverrideFrom`'s rule that a malformed
 * diagnostic starts the game as shipped instead of guessing what was meant —
 * and an ignored value is not a probe, so it refuses no record.
 */
function copsProbeFrom(search: string): number | undefined {
  const raw = new URLSearchParams(search).get('cops');
  if (raw === null) return undefined;
  const value = raw.trim();
  if (!/^[0-9]$/.test(value)) return undefined;
  const count = Number(value);
  return count >= 1 && count <= CHASE.roomSize - 1 ? count : undefined;
}

function readNumberParam(
  params: URLSearchParams,
  name: string,
  min: number,
  max: number,
): number | null {
  const raw = params.get(name);
  if (raw === null || raw.trim() === '') return null;
  const value = Number(raw);
  if (!Number.isFinite(value)) return null;
  return Math.min(max, Math.max(min, value));
}

/** Which menu each application state puts on screen. */
/**
 * Which recording a rider crashes with.
 *
 * A one-line map rather than the id being passed straight through, because the
 * two vocabularies are allowed to differ: `audio/` declares its own
 * `CrashVoiceId` so it owes nothing to `data/` and stays runnable under
 * `node --test` with no bundler, and two riders could legitimately end up
 * sharing a voice without either type moving.
 */
function crashVoiceFor(id: CharacterId): CrashVoiceId {
  return characterSpec(id).crashVoice;
}

/**
 * The spectator tag's status for an outlaw who is out, or null while he
 * stands or once he escaped at the bell — the four endings a watching pane
 * can carry (`ChaseSpectatorStatus`, q216).
 */
function spectatorStatus(status: OutlawStatus): ChaseSpectatorStatus | null {
  return status === 'caught' || status === 'touched' || status === 'strayed' || status === 'gaveUp'
    ? status
    : null;
}

/**
 * The rig a seat wears — every seat's one door since M39 Part P (§39.6b.3b,
 * q218).
 *
 * **Officer Dorkins in a seat is the cop at full rig** (`createCopRidingRig`):
 * his uniform on his painted-headlamp wheel, every part casting its shadow —
 * the rig `renderCost.test.ts` measures as the seated cop (53 calls, under
 * every playable rig) — and never the pack's 26-call trim, which is a CPU
 * cop's economy and not a person's. `riderLook('cop')` would find the uniform
 * but put it on the standard wheel, which is why the cop is named here rather
 * than falling through. Everybody else is their own look on their own
 * machine, exactly as before.
 */
function rigFor(id: CharacterId): RidingRig {
  return id === 'cop'
    ? createCopRidingRig()
    : createRidingRig(riderLook(id), machineLook(machineForCharacter(id)));
}

/**
 * Fill one contact body from a rider's pose, in place — M26 Phase 1.
 *
 * The controller stores travel as signed speed along a heading, so a contact
 * body's Cartesian velocity is derived here rather than carried on the pose:
 * `EucController.bump` folds a push back into exactly this representation, and
 * deriving it the same way in both places is what makes the round trip through
 * `simulation/contact.ts` mean what it says.
 *
 * Ground plane only. A rider hopping over another one is a case §26.7 leaves
 * to a later phase; today a bump does not care about height, which is the
 * arcade reading and matches every other proximity rule in this game (the
 * touch bust included).
 */
function writeContactBody(
  pose: EucPose,
  body: { -readonly [K in keyof ContactBody]: ContactBody[K] },
): void {
  body.x = pose.x;
  body.z = pose.z;
  body.velocityX = Math.sin(pose.headingY) * pose.speed;
  body.velocityZ = Math.cos(pose.headingY) * pose.speed;
}

/**
 * The escaping rider, as the one thing the cop's paddle can hit — M18.
 *
 * **This is the second implementer `simulation/paddle.ts` was written for.**
 * Its one-entry sphere set plugs into the same generic swept query as
 * `TargetField`; choosing a mirrored swing side changes the path the generic
 * paddle takes, never what kind of thing it is allowed to hit.
 *
 * One volume, moved rather than rebuilt, because there is exactly one quarry
 * and it is somewhere different every step. `live` is what makes the set empty
 * while the rider is down: a cop flailing at a crashed rider on the ground is
 * both unpleasant and pointless — the run is either already over or the strike
 * would land on somebody who cannot answer it.
 */
/**
 * The id every rider-shaped hittable wears, and the one a hit loop tests
 * against — M26 Phase 3.
 *
 * A constant rather than the string literal it replaces in two hit loops,
 * because a paddle's hits arrive as ids and a target that happened to be
 * called `rider` would be scored as a person. Nothing generates it: every
 * placed target's id begins `target-` (`level/generateRoute.ts`,
 * `level/buildPlan.ts`), and `TargetField`'s constructor already refuses
 * duplicates, so the two namespaces cannot meet by accident.
 */
const RIDER_VOLUME_ID = 'rider';

/**
 * One id per seat, so a hit can name *which* rider it found — M37 §37.3.
 *
 * **`PaddleHit` carries `{ id, t }` and nothing else** (`simulation/paddle.ts`),
 * so with a single `rider` id a sweep that reached three people reported three
 * hits nobody could tell apart. Addressing both ends of a strike — which §37.3
 * requires before any of the rest of the pipeline can be written — therefore
 * starts here: the id *is* the victim's name.
 *
 * A namespace under the same word rather than a second concept, and the three
 * neighbourhoods cannot meet:
 *
 *   - every placed target's id begins `target-` (`level/generateRoute.ts`,
 *     `level/buildPlan.ts`), which is what `RIDER_VOLUME_ID` above already
 *     rested on;
 *   - the cop's quarry keeps the bare `rider`, so the chase's single-quarry
 *     path is byte-for-byte what it was (§37.2) and can never be read as a
 *     seat — `riderVolumeSeat` returns −1 for it;
 *   - a seat's id is `rider-<index>` and the indices are the couch's own, so
 *     two seats cannot share one.
 *
 * Built once at module scope because the couch's width is fixed
 * (`COUCH_SEATS`), and looked up through a `Map` rather than by parsing the
 * string: this runs inside the paddle's hit loop, and a `split('-')` there
 * would allocate at 120 Hz to recover a number we already had.
 */
const SEAT_VOLUME_IDS: readonly string[] = Object.freeze(
  Array.from({ length: COUCH_SEATS }, (_unused, seat) => `${RIDER_VOLUME_ID}-${seat}`),
);

const SEAT_VOLUME_SEATS: ReadonlyMap<string, number> = new Map(
  SEAT_VOLUME_IDS.map((id, seat) => [id, seat] as const),
);

/** Which seat this hit found, or −1 for anything that is not a seat's rider. */
function riderVolumeSeat(id: string): number {
  return SEAT_VOLUME_SEATS.get(id) ?? -1;
}

/**
 * What one seat's paddle may reach: the shared disc field, and the rider on
 * the other half of the screen — M26 Phase 3.
 *
 * Two disjoint sets visited in a fixed order, which is the whole of it. That
 * order matters for the reason `Paddle.sweep` sorts its hits at all: a set
 * that visited its members in a different sequence on two runs would make
 * `advance(n)` disagree with itself, and here the sequence is written down
 * rather than inherited from a hash.
 *
 * **One instance, refilled per seat, and that is safe because a paddle keeps
 * no reference to what it swung at.** `Paddle.step` calls `eachNear`
 * synchronously and returns; nothing downstream holds the set. It is
 * `strikePoint`'s rule exactly — a shared scratch is correct while every
 * caller fills it and consumes it inside one statement — and the seats are
 * stepped one at a time.
 */
class SeatHittables implements HittableSet {
  field: HittableSet | null = null;
  rider: HittableSet | null = null;

  eachNear(
    minX: number,
    minY: number,
    minZ: number,
    maxX: number,
    maxY: number,
    maxZ: number,
    visit: (volume: HittableVolume) => void,
  ): void {
    this.field?.eachNear(minX, minY, minZ, maxX, maxY, maxZ, visit);
    this.rider?.eachNear(minX, minY, minZ, maxX, maxY, maxZ, visit);
  }
}

class RiderTarget implements HittableSet {
  private readonly volume: HittableVolume & { x: number; y: number; z: number; radius: number };
  private live = false;

  /**
   * The cop's quarry keeps the bare `rider` by default, which is what makes
   * `copPaddle`'s hit loop unchanged; a seat's quarry is built with its own
   * `rider-<seat>` id (`SEAT_VOLUME_IDS`).
   */
  constructor(id: string = RIDER_VOLUME_ID) {
    this.volume = { id, x: 0, y: 0, z: 0, radius: CHASE.riderHitRadius };
  }

  /** Put it where the rider is. `live` false empties the set for this step. */
  place(x: number, y: number, z: number, radius: number, live: boolean): void {
    this.volume.x = x;
    this.volume.y = y + CHASE.riderHitHeight;
    this.volume.z = z;
    this.volume.radius = radius;
    this.live = live;
  }

  eachNear(
    minX: number,
    minY: number,
    minZ: number,
    maxX: number,
    maxY: number,
    maxZ: number,
    visit: (volume: HittableVolume) => void,
  ): void {
    if (!this.live) return;
    const { volume } = this;
    // The same bounds-grown-by-radius comparison `TargetField` makes, without
    // the grid: one volume needs no broadphase, and the box the paddle hands in
    // is already grown by the head's own radius.
    if (volume.x + volume.radius < minX || volume.x - volume.radius > maxX) return;
    if (volume.y + volume.radius < minY || volume.y - volume.radius > maxY) return;
    if (volume.z + volume.radius < minZ || volume.z - volume.radius > maxZ) return;
    visit(volume);
  }
}

/**
 * Everybody else on the couch, as the things one seat's paddle may hit —
 * M37 §37.3.
 *
 * **`RiderTarget` moved rather than rebuilt, N of them, one per seat.** The
 * single shared quarry it replaces could only ever hold one opponent, which is
 * why the fight was two-shaped however many chairs were out; a set of volumes
 * with `SEAT_VOLUME_IDS`' per-seat ids is the same object N times and the hits
 * come back addressed.
 *
 * **One instance for the whole couch, refilled per attacker**, on
 * `SeatHittables`' own argument: `Paddle.step` calls `eachNear` synchronously
 * and keeps no reference, and the seats are stepped one at a time. The
 * attacker's own volume is skipped rather than emptied, so nobody can hit
 * themselves and no seat's placement has to be undone afterwards.
 *
 * The visiting order is ascending seat index and is written down for
 * `SeatHittables`' reason: `Paddle.sweep` sorts what it is handed, and a set
 * that visited its members in a different sequence on two runs would make
 * `advance(n)` disagree with itself.
 */
class SeatQuarries implements HittableSet {
  private readonly quarries: readonly RiderTarget[] =
    SEAT_VOLUME_IDS.map((id) => new RiderTarget(id));

  /** Whose sweep this is; their own volume is not offered to it. */
  private swinger = -1;

  /** Put one seat's rider where they were when the tick began. */
  place(seat: number, x: number, y: number, z: number, radius: number, live: boolean): void {
    this.quarries[seat]?.place(x, y, z, radius, live);
  }

  /** Nobody is standing in this chair this step. */
  hide(seat: number): void {
    this.quarries[seat]?.place(0, 0, 0, CHASE.riderHitRadius, false);
  }

  aimFor(seat: number): void {
    this.swinger = seat;
  }

  eachNear(
    minX: number,
    minY: number,
    minZ: number,
    maxX: number,
    maxY: number,
    maxZ: number,
    visit: (volume: HittableVolume) => void,
  ): void {
    for (let seat = 0; seat < this.quarries.length; seat += 1) {
      if (seat === this.swinger) continue;
      this.quarries[seat].eachNear(minX, minY, minZ, maxX, maxY, maxZ, visit);
    }
  }
}

/**
 * `1 lap` / `4 laps`, because "1 laps counted" is the kind of thing a results
 * card says once and is remembered for.
 */
function lapCount(laps: number): string {
  return laps === 1 ? '1 lap' : `${laps} laps`;
}

/**
 * One rider's trick tally, formatted for the card — M36 §36.6.
 *
 * A free function beside `raceStandingDetail` and for its reason: it composes
 * nothing but numbers, and the *words* are `ui/menus.ts`'s. Both cards call it
 * so the two cannot print one count four ways, and neither adds anything up:
 * §36.6 asks for counts with short labels and no grand total called a score,
 * and the shortest way to keep that promise is a shape with nowhere to put
 * one.
 */
function tricksCounts(rider: string, tally: TrickTally): TricksCounts {
  return {
    rider,
    cleanLandings: `${tally.cleanLandings}`,
    chargedHops: `${tally.chargedHops}`,
    spinsLanded: `${tally.spinsLanded}`,
    oneFootAirs: `${tally.oneFootAirs}`,
  };
}

/** The same for a Trick Run, whose fourth count is every held air pose and not only the one foot. */
function trickRunCounts(rider: string, book: TrickBookState): TricksCounts {
  return { ...tricksCounts(rider, book.tally), airPoses: `${book.poses}` };
}

/**
 * One book's breakdown as the card's rows — M38 §38.5.
 *
 * **Every figure comes from the referee's attribution**, and the points column
 * adds exactly to the run score by construction: the first **seven** rows are
 * the seven accumulators `TrickBreakdown` publishes — the two rows after them,
 * off-feature flights and crashes, carry counts and an em dash and are
 * deliberately outside the sum — `qualityAdjustment` is the
 * signed difference the landing multipliers and the single rounding made, and
 * `repeatAdjustment` is the signed (never positive) difference coming back to
 * a feature made, and the reason the count beside it
 * is `repeatedFlights` rather than anything this file works out. A card that
 * multiplied a count by a value instead would ignore the multiplier, the
 * forfeits *and* the repeats, which is precisely what §38.4 forbids.
 *
 * The counts beside them are the observer's and deliberately need not agree:
 * a charged hop counted at its launch and lost in the crash that followed is
 * one in the Count column and nothing in the Points column, and the note under
 * the table says how many of those there were.
 *
 * Crashes carry no points and say so with an em dash rather than a zero, which
 * would read as a score of nothing rather than as a row that is not about
 * points at all.
 */
function trickBreakdownRows(book: TrickBookState): ResultsRow[] {
  const points = (value: number): string => `${value > 0 ? '+' : ''}${value}`;
  return [
    { label: 'Clean landings', time: `${book.tally.cleanLandings}`, delta: `${book.breakdown.cleanLandingPoints}`, ahead: false },
    { label: 'Charged hops', time: `${book.tally.chargedHops}`, delta: `${book.breakdown.chargedHopPoints}`, ahead: false },
    { label: 'Spins landed', time: `${book.tally.spinsLanded}`, delta: `${book.breakdown.spinPoints}`, ahead: false },
    { label: 'Air poses', time: `${book.poses}`, delta: `${book.breakdown.posePoints}`, ahead: false },
    { label: 'Two-trick airs', time: '—', delta: `${book.breakdown.bonusPoints}`, ahead: false },
    { label: 'Landing quality', time: '—', delta: points(book.breakdown.qualityAdjustment), ahead: false },
    { label: 'Repeat visits', time: `${book.breakdown.repeatedFlights}`, delta: points(book.breakdown.repeatAdjustment), ahead: false },
    // **A count row, not an adjustment** — M38 q189. Nothing was taken from a
    // total these flights were never in: trick points only ever bank on a
    // flight launched from a park feature, so the honest figure is *how many
    // flights landed tricks somewhere else*, beside an em dash for the reason
    // Crashes carries one. The note under the table says the rule; this row is
    // the number it is about.
    { label: 'No-ramp tricks', time: `${book.breakdown.offZoneFlights}`, delta: '—', ahead: false },
    { label: 'Crashes', time: `${book.crashes}`, delta: '—', ahead: false },
  ];
}

function menuScreenFor(state: AppStateId): MenuScreen {
  if (state === 'title') return 'title';
  if (state === 'paused') return 'pause';
  if (state === 'settings') return 'settings';
  if (state === 'results') return 'results';
  if (state === 'routes') return 'routes';
  if (state === 'riderSelect') return 'riders';
  if (state === 'couchJoin') return 'couch';
  return 'none';
}
