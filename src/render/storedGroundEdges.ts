/*! EUC Thrills — (c) 2026 VibezZzCoder — MIT — https://github.com/VibezZzCoder/EUC-thrills */
import type { EdgeAssemblyTriangle, EdgeAssemblyVertex } from './sharedGroundEdgeAssembly.ts';
import type { PreparedGroundEdges } from './sharedGroundEdgePlan.ts';

type Assembly = PreparedGroundEdges['assembly'];
type Surface = Omit<EdgeAssemblyTriangle, 'cell' | 'vertices'>;

interface Replacements {
  readonly cells: Uint32Array;       // cell, exclusive end triangle
  readonly triangles: Uint32Array;   // surface, vertex A, B, C
  readonly vertices: Float64Array;   // x, y, z, four original corner weights
  readonly surfaces: Surface[];
}
export interface StoredGroundEdges extends Omit<PreparedGroundEdges, 'assembly'> {
  readonly packed: true;
  readonly assembly: Omit<Assembly, 'replacements'> & { readonly replacements: Replacements };
}

// The cache writer and the installed world can borrow one set of buffers.
// Never keep the expanded graph alive for a future tier rebuild.
const transfers = new WeakMap<Assembly['replacements'], Replacements>();

/** Only after preparation. The first emission and both integrity checks still
 * consume the original assembly. Number by object identity, in encounter order:
 * a polygon fan shares corners, independently evaluated equal points do not. */
export function packEdges(edges: PreparedGroundEdges): StoredGroundEdges {
  const { assembly } = edges, source = assembly.replacements;
  let replacements = transfers.get(source);
  if (!replacements) {
    const cells = new Uint32Array(source.size * 2);
    const triangles = new Uint32Array(assembly.report.triangles * 4);
    const surfaces: Surface[] = [], labels = new Map<string, number>();
    const ids = new Map<EdgeAssemblyVertex, number>();
    let cellAt = 0, at = 0;
    for (const [cell, fragments] of source) {
      for (const { sourceTriangle, sourceSurface, role, appearance, vertices } of fragments) {
        const key = [sourceTriangle, sourceSurface, role, appearance].join('/');
        let label = labels.get(key);
        if (label === undefined) {
          label = surfaces.length;
          surfaces.push({ sourceTriangle, sourceSurface, role, appearance });
          labels.set(key, label);
        }
        triangles[at++] = label;
        for (const vertex of vertices) {
          let id = ids.get(vertex);
          if (id === undefined) { id = ids.size; ids.set(vertex, id); }
          triangles[at++] = id;
        }
      }
      cells[cellAt++] = cell;
      cells[cellAt++] = at / 4;
    }
    if (at !== triangles.length) throw Error('Ground edge triangle count mismatch');
    const vertices = new Float64Array(ids.size * 7);
    for (const [v, id] of ids) {
      const start = id * 7;
      vertices[start] = v.x; vertices[start + 1] = v.y; vertices[start + 2] = v.z;
      vertices.set(v.cornerWeights, start + 3);
    }
    replacements = { cells, triangles, vertices, surfaces };
    transfers.set(source, replacements);
  }
  return { ...edges, assembly: { ...assembly, replacements }, packed: true };
}

/** Recreate the complete source for a cached admission or terrain rebuild.
 * The original selection, joins, price and material order stand unchanged. */
export function unpackEdges(stored: StoredGroundEdges): PreparedGroundEdges {
  const { packed, ...edges } = stored;
  const { assembly, price } = edges, { cells, triangles, vertices, surfaces } = assembly.replacements;
  if (!packed || !(cells instanceof Uint32Array) || !(triangles instanceof Uint32Array)
    || !(vertices instanceof Float64Array) || !Array.isArray(surfaces)
    || cells.length !== assembly.report.replacedCells * 2 || triangles.length !== assembly.report.triangles * 4
    || triangles.length * 3 !== price.appendedVertices * 4 || vertices.length % 7 !== 0
    || vertices.length > price.appendedVertices * 7) throw Error('Invalid stored ground edges');
  const points: EdgeAssemblyVertex[] = [];
  for (let i = 0; i < vertices.length; i += 7) {
    points.push({ x: vertices[i], y: vertices[i + 1], z: vertices[i + 2],
      cornerWeights: [vertices[i + 3], vertices[i + 4], vertices[i + 5], vertices[i + 6]] });
  }
  const replacements = new Map<number, EdgeAssemblyTriangle[]>();
  let at = 0;
  for (let i = 0; i < cells.length; i += 2) {
    const cell = cells[i], end = cells[i + 1] * 4;
    if (end <= at || end > triangles.length || cell >= edges.source.heightfield.surfaces.length
      || replacements.has(cell)) throw Error('Invalid ground edge cell');
    const fragments: EdgeAssemblyTriangle[] = [];
    for (; at < end; at += 4) {
      const label = surfaces[triangles[at]];
      const a = points[triangles[at + 1]], b = points[triangles[at + 2]], c = points[triangles[at + 3]];
      if (!label || !a || !b || !c) throw Error('Invalid ground edge triangle');
      fragments.push({ cell, sourceTriangle: label.sourceTriangle, sourceSurface: label.sourceSurface,
        role: label.role, appearance: label.appearance, vertices: [a, b, c] });
    }
    replacements.set(cell, fragments);
  }
  if (at !== triangles.length) throw Error('Incomplete ground edge cells');
  transfers.set(replacements, assembly.replacements);
  return { ...edges, assembly: { ...assembly, replacements } };
}
