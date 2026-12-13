/*! EUC Thrills — (c) 2026 VibezZzCoder — MIT — https://github.com/VibezZzCoder/EUC-thrills */
import * as THREE from 'three';
import { releaseBuildScratch } from './buildScratch.ts';

/** Allocate the final typed storage once. Three's typed attribute subclasses
 * copy an input array, whereas the base BufferAttribute takes it by reference.
 * In particular, keep Float16BufferAttribute for its component conversion. */
function groundAttributeLike(source: THREE.BufferAttribute, count: number): THREE.BufferAttribute {
  const length = count * source.itemSize;
  const ArrayType = source.array.constructor as typeof Float32Array;
  const AttributeType = source.constructor as new(length: number, size: number, normalized: boolean) => THREE.BufferAttribute;
  const target = source.constructor === THREE.BufferAttribute
    ? new THREE.BufferAttribute(new ArrayType(length), source.itemSize, source.normalized)
    : new AttributeType(length, source.itemSize, source.normalized);
  target.name = source.name;
  target.setUsage(source.usage);
  target.gpuType = source.gpuType;
  return target;
}

/**
 * Final, ordinary ground only. Source corners have to stay independent until
 * smoothing, paint and shared-edge interpolation finish. Now adjacent cells
 * can share an index if every uploaded bit agrees, including signed zero,
 * half-float boundary lines and flags. Never touch the assembly or its price.
 *
 * One recent corner per hash bucket is enough for the row-major grid. A
 * collision only misses a saving. Keep the remap linear even on a degenerate
 * field, and skip anchors no longer used after a seam replaced their cell.
 */
export function compactGround(geometry: THREE.BufferGeometry, ownsSourceAttributes = false): void {
  const index = geometry.index!;
  const position = geometry.getAttribute('position');
  const count = position.count;
  if (!count) return;
  const attributes = Object.entries(geometry.attributes).map(([name, attribute]) => {
    if (!(attribute instanceof THREE.BufferAttribute) || attribute.count !== count)
      throw new Error('Ground packing requires per-vertex attributes');
    const { array, itemSize } = attribute;
    // The float lanes must compare as words. The other lanes are already
    // unsigned integer storage, including Three's Float16BufferAttribute.
    const words = array instanceof Float32Array
      ? new Uint32Array(array.buffer, array.byteOffset, array.length) : array;
    return { name, attribute, words, itemSize };
  });
  const positions = new Uint32Array(position.array.buffer, position.array.byteOffset, count * 3);
  const same = (a: number, b: number): boolean => {
    for (let i = 0; i < attributes.length; ++i) {
      const { words, itemSize } = attributes[i];
      for (let k = 0; k < itemSize; ++k) {
        if (words[a * itemSize + k] !== words[b * itemSize + k]) return false;
      }
    }
    return true;
  };

  const recent = new Int32Array(Math.min(65536, 2 ** Math.ceil(Math.log2(count)))).fill(-1);
  const remap = new Int32Array(count).fill(-1);
  const sources = new Uint32Array(count);
  let used = 0;
  for (let i = 0; i < index.count; ++i) {
    const vertex = index.array[i];
    if (vertex >= count) throw new Error('Invalid ground index');
    let to = remap[vertex];
    if (to < 0) {
      const hash = Math.imul(positions[vertex * 3], 0x85ebca6b) ^ Math.imul(positions[vertex * 3 + 2], 0xc2b2ae35);
      const bucket = (hash ^ (hash >>> 16)) & (recent.length - 1);
      const other = recent[bucket];
      if (other >= 0 && same(vertex, other)) to = remap[other];
      else {
        recent[bucket] = vertex;
        to = used++;
        sources[to] = vertex;
      }
      remap[vertex] = to;
    }
    index.array[i] = to;
  }

  releaseBuildScratch(remap);
  releaseBuildScratch(recent);
  for (const { name, attribute, itemSize, words } of attributes) {
    // A subarray would retain the full original allocation. Construct each
    // final typed attribute once, retaining half-float interpretation.
    const packed = groundAttributeLike(attribute, used);
    const to = packed.array instanceof Float32Array
      ? new Uint32Array(packed.array.buffer, packed.array.byteOffset, packed.array.length) : packed.array;
    for (let i = 0; i < used; ++i) {
      const start = sources[i] * itemSize;
      for (let k = 0; k < itemSize; ++k) to[i * itemSize + k] = words[start + k];
    }
    geometry.setAttribute(name, packed);
  }
  releaseBuildScratch(sources);
  // The renderer opts in for its own new, unuploaded terrain only. Leave
  // every input attached until all its readers have finished, even if a
  // shared word view was used to copy its exact bits.
  if (ownsSourceAttributes) for (const { attribute } of attributes) {
    if (attribute.array.buffer !== index.array.buffer) releaseBuildScratch(attribute.array);
  }
}
