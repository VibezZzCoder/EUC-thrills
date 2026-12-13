/*! EUC Thrills — (c) 2026 VibezZzCoder — MIT — https://github.com/VibezZzCoder/EUC-thrills */
/** Test-only projection. Ground inspection still needs the four source anchors
 * of a cell, including ones a seam replaced. An installed tile only holds
 * referenced corners, and several indices may now share identical attributes. */
import type { BufferGeometry, Mesh } from 'three';
import { createTerrain } from '../src/render/terrain.ts';
import type { PreparedGroundEdges } from '../src/render/sharedGroundEdgePlan.ts';
import type { LevelPlan } from '../src/level/plan.ts';
import type { BuildRecipe } from '../src/render/ultra/ultraTypes.ts';
import { DEFAULT_SPATIAL_BATCH_METRES } from '../src/render/spatialBatching.ts';
import { partitionIndexedGeometry } from '../src/render/spatialGeometry.ts';

/** Compare each actual index to the same directed corner of the same draw.
 * A source vertex always maps to one destination. Distinct source vertices
 * may merge only if every requested storage word agrees. */
export function verifyGroundOrder(installed: readonly Mesh[], source: readonly BufferGeometry[], lanes: string[]): void {
  if (!installed.length || installed.length !== source.length) throw Error('Different ground tile count');
  const map = new Int32Array(source[0].getAttribute('position').count).fill(-1);
  const count = installed[0].geometry.getAttribute('position').count;
  for (const [i, tile] of installed.entries()) {
    const current = tile.geometry, reference = source[i];
    const a = current.index?.array, b = reference.index?.array;
    if (!a || !b || a.length !== b.length || a.constructor !== b.constructor
      || JSON.stringify(current.groups) !== JSON.stringify(reference.groups)) throw Error('Different ground draw layout');
    const pairs = lanes.map(name => {
      const x = current.getAttribute(name), y = reference.getAttribute(name);
      if (x.count !== count || y.count !== map.length || x.itemSize !== y.itemSize
        || x.normalized !== y.normalized || x.array.constructor !== y.array.constructor) throw Error('Different ground lane ' + name);
      return { x: x.array, y: y.array, size: x.itemSize, name };
    });
    for (let at = 0; at < a.length; at++) {
      const now = a[at], was = b[at];
      if (now >= count || was >= map.length) throw Error('Invalid ground index');
      if (map[was] !== -1 && map[was] !== now) throw Error('Inconsistent ground vertex remap');
      map[was] = now;
      for (const { x, y, size, name } of pairs) for (let k = 0; k < size; k++) {
        if (!Object.is(x[now * size + k], y[was * size + k])) throw Error(`Changed ${name} at tile ${i} corner ${at}`);
      }
    }
  }
}

export function sourceGround(plan: LevelPlan, recipe: BuildRecipe, sharedEdges: PreparedGroundEdges | null,
  installed: Mesh[]) {
  const source = createTerrain(plan, recipe, undefined, { ordinaryBoundary: true, sharedSurface: true, sharedEdges });
  let tiles: readonly BufferGeometry[] = [];
  const dispose = () => {
    for (const tile of tiles) if (tile !== geometry) tile.dispose();
    source.dispose();
  };
  const geometry = (source.group.getObjectByName('level-heightfield') as Mesh | undefined)?.geometry;
  try {
    if (!geometry) throw Error('Missing source ground');
    tiles = partitionIndexedGeometry(geometry, DEFAULT_SPATIAL_BATCH_METRES).geometries;
    verifyGroundOrder(installed, tiles, Object.keys(geometry.attributes));
    return { geometry, tiles, dispose };
  } catch (error) { dispose(); throw error; }
}
