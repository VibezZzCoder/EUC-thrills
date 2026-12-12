/*! EUC Thrills — (c) 2026 VibezZzCoder — MIT — https://github.com/VibezZzCoder/EUC-thrills */
import * as THREE from 'three';
import type { MaterialId } from '../data/surfaces.ts';
import type { PreparedEnvironmentSupplements } from './environmentSupplementPrice.ts';
import type { PreparedGroundEdges } from './sharedGroundEdgePlan.ts';
import type { SharedGroundEdgeMeshReport } from './sharedGroundEdgeMesh.ts';
import type { OrdinaryBoundaryReport } from './terrain.ts';
import { GROUND_BOUNDARY_ATTRIBUTES as BOUNDARY } from './ordinaryGroundBoundary.ts';

/** Only the four invariant paintings used at boot. No GPU objects. */
export interface BootPaint {
  daylight?: Uint8ClampedArray;
  tailoring?: Uint8Array;
  shops?: Uint8Array;
  ground?: Uint8Array;
}

export interface SceneryData extends Pick<PreparedEnvironmentSupplements, 'grass' | 'exterior'> {
  readonly edges: PreparedGroundEdges;
  readonly facade?: import('./metricFacade.ts').FacadeData;
  readonly paint: BootPaint;
  readonly field?: OrdinaryField;
}

/** Lives only during the first setLevelAsync. No swaps or later tier changes. */
export interface BootScenery {
  paint: BootPaint;
  field?: OrdinaryField;
  facade?: import('./metricFacade.ts').FacadeData;
  restored?: SceneryData;
  capture?: (data: SceneryData) => void;
}

interface OrdinaryField {
  readonly positions: Float32Array;
  readonly normals: Float32Array;
  readonly colours: Float32Array;
  readonly edge: Uint16Array;
  readonly tint: Uint16Array;
  readonly mode: Uint8Array;
  readonly indices: Uint16Array | Uint32Array;
  readonly groups: THREE.BufferGeometry['groups'];
  readonly extraMaterials: MaterialId[];
  readonly report: SharedGroundEdgeMeshReport;
  readonly boundary: OrdinaryBoundaryReport;
}

/** Snapshot before spatial partition. The cells, group order and all six
 * attributes belong to a single accepted ordinary heightfield emission. */
export function captureField(geometry: THREE.BufferGeometry, report: SharedGroundEdgeMeshReport,
  boundary: OrdinaryBoundaryReport, extraMaterials: MaterialId[]): OrdinaryField {
  return {
    positions: geometry.getAttribute('position').array as Float32Array,
    normals: geometry.getAttribute('normal').array as Float32Array,
    colours: geometry.getAttribute('color').array as Float32Array,
    edge: geometry.getAttribute(BOUNDARY.edge).array as Uint16Array,
    tint: geometry.getAttribute(BOUNDARY.tint).array as Uint16Array,
    mode: geometry.getAttribute(BOUNDARY.mode).array as Uint8Array,
    indices: geometry.index!.array as Uint16Array | Uint32Array,
    groups: geometry.groups, extraMaterials, report, boundary,
  };
}

/** Recheck the admitted sizes before handing any buffer to Three. */
export function fieldMatches(data: SceneryData): boolean {
  const { field, edges } = data;
  if (!field) return true; // first visit was in Ultra
  const { vertices, indices, drawGroups } = edges.price;
  return field.report.price === edges.price && field.groups.length === drawGroups
    && field.indices.length === indices && field.mode.length === vertices
    && field.edge.length === vertices * 2 && field.tint.length === vertices * 3
    && [field.positions, field.colours, field.normals].every(array => array.length === vertices * 3);
}

export function restoreField(geometry: THREE.BufferGeometry, field: OrdinaryField): void {
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(field.positions, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(field.normals, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(field.colours, 3));
  geometry.setAttribute(BOUNDARY.edge, new THREE.Float16BufferAttribute(field.edge, 2));
  geometry.setAttribute(BOUNDARY.tint, new THREE.Float16BufferAttribute(field.tint, 3));
  geometry.setAttribute(BOUNDARY.mode, new THREE.Uint8BufferAttribute(field.mode, 1));
  geometry.setIndex(field.indices instanceof Uint16Array
    ? new THREE.Uint16BufferAttribute(field.indices, 1) : new THREE.Uint32BufferAttribute(field.indices, 1));
  for (const group of field.groups) geometry.addGroup(group.start, group.count, group.materialIndex);
  geometry.computeBoundingSphere();
}
