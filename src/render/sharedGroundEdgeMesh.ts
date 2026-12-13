/*! EUC Thrills — (c) 2026 VibezZzCoder — MIT — https://github.com/VibezZzCoder/EUC-thrills */
/** Actual replacement emission into the one owned terrain geometry. */
import * as THREE from 'three';
import type { MaterialId } from '../data/surfaces.ts';
import { GROUND_BOUNDARY } from '../data/tuning.ts';
import { assertGroundEdgePrice, groundEdgeIndexBytes, type GroundEdgePrice } from '../shared/groundEdgePrice.ts';
import type { EdgeAssemblyVertex } from './sharedGroundEdgeAssembly.ts';
import type { PreparedGroundEdges } from './sharedGroundEdgePlan.ts';
import { GROUND_BOUNDARY_ATTRIBUTES } from './ordinaryGroundBoundary.ts';
import { ULTRA_GROUND_ATTRIBUTES } from './ultra/groundContact.ts';

export interface SharedGroundEdgeMeshReport {
  readonly price: GroundEdgePrice;
  readonly bufferBytes: number;
  readonly indexBytes: number;
  readonly ordinaryAttributeBytes: number;
  readonly ultraAttributeBytes: number;
  readonly addedMaterialOwners: number;
  readonly actualDrawGroups: number;
  readonly triangles: number;
  readonly joinFailures: number;
}
const component = (attribute: THREE.BufferAttribute, at: number, channel: number): number => {
  // Float16BufferAttribute overrides X/Y/Z/W, but NOT getComponent. Using
  // getComponent would interpolate half-float bit patterns as coordinates.
  if (channel === 0) return attribute.getX(at);
  if (channel === 1) return attribute.getY(at);
  if (channel === 2) return attribute.getZ(at);
  return attribute.getW(at);
};
const setComponent = (attribute: THREE.BufferAttribute, at: number, channel: number, value: number): void => {
  if (channel === 0) attribute.setX(at, value);
  else if (channel === 1) attribute.setY(at, value);
  else if (channel === 2) attribute.setZ(at, value);
  else attribute.setW(at, value);
};
function weighted(attribute: THREE.BufferAttribute, first: number, vertex: EdgeAssemblyVertex, channel: number): number {
  let sum = 0;
  for (let corner = 0; corner < 4; corner++) {
    sum += vertex.cornerWeights[corner] * component(attribute, first + corner, channel);
  }
  return sum;
}
export function emitSharedGroundEdges(geometry: THREE.BufferGeometry, materials: THREE.Material[],
  drawn: ReadonlyMap<string, readonly number[]>, prepared: PreparedGroundEdges,
  material: (id: MaterialId) => THREE.Material,
  bandTint: (id: MaterialId, vertex: EdgeAssemblyVertex) => readonly [number, number, number]): SharedGroundEdgeMeshReport {
  const price = prepared.price; assertGroundEdgePrice(price);
  if (geometry.index?.count !== price.sourceIndices) throw new Error('Shared edge source index count differs from price');
  // Terrain has already filled the independent anchors at the front of
  // every attribute. Interpolation reads only that prefix and writes only
  // its reserved suffix, including for normalized bytes and half floats.
  let sourceCommonBytes = geometry.index.array.byteLength;
  for (const name of ['position', 'normal', 'color']) {
    const attribute = geometry.getAttribute(name);
    if (!(attribute instanceof THREE.BufferAttribute) || !(attribute.array instanceof Float32Array)
      || attribute.itemSize !== 3 || attribute.count !== price.vertices) {
      throw new Error(`Shared edge common capacity differs from price: ${name}`);
    }
    sourceCommonBytes += price.sourceVertices * attribute.itemSize * attribute.array.BYTES_PER_ELEMENT;
  }
  let ordinaryAttributeBytes = 0, ultraAttributeBytes = 0;
  const ordinaryNames = new Set<string>(Object.values(GROUND_BOUNDARY_ATTRIBUTES));
  const ultraNames = new Set<string>(Object.values(ULTRA_GROUND_ATTRIBUTES));
  const attributes = Object.entries(geometry.attributes).map(([name, attribute]) => {
    if (!(attribute instanceof THREE.BufferAttribute) || attribute.itemSize > 4 || attribute.count !== price.vertices)
      throw new Error(`Shared edge attribute capacity differs from price: ${name}`);
    const extra = price.appendedVertices * attribute.itemSize * attribute.array.BYTES_PER_ELEMENT;
    if (ordinaryNames.has(name)) ordinaryAttributeBytes += extra;
    if (ultraNames.has(name)) ultraAttributeBytes += extra;
    const neutral = name === GROUND_BOUNDARY_ATTRIBUTES.edge || name === ULTRA_GROUND_ATTRIBUTES.edge ? GROUND_BOUNDARY.sentinel
      : name === GROUND_BOUNDARY_ATTRIBUTES.tint || name === ULTRA_GROUND_ATTRIBUTES.fillTint ? 1
      : name === GROUND_BOUNDARY_ATTRIBUTES.mode || name === ULTRA_GROUND_ATTRIBUTES.fillKind ? 0 : undefined;
    return { name, attribute, neutral };
  });
  const appendVertex = (first: number, at: number, vertex: EdgeAssemblyVertex, band: MaterialId | null): void => {
    for (const { name, attribute, neutral } of attributes) {
      const tint = name === 'color' && band !== null ? bandTint(band, vertex) : null;
      for (let channel = 0; channel < attribute.itemSize; channel++) {
        let value: number;
        if (name === 'position') value = channel === 0 ? vertex.x : channel === 1 ? vertex.y : vertex.z;
        else if (tint) value = tint[channel];
        else if (band !== null && neutral !== undefined) value = neutral;
        else value = weighted(attribute, first, vertex, channel);
        if (!Number.isFinite(value)) throw new Error(`Nonfinite shared edge ${name}/${channel}`);
        setComponent(attribute, at, channel, value);
      }
    }
  };
  // The plan already gives every material's exact span. Write straight into
  // that span, avoiding two world-sized boxed index lists and a cell map.
  const index = groundEdgeIndexBytes(price.vertices, 1) === 4
    ? new THREE.Uint32BufferAttribute(price.indices, 1) : new THREE.Uint16BufferAttribute(price.indices, 1);
  const indices = index.array;
  const groups = new Map<string, { start: number; next: number; end: number }>();
  let end = 0;
  for (const [key, count] of prepared.groupTriangleCounts) {
    const start = end;
    end += count * 3;
    groups.set(key, { start, next: start, end });
  }
  if (end !== price.indices) throw new Error('Shared edge group sizes differ from their price');
  const materialByKey = new Map<string, number>();
  let first = 0, next = price.sourceVertices;
  for (const [surface, cells] of drawn) {
    materialByKey.set(surface, materialByKey.size);
    const base = groups.get(surface)!;
    for (const cell of cells) {
      const fragments = prepared.assembly.replacements.get(cell);
      if (!fragments) {
        indices[base.next++] = first; indices[base.next++] = first + 3; indices[base.next++] = first + 1;
        indices[base.next++] = first; indices[base.next++] = first + 2; indices[base.next++] = first + 3;
      } else for (const triangle of fragments) {
        const target = triangle.role === 'base' ? base : groups.get(prepared.materialKeys.get(triangle.appearance)!)!;
        indices[target.next++] = next; indices[target.next++] = next + 1; indices[target.next++] = next + 2;
        const band = triangle.role === 'base' ? null : triangle.appearance;
        for (const vertex of triangle.vertices) appendVertex(first, next++, vertex, band);
      }
      first += 4;
    }
  }
  if (first !== price.sourceVertices || next !== price.vertices) throw new Error('Shared edge emitted vertex count differs from price');
  const sourceMaterialOwners = materials.length;
  geometry.clearGroups();
  for (const [key, span] of groups) {
    if (span.next !== span.end) throw new Error(`Shared edge group ${key} differs from its source price`);
    if (span.start === span.end) continue;
    let materialIndex = materialByKey.get(key);
    if (materialIndex === undefined) {
      const id = [...prepared.materialKeys].find(([, value]) => value === key)?.[0];
      if (!id) throw new Error(`Shared edge has no appearance owner for ${key}`);
      materialIndex = materials.length; materials.push(material(id)); materialByKey.set(key, materialIndex);
    }
    geometry.addGroup(span.start, span.end - span.start, materialIndex);
  }
  geometry.setIndex(index);
  const indexBytes = geometry.index!.array.byteLength;
  if (indices.length !== price.indices || geometry.groups.length !== price.drawGroups
    || indexBytes !== groundEdgeIndexBytes(price.vertices, price.indices)) {
    throw new Error('Shared edge actual index/group allocation differs from its source price');
  }
  const commonBytes = ['position', 'normal', 'color'].reduce((sum, name) =>
    sum + (geometry.getAttribute(name) as THREE.BufferAttribute).array.byteLength, 0) + indexBytes;
  if (commonBytes - sourceCommonBytes !== price.commonGeometryBytes) throw new Error('Shared edge common bytes differ from source price');
  if (ordinaryAttributeBytes !== (ordinaryNames.size && geometry.hasAttribute(GROUND_BOUNDARY_ATTRIBUTES.edge) ? price.ordinaryAttributeBytes : 0)) {
    throw new Error('Shared edge ordinary packed bytes differ from their source price');
  }
  if (ultraAttributeBytes > price.maximumUltraAttributeBytes) throw new Error('Shared edge Ultra packed bytes exceed source price');
  geometry.computeBoundingSphere();
  return { price, bufferBytes: Object.values(geometry.attributes).reduce((sum, attribute) => sum + (attribute as THREE.BufferAttribute).array.byteLength, 0) + indexBytes,
    indexBytes, ordinaryAttributeBytes, ultraAttributeBytes, addedMaterialOwners: materials.length - sourceMaterialOwners,
    actualDrawGroups: geometry.groups.length, triangles: indices.length / 3, joinFailures: prepared.joinFailures.length };
}
