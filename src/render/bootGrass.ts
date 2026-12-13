/*! EUC Thrills — (c) 2026 VibezZzCoder — MIT — https://github.com/VibezZzCoder/EUC-thrills */
import type { Clump, PreparedEnvironmentVegetation } from './environmentVegetationPlan.ts';
import type { LevelPlan } from '../level/plan.ts';
import { ENVIRONMENT_VEGETATION } from '../data/tuning.ts';

/** One contiguous transfer of the original double-precision clump values.
 * A batch stores indices into that order to preserve shared clump identity. */
export interface StoredGrass extends Omit<PreparedEnvironmentVegetation, 'clumps' | 'batches' | 'source'> {
  rows: Float64Array;
  members: Map<string, Uint32Array>;
}
const width = 11;

export function packGrass(grass: PreparedEnvironmentVegetation): StoredGrass {
  const { clumps, batches, ordinaryClumps, corridorClumps, populationCapped, candidateChecks, stride } = grass;
  const rows = new Float64Array(clumps.length * width);
  const indices = new Map<Clump, number>();
  for (let i = 0; i < clumps.length; i++) {
    const c = clumps[i], at = i * width;
    indices.set(c, i);
    rows[at] = c.x; rows[at + 1] = c.y; rows[at + 2] = c.z;
    rows[at + 3] = c.nx; rows[at + 4] = c.ny; rows[at + 5] = c.nz;
    rows[at + 6] = c.height; rows[at + 7] = c.yaw; rows[at + 8] = c.tint;
    rows[at + 9] = c.rank; rows[at + 10] = Number(c.corridor);
  }
  const members = new Map<string, Uint32Array>();
  for (const [key, batch] of batches) {
    const list = new Uint32Array(batch.length);
    for (let i = 0; i < batch.length; i++) {
      const index = indices.get(batch[i].clump);
      if (index === undefined || batch[i].ordinary !== (index < ordinaryClumps)) throw Error('Invalid grass batch');
      list[i] = index;
    }
    members.set(key, list);
  }
  return { rows, members, ordinaryClumps, corridorClumps, populationCapped, candidateChecks, stride };
}

export function unpackGrass(stored: StoredGrass, source: LevelPlan): PreparedEnvironmentVegetation {
  const { rows, members, ordinaryClumps, corridorClumps, populationCapped, candidateChecks, stride } = stored;
  const count = rows.length / width;
  if (!(rows instanceof Float64Array) || !Number.isInteger(count) || count > ENVIRONMENT_VEGETATION.ultraClumpLimit
    || ordinaryClumps > count || members.size > ENVIRONMENT_VEGETATION.maximumSpatialBatches) throw Error('Invalid grass rows');
  const clumps: Clump[] = [];
  for (let at = 0; at < rows.length; at += width) {
    clumps.push({ x: rows[at], y: rows[at + 1], z: rows[at + 2],
      nx: rows[at + 3], ny: rows[at + 4], nz: rows[at + 5],
      height: rows[at + 6], yaw: rows[at + 7], tint: rows[at + 8],
      rank: rows[at + 9], corridor: rows[at + 10] === 1 });
  }
  const batches: PreparedEnvironmentVegetation['batches'] = new Map();
  const assigned = new Uint8Array(count);
  let total = 0;
  for (const [key, list] of members) {
    if (!(list instanceof Uint32Array) || list.length > count - total) throw Error('Invalid grass batch');
    const batch = [];
    for (const index of list) {
      if (index >= count || assigned[index]) throw Error('Invalid grass member');
      assigned[index] = 1;
      batch.push({ clump: clumps[index], ordinary: index < ordinaryClumps });
    }
    batches.set(key, batch); total += list.length;
  }
  if (total !== count) throw Error('Incomplete grass batches');
  return { source, clumps, ordinaryClumps, corridorClumps, populationCapped, candidateChecks, stride, batches };
}
