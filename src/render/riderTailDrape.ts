/*! EUC Thrills — (c) 2026 VibezZzCoder — MIT — https://github.com/VibezZzCoder/EUC-thrills */
import * as THREE from 'three';
import { TRICK_POSES } from '../data/tuning.ts';

/** The free end of something tied at the waist, in the pelvis' own frame. */
export interface TailSpec {
  /** Cloth above this height, and in front of this depth, stays as it is tied. */
  readonly anchorY: number;
  readonly frontZ: number;
  readonly hemY: number;
}

/**
 * Lets a tied garment's tail fall toward the legs when a trick folds the rider
 * flat, where it would otherwise stand off the back like a board. The cloth
 * bends along an arc, so it keeps its length. `fall` is the turn at the hem,
 * radians; at zero every vertex is exactly the one that was built.
 */
export function drapeRiderTail(geometry: THREE.BufferGeometry, spec: TailSpec): (fall: number) => void {
  const position = geometry.getAttribute('position') as THREE.BufferAttribute;
  const normal = geometry.getAttribute('normal') as THREE.BufferAttribute;
  // Static on purpose here would let the rig's merge copy it away.
  position.setUsage(THREE.DynamicDrawUsage);
  normal.setUsage(THREE.DynamicDrawUsage);
  const restPosition = position.array.slice();
  const restNormal = normal.array.slice();
  const free: number[] = [];
  let depth = 0;
  for (let i = 0; i < position.count; i += 1) {
    if (position.getY(i) >= spec.anchorY || position.getZ(i) >= spec.frontZ) continue;
    free.push(i);
    depth += position.getZ(i);
  }
  const middle = free.length > 0 ? depth / free.length : 0;
  const length = spec.anchorY - spec.hemY;
  geometry.computeBoundingSphere();
  geometry.boundingSphere!.radius += length;
  let last = 0;
  return (fall) => {
    if (fall === last) return;
    last = fall;
    if (fall === 0) {
      position.array.set(restPosition);
      normal.array.set(restNormal);
    } else {
      const radius = length / fall;
      for (const i of free) {
        const down = spec.anchorY - restPosition[i * 3 + 1]!;
        const turn = down / radius;
        const sin = Math.sin(turn);
        const cos = Math.cos(turn);
        const off = restPosition[i * 3 + 2]! - middle;
        position.setY(i, spec.anchorY - radius * sin + off * sin);
        position.setZ(i, middle + radius * (1 - cos) + off * cos);
        const ny = restNormal[i * 3 + 1]!;
        const nz = restNormal[i * 3 + 2]!;
        normal.setY(i, ny * cos + nz * sin);
        normal.setZ(i, nz * cos - ny * sin);
      }
    }
    position.needsUpdate = true;
    normal.needsUpdate = true;
  };
}

/**
 * Turns a loose shirt's hem back toward level when a trick folds the rider, so
 * it stays over the seat instead of standing off behind it. Laid over the
 * clearance `drapeRiderHem` has just written, which rewrites every vertex each
 * time: at zero nothing here is touched.
 */
export function turnRiderHem(geometry: THREE.BufferGeometry): (turn: number) => void {
  const position = geometry.getAttribute('position') as THREE.BufferAttribute;
  const { hemFrom, hemFront } = TRICK_POSES;
  const free: { readonly i: number; readonly drop: number }[] = [];
  const low = Math.min(...Array.from({ length: position.count }, (_, i) => position.getY(i)));
  for (let i = 0; i < position.count; i += 1) {
    const t = Math.min(1, (hemFrom - position.getY(i)) / (hemFrom - low));
    if (t <= 0) continue;
    const z = position.getZ(i);
    free.push({ i, drop: t * t * (3 - 2 * t) * (z > 0 ? z * hemFront : z) });
  }
  return (turn) => {
    if (turn <= 0) return;
    for (const { i, drop } of free) position.setY(i, position.getY(i) + drop * turn);
    position.needsUpdate = true;
    geometry.computeVertexNormals();
  };
}
