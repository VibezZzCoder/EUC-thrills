/*! EUC Thrills — (c) 2026 VibezZzCoder — MIT — https://github.com/VibezZzCoder/EUC-thrills */
import { FIRST_RAMP } from '../data/tuning.ts';
import type { LevelPlan } from '../level/plan.ts';
import { createGroundSample, type TerrainSampler } from '../simulation/world.ts';
import { wrapAngle } from '../shared/maths.ts';

/**
 * The ramp the tricks list sends a beginner to, and the way to it.
 *
 * By trick zone, so a place that has none of these simply has no list. The
 * first is the one to begin on, wherever it can be ridden straight at.
 */
interface BeginnerRamp {
  readonly zone: string;
  /** The one heading it is ridden at, radians, or null for any side. */
  readonly headingY: number | null;
}

const BEGINNER_RAMPS: readonly BeginnerRamp[] = Object.freeze([
  // Foundry Yard: two small kickers thrown toward +X, and the pyramid.
  { zone: 'kicker-k2', headingY: Math.PI / 2 },
  { zone: 'kicker-k1', headingY: Math.PI / 2 },
  { zone: 'hip-pyramid', headingY: null },
  // Switchback Park: its one plain ramp, a long dirt rise to a lip and a level
  // table. Every 180, one foot and tuck measured there lands clean.
  { zone: 'kicker', headingY: Math.PI / 2 },
]);

interface Site {
  /** What to ride at: the foot of a ramp, the middle of a pyramid. */
  readonly x: number;
  readonly z: number;
  /** From there back to where it starts to rise, metres. */
  readonly reach: number;
  readonly headingY: number | null;
}

function siteOf(plan: LevelPlan, ramp: BeginnerRamp): Site | null {
  const zone = (plan.trickZones ?? []).find((candidate) => candidate.id === ramp.zone);
  if (zone === undefined) return null;
  const xs = zone.corners.map((corner) => corner.x);
  const zs = zone.corners.map((corner) => corner.z);
  const x = (Math.min(...xs) + Math.max(...xs)) / 2;
  const z = (Math.min(...zs) + Math.max(...zs)) / 2;
  if (ramp.headingY === null) {
    return { x, z, reach: (Math.max(...xs) - Math.min(...xs)) / 2, headingY: null };
  }
  const aheadX = Math.sin(ramp.headingY);
  const aheadZ = Math.cos(ramp.headingY);
  const near = Math.min(...zone.corners.map((corner) => (corner.x - x) * aheadX + (corner.z - z) * aheadZ));
  return { x: x + near * aheadX, z: z + near * aheadZ, reach: 0, headingY: ramp.headingY };
}

export interface RampWay {
  /** As the checkpoint arrow takes it: 0 ahead, positive to the rider's left. */
  bearing: number;
  metres: number;
}

export class FirstRamp {
  private readonly sites: readonly Site[];
  private readonly ground = createGroundSample();
  private readonly out: RampWay = { bearing: 0, metres: 0 };
  private chosen = 0;
  private asked = 0;
  private wanted = -1;
  private wantedFor = 0;
  /** The place has curved walls, which turn a rider round by themselves. */
  readonly curvedWalls: boolean;

  constructor(plan: LevelPlan) {
    this.sites = BEGINNER_RAMPS.map((ramp) => siteOf(plan, ramp)).filter((site) => site !== null);
    this.curvedWalls = (plan.trickZones ?? []).some((zone) => zone.id.startsWith('qp-'));
  }

  /** Whether the place has a ramp to learn on, so the tricks list belongs there. */
  get here(): boolean {
    return this.sites.length > 0;
  }

  /** Once a drawn frame while it is wanted. The same object comes back every time. */
  way(terrain: TerrainSampler, x: number, z: number, headingY: number, dt: number): RampWay | null {
    if (this.sites.length === 0) return null;
    if (this.sites.length > 1) this.choose(terrain, x, z, dt);
    const site = this.sites[this.chosen];
    this.out.bearing = wrapAngle(Math.atan2(site.x - x, site.z - z) - headingY);
    this.out.metres = Math.max(0, Math.hypot(site.x - x, site.z - z) - site.reach);
    return this.out;
  }

  /**
   * The first in the table if it can be ridden straight at, else the nearest
   * that can. It must win for a while, so the arrow does not jump about.
   */
  private choose(terrain: TerrainSampler, x: number, z: number, dt: number): void {
    this.asked -= dt;
    if (this.asked > 0) return;
    this.asked = FIRST_RAMP.lookSeconds;
    let best = 0;
    let least = Number.POSITIVE_INFINITY;
    for (let index = 0; index < this.sites.length; index += 1) {
      const site = this.sites[index];
      const metres = Math.hypot(site.x - x, site.z - z) - site.reach;
      if (metres >= least || !this.straight(terrain, site, x, z, metres)) continue;
      least = metres;
      best = index;
      if (index === 0) break;
    }
    // On the ramp or with a wall in every way: stay with the one they were sent to.
    if (least === Number.POSITIVE_INFINITY || best === this.chosen) {
      this.wanted = -1;
      return;
    }
    if (this.wanted !== best) {
      this.wanted = best;
      this.wantedFor = 0;
    } else this.wantedFor += FIRST_RAMP.lookSeconds;
    if (this.wantedFor < FIRST_RAMP.settleSeconds) return;
    this.chosen = best;
    this.wanted = -1;
  }

  private straight(terrain: TerrainSampler, site: Site, x: number, z: number, metres: number): boolean {
    if (metres < FIRST_RAMP.leastRunMetres) return false;
    const toward = Math.atan2(site.x - x, site.z - z);
    if (site.headingY !== null && Math.abs(wrapAngle(toward - site.headingY)) > FIRST_RAMP.approachRadians) return false;
    const aheadX = Math.sin(toward);
    const aheadZ = Math.cos(toward);
    let before = Number.NaN;
    for (let at = 0; at < metres; at += FIRST_RAMP.sampleMetres) {
      terrain.sampleGround(x + aheadX * at, z + aheadZ * at, this.ground);
      if (Math.abs(this.ground.height - before) > FIRST_RAMP.stepMetres) return false;
      before = this.ground.height;
    }
    return true;
  }
}
