/*! EUC Thrills — (c) 2026 VibezZzCoder — MIT — https://github.com/VibezZzCoder/EUC-thrills */
import * as THREE from 'three';
import { groundEdgeIndexBytes } from '../shared/groundEdgePrice.ts';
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
  readonly trees?: ReadonlyMap<string, import('./bootTrees.ts').StoredTree>;
}

/** Lives only during the first setLevelAsync. No swaps or later tier changes. */
export interface BootScenery {
  paint: BootPaint;
  field?: OrdinaryField;
  trees?: Map<string, import('./bootTrees.ts').StoredTree>;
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
  // Admission counts the unshared source. The cached upload may reuse
  // identical corners, but never invent vertices or change the triangle count.
  const { indices, drawGroups } = edges.price;
  const vertices = field.mode.length;
  let covered = 0;
  for (const group of field.groups) {
    if (group.start !== covered || !Number.isSafeInteger(group.count) || group.count <= 0 || group.count % 3 !== 0
      || group.materialIndex === undefined || !Number.isSafeInteger(group.materialIndex) || group.materialIndex < 0
      || group.materialIndex >= edges.price.sourceDrawGroups + field.extraMaterials.length) return false;
    covered += group.count;
  }
  return field.report.price === edges.price && field.groups.length === drawGroups && covered === indices
    && vertices <= edges.price.vertices && field.indices.length === indices
    && (field.indices instanceof Uint16Array || field.indices instanceof Uint32Array)
    && field.indices.byteLength === groundEdgeIndexBytes(edges.price.vertices, indices)
    && field.indices.every(index => index < vertices)
    && field.mode instanceof Uint8Array && field.edge instanceof Uint16Array && field.tint instanceof Uint16Array
    && field.edge.length === vertices * 2 && field.tint.length === vertices * 3
    && field.boundary.bytes === field.mode.byteLength + field.edge.byteLength + field.tint.byteLength
    && [field.positions, field.colours, field.normals].every(array => array instanceof Float32Array && array.length === vertices * 3);
}

export function restoreField(geometry: THREE.BufferGeometry, field: OrdinaryField): void {
  // The cache read is already a private structured clone. Borrow its
  // buffers directly, keeping Three's special half-float accessors.
  geometry.setAttribute('position', new THREE.BufferAttribute(field.positions, 3));
  geometry.setAttribute('normal', new THREE.BufferAttribute(field.normals, 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(field.colours, 3));
  geometry.setAttribute(BOUNDARY.edge, new THREE.Float16BufferAttribute(field.edge, 2));
  geometry.setAttribute(BOUNDARY.tint, new THREE.Float16BufferAttribute(field.tint, 3));
  geometry.setAttribute(BOUNDARY.mode, new THREE.BufferAttribute(field.mode, 1));
  geometry.setIndex(new THREE.BufferAttribute(field.indices, 1));
  for (const group of field.groups) geometry.addGroup(group.start, group.count, group.materialIndex);
  geometry.computeBoundingSphere();
}
