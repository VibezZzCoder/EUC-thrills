/*! EUC Thrills — (c) 2026 VibezZzCoder — MIT — https://github.com/VibezZzCoder/EUC-thrills */
import type { BootCache } from '../platform/bootCache.ts';
import { GENERATED_LEVEL_PREFIX } from '../level/generateRoute.ts';
import type { LevelPlan, Heightfield } from '../level/plan.ts';
import type { SurfaceId } from '../simulation/world.ts';
import { fieldMatches, type SceneryData } from '../render/bootScenery.ts';
import { packEdges, unpackEdges, type StoredGroundEdges } from '../render/storedGroundEdges.ts';
import { packGrass, unpackGrass, type StoredGrass } from '../render/bootGrass.ts';
import type { PreparedPopulationWorld } from './populationWorld.ts';

interface BootCity extends PreparedPopulationWorld {
  readonly seed: string;
  readonly scenery: SceneryData;
}

interface StoredGrid extends Omit<Heightfield, 'heights' | 'surfaces'> {
  heights: Float64Array;
  surfaces: Uint8Array;
  palette: SurfaceId[];
}
type StoredLevel = Omit<LevelPlan, 'heightfield'> & { heightfield: StoredGrid };
interface StoredCity extends Omit<BootCity, 'level' | 'scenery'> {
  level: StoredLevel;
  scenery: Omit<SceneryData, 'edges' | 'grass'> & {
    edges: Omit<StoredGroundEdges, 'source'> & { source: StoredLevel };
    grass: StoredGrass & { source: StoredLevel };
  };
}

/** This is a transport format only. A generated field has hundreds of
 * thousands of repeated surface strings. Send one byte per label and all
 * the original bits of each height through the browser's structured clone. */
export function packGrid(field: Heightfield): StoredGrid {
  const labels = new Map<SurfaceId, number>(), palette: SurfaceId[] = [];
  const surfaces = new Uint8Array(field.surfaces.length);
  for (let i = 0; i < surfaces.length; i++) {
    const value = field.surfaces[i];
    let index = labels.get(value);
    if (index === undefined) {
      if (palette.length >= 256 || typeof value !== 'string') throw Error('Invalid cached surface');
      index = palette.length; palette.push(value); labels.set(value, index);
    }
    surfaces[i] = index;
  }
  return { ...field, heights: new Float64Array(field.heights), surfaces, palette };
}

export function unpackGrid(stored: StoredGrid): Heightfield {
  const { palette, ...field } = stored;
  const { columns, rows, heights, surfaces } = field;
  if (!(heights instanceof Float64Array) || heights.length !== columns * rows
    || !(surfaces instanceof Uint8Array) || surfaces.length !== (columns - 1) * (rows - 1)
    || palette.length > 256) throw Error('Invalid cached grid');
  const samples: number[] = new Array(heights.length), labels: SurfaceId[] = new Array(surfaces.length);
  for (let i = 0; i < heights.length; i++) samples[i] = heights[i];
  for (let i = 0; i < surfaces.length; i++) {
    if (surfaces[i] >= palette.length) throw Error('Invalid cached surface index');
    labels[i] = palette[surfaces[i]];
  }
  return { ...field, heights: samples, surfaces: labels };
}

export async function readBootCity(cache: BootCache, seed: string): Promise<BootCity | null> {
  try {
    const city = await cache.read as StoredCity;
    if (!city || city.seed !== seed) return null;
    const { level, population, scenery } = city;
    const origin = level.districtAdjacency?.sourceWorldId ?? level.populationSourceWorldId ?? level.id;
    if (origin !== GENERATED_LEVEL_PREFIX + seed || population.installedWorldId !== level.id
      || scenery.grass.source !== level || scenery.edges.source !== level) return null;
    const plan = { ...level, heightfield: unpackGrid(level.heightfield) };
    const restored: SceneryData = { ...scenery, edges: unpackEdges({ ...scenery.edges, source: plan }),
      grass: unpackGrass(scenery.grass, plan) };
    return fieldMatches(restored) ? { seed, level: plan, population, scenery: restored } : null;
  } catch { return null; }
}

export function saveBootCity(cache: BootCache, seed: string, world: PreparedPopulationWorld, scenery: SceneryData): void {
  if (scenery.edges.source !== world.level || scenery.grass.source !== world.level) return;
  try {
    const level = { ...world.level, heightfield: packGrid(world.level.heightfield) };
    cache.save({ seed, level, population: world.population, scenery: { ...scenery,
      edges: { ...packEdges(scenery.edges), source: level }, grass: { ...packGrass(scenery.grass), source: level },
    } } satisfies StoredCity);
  } catch { /* Optional storage must never prevent a first ride. */ }
}
