/*! EUC Thrills — (c) 2026 VibezZzCoder — MIT — https://github.com/VibezZzCoder/EUC-thrills */
import * as THREE from 'three';
import { solveRagdollLeg, solveRagdollLimb } from '../shared/ragdollBoot.ts';
import { joinRiderSurface } from './riderJointSurface.ts';
import { drapeRiderHem } from './riderClothDrape.ts';
import { drapeRiderTail, turnRiderHem } from './riderTailDrape.ts';
import {
  createHandPlace, measureWheel, needsBothHands, placeFoot, placeHand, placeKnee, toeDown,
  TRICK_POSE_ORDER, type TrickFit, type TrickShares,
} from './trickPoseTargets.ts';
import { EUC, GROUND_TURN as TURN, RIDER, RIDER_BLOCKOUT, WHEEL, TRICK_POSES } from '../data/tuning.ts';
import { clamp, clamp01, lerp } from '../shared/maths.ts';
import {
  loftGeometry,
  mapUvInto,
  mergeGeometries,
  patchGeometry,
  vAtHeight,
  type LoftProfile,
} from './blockoutKit.ts';
import {
  COOL_RIDER_LOOK,
  type LoftPage,
  type RiderLook,
  type RiderMaterialRole,
  type RiderMaterialSpec,
  type RiderPanelGroup,
  type RiderPatch,
  MOTION_STILL,
} from './riderLook.ts';

/**
 * A rider, blocked out — Cool Rider by default, and from M14.5 whichever
 * character the player chose.
 *
 * Deliberately and visibly temporary geometry — but with **the real joint
 * hierarchy already in place** (docs/PLANS.md 7.2). Hips, knees, ankles,
 * shoulders, elbows, and neck are all `Group`s that a later animation layer
 * rotates; the primitives merely hang off them. That is what makes replacing
 * this with a sculpted, rigged Cool Rider a mesh swap rather than a rewrite,
 * and it is why the silhouette being judged at M2 and M3 is the silhouette
 * that ships.
 *
 * Two details are load-bearing rather than cosmetic:
 *
 *   - **The legs are children of the root, and the torso hangs off the
 *     pelvis.** The root rides with the wheel, so the boots stay planted on
 *     the pedals through any amount of lean. In a hard carve the hips lower,
 *     the inside knee bends farther, and the pelvis counter-rotates so the
 *     shoulders stay near level. Rotating the whole figure as one rigid plank
 *     is both visually exaggerated and unlike the owner's real riding form.
 *   - **The blue is reflective, not merely blue.** It is the character's
 *     single strongest identity cue in five years of reference photographs,
 *     and it is what keeps the rider readable against dark asphalt and in
 *     shadow. There is no environment map yet, so the blockout approximates
 *     retroreflection with low roughness and a small emissive term.
 *
 * The suit is authored far lighter than real black moto gear, for the reason
 * recorded in `data/tuning.ts`: a true near-black crushes under ACES into a
 * silhouette with no form, and form is the entire point of a blockout.
 *
 * **What this file stopped owning at M14.5.** Every cross-section, shade,
 * material and panel moved to `render/riderLook.ts`, one entry per character,
 * and `createPlaceholderRider(look)` builds whichever it is handed. Nothing
 * about the rig moved and nothing about the stance solve changed — that is the
 * point of the split, and it is what made a second character a look rather than
 * a rewrite. `applyStanceReaction` solves joints without naming a rider. Optional surface
 * bands follow the solved joints afterward; they never feed back into IK.
 */

/**
 * Everything the stance solve reads, in one caller-owned object.
 *
 * A parameter list rather than the pose itself, so `render/rider.ts` stays
 * ignorant of `EucPose` and can be handed a stance by anything — and an
 * object rather than eight positional arguments, because M5 took it past the
 * point where a reader could tell which `number` was which. `ridingRig.ts`
 * keeps one of these and fills it in place; nothing here allocates.
 */
export interface StanceInput {
  /** Wheel and lower-body lean. Signed toward +X, the rider's LEFT. */
  rollAngle: number;
  /** Rendered fore-aft action pitch, radians. Positive leans forward. */
  riderPitch: number;
  /**
   * The torso's whole fore-aft hinge before the tuck, radians (M8.6).
   *
   * The rider's own pitch, less the share the machine already took, plus the
   * constant resting tilt — the value the rig used to write straight onto the
   * pelvis. It arrives on the stance instead so that **one file owns
   * `pelvis.rotation.x`**: the tuck hinges the torso and the neck has to give
   * that hinge back, and splitting those two across two modules is how a
   * tucked rider ends up staring at the tyre.
   */
  torsoPitch: number;
  /** Head yaw toward the corner, radians. */
  lookYaw: number;
  /** Gentle-turn torso twist toward the corner, radians. */
  turnTwist: number;
  /** Signed chest-led lateral shift and unsigned reversal compression. */
  transfer: number;
  catchLoad: number;
  /** Signed hard low-speed differential-leg technique blend, -1..1. */
  technicalTurn: number;
  /** Stopped rest-stance blend, 0..1. */
  restFactor: number;
  /**
   * Where the ground plane sits in the rider root's own frame. The root rides
   * the suspension and the ground does not, so this is minus the suspension's
   * current offset.
   */
  groundY: number;
  /** Compression, 0..1: hop preload, air tuck, and landing absorb (M5). */
  crouch: number;
  /**
   * The deliberate held crouch, 0..1 (M8.6).
   *
   * Separate from `crouch` because it is a different pose and not a deeper
   * one: the hips go down *and* the torso hinges forward over the wheel *and*
   * the arms draw back *and* the head cranes up to hold the route. A landing
   * absorb does none of the last three.
   */
  tuck: number;
  /**
   * The attack stance, 0..1 — sustained throttle at speed (M23).
   *
   * Separate from `tuck` for the reason `EucPose.attack` gives: they are two
   * poses that share a hinge, and a rider who crouches inside a long pull is
   * doing both. The joints below add them.
   */
  attack: number;
  /** The hard-carve stance, 0..1 — real roll at real speed (M23). */
  carveStance: number;
  /** Airborne blend, 0..1 (M5). */
  airBlend: number;
  /** The natural steering's hands: swung by a lean, + left, and up in the air (`EucPose.armSwing`). */
  armSwing: number;
  armsUp: number;
  /** True while falling, so the head can look at the landing (M5). */
  falling: boolean;
  /** Pedal-strike overlap, radians, signed by the scraping side (M5). */
  pedalStrike: number;
  /** Experienced-rider foot adjustment currently arresting the wobble, 0..1. */
  wobbleFootCorrection: number;
  /** The machine's current yaw oscillation, radians. Pedal targets follow it. */
  wobbleYaw: number;
  /**
   * The machine's complete local roll, radians. Pedal targets follow it.
   *
   * This is handed over after wobble, stopped-rest lean, and crash lean have
   * been composed on the EUC. Re-deriving only the wobble share here left the
   * stopped pedal-side boot aimed at the wheel's untilted position while the
   * actual pedal moved beneath it.
   */
  pedalRoll: number;
  /**
   * The same oscillation with its amplitude divided out, -1..1 (M13).
   *
   * The boots are phased against the wheel's swing, and *phase* is what that
   * needs rather than the deviation. Carried on the stance rather than
   * recovered by dividing `wobbleYaw` by an amplitude, because that division
   * only has a right answer with the tuning the controller actually ran with,
   * which this module does not have.
   */
  wobbleSway: number;
  /**
   * How hard the rider is fighting the wheel, 0..1 (M13).
   *
   * `wobble` says how far the oscillator has run; this says whether it has run
   * far enough to be an *event*, off the same threshold that names the
   * `wobbling` state. Zero through the small end of a wobble the wheel shows
   * and the rider rides out.
   */
  wobbleFight: number;
  /** How far into a crash the rider is, 0..1 (M6). */
  crash: number;
  /**
   * How far the particle ragdoll owns the body, 0..1 (M15).
   *
   * At zero the five vectors below are never read and every joint solves
   * exactly as it did before the ragdoll existed. Above zero the rig has
   * already placed `rider.root` on the particle frame; what this module adds
   * is the limbs — the ragdoll's hand and foot particles arrive as IK
   * targets for the same two-bone solvers every riding stance uses, so an
   * elbow or a knee can *never* bend backwards no matter what the particles
   * do. The targets are in the rider root's own frame, converted by the rig
   * from the pose's world-space particle block.
   */
  ragdollBlend: number;
  readonly ragdollHead: THREE.Vector3;
  readonly ragdollHandL: THREE.Vector3;
  readonly ragdollHandR: THREE.Vector3;
  readonly ragdollFootL: THREE.Vector3;
  readonly ragdollFootR: THREE.Vector3;
  /** Published physical knee poles and complete presented root frame. */
  readonly ragdollJointPoles: Float32Array;
  readonly ragdollRootWorldPosition: THREE.Vector3;
  readonly ragdollRootWorldQuaternion: THREE.Quaternion;
  readonly ragdollForwardWorld: THREE.Vector3;
  ragdollHeadingY: number;
  /**
   * World up, in the rider root's own frame (M15). The knees bend toward
   * this-plus-forward while the particles own the body, so a rider lying
   * flat folds their knees toward the sky instead of the solver bulging
   * them through the pavement — which is what "bend forward in the root's
   * frame" turns into once the root itself is horizontal.
   */
  readonly ragdollUp: THREE.Vector3;
  /**
   * How far into the backwards-riding stance the rider is, 0..1.
   *
   * Chest opens toward the left shoulder, the head turns to look back over
   * it, the arms come a little wider, and the knees flex deeper. Handed over
   * as the controller's smoothed blend rather than derived from the signed
   * speed, because the *glance during the reverse-confirmation dwell* happens
   * while the wheel is still stationary — a speed-derived stance would skip
   * the check and snap.
   */
  reverse: number;
  /**
   * Where the paddle is pointing, as a yaw offset from the clean heading — M14.
   *
   * Radians, negative toward the rider's right, and it is the simulation's own
   * swing angle rather than a second pose curve that resembles it. The right
   * arm is solved toward this direction so the hand ends up where the paddle
   * already is: `render/paddle.ts` aims the shaft at the swept head position,
   * and this is what stops the arm being left behind by it.
   */
  swingAngle: number;
  /**
   * How committed the arm is to the swing, 0..1.
   *
   * Zero is the ordinary carriage every other term here shapes; one is the arm
   * fully out on the paddle. Blended rather than switched so the arm leaves and
   * rejoins the load-and-lean pose instead of snapping to it, and so a rider
   * carrying a paddle but not swinging looks like a rider carrying a paddle.
   */
  swingBlend: number;
  /**
   * The ride style's sway, -1..1 — M29 (`docs/PLANS.md` §29.4).
   *
   * Already gated by the controller (speed, air, wobble, crash, the
   * invulnerable window), so this module spends it as a plain multiplier on
   * the look's `motion` table and never asks who is riding. Exactly zero on
   * every sober seat, and `MOTION_STILL` on every look but one, so the sway
   * is a double zero for everybody it was not written for.
   */
  styleSway: number;
  /**
   * How far the free foot has left its pedal, 0..1 — M36, §36.5.
   *
   * **The one airborne exception to two-foot contact**, and it arrives as a
   * plain blend rather than as a trick name, a character or an event: this
   * module moves one ankle target and the existing two-bone solve articulates
   * the leg, exactly as it does for the rest stance's grounded foot. Every
   * interior value is a real pose, so entry, hold, release and the return
   * before touchdown are one number moving.
   *
   * Suppressed here by rest, crash and the ragdoll on the same terms as the
   * tuck and the attack stance: a rider standing with a foot down, one coming
   * off the wheel, and one the particles own are all doing something else with
   * their legs. It is **not** on `EucPose`, which is what keeps it out of the
   * controller (physical equality, §36.5) and leaves the cop and the ghost at
   * neutral feet with no fallback to write.
   */
  oneFoot: number;
  /**
   * Which foot that is: +1 the rider's LEFT (+X), -1 their right, 0 neither.
   *
   * A signed scalar, never a character id or a venue name. The released side
   * is one constant for every look (`RIDER_BLOCKOUT.oneFootReleaseSide`,
   * chosen by the clearance sweep), but this channel carries both signs so the
   * sweep can measure the choice rather than assume it.
   */
  oneFootSide: number;
  /**
   * 1 while the free foot is off on the ground (`app/groundFoot.ts`), where it
   * swings out to the side, clear of the wheel from behind. 0 is the air pose.
   */
  oneFootRiding: number;
  /**
   * How far the arms ease out of the balance carriage, 0..1 (owner,
   * 2026-10-10) — `armEaseForSpeed` of the wheel's speed, filled by
   * `ridingRig.ts`. The rest blend eases them on its own, so a constructed
   * rest stance is measured in the pose a stopped rider actually holds; zero
   * leaves every riding pose exactly as it was. Render-only: no occupancy,
   * contact or ragdoll number reads it.
   */
  armEase: number;
  /**
   * How far the right hand is holding something on its grip, 0..1 — the M14
   * paddle (round 2, 2026-10-10). That carry continues the forearm, so the
   * arm keeps the carriage it was authored against by this share. Decided by
   * `ridingRig.ts` from the same frame's swing state *before* this solve; the
   * grip's own visibility is set after it, which left the arm a frame late.
   */
  carry: number;
  /** Sitting and the air poses, 0..1 each, already smoothed. All zero leaves every joint as it was. */
  readonly trick: TrickShares;
  /** The clock the legs tread by in no feet, seconds; it stops with the game. */
  trickSeconds: number;
}

/**
 * The arms' ease at a given wheel speed, m/s, either sign: 1 at a standstill
 * and up to cruising pace, a smoothstep down to 0 by `armEaseGoneAbove`. One curve,
 * owned here, so the player's rig, the cop and every ghost relax alike.
 */
export function armEaseForSpeed(speed: number): number {
  const t = clamp01((Math.abs(speed) - RIDER_BLOCKOUT.armEaseFullBelow)
    / (RIDER_BLOCKOUT.armEaseGoneAbove - RIDER_BLOCKOUT.armEaseFullBelow));
  return 1 - t * t * (3 - 2 * t);
}

export function createStanceInput(): StanceInput {
  return {
    rollAngle: 0,
    riderPitch: 0,
    torsoPitch: 0,
    lookYaw: 0,
    turnTwist: 0,
    transfer: 0, catchLoad: 0,
    technicalTurn: 0,
    restFactor: 0,
    groundY: 0,
    crouch: 0,
    tuck: 0,
    attack: 0,
    carveStance: 0,
    airBlend: 0,
    falling: false,
    pedalStrike: 0,
    wobbleFootCorrection: 0,
    wobbleYaw: 0,
    pedalRoll: 0,
    wobbleSway: 0,
    wobbleFight: 0,
    crash: 0,
    ragdollBlend: 0,
    ragdollHead: new THREE.Vector3(),
    ragdollHandL: new THREE.Vector3(),
    ragdollHandR: new THREE.Vector3(),
    ragdollFootL: new THREE.Vector3(),
    ragdollFootR: new THREE.Vector3(),
    ragdollJointPoles: new Float32Array(12),
    ragdollRootWorldPosition: new THREE.Vector3(),
    ragdollRootWorldQuaternion: new THREE.Quaternion(),
    ragdollForwardWorld: new THREE.Vector3(0,0,1),
    ragdollHeadingY: 0,
    ragdollUp: new THREE.Vector3(0, 1, 0),
    reverse: 0,
    swingAngle: 0,
    swingBlend: 0,
    styleSway: 0,
    oneFoot: 0,
    oneFootSide: 0,
    oneFootRiding: 0,
    armEase: 0,
    armSwing: 0,
    armsUp: 0,
    carry: 0,
    trick: { sit: 0, tuck: 0, grab: 0, noFeet: 0, stretch: 0 },
    trickSeconds: 0,
  };
}

export interface PlaceholderRider {
  readonly root: THREE.Group;
  /**
   * The hip joint. Everything above the waist hangs off it, so this is where
   * the rider's extra lean and fore-aft pitch are applied.
   */
  readonly pelvis: THREE.Group;
  /** Neck joint. Carries the pitch stabilisation and the look into the turn. */
  readonly neck: THREE.Group;
  /**
   * The right hand's attachment point — M14.
   *
   * A named `THREE.Group` on the right elbow rather than the hand *mesh*, so
   * something can be carried without being welded to the glove geometry. It is
   * exposed here rather than found with `root.getObjectByName`, which is a trap
   * this project has already paid for: `render/ghostRider.ts` prefixes every
   * ghost joint with `ghost-` precisely because duplicate names across two rigs
   * made that lookup return the wrong rig's joint and broke twenty-nine browser
   * scenarios.
   *
   * The rider's right is **-X**, so this is the `side < 0` arm.
   */
  readonly grip: THREE.Group;
  /**
   * Articulate the whole stance: hips shift and drop with braking,
   * acceleration, and compression, both legs re-solve to their planted pedals,
   * the inside knee opens through a carve, the striking-side boot is levered
   * up by a scraping pedal, the arms answer load, lean, and air
   * asymmetrically, and the neck keeps the head route-focused while turning it
   * through the turn and dropping it toward a landing.
   *
   * Everything is an offset solved back to the pedals, which is what keeps the
   * boots planted through a carve, a crouch, and a whole flight.
   */
  applyStanceReaction(stance: StanceInput): void;
  /** Clear transported crash poles at fixed-step crash/reset/world boundaries. */
  resetCrashPose(): void;
  dispose(): void;
}

/** Where a limb chain starts, bends, and ends, in the parent's space. */
interface Chain {
  readonly origin: THREE.Vector3;
  readonly target: THREE.Vector3;
  readonly upperLength: number;
  readonly lowerLength: number;
  /** Which way the joint bulges: forward for knees, backward for elbows. */
  readonly bendToward: THREE.Vector3;

}

const DOWN = new THREE.Vector3(0, -1, 0);
const FORWARD = new THREE.Vector3(0, 0, 1);

interface ArticulatedLeg {
  /** +X is rider-left; -X is rider-right. */
  readonly side: number;
  readonly hip: THREE.Group;
  readonly knee: THREE.Group;
  readonly ankle: THREE.Group;
  readonly target: THREE.Vector3;
  lastDrop: number;
  lastShift: number;
  lastSideShift: number;
  lastOpen: number;
  /** How far a scraping pedal has levered this boot up, metres (M5). */
  lastLift: number;
  /** Fore-aft foot repositioning used to arrest a wobble, metres (M6). */
  lastFootAdjust: number;
  /** Last machine yaw/roll used to place this pedal target. */
  lastPedalYaw: number;
  lastPedalRoll: number;
  /**
   * How far THIS foot had left its pedal last frame, 0..1 (M36).
   *
   * The leg's own share of `StanceInput.oneFoot`, so one cached number covers
   * both the amount and the side: a side that flips moves this on both legs.
   * Without it the change-detection early-out below freezes the gesture — the
   * stance's other fields are identical from one airborne frame to the next,
   * which is exactly when the foot is supposed to be moving.
   */
  lastFreed: number;
}

interface ArticulatedArm {
  /** +X is rider-left; -X is rider-right. */
  readonly side: number;
  readonly shoulder: THREE.Group;
  readonly elbow: THREE.Group;
  /**
   * The relaxed hand target, in the pelvis's frame, with the static right-arm
   * asymmetry already baked in. Every reaction below is an offset from this,
   * so no reaction can flatten the arms into a mirrored pair.
   */
  readonly baseTarget: THREE.Vector3;
  /** Scratch target the reaction writes each frame. */
  readonly target: THREE.Vector3;
  /** How far outboard the relaxed hand sits from the centreline, metres. */
  readonly baseSplay: number;
  readonly bendToward: THREE.Vector3;
  /**
   * The eased carriage's hand (owner, 2026-10-10): `baseTarget` moved in,
   * forward and up just far enough for a soft elbow (`easedHandTarget`).
   * `easedSplay` is its outboard distance, so the reactions still offset it.
   */
  readonly easedTarget: THREE.Vector3;
  readonly easedSplay: number;
  /** Scratch elbow direction for an eased frame; `bendToward` is never written. */
  readonly easedBend: THREE.Vector3;
  /** The hand mesh, turned toward palm-to-thigh as the arm eases. */
  readonly hand: THREE.Object3D;
  lastSplay: number;
  lastForward: number;
  lastRise: number;
  /** How committed this arm was to a swing last frame (M14). Right arm only. */
  lastSwing: number;
  lastEase: number;
}

/**
 * The eased hand for a carriage, in the pelvis frame: `armEaseIn` closer to
 * the body, `armEaseForward` further forward, and raised only as far as the
 * shoulder-to-hand distance needs to leave the elbow at `armEaseElbow`
 * interior — never lowered, never past `armEaseRiseMax`. A carriage already
 * bent that far (Trollina's high doodle arms) keeps its height, so every look
 * eases to about the same elbow instead of the same offset. The right elbow
 * (`side < 0`) settles `armEaseElbowRightBend` deeper, so the pair is never a
 * mirror.
 */
function easedHandTarget(shoulder: THREE.Vector3, base: THREE.Vector3, side: number): THREE.Vector3 {
  const upper = RIDER_BLOCKOUT.upperArmLength;
  const lower = RIDER_BLOCKOUT.forearmLength;
  const out = Math.abs(base.x - shoulder.x) - RIDER_BLOCKOUT.armEaseIn;
  const forward = base.z - shoulder.z + RIDER_BLOCKOUT.armEaseForward;
  const drop = base.y - shoulder.y;
  const elbow = RIDER_BLOCKOUT.armEaseElbow - (side < 0 ? RIDER_BLOCKOUT.armEaseElbowRightBend : 0);
  const reach = upper * upper + lower * lower - 2 * upper * lower * Math.cos(elbow);
  const bent = -Math.sqrt(Math.max(0, reach - out * out - forward * forward));
  const y = shoulder.y + Math.min(drop + RIDER_BLOCKOUT.armEaseRiseMax, Math.max(drop, bent));
  return new THREE.Vector3(shoulder.x + Math.sign(side) * out, y, shoulder.z + forward);
}

/**
 * Two-link inverse kinematics.
 *
 * Placing joints by hand-tuned Euler angles produces a limb that *nearly*
 * reaches its target, and the gap between the boot and the pedal is then
 * closed by fudging a length until it looks right — which silently encodes the
 * error into the proportions the final model will be built against. Solving
 * for the bend instead means the boot is on the pedal exactly, and every
 * length in `RIDER_BLOCKOUT` still means what it says.
 *
 * **Allocation-free**, because M3 doubled how often it runs: the two legs
 * re-solve whenever the stance moves and the two arms now do the same, which
 * at 60 Hz is four solves a frame. Fresh vectors and quaternions inside would
 * be a couple of thousand short-lived objects a second — precisely the shape
 * of garbage this file's pose interpolation is preallocated to avoid. The
 * scratch values below are module-level and consumed before the function
 * returns; the results are written into caller-owned quaternions.
 */
const SOLVE_TO_TARGET = new THREE.Vector3();
const SOLVE_DIRECTION = new THREE.Vector3();
const SOLVE_PERPENDICULAR = new THREE.Vector3();
const SOLVE_MIDDLE = new THREE.Vector3();
const SOLVE_AIM = new THREE.Vector3();
const SOLVE_INVERSE = new THREE.Quaternion();
// Ragdoll scratch (M15): root-local targets re-expressed per joint frame.
const RAG_TARGET = new THREE.Vector3();
const SWING_TARGET = new THREE.Vector3();
const RAG_ANKLE = new THREE.Quaternion();
const RAG_LOCAL = new THREE.Quaternion();
const RAG_LEG_HIP = new THREE.Vector3();
const RAG_LEG_FOOT = new THREE.Vector3();
const RAG_ROOT_INVERSE = new THREE.Quaternion();
const RAG_PELVIS_LOCAL_INVERSE = new THREE.Quaternion();
const RAG_PELVIS_WORLD = new THREE.Quaternion();
const RAG_PELVIS_WORLD_INVERSE = new THREE.Quaternion();
const RAG_PELVIS_POSITION = new THREE.Vector3();
const RAG_LEG_SOLVE = new Float64Array(36);

function writeRagLegBasis(at: number, q: THREE.Quaternion): void {
  // The standard rotation-matrix conversion reads the shared orthonormal
  // columns directly; no temporary Matrix4 or scene joint is mutated.
  const m11=RAG_LEG_SOLVE[at],m12=RAG_LEG_SOLVE[at+3],m13=RAG_LEG_SOLVE[at+6];
  const m21=RAG_LEG_SOLVE[at+1],m22=RAG_LEG_SOLVE[at+4],m23=RAG_LEG_SOLVE[at+7];
  const m31=RAG_LEG_SOLVE[at+2],m32=RAG_LEG_SOLVE[at+5],m33=RAG_LEG_SOLVE[at+8],trace=m11+m22+m33;
  if(trace>0){const s=.5/Math.sqrt(trace+1);q.set((m32-m23)*s,(m13-m31)*s,(m21-m12)*s,.25/s);}
  else if(m11>m22&&m11>m33){const s=2*Math.sqrt(1+m11-m22-m33);q.set(.25*s,(m12+m21)/s,(m13+m31)/s,(m32-m23)/s);}
  else if(m22>m33){const s=2*Math.sqrt(1+m22-m11-m33);q.set((m12+m21)/s,.25*s,(m23+m32)/s,(m13-m31)/s);}
  else{const s=2*Math.sqrt(1+m33-m11-m22);q.set((m13+m31)/s,(m23+m32)/s,.25*s,(m21-m12)/s);}
}

function solveChain(
  chain: Chain,
  upperOut: THREE.Quaternion,
  lowerOut: THREE.Quaternion,
): void {
  SOLVE_TO_TARGET.copy(chain.target).sub(chain.origin);
  const reach = SOLVE_TO_TARGET.length();
  if (reach < 1e-9) {
    upperOut.identity();
    lowerOut.identity();
    return;
  }
  SOLVE_DIRECTION.copy(SOLVE_TO_TARGET).multiplyScalar(1 / reach);

  // Distance from the origin to the foot of the perpendicular through the
  // middle joint, along the origin-to-target line.
  const along = Math.min(
    Math.max(
      (chain.upperLength ** 2 - chain.lowerLength ** 2 + reach ** 2) / (2 * reach),
      -chain.upperLength,
    ),
    chain.upperLength,
  );
  const offset = Math.sqrt(Math.max(0, chain.upperLength ** 2 - along ** 2));

  // The bend direction, with any component along the limb removed, so the
  // middle joint sits exactly `offset` away from the line.
  SOLVE_PERPENDICULAR.copy(chain.bendToward)
    .addScaledVector(SOLVE_DIRECTION, -chain.bendToward.dot(SOLVE_DIRECTION));
  if (SOLVE_PERPENDICULAR.lengthSq() < 1e-12) SOLVE_PERPENDICULAR.set(0, 0, 1);
  SOLVE_PERPENDICULAR.normalize();

  SOLVE_MIDDLE.copy(chain.origin)
    .addScaledVector(SOLVE_DIRECTION, along)
    .addScaledVector(SOLVE_PERPENDICULAR, offset);

  upperOut.setFromUnitVectors(
    DOWN,
    SOLVE_AIM.copy(SOLVE_MIDDLE).sub(chain.origin).normalize(),
  );
  // The lower joint is a child of the upper one, so its aim is expressed in
  // the upper joint's frame.
  SOLVE_INVERSE.copy(upperOut).invert();
  lowerOut.setFromUnitVectors(
    DOWN,
    SOLVE_AIM.copy(chain.target).sub(SOLVE_MIDDLE).normalize().applyQuaternion(SOLVE_INVERSE),
  );
}


/** Rider-left is +X, so the outboard side of a limb is +X for the left side. */
function outboardAngle(side: number): number {
  return side > 0 ? 0 : Math.PI;
}
/**
 * Build a rider.
 *
 * The default is Cool Rider, and that default is load-bearing rather than
 * convenience: `render/renderCost.ts`, `render/riderEuc.test.ts`,
 * `render/ghostRider.test.ts` and `tools/rider-views.mjs` all construct a rig
 * with no argument and expect the character every existing baseline was taken
 * against.
 */
export function createPlaceholderRider(look: RiderLook = COOL_RIDER_LOOK, wheelBody?: THREE.Group): PlaceholderRider {
  const root = new THREE.Group();
  root.name = 'rider-blockout';

  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const textures: THREE.Texture[] = [];
  const track = <T extends THREE.BufferGeometry>(geometry: T): T => {
    geometries.push(geometry);
    return geometry;
  };
  const trackMaterial = <T extends THREE.Material>(material: T): T => {
    materials.push(material);
    return material;
  };

  // **Every material here sets `vertexColors`, and every geometry therefore
  // needs a `color` attribute** — the kit writes one on everything it makes and
  // `shaded()` adds one to a stock three geometry. A geometry without it
  // renders pure black under one of these, which is the trap `DESIGN.md` §7c
  // records from the instanced props and the fifth time this project has
  // nearly shipped something too dark. The attribute is a *multiplier*, so 1
  // is exactly the colour authored in `data/tuning.ts` and nothing below
  // changes what those values mean.
  //
  // **One material per distinct spec, keyed by object identity.** A look names
  // six roles, but Cool Rider's jacket and his sleeves are the same garment and
  // point at the same frozen spec — so he still ends up with exactly the five
  // materials he had before looks existed, and the count in `Game.resources()`
  // does not move for a character who did not change.
  //
  // **The look's printed sheet, if it has one** — M23 Phase A1b. One texture
  // per rig over pixels the atlas module memoises, tracked here so it is freed
  // with everything else the rig owns: a shared texture would be disposed out
  // from under the ghost the first time the player changed character.
  const atlas = look.atlas;
  const sheet = atlas === undefined ? null : atlas.build();
  if (sheet !== null) textures.push(sheet);
  // **Asked of the spec, not of the role**, because `materialFor` deduplicates
  // by spec identity: two roles pointing at one frozen spec are one material,
  // and whether it samples the sheet cannot depend on which of them happened
  // to be built first.
  const mapsRole = (role: RiderMaterialRole): boolean => (
    atlas !== undefined
    && atlas.roles.some((mapped) => look.materials[mapped] === look.materials[role])
  );
  /**
   * Fold a part's own texture square onto its page of that sheet.
   *
   * A no-op for a look with no atlas, and for a material that does not sample
   * one — which is every look but Maribel's and most of hers. Where it is not
   * a no-op it is mandatory: geometry keeping the unit square the kit gave it
   * would sample the whole sheet at once. `maribel.test.ts` walks a built rig
   * and asserts that every mesh drawn in a mapped material landed on a page,
   * which is what makes it safe that only patches and extras are paged here —
   * a look that mapped a role a *loft* is drawn in would fail that test rather
   * than ship a rider wearing her own chest print across both legs.
   */
  const paged = (
    geometry: THREE.BufferGeometry,
    role: RiderMaterialRole,
    art?: string,
  ): THREE.BufferGeometry => (
    atlas !== undefined && mapsRole(role) ? mapUvInto(geometry, atlas.region(art)) : geometry
  );

  const built = new Map<RiderMaterialSpec, THREE.MeshStandardMaterial>();
  const materialFor = (role: RiderMaterialRole, override?: RiderMaterialSpec): THREE.MeshStandardMaterial => {
    const spec = override ?? look.materials[role];
    const existing = built.get(spec);
    if (existing !== undefined) return existing;
    const material = trackMaterial(new THREE.MeshStandardMaterial({
      color: spec.colour,
      roughness: spec.roughness,
      metalness: spec.metalness,
      emissive: spec.emissive ?? 0x000000,
      emissiveIntensity: spec.emissiveIntensity ?? 1,
      opacity: spec.opacity ?? 1,
      transparent: spec.opacity !== undefined && spec.opacity < 1,
      depthWrite: spec.opacity === undefined || spec.opacity >= 1,
      vertexColors: true,
      map: sheet !== null && override === undefined && mapsRole(role) ? sheet : null,
    }));
    spec.configure?.(material);
    built.set(spec, material);
    return material;
  };

  const bodyMaterial = materialFor('body');
  const headMaterial = materialFor('head');
  const gearMaterial = materialFor('gear');
  const handMaterial = materialFor(look.parts.hands);
  // Arms and legs stopped being one garment when Trollina put on tights
  // (M14.5 second pass): the legs take their own role (`look.parts.legs`)
  // while the neck and arms stay on `limbs`. Cool Rider names `limbs` for both
  // and builds identically; `limb()` below resolves the material from the role.
  const { profiles, shades, panels } = look;

  /**
   * How many sections a lofted part is built from — M23 Phase A1b.
   *
   * The defaults are the numbers this rig has used since M7, so every look
   * that does not ask builds byte-identically. `RiderLook.density` is the
   * owner's waiver made spendable, and it is spent here rather than in the
   * look because the *rig* is what decides how many parts there are.
   */
  const density = {
    limb: look.density?.limb ?? 14,
    torso: look.density?.torso ?? 24,
    head: look.density?.head ?? 20,
    boot: look.density?.boot ?? 12,
    hand: look.density?.hand ?? 10,
    neck: look.density?.neck ?? 12,
  };

  /**
   * Casting a shadow is also what the ghost reads to decide what to draw
   * (`render/ghostRider.ts`): a part too flat to cast is a part that, in one
   * flat colour, is invisible. So `shadowed` means "this carries silhouette",
   * and the identity panels below deliberately do not call it.
   */
  const shadowed = (mesh: THREE.Mesh): THREE.Mesh => {
    mesh.castShadow = true;
    return mesh;
  };

  /**
   * A limb segment hanging from its joint, already in the joint's own frame.
   *
   * `paintwork` is the look's optional vertex repaint (`RiderLook.paint`) —
   * run here, once, on the built geometry, because a limb is the one place
   * decoration cannot be a panel without costing a mesh.
   *
   * **`side` is handed to the painter, and M19 is why.** Each limb gets a fresh
   * geometry per side, so a painter that does not know which leg it is on can
   * only band by height or by `|x|` — and a mark that should sit on the
   * *outside* of both legs then lands outboard on one and inboard on the other.
   * Red Rider's thigh graphic is exactly that mark. Passing the side costs
   * nothing and every existing painter ignores it.
   */
  //
  // **It takes the role rather than the material** since M28, because a limb
  // in a mapped material has to be folded onto its page — Wheel in Motion's
  // sleeves are printed on the arm lofts themselves — and whether that happens
  // is a question about the role's material, asked of the atlas.
  const surfaceUpdates: (() => void)[] = [];
  const limb = (
    profile: LoftProfile,
    role: RiderMaterialRole,
    shade: number,
    paintwork?: (geometry: THREE.BufferGeometry, side: number) => void,
    side = 1,
    page?: LoftPage,
    openEnd?: 'top' | 'bottom',
  ): THREE.Mesh => {
    const geometry = track(paged(
      loftGeometry(profile, { radialSegments: density.limb, shade, splitSeam: mapsRole(role),
        capTop: !(look.continuousJoints && openEnd === 'top'),
        capBottom: !(look.continuousJoints && openEnd === 'bottom') }),
      role,
      typeof page === 'function' ? page(side) : page,
    ));
    paintwork?.(geometry, side);
    const mesh = new THREE.Mesh(geometry, materialFor(role));
    return shadowed(mesh);
  };

  /**
   * A panel lying on a body, spanning two *heights* rather than two ring
   * indices — so "the back panel runs from the waist to the shoulders" is what
   * the call says, and inserting a ring into a profile cannot silently move it.
   */
  const patchBetween = (
    profile: LoftProfile,
    options: Omit<Parameters<typeof patchGeometry>[1], 'v0' | 'v1'> & { from: number; to: number },
  ): THREE.BufferGeometry => {
    const { from, to, ...rest } = options;
    return patchGeometry(profile, {
      ...rest,
      v0: vAtHeight(profile, from),
      v1: vAtHeight(profile, to),
    });
  };

  /**
   * Turn one authored patch into geometry on a profile.
   *
   * The angular span is resolved against its landmark here rather than in the
   * look, so a look states "±0.72 either side of outboard" and never has to
   * know which side it is being built for or that outboard is π on the right.
   */
  const anchorAngle = (patch: RiderPatch, side: number): number => {
    if (patch.anchor === 'outboard') return outboardAngle(side);
    return patch.anchor === 'front' ? Math.PI / 2 : -Math.PI / 2;
  };
  const patchOn = (
    profile: LoftProfile,
    patch: RiderPatch,
    side: number,
  ): THREE.BufferGeometry => {
    const centre = anchorAngle(patch, side);
    const sign = patch.mirrored === true ? side : 1;
    return patchBetween(profile, {
      u0: centre + sign * patch.u0,
      u1: centre + sign * patch.u1,
      from: patch.from,
      to: patch.to,
      uSegments: patch.uSegments,
      vSegments: patch.vSegments,
      lift: patch.lift,
      sink: patch.sink,
      taper: patch.taper,
      bulge: patch.bulge,
      bow: patch.bow,
      // A shear authored as two heights, converted here so the look reads in
      // metres like every other measurement it carries.
      skew: patch.skewFrom !== undefined && patch.skewTo !== undefined
        ? vAtHeight(profile, patch.skewFrom) - vAtHeight(profile, patch.skewTo)
        : undefined,
      shade: patch.shade,
    });
  };

  /**
   * One mesh from however many panels share a joint.
   *
   * Panels on the same bone and the same material are one draw call if they are
   * one buffer, and the §8 budget is the reason the look pass could add form at
   * all. Sibling panels are merged; only a different joint forces a second mesh.
   *
   * `side` is `null` for a group on the pelvis, where a patch that is either
   * `mirrored` or anchored `outboard` expands into a left/right pair inside the
   * same buffer — which is how the shoulder panels and the chest chevrons are
   * one mesh each rather than four.
   */
  const panelMesh = (
    name: string,
    group: RiderPanelGroup,
    profile: LoftProfile,
    side: number | null,
  ): THREE.Mesh => {
    const parts: THREE.BufferGeometry[] = [];
    // A patch's page of the look's atlas, and the one-sided marks: a script
    // that exists once on a person is authored once and blanked on the other
    // leg, rather than being two patches that must be kept in step.
    const pageFor = (patch: RiderPatch, patchSide: number): string | undefined => (
      patch.artOn !== undefined && Math.sign(patch.artOn) !== Math.sign(patchSide)
        ? patch.artElse
        : patch.art
    );
    const add = (patch: RiderPatch, patchSide: number): void => {
      parts.push(paged(patchOn(profile, patch, patchSide), group.role, pageFor(patch, patchSide)));
    };
    for (const patch of group.patches) {
      if (side !== null) {
        add(patch, side);
      } else if (patch.mirrored === true || patch.anchor === 'outboard') {
        for (const pairSide of [-1, 1]) add(patch, pairSide);
      } else {
        add(patch, 1);
      }
    }
    if (group.buildSingle) parts.push(paged(group.buildSingle(), group.role));
    if (group.build) {
      for (const pairSide of side === null ? [-1, 1] : [side]) {
        const page = typeof group.art === 'function' ? group.art(pairSide) : group.art;
        parts.push(paged(group.build(pairSide), group.role, page));
      }
    }
    const mesh = new THREE.Mesh(track(mergeGeometries(parts)), materialFor(group.role));
    mesh.name = name;
    if (group.casts) shadowed(mesh);
    if (group.ghostSilhouette) mesh.userData.ghostSilhouette = true;
    return mesh;
  };

  // -- Legs -----------------------------------------------------------------
  // The boots sit on the pedal tread, at the pedal centres, so the stance is
  // the wheel's stance rather than a number invented for the rider.
  const hipHalfWidth = RIDER_BLOCKOUT.torsoWidth * 0.26;
  const ankleY = WHEEL.pedalHeight + RIDER_BLOCKOUT.ankleAbovePedal;
  const legs: ArticulatedLeg[] = [];
  const arms: ArticulatedArm[] = [];

  // Two reusable results for `solveChain`, which writes rather than returns.
  const solvedUpper = new THREE.Quaternion();
  const solvedLower = new THREE.Quaternion();

  for (const side of [-1, 1]) {
    // World convention: +X is the rider's left, so the positive-side joints
    // carry the left names. These names were inverted before this M2 pose fix.
    const sideName = side > 0 ? 'left' : 'right';
    const hip = new THREE.Group();
    hip.name = `rider-hip-${sideName}`;
    hip.position.set(side * hipHalfWidth, RIDER.hipHeight, 0);

    const ankleTarget = new THREE.Vector3(side * RIDER_BLOCKOUT.stanceHalfWidth, ankleY, 0);

    solveChain({
      origin: hip.position,
      target: ankleTarget,
      upperLength: RIDER_BLOCKOUT.thighLength,
      lowerLength: RIDER_BLOCKOUT.shinLength,
      // Knees forward. A knee that bends the other way is the fastest way to
      // make a figure read as broken rather than as temporary.
      bendToward: FORWARD,
    }, solvedUpper, solvedLower);
    hip.quaternion.copy(solvedUpper);
    const thighMesh = limb(profiles.thigh, look.parts.legs, shades.legs, look.paint?.thigh, side, atlas?.lofts?.thigh, 'bottom');
    hip.add(thighMesh);

    // The half of a knee guard that lives above the knee, on the bone it is
    // strapped to. See `RiderLook.panels.thighPad`: this is one joint further
    // up than the pad below, and that is the whole point of it.
    if (panels.thighPad) {
      hip.add(panelMesh(`rider-thigh-pad-${sideName}`, panels.thighPad, profiles.thigh, side));
    }

    const knee = new THREE.Group();
    knee.name = `rider-knee-${sideName}`;
    knee.position.y = -RIDER_BLOCKOUT.thighLength;
    knee.quaternion.copy(solvedLower);
    const shinMesh = limb(profiles.shin, look.parts.legs, shades.legs, look.paint?.shin, side, atlas?.lofts?.shin, 'top');
    knee.add(shinMesh);
    if (look.continuousJoints) surfaceUpdates.push(joinRiderSurface(
      thighMesh.geometry, shinMesh.geometry, knee, RIDER_BLOCKOUT.thighLength, .09));
    hip.add(knee);

    const ankle = new THREE.Group();
    ankle.name = `rider-ankle-${sideName}`;
    ankle.position.y = -RIDER_BLOCKOUT.shinLength;
    // The chain arrives at the ankle rotated; the boot is flat on the pedal,
    // so it cancels the accumulated rotation and stands the foot up level.
    ankle.quaternion.copy(solvedUpper).multiply(solvedLower).invert();
    knee.add(ankle);

    // The boot: a lofted upper stood up onto a flat sole, merged into one
    // mesh. The loft's own axis runs heel-to-toe, so it is rotated a quarter
    // turn and then dropped until the sole meets the pedal tread — the ankle
    // ends up over the heel, which is where the M2 box was placed by hand.
    const soleTop = -RIDER_BLOCKOUT.ankleAbovePedal + 0.018;
    const upper = loftGeometry(profiles.boot, { radialSegments: density.boot })
      .rotateX(Math.PI / 2)
      .translate(0, soleTop + 0.047, 0);
    const sole = loftGeometry(profiles.bootSole, { radialSegments: density.boot + 4, shade: shades.sole })
      .translate(0, soleTop, 0.018);
    const bootGeometry = track(mergeGeometries([
      upper, sole, ...(look.build?.boot ?? []).map((build) => build(side)),
    ]));
    look.paint?.boot?.(bootGeometry, side);
    const boot = shadowed(new THREE.Mesh(bootGeometry, gearMaterial));
    boot.name = `rider-boot-${sideName}`;
    ankle.add(boot);

    // A knee-armour pad lying *on* the shin rather than as a box floating off
    // it. Kept small for the M2 reason, unchanged: the knee sits at almost
    // exactly the height of the wheel's shell, so a large bright pad there
    // reads as part of the wheel rather than the rider.
    if (panels.kneePad) {
      knee.add(panelMesh(`rider-knee-pad-${sideName}`, panels.kneePad, profiles.shin, side));
    }

    root.add(hip);
    legs.push({
      side, hip, knee, ankle, target: ankleTarget,
      lastDrop: 0, lastShift: 0, lastSideShift: 0, lastOpen: 0, lastLift: 0, lastFootAdjust: 0,
      lastPedalYaw: 0, lastPedalRoll: 0, lastFreed: 0,
    });
  }

  // -- Pelvis, and everything above it --------------------------------------
  const pelvis = new THREE.Group();
  pelvis.name = 'rider-pelvis';
  pelvis.position.y = RIDER.hipHeight;
  root.add(pelvis);

  // The garment, whatever is under its hem, and the collar if there is one —
  // one mesh, one material, three shades. The M2 capsule this replaces had no
  // waist, no hem, and nothing between the torso and the legs; a figure whose
  // whole upper body is a single smooth solid reads as an appliance no matter
  // how it is lit.
  //
  // The collar is a patch rather than more rings because a jacket's loft has to
  // *cap* at the neck: an open collar is a hole into the inside of the jacket,
  // and at chase-camera height the player looks down into it. A dress with a
  // neckline tapers closed instead and carries no collar at all.
  // **Paged, when the body material samples the sheet** — M28. A loft in a
  // mapped material lands on the page the look names for it (or the blank
  // one), and is built with its seam split so the page can wrap the body
  // instead of reversing inside the last facet (`RiderAtlas.lofts`).
  const lofts = atlas?.lofts;
  const torsoParts = [paged(
    loftGeometry(profiles.torso, { radialSegments: density.torso, splitSeam: mapsRole('body'),
      capBottom: !look.drapedHem }),
    'body',
    lofts?.torso,
  )];
  // The seat: merged into the garment when it *is* the garment (Cool Rider's
  // trousers), its own non-casting mesh when it is a different one (Trollina's
  // tights — the role split is the invisibility her carve-clip fix rests on;
  // see `RiderLook.parts.seat`). Non-casting because it lives under the hem:
  // the torso above it carries the silhouette, and the ghost has no use for a
  // second dark volume inside the first.
  if (look.parts.seat === 'body') {
    torsoParts.push(paged(
      loftGeometry(profiles.seat, {
        radialSegments: density.torso,
        shade: shades.seat,
        splitSeam: mapsRole('body'),
      }),
      'body',
      lofts?.seat,
    ));
  }
  if (panels.collar) torsoParts.push(paged(patchOn(profiles.torso, panels.collar, 1), 'body', panels.collar.art));
  const torsoGeometry = track(mergeGeometries(torsoParts));
  // The body repaint — M23. Run after the merge rather than on the garment
  // loft alone, so a panel that runs from the chest to the hip is one field
  // and not one field with a seam where the seat begins. It takes no side:
  // this is a single mesh spanning both halves, so a painter reads the sign of
  // x off the vertex it is looking at (`RiderLook.paint.torso`).
  look.paint?.torso?.(torsoGeometry);
  const torso = shadowed(new THREE.Mesh(torsoGeometry, bodyMaterial));
  pelvis.add(torso);
  if (look.drapedHem) surfaceUpdates.push(drapeRiderHem(
    torsoGeometry, pelvis, legs.map(leg => leg.hip), {
      radial: density.torso, rings: profiles.torso.length, splitSeam: mapsRole('body'),
      envelope: look.hemDrapeEnvelope,
      gravity: look.hemDrapeGravity,
      wheelBody: look.hemDrapeGravity ? wheelBody : undefined,
      seatProfile: look.hemDrapeGravity ? profiles.seat : undefined,
    }));
  // A shirt hanging over trousers of another colour.
  const turnHem = look.drapedHem && !look.hemDrapeGravity && look.parts.seat !== 'body'
    ? turnRiderHem(torsoGeometry) : null;
  if (look.parts.seat !== 'body') {
    const seat = new THREE.Mesh(
      track(paged(
        loftGeometry(profiles.seat, {
          radialSegments: density.torso,
          shade: shades.seat,
          splitSeam: mapsRole(look.parts.seat),
        }),
        look.parts.seat,
        lofts?.seat,
      )),
      materialFor(look.parts.seat),
    );
    seat.name = 'rider-seat';
    pelvis.add(seat);
  }

  // The belt, if the look wears one: a full wrap on the torso profile, one
  // mesh, too flat to cast.
  if (panels.waist) {
    pelvis.add(panelMesh('rider-belt', panels.waist, profiles.torso, null));
  }

  const shoulderY = RIDER_BLOCKOUT.torsoLength;

  // Shoulder panels, one per side, lying on the garment's own shoulder.
  //
  // A pair rather than a bar across the top, because that is what the
  // photographs show — the blue runs over each shoulder and continues down the
  // outer sleeve — and because a single band all the way round reads as a sash.
  // **On Cool Rider these are the only blue that casts**: they sit on the widest
  // part of the silhouette, so they are the one piece the ghost's `castShadow`
  // rule should keep, and both are one mesh so keeping them costs it one draw
  // call rather than two. Trollina's straps are the same slot and deliberately
  // do not cast — a strap carries no outline, and that saved call is what pays
  // for her hair.
  if (panels.shoulders) {
    pelvis.add(panelMesh('rider-shoulder-panels', panels.shoulders, profiles.torso, null));
  }

  // The flat identity panels — chest chevrons and a back panel — in one buffer
  // because they share the pelvis and are both too flat to cast (which is what
  // hides them on the ghost — `render/ghostRider.ts`).
  //
  // The chevrons are sheared bands climbing toward the centreline, which is the
  // shape in the reference set. The M2 pair were boxes laid across a curve, so
  // they stood clear of the chest at their outer ends; these *are* the chest.
  // Each span runs centre-to-outboard, so one negative skew drops both outer
  // ends and the pair meets high at the sternum.
  //
  // The back panel is the largest single piece of accent on either character,
  // because the chase camera is behind the rider essentially all the time.
  if (panels.torso) {
    pelvis.add(panelMesh('rider-jacket-panels', panels.torso, profiles.torso, null));
  }

  // -- Arms -----------------------------------------------------------------
  // Filled by the right-hand pass below. M14 hangs the paddle here.
  let rightGrip: THREE.Group | null = null;
  for (const side of [-1, 1]) {
    const sideName = side > 0 ? 'left' : 'right';
    const shoulder = new THREE.Group();
    shoulder.name = `rider-shoulder-${sideName}`;
    shoulder.position.set(side * RIDER_BLOCKOUT.shoulderHalfWidth, shoulderY, 0);

    // Arms low and loose, hands around waist height and slightly forward:
    // the posture every riding photograph in the reference set agrees on.
    // Never a mirrored pair, also per those photographs: the right hand sits
    // a little wider and farther forward than the left. Mechanically
    // symmetrical arms are a named error in the motion reference (8, 29).
    //
    // A look may move the whole carriage — Trollina holds hers wide and high,
    // which is the pose the doodle she came from is drawn in. It is added to
    // the base target rather than replacing it, so the asymmetry survives and
    // every stance reaction still works as an offset from wherever the arms
    // rest.
    const rightArm = side < 0;
    const reach = RIDER_BLOCKOUT.upperArmLength + RIDER_BLOCKOUT.forearmLength;
    const baseSplay = RIDER_BLOCKOUT.shoulderHalfWidth + RIDER_BLOCKOUT.armSplay
      + (rightArm ? RIDER_BLOCKOUT.armAsymmetrySplay : 0)
      + look.armCarriage.splay;
    const baseTarget = new THREE.Vector3(
      side * baseSplay,
      shoulderY - reach * RIDER_BLOCKOUT.armHangFraction + look.armCarriage.rise,
      RIDER_BLOCKOUT.handForward + (rightArm ? RIDER_BLOCKOUT.armAsymmetryForward : 0)
        + (look.armCarriage.forward ?? 0),
    );
    // Elbows behind, so the arms read as hanging rather than as reaching.
    const bendToward = new THREE.Vector3(0, 0, -1);
    // Where the same hand settles at a standstill (`easedHandTarget`).
    const easedTarget = easedHandTarget(shoulder.position, baseTarget, side);

    solveChain({
      origin: shoulder.position,
      target: baseTarget,
      upperLength: RIDER_BLOCKOUT.upperArmLength,
      lowerLength: RIDER_BLOCKOUT.forearmLength,
      bendToward,
    }, solvedUpper, solvedLower);
    shoulder.quaternion.copy(solvedUpper);
    // The bicep is painted per side — M23, and the only way an asymmetric
    // livery reaches the arms: a panel group here is built per side but names
    // one material for both, so it can hold one colour and Maribel wears two
    // (`RiderLook.paint.upperArm`).
    const upperMesh = limb(profiles.upperArm, 'limbs', 1, look.paint?.upperArm, side, atlas?.lofts?.upperArm, 'bottom');
    shoulder.add(upperMesh);

    // The accent runs down the *outer* sleeve, not around the whole arm.
    //
    // The M2 arm was a solid blue upper and a black lower, which put a hard
    // colour break at the elbow and read as a machine joint rather than as a
    // sleeve. A panel on the outboard face is both what the photographs show
    // and what keeps the arm reading as one limb. A bare arm has none.
    if (panels.sleeve) {
      shoulder.add(panelMesh(`rider-sleeve-${sideName}`, panels.sleeve, profiles.upperArm, side));
    }
    // A whole garment sleeve, if the look wears one: a closed loft riding the
    // shoulder joint, in the body material (Trollina's puff cap sleeve — see
    // `RiderLook.profiles.sleeve`). Non-casting: it hugs the casting arm, so
    // the silhouette and the ghost already carry its shape.
    if (profiles.sleeve) {
      const sleeveGeometry = track(loftGeometry(profiles.sleeve, { radialSegments: density.limb }));
      look.paint?.sleeve?.(sleeveGeometry, side);
      const sleeve = new THREE.Mesh(sleeveGeometry, bodyMaterial);
      sleeve.name = `rider-cap-sleeve-${sideName}`;
      shoulder.add(sleeve);
    }

    const elbow = new THREE.Group();
    elbow.name = `rider-elbow-${sideName}`;
    elbow.position.y = -RIDER_BLOCKOUT.upperArmLength;
    elbow.quaternion.copy(solvedLower);
    const forearmMesh = limb(profiles.forearm, 'limbs', 1, look.paint?.forearm, side, atlas?.lofts?.forearm, 'top');
    elbow.add(forearmMesh);
    if (look.continuousJoints) surfaceUpdates.push(joinRiderSurface(
      upperMesh.geometry, forearmMesh.geometry, elbow, RIDER_BLOCKOUT.upperArmLength, .055));
    // Elbow armour, on the side the elbow actually points: the chains bend
    // backward, so this is the face a rider lands on.
    if (panels.elbowPad) {
      elbow.add(panelMesh(`rider-elbow-pad-${sideName}`, panels.elbowPad, profiles.forearm, side));
    }
    shoulder.add(elbow);

    // A hand may be several lofts — a palm, a thumb, finger lobes — merged
    // into one mesh so the extra volumes cost triangles and never a draw call.
    // Merged *before* the paint hook, so a look's repaint covers every part.
    const handParts = [loftGeometry(profiles.hand, { radialSegments: density.hand })];
    for (const build of look.build?.hand ?? []) handParts.push(build(side));
    const handPage = atlas?.lofts?.hand;
    const handGeometry = track(paged(
      mergeGeometries(handParts),
      look.parts.hands,
      typeof handPage === 'function' ? handPage(side) : handPage,
    ));
    look.paint?.hand?.(handGeometry, side);
    const hand = shadowed(new THREE.Mesh(
      handGeometry,
      handMaterial,
    ));
    hand.name = `rider-hand-${sideName}`;
    // Set back into the sleeve's rounded end, so a cuff overlaps a wrist
    // instead of a box hanging off one.
    hand.position.y = -RIDER_BLOCKOUT.forearmLength + 0.012;
    elbow.add(hand);

    // The carry point — M14. A zero-cost empty group at the hand, on the elbow
    // rather than on the hand mesh so that carrying something never means
    // welding it to the glove. Both sides get one because the rig is
    // symmetrical and an asymmetry here would be a thing to remember; only the
    // right is used, and `PlaceholderRider.grip` is what says so.
    const grip = new THREE.Group();
    grip.name = `rider-grip-${sideName}`;
    grip.position.copy(hand.position);
    elbow.add(grip);
    if (side < 0) rightGrip = grip;

    pelvis.add(shoulder);
    arms.push({
      side,
      shoulder,
      elbow,
      baseTarget,
      target: baseTarget.clone(),
      baseSplay,
      bendToward,
      easedTarget,
      easedSplay: Math.abs(easedTarget.x),
      easedBend: new THREE.Vector3(),
      hand,
      lastSplay: 0,
      lastForward: 0,
      lastRise: 0,
      lastSwing: 0,
      lastEase: 0,
    });
  }

  // -- Head -----------------------------------------------------------------
  const neck = new THREE.Group();
  neck.name = 'rider-neck';
  neck.position.y = shoulderY;
  pelvis.add(neck);

  // An actual neck. Without one the head floats a visible gap above the
  // shoulders, and a figure whose head is not attached to it reads as broken
  // rather than as temporary.
  const neckRole = look.parts.neck ?? 'limbs';
  const neckMesh = shadowed(new THREE.Mesh(
    track(paged(
      loftGeometry(profiles.neck, { radialSegments: density.neck, shade: shades.neck, splitSeam: mapsRole(neckRole) }),
      neckRole,
      atlas?.lofts?.neck,
    )),
    // Its own mesh already, so the role costs nothing: Red Rider's gaiter is
    // the gear material where everyone before him wore `limbs` (see
    // `RiderLook.parts.neck` for why a shade could not say "black").
    materialFor(neckRole),
  ));
  neck.add(neckMesh);

  // A helmet, rather than a sphere with a bar across it — or a head, rather
  // than a helmet.
  //
  // Every feature is a patch on the shell, so the whole head is still one mesh
  // whichever character is wearing it. On Cool Rider that is a **chin bar** (a
  // full-face helmet's jaw leads its crown, and in profile that offset is most
  // of what separates a helmet from a ball), a **brow** over the aperture, a
  // **rim** at the base so the helmet ends somewhere instead of dissolving into
  // the collar, and a **rear spoiler** — which matters more than the other
  // three put together, because the back of the head is the part of the rider
  // the chase camera is looking at. On Trollina it is one patch: the hairline.
  //
  // Paged part by part, as `panelMesh` does — the shell onto the page the look
  // names for it, each feature onto its own `art` — because a merged head
  // folded onto one page wears the shell's print across its brow (M28: the
  // first printed lid).
  const headParts = [paged(
    look.build?.head?.() ?? loftGeometry(profiles.head, { radialSegments: density.head, splitSeam: mapsRole('head') }),
    'head',
    atlas?.lofts?.head,
  )];
  for (const patch of panels.head) headParts.push(paged(patchOn(profiles.head, patch, 1), 'head', patch.art));
  const head = shadowed(new THREE.Mesh(track(mergeGeometries(headParts)), headMaterial));
  neck.add(head);

  // What sits in the aperture. Cool Rider's visor is sunk below the shell and
  // lifted only a little, so it reads as glass in a recess rather than as a bar
  // stuck on; Trollina's eyes are the same slot doing the cartoon version of
  // the same job.
  if (panels.face) {
    neck.add(panelMesh('rider-face', panels.face, profiles.head, null));
  }

  // Anything the look adds that the rig has no slot for — hair, and Maribel's
  // moulded armour. Hair hangs off the neck because that is where the head is.
  //
  // **An extra that `sways` gets a pivot of its own** (M23). A mesh bolted to
  // the neck rotates rigidly with it, and the owner's ride found what that
  // costs on a long mass: folded forward over the wheel, her hair folded into
  // her own back; turned into a corner, it swept through the shoulder. The
  // pivot below is what `applyStanceReaction` gives the body's rotation back
  // to, so the hair keeps hanging where it hung. One node, shared by every
  // swaying extra a look has, because they should all hang together.
  let sway: THREE.Group | null = null;
  const tailUpdates: ((fall: number) => void)[] = [];
  for (const extra of look.extras) {
    const mesh = new THREE.Mesh(
      track(extra.material ? extra.build() : paged(extra.build(), extra.role, extra.art)),
      materialFor(extra.role, extra.material),
    );
    mesh.name = extra.name;
    if (extra.casts) shadowed(mesh);
    const joint = extra.joint === 'neck' ? neck : pelvis;
    if (extra.sways) {
      if (sway === null) {
        sway = new THREE.Group();
        sway.name = 'rider-hair-sway';
        joint.add(sway);
      }
      sway.add(mesh);
    } else {
      joint.add(mesh);
    }
    if (extra.tail) tailUpdates.push(drapeRiderTail(mesh.geometry, extra.tail));
  }
  const hairSway = sway;

  // A constant forward tilt. Nobody rides bolt upright, and a figure that does
  // reads as a mannequin balanced on a wheel rather than as someone riding one.
  pelvis.rotation.x = RIDER_BLOCKOUT.torsoRestPitch;

  /**
   * Where the head sits when nothing is happening — the neck's own resting
   * pitch, which is what `hairFollowPitch` measures its compensation from.
   * Stated as the same expression the stabiliser uses below rather than as a
   * constant, so the two cannot drift apart.
   */
  const HAIR_NECK_REST = -clamp(
    RIDER_BLOCKOUT.torsoRestPitch * RIDER_BLOCKOUT.headStabilizationFactor,
    -RIDER_BLOCKOUT.headStabilizationMax,
    RIDER_BLOCKOUT.headStabilizationMax,
  );

  /** Scratch for the hair's orientation solve. Nothing here allocates. */
  const HAIR_REST = new THREE.Quaternion();
  const HAIR_EULER = new THREE.Euler();
  const HAIR_TARGET = new THREE.Quaternion();
  const HAIR_INVERSE = new THREE.Quaternion();

  const bendScratch = new THREE.Vector3();

  // -- The trick poses ------------------------------------------------------
  const handLengthOf = (side: number): number => {
    const { geometry } = arms.find((arm) => arm.side === side)!.hand as THREE.Mesh;
    geometry.computeBoundingBox();
    return -geometry.boundingBox!.min.y;
  };
  const handLength = [handLengthOf(1), handLengthOf(-1)] as const;
  const trickFit: TrickFit = {
    ...measureWheel(wheelBody),
    seatBottom: profiles.seat[0]!.y,
    skirt: look.hemDrapeGravity !== undefined,
    handLength,
    grabSide: handLength[0] > TRICK_POSES.heldLength ? -1 : 1,
  };
  /** Shares as drawn: what the crash, the particles and a carried paddle leave of them. */
  const trickShare: TrickShares = { sit: 0, tuck: 0, grab: 0, noFeet: 0, stretch: 0 };
  let lastPosed = 0;
  const trickPoint = new THREE.Vector3();
  const trickKnee = new THREE.Vector3();
  const trickAim = new THREE.Vector3();
  const trickElbow = new THREE.Vector3();
  const freeFootOffset = new THREE.Vector3();
  const trickHipTurn = new THREE.Quaternion();
  const trickHandTurn = new THREE.Quaternion();
  const trickTurn = new THREE.Quaternion();
  const trickEuler = new THREE.Euler();
  const trickBasis = new THREE.Matrix4();
  const pelvisInverse = new THREE.Quaternion();
  const handPlace = createHandPlace();
  const posedBody = {
    up: new THREE.Vector3(0, 1, 0),
    shoulder: new THREE.Vector3(),
    hip: new THREE.Vector3(),
    thigh: new THREE.Vector3(),
    thighProfile: profiles.thigh,
    wheel: new THREE.Quaternion(),
  };

  /** One pose's hips, torso and neck, laid over the stance by its share. */
  function layTorso(id: keyof TrickShares, w: number, stance: StanceInput, reverse: number): void {
    const turned = pelvis.rotation;
    let height: number;
    let out = 0;
    let back: number = TRICK_POSES[id].hipBack;
    let pitch: number;
    if (id === 'sit') {
      const T = TRICK_POSES.sit;
      height = trickFit.seatTop - trickFit.seatBottom - T.seatGive;
      // The seated body answers the ride in small: forward under drive and
      // speed, back under braking. Its lean to the side is already written.
      pitch = clamp(
        T.pitch + (stance.torsoPitch - RIDER_BLOCKOUT.torsoRestPitch) * T.pitchLoad
          + (1 - clamp01(stance.armEase)) * T.pitchFast,
        T.pitchMin,
        T.pitchMax,
      );
      turned.y = lerp(turned.y, turned.y * lerp(1, T.reverseTwistShare, reverse), w);
    } else {
      const T = TRICK_POSES[id];
      const S = TRICK_POSES.skirt;
      const grabs = id === 'grab' ? trickFit.grabSide : 0;
      height = 'hipHeight' in T ? T.hipHeight : 'hipOverHands' in T ? trickFit.handTop + T.hipOverHands : trickFit.seatTop - trickFit.seatBottom - T.seatGive;
      pitch = T.pitch;
      if (trickFit.skirt && id === 'grab') {
        pitch = S.grabPitch;
        back = S.grabHipBack;
      }
      if (grabs !== 0) out = -grabs * TRICK_POSES.grab.hipOut;
      if (trickFit.skirt && id === 'noFeet') {
        pitch = S.noFeetPitch;
        height = S.noFeetHipHeight;
        back = S.noFeetHipBack;
      }
      turned.y = lerp(turned.y, grabs * (trickFit.skirt ? S.grabTwist : TRICK_POSES.grab.twist), w);
      turned.z = lerp(turned.z, -grabs * (trickFit.skirt ? S.grabRoll : TRICK_POSES.grab.roll), w);
    }
    turned.x = lerp(turned.x, pitch, w);
    // On the seat, wherever the machine has leaned it to.
    trickPoint.set(out, height, -back).applyQuaternion(pedalReactionQuaternion);
    pelvis.position.lerp(trickPoint, w);
  }
  // Reused per-frame results for the four chains the reaction re-solves.
  const reactionUpper = new THREE.Quaternion();
  const reactionLower = new THREE.Quaternion();
  const pedalReactionEuler = new THREE.Euler();
  const pedalReactionQuaternion = new THREE.Quaternion();
  const pedalReactionTarget = new THREE.Vector3();
  // The blended ankle target of the grounded rest foot, and the last rest
  // blend applied. While the blend is non-zero the legs re-solve every frame —
  // resting is a standstill, so those two solves replace the four a moving
  // stance performs, and the change-detection below stays honest.
  const restAnkleTarget = new THREE.Vector3();
  let lastRest = 0;

  // Full rag replaces the ordinary targets outright. The shared solvers and
  // final quaternion publication are identical to the partial handover path.
  function applyRagdollLeg(leg: ArticulatedLeg, stance: StanceInput, rag: number): void {
    RAG_LEG_HIP.copy(leg.hip.position).applyQuaternion(stance.ragdollRootWorldQuaternion).add(stance.ragdollRootWorldPosition);
    RAG_LEG_FOOT.copy(restAnkleTarget).applyQuaternion(stance.ragdollRootWorldQuaternion).add(stance.ragdollRootWorldPosition);
    solveRagdollLeg(RAG_LEG_HIP.x,RAG_LEG_HIP.y,RAG_LEG_HIP.z,RAG_LEG_FOOT.x,RAG_LEG_FOOT.y,RAG_LEG_FOOT.z,
      stance.ragdollForwardWorld.x,stance.ragdollForwardWorld.z,stance.ragdollHeadingY,RIDER_BLOCKOUT,RAG_LEG_SOLVE,
      stance.ragdollJointPoles,leg.side>0?0:3);
    writeRagLegBasis(6,reactionUpper); writeRagLegBasis(15,reactionLower); writeRagLegBasis(24,RAG_ANKLE);
    leg.hip.quaternion.copy(RAG_LOCAL.copy(RAG_ROOT_INVERSE).multiply(reactionUpper));
    leg.knee.quaternion.copy(RAG_LOCAL.copy(reactionUpper).invert().multiply(reactionLower));
    // Both ends of the crossfade are in the same solved shin frame.
    RAG_ANKLE.premultiply(SOLVE_INVERSE.copy(reactionLower).invert());
    if (rag === 1) leg.ankle.quaternion.copy(RAG_ANKLE);
    else leg.ankle.quaternion.copy(RAG_LOCAL.copy(SOLVE_INVERSE).multiply(stance.ragdollRootWorldQuaternion).multiply(pedalReactionQuaternion)
      .slerp(RAG_ANKLE,rag));
  }
  function applyRagdollArm(arm: ArticulatedArm, stance: StanceInput): void {
    RAG_LEG_HIP.copy(RAG_PELVIS_POSITION);
    RAG_LEG_FOOT.copy(arm.target).applyQuaternion(RAG_PELVIS_WORLD).add(RAG_LEG_HIP);
    RAG_LEG_HIP.add(RAG_TARGET.copy(arm.shoulder.position).applyQuaternion(RAG_PELVIS_WORLD));
    solveRagdollLimb(RAG_LEG_HIP.x,RAG_LEG_HIP.y,RAG_LEG_HIP.z,RAG_LEG_FOOT.x,RAG_LEG_FOOT.y,RAG_LEG_FOOT.z,
      stance.ragdollForwardWorld.x,stance.ragdollForwardWorld.z,stance.ragdollHeadingY,
      RIDER_BLOCKOUT.upperArmLength,RIDER_BLOCKOUT.forearmLength,RIDER_BLOCKOUT.ragdollArmContactMinReach,
      RIDER_BLOCKOUT.upperArmLength+RIDER_BLOCKOUT.forearmLength-1e-6,RIDER_BLOCKOUT.ragdollKneeVerticalBand,
      RAG_LEG_SOLVE,stance.ragdollJointPoles,arm.side>0?6:9);
    writeRagLegBasis(6,reactionUpper);writeRagLegBasis(15,reactionLower);
    arm.shoulder.quaternion.copy(RAG_LOCAL.copy(RAG_PELVIS_WORLD_INVERSE).multiply(reactionUpper));
    arm.elbow.quaternion.copy(RAG_LOCAL.copy(reactionUpper).invert().multiply(reactionLower));
  }

  if (rightGrip === null) throw new Error('the rider was built without a right grip');
  const grip = rightGrip;
  for (const updateSurface of surfaceUpdates) updateSurface();

  return {
    root,
    pelvis,
    neck,
    grip,
    // Crash poles are now canonical fixed-step pose data, not rig history.
    resetCrashPose(): void {},
    applyStanceReaction(stance: StanceInput): void {
      const { rollAngle, riderPitch, lookYaw, groundY } = stance;
      const amount = Math.min(1, Math.abs(rollAngle) / RIDER_BLOCKOUT.carveReactionFullRoll);
      const insideSide = Math.sign(rollAngle);
      const rest = clamp(stance.restFactor, 0, 1);
      const settled = Math.max(rest, clamp(stance.crash, 0, 1));
      const restActive = settled > 1e-6 || Math.abs(settled - lastRest) > 1e-6;
      lastRest = settled;

      // -- Compression (M5) --------------------------------------------------
      // "Knees bend deeply, hips lower, torso compresses" (§12.1) on the
      // preload; "knees compress sharply, hips lower, torso absorbs force"
      // (§12.5) on the landing; a partial version of the same held in the air
      // (§12.3). One depth, three causes, and the controller decides which.
      // Faded out by the rest blend, because a rider standing with one foot
      // down is not preloading anything.
      const crouch = clamp(stance.crouch, 0, 1) * (1 - rest);
      const air = clamp(stance.airBlend, 0, 1) * (1 - rest);
      // -- The held tuck (M8.6) ---------------------------------------------
      // From the owner's ride — "crouching doesn't really crouch that much" —
      // against `108220507_...o.jpg`, which is the pose he means: hips well
      // down, torso folded forward over the wheel, arms drawn back and low
      // alongside the hips, head up and eyes still on the route. Four
      // articulations, and the old crouch had only a fraction of the first.
      //
      // It rides on top of the compression rather than replacing it, so a
      // player who tucks and then hops is one rider deepening one stance.
      // Suppressed by the rest blend for the same reason the crouch is: a
      // rider standing with a foot down is not tucked.
      const tuck = clamp(stance.tuck, 0, 1) * (1 - rest) * (1 - clamp(stance.crash, 0, 1));
      // The two reference stances (M23). Suppressed by rest and by a crash on
      // the same terms as the tuck — a stopped rider is not driving, and a
      // crashing one has stopped choosing anything.
      const attack = clamp(stance.attack, 0, 1) * (1 - rest) * (1 - clamp(stance.crash, 0, 1));
      const carving = clamp(stance.carveStance, 0, 1) * (1 - rest) * (1 - clamp(stance.crash, 0, 1));

      // -- Wobble and crash (M6) --------------------------------------------
      // Wobble is a *stance*, not a shake: "rider lowers centre of mass, knees
      // remain flexible, arms gradually return inward" (§13.3) is what recovery
      // looks like, so the same three offsets running backwards are what the
      // wobble itself looks like. A crash suppresses all of it — a rider on the
      // ground is not correcting anything.
      const crashing = clamp(stance.crash, 0, 1);
      // -- The ragdoll handover (M15) ---------------------------------------
      // Above zero the rig has already put `rider.root` on the particle
      // frame; this solve's job shrinks to limbs-and-head. Every use below is
      // a lerp toward the particle targets by this blend, so at zero the
      // whole feature contributes exactly nothing to any approved pose.
      const rag = clamp01(stance.ragdollBlend);
      const ragActive = rag > 1e-6;
      // -- The one-foot air gesture (M36, §36.5) -----------------------------
      // Gated by exactly the three factors every sibling channel above uses,
      // and for the same three reasons: a rider standing with a foot down is
      // not holding an air pose, a rider coming off the wheel has stopped
      // choosing anything, and a rider the particles own has no stance at all.
      // So the crash and recovery suppression §36.5 asks for is arithmetic
      // here rather than a case in whatever drives the channel — a state
      // machine that forgot to cancel still cannot leave a foot in the air
      // through a crash.
      const freeFoot = clamp01(stance.oneFoot) * (1 - rest) * (1 - crashing) * (1 - rag);
      // Which foot leaves. Zero — neither — whenever the gesture is idle, so
      // the sign cannot survive the amount going away.
      const freeSide = freeFoot > 0 ? Math.sign(stance.oneFootSide) : 0;
      // **Both wobble remaps are the controller's now, and this file performs
      // neither** (M13). The bracing stance is still gated on the energy that
      // names the `wobbling` state — below it the ground is merely lively and a
      // relaxed rider is the pose M2 and M3 accepted; above it the rider is
      // fighting the wheel and §13 says exactly how that looks — but the remap
      // arrives as `wobbleFight` and the oscillator's phase as `wobbleSway`
      // instead of being re-derived here from the frozen `EUC` table.
      //
      // That re-derivation was wrong twice over. It read defaults, so the F4
      // panel moved the physics and the wheel's rock while leaving the rider
      // posed for tuning nobody was riding; and it divided the phase back out
      // of `wobbleYaw` using a threshold M13 then removed from the amplitude,
      // which collapses the divisor to 1e-6 and square-waves the boots at the
      // wobble frequency through every small wobble. One owner, so the pose
      // cannot disagree with the state and F4 reaches the rider.
      const fighting = clamp01(stance.wobbleFight);
      const wobble = fighting * (1 - rest) * (1 - crashing);
      // -- The ride style (M29) ---------------------------------------------
      // The Drunken Master's body: the sway leans the head and swings the
      // arms with the weave, the stagger fights a real wobble bigger and
      // looser, and the sip tilts the head back at rest. All of it is the
      // look's `motion` table times a channel the controller already gated,
      // and `MOTION_STILL` is every look's table but his — so on any approved
      // pose every term below is a product of two zeros. The pelvis roll and
      // the over-lean are spent in `ridingRig.ts`, which owns that axis.
      const motion = look.motion ?? MOTION_STILL;
      const sway = clamp(stance.styleSway, -1, 1) * (1 - rest) * (1 - crashing);
      // -- Backwards riding -------------------------------------------------
      // The look-behind stance: chest open, head over the left shoulder, arms
      // a little wider, knees flexed. Suppressed by rest and crash for the
      // same reason every other reaction is — a rider standing beside the
      // wheel is not checking behind a wheel they are not on. Every term it
      // feeds below is an offset on the existing solve, so at zero blend this
      // block contributes exactly nothing to any approved pose.
      const reverse = clamp01(stance.reverse) * (1 - rest) * (1 - crashing);
      const technical = clamp01(Math.abs(stance.technicalTurn))
        * (1 - rest)
        * (1 - crashing);
      // Experienced riders actively adjust their feet to arrest a wobble. The
      // controller owns when that correction is happening; the rig spends it
      // as a small opposing fore-aft shift on the pedals, in phase with the
      // wheel's yaw. This is deliberate repositioning, so it is the narrow
      // exception to the otherwise load-bearing planted-foot rule.
      const footCorrection = clamp(stance.wobbleFootCorrection, 0, 1)
        * (1 - rest) * (1 - crashing);
      // The phase, straight off the stance. How *far* the boots shift is
      // `footCorrection`, which the controller already gates on its own
      // correction threshold; this only says which way the wheel is currently
      // swinging, so the two boots move against a real oscillation rather than
      // against a divided-out one.
      const footPhase = clamp(stance.wobbleSway, -1, 1);
      // The EUC child yaws and rolls beneath the rider. Rotate the ankle's
      // pedal-centre target through the exact same local transform so the
      // boots follow the pedals through articulated knees instead of the
      // rider root inheriting the machine's oscillation.
      pedalReactionEuler.set(0, stance.wobbleYaw, stance.pedalRoll);
      pedalReactionQuaternion.setFromEuler(pedalReactionEuler);
      // The striking-side pedal is on the ground and the wheel is levered off
      // it, so that boot rises: "inside foot rises slightly with pedal impact"
      // (§14). +X is the rider's left, matching the sign the pose carries.
      const strikeSide = Math.sign(stance.pedalStrike);
      const strikeLift = Math.min(
        1,
        Math.abs(stance.pedalStrike) / EUC.pedalStrikeReferenceDepth,
      ) * RIDER_BLOCKOUT.pedalStrikeFootLift;

      // Fore-aft load: hips ahead of neutral under drive, well behind it under
      // braking, with the knees taking the depth in both cases. This is what
      // keeps braking from being only a backward torso tilt — the exact
      // shortcut the motion reference names as an error (29) — and what makes
      // a launch read as pushing rather than folding.
      const load = clamp(riderPitch / RIDER_BLOCKOUT.loadReactionFullPitch, -1, 1);
      const driving = Math.max(0, load);
      const bracing = Math.max(0, -load);
      const hipShift = driving * RIDER_BLOCKOUT.accelHipShiftMax
        - bracing * RIDER_BLOCKOUT.brakeHipShiftMax;
      // The compression adds to the same hip drop the carve and the load
      // stances already use, so a rider who preloads mid-carve is one rider in
      // one stance rather than two poses arguing.
      // Capped, and the cap is anatomy rather than taste: the hips sit 0.70 m
      // above the ankles with 0.78 m of leg, so past `squatMax` the IK is
      // solving a fold no knee makes and the blockout squats through its own
      // boots. Reachable only now that the tuck is deep enough to matter —
      // before M8.6 every cause at once still came in under it.
      // Keep some compression through upright. Both hip sockets follow
      // the pelvis, but each ankle still targets its own actual pedal.
      const sideShift = RIDER_BLOCKOUT.restHipShift * rest + stance.transfer * TURN.hipTravel;
      const balance = Math.max(Math.abs(stance.transfer), stance.catchLoad);
      const squat = Math.min(
        RIDER_BLOCKOUT.squatMax,
        RIDER_BLOCKOUT.carveSquatMax * amount * (1 - technical)
          + balance * TURN.kneeDip * (1 - amount)
          + driving * RIDER_BLOCKOUT.accelSquatMax
          + bracing * RIDER_BLOCKOUT.brakeSquatMax
          + crouch * RIDER_BLOCKOUT.crouchHipDrop
          + tuck * RIDER_BLOCKOUT.tuckHipDrop
          // A third of a tuck's drop while running straight: the attack
          // stance keeps the legs long. A committed carve already owns the
          // same hip compression, so fade this one out with the ordinary
          // carve amount instead of stacking two presentation channels into
          // an unreachable knee fold (and through short garment hems).
          + attack * RIDER_BLOCKOUT.attackHipDrop * (1 - amount)
          // "Rider lowers centre of mass ... knees bend deeper" (§13.2, §13.3).
          // The stagger takes the hips lower still (M29).
          + wobble * RIDER_BLOCKOUT.wobbleHipDrop * (1 + motion.staggerHips)
          // Backwards is less stable than forwards, and flexed knees are how
          // that reads (motion reference §9; the look-behind stance).
          + reverse * RIDER_BLOCKOUT.reverseSquat,
      );

      // The torso's fore-aft hinge, composed once and owned here. The tuck
      // folds the rider down over the wheel on top of whatever load pose is
      // already running, and the ceiling stops a launch out of a tuck from
      // putting the helmet on the tyre.
      const torsoPitch = Math.min(
        RIDER_BLOCKOUT.tuckTorsoPitchMax,
        stance.torsoPitch
          + tuck * RIDER_BLOCKOUT.tuckTorsoPitch
          // Attack and hard-carve are two readings of the same forward torso
          // hinge. Their arms and hips still compose, but adding both hinge
          // angles folded the shared rig twice whenever a charged pull became
          // a committed corner. Keep the stronger signal instead: a hard
          // carve can inherit attack's deeper fold without putting a second
          // copy of the fold through every rider's garment.
          + Math.max(
            attack * RIDER_BLOCKOUT.attackTorsoPitch,
            carving * RIDER_BLOCKOUT.carveStanceTorsoPitch,
          ),
      );
      pelvis.rotation.x = torsoPitch;

      // The torso descends with the shared squat and travels with the hips.
      // The inside leg receives an additional hip drop and its knee opens
      // toward the apex; both chains are solved back to their planted pedal
      // targets so neither boot skates or floats.
      //
      // The rest blend then takes the whole assembly toward the stopped
      // stance: hips sink to standing height (the riding hip height cannot
      // reach the ground — leg reach, see `RIDER_BLOCKOUT`) and shift over
      // the grounded left foot, while the fore-aft carve offsets fade with
      // the motion that caused them.
      pelvis.position.x = sideShift;
      pelvis.position.y = lerp(RIDER.hipHeight - squat, RIDER_BLOCKOUT.restHipHeight, settled);
      // The hips carry back as the torso goes over them — the photograph's
      // rider is not folded at the waist over a static seat, their whole mass
      // has moved behind the pedals. Negative is rearward.
      pelvis.position.z = (hipShift - attack * RIDER_BLOCKOUT.attackHipShift) * (1 - settled);
      if (ragActive) {
        // The root *is* the particle frame, so the pelvis returns to its
        // neutral seat on it: the torso then lies along the spine the
        // particles made, instead of adding a second opinion about it.
        pelvis.position.x *= 1 - rag;
        pelvis.position.y = lerp(pelvis.position.y, RIDER.hipHeight, rag);
        pelvis.position.z *= 1 - rag;
        pelvis.rotation.x *= 1 - rag;
      }
      // The machine now owns its yaw beneath the rider, so an unrotated pelvis
      // already lags the wheel naturally. The old counter-yaw compensated for
      // wobble incorrectly placed on the shared rider root and would now make
      // the torso swing in the opposite direction for no physical reason.
      //
      // The one deliberate twist this joint carries is the look behind: riding
      // backwards, the chest opens toward the left shoulder (+X, so a positive
      // yaw) while the legs stay square on their pedals — the twist is
      // entirely above the hips, which is what separates a rider turning to
      // look from a statue rotated on its base.
      pelvis.rotation.y = (stance.turnTwist * (1 - reverse)
        + reverse * RIDER_BLOCKOUT.reverseTorsoTwist) * (1 - rag);
      if (ragActive) {
        RAG_ROOT_INVERSE.copy(stance.ragdollRootWorldQuaternion).invert();
        RAG_PELVIS_LOCAL_INVERSE.copy(pelvis.quaternion).invert();
        RAG_PELVIS_WORLD.copy(stance.ragdollRootWorldQuaternion).multiply(pelvis.quaternion);
        RAG_PELVIS_WORLD_INVERSE.copy(RAG_PELVIS_WORLD).invert();
        RAG_PELVIS_POSITION.copy(pelvis.position).applyQuaternion(stance.ragdollRootWorldQuaternion).add(stance.ragdollRootWorldPosition);
      }
      // -- Sitting and the air poses ------------------------------------------
      // Laid over the finished stance, so at zero every value above stands.
      // Rest does not fade them: a hop from a standstill still tucks, and
      // sitting still with a foot down is a pose of its own.
      let posed = 0;
      let airPosed = 0;
      let hemTurn = 0;
      for (const id of TRICK_POSE_ORDER) {
        const w = clamp01(stance.trick[id]) * (1 - crashing) * (1 - rag)
          * (needsBothHands(id) ? 1 - clamp01(stance.carry) : 1);
        trickShare[id] = w;
        if (w <= 0) continue;
        layTorso(id, w, stance, reverse);
        posed = 1 - (1 - posed) * (1 - w);
        if (id !== 'sit') airPosed = 1 - (1 - airPosed) * (1 - w);
        hemTurn = lerp(hemTurn, TRICK_POSES.hemTurn[id], w);
      }
      const wasPosed = lastPosed > 0;
      lastPosed = posed;
      if (posed > 0) {
        pelvisInverse.copy(pelvis.quaternion).invert();
        posedBody.wheel.copy(pedalReactionQuaternion);
        // The hip joints follow the pelvis' fold and roll. Its twist stays above them.
        trickHipTurn.setFromEuler(trickEuler.set(pelvis.rotation.x, 0, pelvis.rotation.z));
      }
      for (const leg of legs) {
        if (rag === 1) {
          leg.lastDrop = NaN; // force one ordinary solve after full-rag exit
          leg.hip.position.set(leg.side * hipHalfWidth,RIDER.hipHeight,0);
          restAnkleTarget.copy(leg.side > 0 ? stance.ragdollFootL : stance.ragdollFootR);
          applyRagdollLeg(leg,stance,rag); continue;
        }
        const inside = insideSide !== 0 && Math.sign(leg.side) === insideSide;
        const outside = insideSide !== 0 && Math.sign(leg.side) === -insideSide;
        const drop = squat
          + Math.max(0, -leg.side * stance.transfer) * TURN.outsideDrop * (1 - amount)
          + (inside ? RIDER_BLOCKOUT.carveInsideHipDropMax * amount * (1 - technical) : 0)
          + (outside ? RIDER_BLOCKOUT.technicalTurnOutsideHipDropMax * amount * technical : 0);
        const carveOpen = inside
          ? RIDER_BLOCKOUT.carveInsideKneeOpen * amount * (1 - technical)
          : 0;
        // At rest the hips move over the grounded left foot while the right
        // ankle follows a pedal tipped outboard. A forward-only knee solve
        // draws the shin diagonally through the shell between those two fixed
        // points; opening the pedal-side knee routes the relaxed leg around the
        // pad instead. Rest and carve cannot normally coexist, but `Math.max`
        // keeps the stronger anatomical request if a transition overlaps them.
        const restOpen = leg.side < 0 ? RIDER_BLOCKOUT.restPedalKneeOpen * rest : 0;
        const open = Math.max(carveOpen, restOpen);
        // The scraping pedal has stopped going down, so the boot standing on
        // it rises relative to the rest of the rider (motion reference §14).
        const lift = strikeSide !== 0 && Math.sign(leg.side) === strikeSide ? strikeLift : 0;
        const footAdjust = -leg.side * footPhase * footCorrection
          * RIDER_BLOCKOUT.wobbleFootAdjust;
        // This leg's own share of the one-foot gesture (M36): the whole of it
        // on the released side, none of it on the foot that keeps its pedal.
        const freed = freeSide !== 0 && Math.sign(leg.side) === freeSide ? freeFoot : 0;
        if (
          !restActive
          && !(freed > 0 && stance.oneFootRiding > 0)
          // The ragdoll targets move every step, so the change-detection
          // cache must not skip a solve while the particles own the limbs.
          && !ragActive
          // Nor while a trick pose is out, nor on the frame it lets go.
          && posed <= 0 && !wasPosed
          && Math.abs(drop - leg.lastDrop) < 1e-6
          && Math.abs(sideShift - leg.lastSideShift) < 1e-6
          && Math.abs(hipShift - leg.lastShift) < 1e-6
          && Math.abs(open - leg.lastOpen) < 1e-6
          && Math.abs(lift - leg.lastLift) < 1e-6
          && Math.abs(footAdjust - leg.lastFootAdjust) < 1e-6
          && Math.abs(stance.wobbleYaw - leg.lastPedalYaw) < 1e-6
          && Math.abs(stance.pedalRoll - leg.lastPedalRoll) < 1e-6
          // The gesture moves while nothing else about the stance does — a
          // held air pose is otherwise a frame identical to the last one — so
          // without this the foot would leave the pedal once and freeze.
          && Math.abs(freed - leg.lastFreed) < 1e-6
        ) continue;

        leg.lastDrop = drop;
        leg.lastShift = hipShift;
        leg.lastSideShift = sideShift;
        leg.lastOpen = open;
        leg.lastLift = lift;
        leg.lastFootAdjust = footAdjust;
        leg.lastPedalYaw = stance.wobbleYaw;
        leg.lastPedalRoll = stance.pedalRoll;
        leg.lastFreed = freed;
        leg.hip.position.x = leg.side * hipHalfWidth + sideShift;
        leg.hip.position.y = lerp(RIDER.hipHeight - drop, RIDER_BLOCKOUT.restHipHeight, settled);
        leg.hip.position.z = hipShift * (1 - settled);

        // The left boot (+X side) is the one that steps down, per the owner's
        // stopped photographs; the right stays planted on its pedal. The
        // ground target aims below the rider root by the suspension's current
        // offset, because the root rides the sprung mass and the ground does
        // not.
        // In a hop from a standstill the rest stance is still letting go when
        // the pose begins, and the boot would hang beside its pedal.
        const grounding = leg.side > 0 ? rest * (1 - airPosed) : 0;
        // **A crash grounds BOTH boots** (M6). The rest stance grounds one and
        // leaves the other on its pedal; a rider who has come off the wheel is
        // standing on the ground or lying beside it, not holding a riding
        // stance two metres from their pedals (`EUC_RIDER_MOTION_REFERENCE.md`
        // §16). Same machinery, one more reason to use it.
        const settling = Math.max(grounding, crashing);
        const outboard = crashing > grounding
          ? leg.side * RIDER_BLOCKOUT.crashFootOutboard
          : RIDER_BLOCKOUT.restFootOutboard;
        pedalReactionTarget.copy(leg.target).applyEuler(pedalReactionEuler);
        restAnkleTarget.set(
          lerp(pedalReactionTarget.x, outboard, settling),
          lerp(
            pedalReactionTarget.y + lift,
            RIDER_BLOCKOUT.ankleAbovePedal + groundY,
            settling,
          ),
          lerp(pedalReactionTarget.z + footAdjust, -RIDER_BLOCKOUT.restFootBack, settling),
        );
        // -- The free foot leaves its pedal (M36, §36.5) --------------------
        // **After the settling lerp**, so rest and a crash still own the foot
        // outright: those two ground it, and a gesture that blended on top of
        // a grounded target would lift a boot out of the pavement. (It cannot
        // happen anyway — `freeFoot` is already a product of `1 - rest` and
        // `1 - crash` — and the order is the guarantee rather than the comment
        // about it.)
        //
        // Offsets from the *pedal-rotated* target, so the released foot leaves
        // from where the pedal actually is under a wobbling, banked machine,
        // and drops `lift` and `footAdjust` on the way out: a foot in the air
        // is not being levered by a scraping pedal and is not repositioning
        // itself on one. `solveChain` below does the rest — same two bones,
        // same forward knee, no new joint.
        // Leaned over, the leg comes in to the air pose: spread as well, its
        // thigh would come through a skirt or a tied sweatshirt.
        const riding = freed > 0 ? clamp01(stance.oneFootRiding)
          * clamp01(1 - Math.abs(stance.rollAngle) / TRICK_POSES.footRiding.fadeRoll) : 0;
        if (freed > 0) {
          freeFootOffset.set(
            lerp(RIDER_BLOCKOUT.oneFootOutboard, TRICK_POSES.footRiding.outboard, riding),
            lerp(RIDER_BLOCKOUT.oneFootRise, TRICK_POSES.footRiding.rise, riding),
            lerp(RIDER_BLOCKOUT.oneFootTrail, TRICK_POSES.footRiding.trail, riding),
          );
          restAnkleTarget.set(
            lerp(restAnkleTarget.x, pedalReactionTarget.x + leg.side * freeFootOffset.x, freed),
            lerp(restAnkleTarget.y, pedalReactionTarget.y + freeFootOffset.y, freed),
            lerp(restAnkleTarget.z, pedalReactionTarget.z - freeFootOffset.z, freed),
          );
        }
        if (ragActive) {
          // The hip returns to its neutral seat on the particle-framed root,
          // and the ankle chases the foot particle instead of a pedal.
          leg.hip.position.x = lerp(leg.hip.position.x, leg.side * hipHalfWidth, rag);
          leg.hip.position.y = lerp(leg.hip.position.y, RIDER.hipHeight, rag);
          leg.hip.position.z *= 1 - rag;
          restAnkleTarget.lerp(leg.side > 0 ? stance.ragdollFootL : stance.ragdollFootR, rag);
        }
        if (ragActive) {
          applyRagdollLeg(leg,stance,rag);
          continue;
        }
        let toe = TRICK_POSES.footRiding.toe * freed * riding;
        trickKnee.copy(open > 0 ? bendScratch.set(Math.sign(leg.side) * open, 0, 1).normalize() : FORWARD);
        if (riding > 0) {
          trickKnee.lerp(trickAim.set(leg.side * TRICK_POSES.footRiding.kneeOut, 0, 1).normalize(), freed * riding);
        }
        if (posed > 0) {
          const side = leg.side > 0 ? 1 : -1;
          leg.hip.position.lerp(
            trickPoint.set(side * hipHalfWidth, 0, 0).applyQuaternion(trickHipTurn).add(pelvis.position), posed,
          );
          for (const id of TRICK_POSE_ORDER) {
            const w = trickShare[id];
            if (w <= 0) continue;
            if (placeFoot(id, side, stance.trickSeconds, trickPoint)) restAnkleTarget.lerp(trickPoint, w);
            placeKnee(id, side, inside ? amount * (1 - technical) : 0, trickAim);
            trickKnee.lerp(trickAim, w);
            toe = lerp(toe, toeDown(id, side, stance.trickSeconds), w);
          }
        }
        solveChain({
          origin: leg.hip.position,
          target: restAnkleTarget,
          upperLength: RIDER_BLOCKOUT.thighLength,
          lowerLength: RIDER_BLOCKOUT.shinLength,
          bendToward: trickKnee,
        }, reactionUpper, reactionLower);
        leg.hip.quaternion.copy(reactionUpper);
        leg.knee.quaternion.copy(reactionLower);
        SOLVE_INVERSE.copy(reactionUpper).multiply(reactionLower).invert()
          .multiply(pedalReactionQuaternion);
        leg.ankle.quaternion.copy(SOLVE_INVERSE);
        if (toe !== 0) leg.ankle.quaternion.multiply(trickTurn.setFromEuler(trickEuler.set(toe, 0, 0)));
      }

      // -- Arms: balance, never steering (motion reference 23) ---------------
      //
      // Braking sends the hands forward and outward to counterbalance hips
      // that have gone behind the axle; hard drive draws them back and
      // compact; a carve opens and lifts the OUTSIDE arm while the inside one
      // tucks, because "inside and outside arms respond differently" and
      // "avoid rigid mirrored poses". Every offset is applied on top of the
      // static right-arm asymmetry rather than replacing it, so no reaction
      // can flatten the pair into a mirror.
      //
      // The magnitudes are all under 6 cm on purpose. The failure mode here is
      // not subtlety, it is a rider who appears to be holding handlebars —
      // which is what hands rising and converging toward the centreline looks
      // like. These only ever move hands down-and-outward or forward at hip
      // height, and the outside hand is the only one that rises at all.
      //
      // In the air both arms open together and lift a little — "arms provide
      // limited correction", "arms open for balance" (§12.3, §12.4). It is the
      // one reaction here that is deliberately symmetric, because it is the
      // one situation where nothing is asymmetric about what the rider is
      // doing; the static right-arm offset still keeps them from mirroring.
      //
      // **The ease (owner, 2026-10-10: "so stiff looking").** Stopped or near
      // it, the carriage itself relaxes: soft elbows bowed out and back, hands
      // in, forward and turned toward the thighs (`easedHandTarget`). Every
      // reaction below still offsets it. Speed fades it (`armEaseForSpeed`),
      // and the air, a crash, the ragdoll, the three held stances and riding
      // backwards take it straight back, so each of those poses is the one it
      // always was. (Backwards is the counterweight stance; eased, round 1 put
      // Wyldist's turned glove 10 mm into his thigh in a reversing full-lock
      // crouch — 2 mm clear before. Gone by half the reverse blend, because
      // that blend lags the wheel by a tenth of a second and the remainder
      // still cost him 2 mm.)
      // A hand carrying something on its grip (the M14 paddle) keeps the
      // carriage its carry was authored against by `stance.carry`: that shaft
      // continues the forearm, so an eased forearm would swing it in across
      // the legs. A channel, not the grip's visibility — the paddle is shown
      // after this solve, so reading it here posed the arm a frame late.
      const ease = Math.max(clamp01(stance.armEase), rest)
        * (1 - air) * (1 - crashing) * (1 - rag) * (1 - tuck) * (1 - attack) * (1 - carving)
        * (1 - Math.min(1, 2 * reverse));
      const carry = clamp01(stance.carry);
      // Folded, in a crash and riding backward the arms have poses of their own.
      const handsFree = (1 - crashing) * (1 - rag) * (1 - tuck) * (1 - Math.min(1, 2 * reverse));
      for (const arm of arms) {
        // A pose turns the wrist about every axis; the ride only about one.
        if (posed > 0 || wasPosed) arm.hand.rotation.set(0, 0, 0);
        if (rag === 1) {
          arm.lastSplay = NaN;
          arm.hand.rotation.y = 0;
          arm.target.copy(arm.side > 0 ? stance.ragdollHandL : stance.ragdollHandR)
            .sub(pelvis.position).applyQuaternion(RAG_PELVIS_LOCAL_INVERSE);
          applyRagdollArm(arm,stance); continue;
        }
        const inside = insideSide !== 0 && Math.sign(arm.side) === insideSide;
        // Outside hand follows through, both arms open to catch a reversal.
        // A paddle remains under the swing solver's exclusive control.
        const free = arm.side < 0 ? 1 - carry : 1;
        const reach = Math.max(0, -Math.sign(arm.side) * stance.transfer) * free;
        const openArm = Math.max(reach, stance.catchLoad * free);
        // A wide stance needs less extra reach on a planted reversal.
        // Restore the full sweep as the bank brings the hem up to the hand.
        const opening = lerp(look.armCarriage.uprightTurnOpen ?? TURN.armOpen, TURN.armOpen, amount);
        const swung = clamp(stance.armSwing, -1, 1) * Math.sign(arm.side) * handsFree * free;
        const outer = Math.max(0, -swung);
        const inner = Math.max(0, swung);
        const lifted = clamp01(stance.armsUp) * handsFree * free;
        const splay = openArm * opening
          + outer * RIDER_BLOCKOUT.weightArmOut - inner * RIDER_BLOCKOUT.weightArmInside
          + lifted * RIDER_BLOCKOUT.weightAirOut
          + (look.armCarriage.hemClearance ?? 0) * amount
          + (driving + bracing) * RIDER_BLOCKOUT.armLoadSplay
          + amount * (inside
            ? -RIDER_BLOCKOUT.armCarveInsideTuck
            : RIDER_BLOCKOUT.armCarveOutsideSplay)
          + air * RIDER_BLOCKOUT.airArmSplay
          // "Arms move outward", then "arms widen" (§13.1, §13.2) — and on the
          // way back down, "arms gradually return inward" (§13.3), which is the
          // same line running backwards as the energy decays.
          // The stagger: arms out like a man on ice (M29).
          + wobble * RIDER_BLOCKOUT.wobbleArmSplay * (1 + motion.staggerArms)
          + crashing * RIDER_BLOCKOUT.crashArmSplay
          // The sway: the low-side arm drifts out and the high-side arm in,
          // which is what keeps the pair from ever reading as mirrored bars.
          + sway * Math.sign(arm.side) * motion.swayArmSplay
          // The tuck opens the arms only slightly. The reference hands are
          // back and low, not out — a wide tuck reads as a tightrope walker.
          + tuck * RIDER_BLOCKOUT.tuckArmSplay
          // The attack stance pins the arms *in*; the hard carve throws the
          // outside one out and leaves the inside one where the ordinary
          // carve reaction put it.
          + attack * RIDER_BLOCKOUT.attackArmSplay
          + (inside ? 0 : carving * RIDER_BLOCKOUT.carveStanceOutsideSplay)
          // Backwards: "arms held slightly outward from the body ... as
          // counterweights". Balance, never bars — down-and-out only.
          + reverse * RIDER_BLOCKOUT.reverseArmSplay;
        const forward = reach * TURN.armReach + bracing * RIDER_BLOCKOUT.armBrakeForward
          - driving * RIDER_BLOCKOUT.armAccelBack
          // Hands finish *behind* the hips in a tuck, which is both the
          // reference pose and the furthest thing from a handlebar grip.
          - tuck * RIDER_BLOCKOUT.tuckArmBack
          - attack * RIDER_BLOCKOUT.attackArmBack
          // The asymmetry is the carve photograph's whole signature: the
          // outside glove reaches across the machine, the inside one trails.
          + (inside
            ? -carving * RIDER_BLOCKOUT.carveStanceInsideBack
            : carving * RIDER_BLOCKOUT.carveStanceOutsideForward)
          // And a little fore-aft alternation with the sway (M29).
          + sway * Math.sign(arm.side) * motion.swayArmSwing
          + inner * RIDER_BLOCKOUT.weightArmInsideForward;
        const rise = openArm * TURN.armLift + (inside ? 0 : amount * RIDER_BLOCKOUT.armCarveOutsideRise)
          + air * RIDER_BLOCKOUT.airArmRise
          + outer * RIDER_BLOCKOUT.weightArmRise + lifted * RIDER_BLOCKOUT.weightAirRise
          + wobble * RIDER_BLOCKOUT.wobbleArmRise * (1 + motion.staggerArms)
          // And drop, so the hands do not ride up as the torso hinges over
          // them — the one way a tuck could still find the handlebar pose.
          - tuck * RIDER_BLOCKOUT.tuckArmDrop
          - attack * RIDER_BLOCKOUT.attackArmDrop
          + (inside
            ? carving * RIDER_BLOCKOUT.carveStanceInsideRise
            : -carving * RIDER_BLOCKOUT.carveStanceOutsideDrop)
          // "Arms protect body" (§16). Symmetric, deliberately: there is
          // nothing asymmetric about coming off.
          + crashing * RIDER_BLOCKOUT.crashArmRise;

        // M14. Only the right arm swings, and only while a swing is running.
        // **This term joins the early-out below or the arm freezes mid-swing**
        // — every other input here is a slow pose curve, and the guard exists
        // because most frames move none of them; a swing moves nothing *but*
        // this, so an unguarded swing is an arm that never leaves its carriage.
        const swinging = arm.side < 0 ? clamp(stance.swingBlend, 0, 1) : 0;
        const eased = arm.side < 0 ? ease * (1 - carry) : ease;

        if (
          !ragActive
          && posed <= 0 && !wasPosed
          && swinging <= 1e-6
          && Math.abs(swinging - arm.lastSwing) < 1e-6
          && Math.abs(splay - arm.lastSplay) < 1e-6
          && Math.abs(forward - arm.lastForward) < 1e-6
          && Math.abs(rise - arm.lastRise) < 1e-6
          && Math.abs(eased - arm.lastEase) < 1e-6
        ) continue;

        arm.lastSplay = splay;
        arm.lastForward = forward;
        arm.lastRise = rise;
        arm.lastSwing = swinging;
        arm.lastEase = eased;
        // At zero ease each lerp returns its first argument exactly, so a
        // riding pose solves bit for bit as it did before the ease existed.
        // The inward draw stays out of a corner (`1 - amount`): there the hips
        // drop and swing under the hands and the carve reaction owns the width
        // — round 2 measured Wyldist's eased glove 4 mm into his thigh in a
        // full-lock technical turn (19 mm clear before; 22 mm with this).
        arm.target.set(
          Math.sign(arm.side) * (lerp(arm.baseSplay, arm.easedSplay, eased * (1 - amount)) + splay),
          lerp(arm.baseTarget.y, arm.easedTarget.y, eased) + rise,
          lerp(arm.baseTarget.z, arm.easedTarget.z, eased) + forward,
        );
        if (outer + lifted > 0) {
          const most = (RIDER_BLOCKOUT.upperArmLength + RIDER_BLOCKOUT.forearmLength) * RIDER_BLOCKOUT.weightArmReachMax;
          const far = arm.target.distanceTo(arm.shoulder.position);
          if (far > most) arm.target.lerp(arm.shoulder.position, (1 - most / far) * Math.min(1, (outer + lifted) * 4));
        }
        // The bow and the hand's turn hand back to the swing as it commits,
        // so the M14 arm still goes out along its paddle exactly as before.
        const settle = eased * (1 - swinging);
        arm.hand.rotation.y = settle > 0 ? Math.sign(arm.side) * RIDER_BLOCKOUT.armEaseHandRoll * settle : 0;
        // The deeper right elbow points further back, so its bow seen from the
        // front matches the left's instead of flaring wider (round 2).
        const bowOut = arm.side < 0 ? RIDER_BLOCKOUT.armEaseElbowOutRight : RIDER_BLOCKOUT.armEaseElbowOut;
        const bend = settle > 0
          ? arm.easedBend.set(Math.sign(arm.side) * bowOut * settle, 0, -1).normalize()
          : arm.bendToward;
        if (swinging > 0) {
          // Out along the swing, at very nearly full extension.
          //
          // **Nearly, not fully.** Past full reach `solveChain` stops solving a
          // bend and simply points the limb, and every downstream arm reaction
          // then silently stops moving — the ceiling `riderLook.ts` records,
          // and a swing is the one pose in this game that goes looking for it.
          //
          // The target is the *grip*, not the paddle head: the head is
          // `PADDLE.reach` from the shoulder and no arm is that long, which is
          // what the shaft is for. `render/paddle.ts` covers the remainder and
          // aims itself at the simulation's own head position.
          const extent = (RIDER_BLOCKOUT.upperArmLength + RIDER_BLOCKOUT.forearmLength) * 0.94;
          SWING_TARGET.set(
            arm.shoulder.position.x + Math.sin(stance.swingAngle) * extent,
            arm.shoulder.position.y - extent * RIDER_BLOCKOUT.armHangFraction * 0.35,
            arm.shoulder.position.z + Math.cos(stance.swingAngle) * extent,
          );
          arm.target.lerp(SWING_TARGET, swinging);
        }
        if (ragActive) {
          // The hand particle arrives in the root's frame; the arm chain
          // solves in the pelvis's, so re-express it there before blending.
          RAG_TARGET.copy(arm.side > 0 ? stance.ragdollHandL : stance.ragdollHandR)
            .sub(pelvis.position)
            .applyQuaternion(RAG_PELVIS_LOCAL_INVERSE);
          arm.target.lerp(RAG_TARGET, rag);
        }
        if (ragActive) {
          applyRagdollArm(arm,stance);
          continue;
        }
        // `bend` is the arm's own stored vector, so a pose works on a copy.
        let placed = 0;
        if (posed > 0) {
          const leg = legs[arm.side > 0 ? 1 : 0]!;
          const side = arm.side > 0 ? 1 : -1;
          posedBody.up.set(0, 1, 0).applyQuaternion(pelvis.quaternion);
          posedBody.shoulder.copy(arm.shoulder.position).applyQuaternion(pelvis.quaternion).add(pelvis.position);
          posedBody.hip.copy(leg.hip.position);
          posedBody.thigh.set(0, -1, 0).applyQuaternion(leg.hip.quaternion);
          trickElbow.copy(bend);
          for (const id of TRICK_POSE_ORDER) {
            // A paddle in this hand keeps its carry, and a swing its reach.
            const w = trickShare[id] * (side < 0 ? (1 - swinging) * (1 - carry) : 1);
            if (w <= 0) continue;
            placeHand(id, side, posedBody, trickFit, handPlace);
            arm.target.lerp(handPlace.wrist.sub(pelvis.position).applyQuaternion(pelvisInverse), w);
            trickElbow.lerp(handPlace.elbow.applyQuaternion(pelvisInverse).normalize(), w);
            // The hand hangs along its own -Y with the palm on -Z.
            handPlace.along.negate().normalize();
            trickAim.crossVectors(handPlace.along, handPlace.back).normalize();
            handPlace.back.crossVectors(trickAim, handPlace.along);
            trickTurn.setFromRotationMatrix(trickBasis.makeBasis(trickAim, handPlace.along, handPlace.back));
            if (placed === 0) trickHandTurn.copy(trickTurn);
            else trickHandTurn.slerp(trickTurn, w);
            placed = 1 - (1 - placed) * (1 - w);
          }
        }
        solveChain({
          origin: arm.shoulder.position,
          target: arm.target,
          upperLength: RIDER_BLOCKOUT.upperArmLength,
          lowerLength: RIDER_BLOCKOUT.forearmLength,
          bendToward: placed > 0 ? trickElbow : bend,
        }, reactionUpper, reactionLower);
        arm.shoulder.quaternion.copy(reactionUpper);
        arm.elbow.quaternion.copy(reactionLower);
        if (placed > 0) {
          trickTurn.copy(pelvis.quaternion).multiply(reactionUpper).multiply(reactionLower).invert()
            .multiply(trickHandTurn);
          arm.hand.quaternion.slerp(trickTurn, placed);
        }
      }

      // -- Head -------------------------------------------------------------
      //
      // Two independent joints on one group, and the Euler order matters.
      // three.js applies 'XYZ' as Rx * Ry * Rz, so the pitch below is taken in
      // the torso's frame and the yaw then happens about the already-pitched
      // neck axis — a head that turns about its own spine rather than about
      // the world's vertical, which is what keeps a launch pose from swinging
      // the helmet sideways when the rider looks into a corner.
      //
      // Pitch: partial stabilisation against the torso's total fore-aft hinge
      // (wheel share plus pelvis share plus the relaxed rest pitch). Eyes on
      // the route through a launch, no head-throw during hard braking.
      //
      // On the way down the head goes to the landing on top of that: "head
      // tracks landing", "head looks toward landing", "head focused on landing
      // surface" (§12.2-§12.4). Only while falling — a rider on the way up is
      // still looking ahead — and only by the air blend, so it fades in and
      // out with the flight rather than snapping at the apex.
      //
      // The tuck's own hinge is stabilised harder and on its own allowance
      // (M8.6). Head-up is the *defining* feature of that pose — a rider
      // folded over the wheel with their eyes on the tyre is a rider about to
      // hit something — and the general allowance is already spent by the time
      // the torso is 30 degrees further forward, so a shared clamp would have
      // silently buried the head exactly when it matters most.
      const tuckPitch = torsoPitch - stance.torsoPitch;
      neck.rotation.x = -clamp(
        (riderPitch + RIDER_BLOCKOUT.torsoRestPitch) * RIDER_BLOCKOUT.headStabilizationFactor,
        -RIDER_BLOCKOUT.headStabilizationMax,
        RIDER_BLOCKOUT.headStabilizationMax,
      ) - clamp(
        tuckPitch * RIDER_BLOCKOUT.tuckHeadStabilization,
        0,
        RIDER_BLOCKOUT.tuckHeadStabilizationMax,
      ) - (stance.falling ? air * RIDER_BLOCKOUT.airHeadDown : 0)
      // The sip (M29): stopped, the head goes back to the hat's tubes — the
      // one thing the style moves at a standstill, on the rest blend alone.
      - rest * motion.sipNeckPitch;
      let tailFall = 0;
      if (posed > 0) for (const id of TRICK_POSE_ORDER) {
        const w = trickShare[id];
        if (w <= 0) continue;
        const lift = id === 'sit' ? -pelvis.rotation.x * TRICK_POSES.sit.neckShare
          : id === 'grab' && trickFit.skirt ? TRICK_POSES.skirt.grabNeckPitch : TRICK_POSES[id].neckPitch;
        neck.rotation.x = lerp(neck.rotation.x, lift, w);
        tailFall = lerp(tailFall, TRICK_POSES.tailFall[id], w);
      }
      for (const updateTail of tailUpdates) updateTail(tailFall);
      // Yaw: the rider looks where they intend to go (motion reference 22).
      // The controller already carries the sign and the smoothing; this joint
      // only spends it.
      //
      // Backwards, where they intend to go is BEHIND them, so the steer-driven
      // look crossfades into the over-the-shoulder look rather than adding to
      // it: on top of the pelvis twist the composed head lands near 86 degrees
      // from the wheel's nose — over the left shoulder, eyes on the travel —
      // and a full-lock steer can never stack the two into an owl pose.
      neck.rotation.y = lerp(lookYaw, RIDER_BLOCKOUT.reverseHeadYaw, reverse);

      // -- Hair that keeps hanging (M23) ------------------------------------
      //
      // The pivot gives back what the body just did. `torsoPitch` is the whole
      // fore-aft hinge and `neck.rotation.x` is the head's share of it, so
      // their sum less the resting tilt is how far the neck frame has folded
      // from the carriage the hair was modelled in — and that is exactly the
      // rotation that used to drive the mass through her back.
      //
      // Yaw is a *lag* rather than a give-back: at full compensation the hair
      // would sit dead still while the head turned inside it, which loses the
      // one thing the owner liked about it ("it moves away and reveals the
      // logo while riding"). A third of the turn is enough to keep the mass
      // out of the shoulder and still swing.
      //
      // Roll hangs the mass out of the corner, which is where gravity puts it
      // on a rider leaned into one, and is the third of the three combinations
      // the owner asked to be checked.
      if (hairSway !== null) {
        // **Solved as an orientation, not as three angles.** The node is a
        // child of the neck, so "give back the head's pitch and lag its yaw"
        // is a composition — and Euler angles do not compose: cancelling a
        // 0.88 rad yaw underneath a 0.45 rad pitch by writing the negative
        // yaw leaves a cross term, which is what put the mass 36 mm further
        // into her torso in the look-behind stance with the yaw already
        // nominally cancelled. Naming the pose the hair should *hold* and
        // dividing out the joint it hangs from has no such residue.
        //
        //   - **Pitch** returns to its resting angle. Draping over a back is
        //     not hanging under gravity: a folded rider's back is tilted, and
        //     hair pinned to world-vertical would pass through it. Holding the
        //     rest angle in the torso's own frame is what a mass lying on a
        //     back does, and it is the only pose that cannot penetrate.
        //   - **Trail** then lifts it *off* the back as the fold deepens —
        //     positive is backward here — which is the wind, and the one
        //     direction that adds clearance rather than spending it.
        //   - **Yaw** follows part of the turn and then stops at the shoulder,
        //     which keeps what the owner liked ("it moves away and reveals the
        //     logo") without sweeping the fall through her.
        //   - **Roll** is deliberately absent; `RIDER_BLOCKOUT` carries the
        //     measurement that ruled it out.
        //
        // **And the pitch never goes below the head's own** — the owner's
        // report, mid-repair: *"the hair detaches when hard breaking."* Every
        // sentence above was reasoned from a rider folding *forward*, where
        // the head cranes up and giving that rotation back is what keeps the
        // mass lying on the back. A hard brake is the same stabiliser running
        // the other way: it settles at −0.70 rad of backward lean and **holds
        // there**, which tips the head 0.39 rad forward, and a mass that
        // insists on the torso's rest angle underneath it swings 0.46 rad down
        // and forward about the neck joint — 55 mm at the middle of the fall,
        // which slides the roots out from under the helmet rim and opens a gap
        // between the two. Hair grows out of a scalp: it may lag a head that
        // turns and it may lift off a back that folds, but it cannot rotate
        // *below* where it is attached. The floor is the head's own pitch,
        // which is a no-op for every forward stance — there the give-back is
        // already above it — and rides the skull rigidly through a brake.
        const fold = Math.max(0, (posed > 0 ? pelvis.rotation.x : torsoPitch) - RIDER_BLOCKOUT.torsoRestPitch);
        const trickHairLift = posed * Math.max(0, fold - TRICK_POSES.hairLiftFrom) * TRICK_POSES.hairLift;
        HAIR_EULER.set(
          Math.max(
            HAIR_NECK_REST + fold * RIDER_BLOCKOUT.hairTrailPitch + trickHairLift,
            neck.rotation.x,
          ),
          clamp(
            neck.rotation.y * (1 - RIDER_BLOCKOUT.hairFollowYaw),
            -RIDER_BLOCKOUT.hairYawMax,
            RIDER_BLOCKOUT.hairYawMax,
          ),
          0,
        );
        HAIR_TARGET.setFromEuler(HAIR_EULER);
        HAIR_INVERSE.copy(neck.quaternion).invert().multiply(HAIR_TARGET);
        // The ragdoll owns the body outright; the hair goes back to hanging
        // off the joint it is parented to and lets the particles carry it.
        if (rag > 0) HAIR_INVERSE.slerp(HAIR_REST.identity(), rag);
        hairSway.quaternion.copy(HAIR_INVERSE);
        // And a little back off the shoulder blades as it folds: rotation
        // alone pivots about the nape, which clears the tips and not the
        // roots, and the roots are what press into the yoke of the suit.
        hairSway.position.z = -RIDER_BLOCKOUT.hairFollowLift
          * clamp(fold / RIDER_BLOCKOUT.hairFollowPitchMax, 0, 1) * (1 - rag);
      }

      // -- The ragdoll head (M15) -------------------------------------------
      // The neck leans the head toward its particle, which is what makes the
      // tumble read from the chase camera: a body that rolls while the head
      // stays route-focused is a statue, and a head that lolls with the fall
      // is a person having a bad afternoon. The lean clamps at the horizontal
      // rather than solving a fully inverted hang — a small dignity the
      // non-graphic rule is happy to pay for, and a gimbal headache avoided.
      // `neck.rotation.z` has no other owner; it is restored to zero the
      // frame the blend ends, because this branch runs every frame.
      if (ragActive) {
        RAG_TARGET.copy(stance.ragdollHead)
          .sub(pelvis.position)
          .applyQuaternion(RAG_PELVIS_LOCAL_INVERSE);
        const towardY = Math.max(0.08, RAG_TARGET.y - shoulderY);
        neck.rotation.x = lerp(neck.rotation.x, Math.atan2(RAG_TARGET.z, towardY), rag);
        neck.rotation.y *= 1 - rag;
        neck.rotation.z = -Math.atan2(RAG_TARGET.x, towardY) * rag;
      } else {
        // The ride style's head (M29): a tilt with the sway, and the loll
        // into a wobble's swing. Zero for every look without a `motion`
        // table, which is every look but one — so this axis keeps its one
        // owner and its old value for everyone the M15 comment was written
        // about. Negative leans toward +X, the rider's left, with the sway.
        neck.rotation.z = -sway * motion.swayHeadTilt
          - wobble * footPhase * motion.staggerHeadLoll;
      }
      for (const updateSurface of surfaceUpdates) updateSurface();
      turnHem?.(hemTurn);
    },
    dispose(): void {
      surfaceUpdates.length = 0;
      for (const geometry of geometries) geometry.dispose();
      for (const material of materials) material.dispose();
      // The look's printed sheet, if it had one. A texture is a GPU resource
      // like the other two and the M0 resource test counts it as one.
      for (const texture of textures) texture.dispose();
      geometries.length = 0;
      materials.length = 0;
      textures.length = 0;
      root.removeFromParent();
    },
  };
}
