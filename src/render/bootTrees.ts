/*! EUC Thrills — (c) 2026 VibezZzCoder — MIT — https://github.com/VibezZzCoder/EUC-thrills */
import * as THREE from 'three';
import { VEGETATION_DISTANCE_COUNTS, type VegetationFamily } from './vegetationForms.ts';
import { registerVegetationDistanceGeometry } from './vegetationDistance.ts';
import { vegetationPackedPrice } from '../shared/vegetationPackedPrice.ts';
import type { BootScenery, SceneryData } from './bootScenery.ts';

/** The already painted ordinary trees and shrubs, once per source shape.
 * Instance transforms, shadow slots, authored aliases and materials still
 * belong to the new world. No geometry or GPU handle enters browser storage. */
export interface StoredTree {
  name: string;
  positions: Float32Array;
  normals: Float32Array;
  colours: Float32Array;
  indices: Uint16Array | Uint32Array;
}

type TreeBoot = Pick<BootScenery, 'capture' | 'trees'> & { restored?: Pick<SceneryData, 'trees'> };

export function ordinaryTreeAtBoot(boot: TreeBoot, key: string, family: VegetationFamily,
  build: () => THREE.BufferGeometry): THREE.BufferGeometry {
  const saved = boot.restored?.trees?.get(key);
  if (saved) {
    const counts = VEGETATION_DISTANCE_COUNTS.ordinary[family];
    const price = vegetationPackedPrice(counts);
    const { positions, normals, colours, indices } = saved;
    if (typeof saved.name === 'string' && (indices instanceof Uint16Array || indices instanceof Uint32Array)
      && [positions, normals, colours].every(a => a instanceof Float32Array && a.length === price.attributeVertices * 3)
      && indices.length === price.indexCount && indices.BYTES_PER_ELEMENT === price.indexElementBytes) {
      const geometry = new THREE.BufferGeometry();
      try {
        geometry.name = saved.name;
        geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
        geometry.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
        geometry.setAttribute('color', new THREE.BufferAttribute(colours, 3));
        geometry.setIndex(new THREE.BufferAttribute(indices, 1));
        registerVegetationDistanceGeometry(geometry, counts);
        geometry.computeBoundingBox(); geometry.computeBoundingSphere();
        return geometry;
      } catch { geometry.dispose(); } // Rebuild this shape if its ranges were invalid.
    }
  }
  const geometry = build();
  if (boot.capture) {
    const trees = boot.trees ??= new Map<string, StoredTree>();
    trees.set(key, { name: geometry.name, positions: geometry.getAttribute('position').array as Float32Array,
      normals: geometry.getAttribute('normal').array as Float32Array,
      colours: geometry.getAttribute('color').array as Float32Array,
      indices: geometry.index!.array as Uint16Array | Uint32Array });
  }
  return geometry;
}
