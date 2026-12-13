/*! EUC Thrills — (c) 2026 VibezZzCoder — MIT — https://github.com/VibezZzCoder/EUC-thrills */
import * as THREE from 'three';
import type { LevelPlan } from '../level/plan.ts';
import { materialAppearance } from '../data/surfaces.ts';
import { COURSE_MOTTLE, groundTint, linearFromSrgbHex } from './groundNoise.ts';
import { assertStreetPavingLocal, createStreetPavingMaterial } from './streetPavingMaterial.ts';
import { exactPavingDrawsPatch, livingPavingPatch } from './exactPavingOwnership.ts';
import { exclusivePavingTriangle } from './exclusivePaving.ts';
import type { Vec3 } from '../simulation/world.ts';

export interface StreetPavingPieces {
  readonly positions: Float32Array;
  readonly colours: Float32Array;
  readonly pavingLocal: Float32Array;
  readonly pavingFrame: Float32Array;
  readonly pavingService: Uint8Array;
  readonly colourTriangles: number;
  readonly geometryBytes: number;
}

/** Prepare the exact arrays to be uploaded. The admission owner keeps
 * these same buffers, without retaining a second set of boxed coordinates. */
export function collectStreetPavingPieces(plan: LevelPlan): StreetPavingPieces | null {
  const patches = (plan.groundSurfacePatches ?? []).filter(exactPavingDrawsPatch);
  if (!patches.some(patch => patch.triangles.length)) return null;
  const appearance = materialAppearance('stone');
  const base = linearFromSrgbHex(appearance.albedo, { r: 1, g: 1, b: 1 });
  const tint = { r: 1, g: 1, b: 1 };
  const field = plan.heightfield, columns = field.columns - 1;
  const covered = new Map<number, (readonly Vec3[])[]>();
  const entries = patches.flatMap(patch => patch.triangles.map(source => ({ patch, source })));
  const visible: ReturnType<typeof exclusivePavingTriangle>[] = new Array(entries.length);
  // Last-written surface wins in PlanTerrainSampler. Preserve that owner, then
  // emit in the original order so unchanged, disjoint fragments keep their bytes.
  for (let index = entries.length - 1; index >= 0; index--) visible[index] = exclusivePavingTriangle(entries[index].source, covered);
  const vertices = visible.reduce((sum, pieces) => sum + pieces.length * 3, 0);
  const positions = new Float32Array(vertices * 3), colours = new Float32Array(vertices * 3);
  const pavingLocal = new Float32Array(vertices * 2), pavingFrame = new Float32Array(vertices * 3);
  const pavingService = new Uint8Array(vertices);
  let at = 0;
  for (let index = 0; index < entries.length; index++) for (const triangle of visible[index]) {
    const { patch } = entries[index];
    // The admitted industrial service footprint and the living-world warehouse
    // bay use a plain concrete finish; surface, height and normal remain the
    // shared plan fragments.
    const service = Number(patch.footprint?.id.endsWith('-service-apron') === true || livingPavingPatch(patch));
    const row = Math.floor(triangle.cell / columns), column = triangle.cell % columns;
    groundTint(column, row, field.originX + (column + 0.5) * field.spacing,
      field.originZ + (row + 0.5) * field.spacing, appearance.mottle, base, COURSE_MOTTLE, tint);
    for (const point of triangle.vertices) {
      const i = at * 3;
      positions[i] = point.x; positions[i + 1] = point.y; positions[i + 2] = point.z;
      colours[i] = tint.r; colours[i + 1] = tint.g; colours[i + 2] = tint.b;
      const footprint = patch.footprint;
      const dx = point.x - (footprint?.origin.x ?? 0), dz = point.z - (footprint?.origin.z ?? 0);
      const yaw = footprint?.yaw ?? 0;
      pavingLocal[at * 2] = Math.cos(yaw) * dx - Math.sin(yaw) * dz;
      pavingLocal[at * 2 + 1] = Math.sin(yaw) * dx + Math.cos(yaw) * dz;
      pavingFrame[i] = footprint?.width ?? 1e6;
      pavingFrame[i + 1] = footprint?.near ?? -1e6;
      pavingFrame[i + 2] = footprint?.far ?? 1e6;
      pavingService[at++] = service;
    }
  }
  return { positions, colours, pavingLocal, pavingFrame, pavingService,
    colourTriangles: vertices / 3,
    geometryBytes: vertices * 57 };
}

/** Exact surface fragments, on the unchanged source heightfield planes. */
export function createStreetPaving(plan: LevelPlan, pieces = collectStreetPavingPieces(plan)): {
  mesh: THREE.Mesh; geometry: THREE.BufferGeometry; material: THREE.MeshStandardMaterial;
} | null {
  if (!pieces) return null;
  const { positions, colours, pavingLocal, pavingFrame, pavingService } = pieces;
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(colours, 3));
  geometry.setAttribute('streetPavingLocal', new THREE.BufferAttribute(pavingLocal, 2));
  geometry.setAttribute('streetPavingFrame', new THREE.BufferAttribute(pavingFrame, 3));
  geometry.setAttribute('streetPavingService', new THREE.BufferAttribute(pavingService, 1));
  geometry.computeVertexNormals();
  assertStreetPavingLocal(geometry);
  const material = createStreetPavingMaterial();
  // groundTint returns multipliers; the material owns the stone albedo.
  material.vertexColors = true;
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'street-life-paving';
  mesh.receiveShadow = true;
  return { mesh, geometry, material };
}
