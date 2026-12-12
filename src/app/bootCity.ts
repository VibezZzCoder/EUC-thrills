/*! EUC Thrills — (c) 2026 VibezZzCoder — MIT — https://github.com/VibezZzCoder/EUC-thrills */
import type { BootCache } from '../platform/bootCache.ts';
import { GENERATED_LEVEL_PREFIX } from '../level/generateRoute.ts';
import { fieldMatches, type SceneryData } from '../render/bootScenery.ts';
import type { PreparedPopulationWorld } from './populationWorld.ts';

interface BootCity extends PreparedPopulationWorld {
  readonly seed: string;
  readonly scenery: SceneryData;
}

export async function readBootCity(cache: BootCache, seed: string): Promise<BootCity | null> {
  try {
    const city = await cache.read as BootCity;
    if (!city || city.seed !== seed) return null;
    const { level, population, scenery } = city;
    const origin = level.districtAdjacency?.sourceWorldId ?? level.populationSourceWorldId ?? level.id;
    if (origin !== GENERATED_LEVEL_PREFIX + seed || population.installedWorldId !== level.id
      || scenery.grass.source !== level || scenery.edges.source !== level || !fieldMatches(scenery)) return null;
    return city;
  } catch { return null; }
}

export function saveBootCity(cache: BootCache, seed: string, world: PreparedPopulationWorld, scenery: SceneryData): void {
  cache.save({ seed, level: world.level, population: world.population, scenery } satisfies BootCity);
}
