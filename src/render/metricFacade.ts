/*! EUC Thrills — (c) 2026 VibezZzCoder — MIT — https://github.com/VibezZzCoder/EUC-thrills */
/** R20 SOURCE-ONLY ARCHITECTURAL CADENCE PROPOSAL. Intended target: src/render/metricFacade.ts.
 * Build exactly the CPU emission records; all five appearances are borrowed. */
import * as THREE from 'three';
import type { LevelPlan, Prop } from '../level/plan.ts';
import { ULTRA_STATIC_LAYER } from './ultra/ultraRecipe.ts';
import { facadeIndexType, metricFacadeCost, metricFacadeShadowCost, withoutEmittedSurfaces, type MetricColour, type MetricFacadePlan,
  type MetricSurface, type MetricFinish } from './metricFacadePlan.ts';
import type { PreparedMetricFacades } from './metricFacadePreparation.ts';

export interface MetricFacadeAppearance {
  readonly materials: Readonly<Record<MetricFinish, THREE.Material>>;
  /** Linear RGB for a finish, or for a colour role drawn inside one (a shop board's cream). */
  readonly colourFor: (building: Prop, finish: MetricColour) => readonly [number, number, number];
}
export interface MetricFacadeReport {
  readonly selectedBuildings: number;
  readonly roofModules?: number;
  readonly structuralSeams?: number;
  readonly servedPortals?: number;
  readonly walkServedEntries?: number;
  /** Vestibules round street doors on unserved bodies (2026-10-22). */
  readonly streetPortals?: number;
  readonly replacedPieces: number;
  readonly bodyFaces: number;
  readonly roomWindows: number;
  readonly entries: number;
  readonly serviceBays: number;
  readonly drawCalls: number;
  readonly colourTriangles: number;
  readonly geometryBytes: number;
  readonly geometryOwners: number;
  readonly materialOwners: 0;
  readonly borrowedMaterials: number;
  readonly textureBytes: 0;
  readonly instanceBytes: 0;
  /** Selected roof hull replaces roof casting; original wall proxies remain. */
  readonly shadowDrawCalls: number;
  readonly shadowTriangles: number;
  readonly disposed: boolean;
}
export interface MetricFacade {
  readonly group: THREE.Group;
  readonly descriptors: MetricFacadePlan;
  report(): MetricFacadeReport;
  dispose(): void;
}

function bytes(geometry: THREE.BufferGeometry): number {
  return Object.values(geometry.attributes).reduce((sum, attribute) => sum + attribute.array.byteLength, 0)
    + (geometry.index?.array.byteLength ?? 0);
}

interface FacadeBatch {
  key: string;
  indices: Uint16Array | Uint32Array;
  positions: Float32Array;
  normals: Float32Array;
  colours: Float32Array;
  roofCaster: boolean;
}

/** Store only the same slim records the installed view keeps, together
 * with the CPU triangle arrays. No polygon graph, materials or GPU handles. */
export interface FacadeData {
  descriptors: MetricFacadePlan;
  price: NonNullable<PreparedMetricFacades['price']>;
  batches: FacadeBatch[];
}

export function createMetricFacade(level: LevelPlan, descriptors: MetricFacadePlan,
  appearance: MetricFacadeAppearance): MetricFacade {
  if (descriptors.surfacesEmitted) throw new Error('Metric facade surfaces were released after emission');
  return installBatches(level, descriptors, appearance);
}

function installBatches(level: LevelPlan, descriptors: MetricFacadePlan,
  appearance: MetricFacadeAppearance, restored?: FacadeData, capture?: FacadeBatch[]): MetricFacade {
  const expected = restored?.price ?? metricFacadeCost(descriptors);
  const expectedShadow = restored?.price ?? metricFacadeShadowCost(descriptors);
  const group = new THREE.Group();
  group.name = 'environment-metric-facade';
  const geometries: THREE.BufferGeometry[] = [], meshes: THREE.Mesh[] = [];
  const borrowed = new Set<THREE.Material>();
  let disposed = false;
  let ownedDescriptors: MetricFacadePlan | null = descriptors;
  const summary = { selectedBuildings: descriptors.selectedPropIndices.length,
    roofModules: descriptors.architecture?.filter(record => record.kind === 'roof-module').length ?? 0,
    structuralSeams: descriptors.architecture?.filter(record => record.kind === 'wall-seam').length ?? 0,
    servedPortals: descriptors.architecture?.filter(record => record.kind === 'served-portal').length ?? 0,
    walkServedEntries: descriptors.architecture?.filter(record => record.kind === 'walk-entry').length ?? 0,
    streetPortals: descriptors.architecture?.filter(record => record.kind === 'street-portal').length ?? 0, replacedPieces: descriptors.replacements.length,
    bodyFaces: descriptors.faces.length, roomWindows: descriptors.apertures.filter(a => a.kind === 'window').length,
    entries: descriptors.apertures.filter(a => a.kind === 'entry').length,
    serviceBays: descriptors.apertures.filter(a => a.kind === 'service').length };
  const release = (): void => {
    group.removeFromParent(); group.clear();
    for (const geometry of geometries) geometry.dispose();
    // Meshes have no instance buffers, materials, textures or custom depth owners.
    // Only these geometry arrays are ours; the appearance lifetime stays with Renderer.
    geometries.length = 0; meshes.length = 0; borrowed.clear(); ownedDescriptors = null;
  };
  try {
    const batches = new Map<string, MetricSurface[]>();
    for (const surface of descriptors.surfaces) {
      const batch = batches.get(surface.batchKey) ?? [];
      batch.push(surface); batches.set(surface.batchKey, batch);
    }
    const keys = restored ? restored.batches.map(batch => batch.key) : [...batches.keys()];
    for (const [index, key] of keys.entries()) {
      const [finishToken, cellToken] = key.split('/'), [cellX, cellZ] = cellToken.split(',').map(Number);
      const finish = finishToken as MetricFinish;
      const material = appearance.materials[finish];
      if (!(material instanceof THREE.MeshStandardMaterial) || !material.vertexColors
        || material.transparent || material.opacity !== 1 || material.map !== null) {
        throw new Error(`Metric facade requires an opaque unmapped borrowed vertex-colour appearance: ${finish}`);
      }
      borrowed.add(material);
      const offsetX = (cellX + 0.5) * descriptors.batchMetres;
      const offsetZ = (cellZ + 0.5) * descriptors.batchMetres;
      const batch = restored ? restored.batches[index]
        : emitBatch(level, appearance, key, batches.get(key)!, offsetX, offsetZ);
      capture?.push(batch);
      const { positions, normals, colours, roofCaster } = batch;
      const geometry = new THREE.BufferGeometry(); geometries.push(geometry);
      geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      geometry.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
      geometry.setAttribute('color', new THREE.BufferAttribute(colours, 3));
      geometry.setIndex(new THREE.BufferAttribute(batch.indices, 1));
      geometry.computeBoundingBox(); geometry.computeBoundingSphere();
      const mesh = new THREE.Mesh(geometry, material); meshes.push(mesh);
      mesh.position.set(offsetX, 0, offsetZ); mesh.name = `metric-facade/${key}`;
      mesh.castShadow = roofCaster; mesh.receiveShadow = true;
      if (roofCaster) mesh.layers.enable(ULTRA_STATIC_LAYER);
      group.add(mesh);
    }
    const actualBytes = geometries.reduce((sum, geometry) => sum + bytes(geometry), 0);
    const actualTriangles = geometries.reduce((sum, geometry) => sum + geometry.index!.count / 3, 0);
    if (meshes.length !== expected.drawCalls || actualBytes !== expected.geometryBytes
      || actualTriangles !== expected.colourTriangles || geometries.length !== expected.geometryOwners)
      throw new Error('Metric facade CPU emission price differs from allocated buffers');
  } catch (error) { release(); disposed = true; throw error; }
  // Every surface now lives in this view's own vertex buffers; `summary` and
  // `expected` were taken above. Keep the slim twin (same fields by reference,
  // no surfaces), so this view never holds the polygon records. No closure in
  // this function captures `descriptors`, so the full plan is not retained here.
  ownedDescriptors = withoutEmittedSurfaces(descriptors);
  return { group, get descriptors() {
      if (!ownedDescriptors) throw new Error('Disposed metric facade descriptors');
      return ownedDescriptors;
    },
    report() {
      return { ...summary,
        drawCalls: disposed ? 0 : meshes.length, colourTriangles: disposed ? 0 : expected.colourTriangles,
        geometryBytes: disposed ? 0 : expected.geometryBytes, geometryOwners: disposed ? 0 : geometries.length,
        materialOwners: 0, borrowedMaterials: disposed ? 0 : borrowed.size, textureBytes: 0, instanceBytes: 0,
        shadowDrawCalls: disposed ? 0 : expectedShadow.shadowDrawCalls,
        shadowTriangles: disposed ? 0 : expectedShadow.shadowTriangles, disposed };
    }, dispose() { if (disposed) return; disposed = true; release(); },
  };
}

function emitBatch(level: LevelPlan, appearance: MetricFacadeAppearance, key: string, batch: MetricSurface[],
  offsetX: number, offsetZ: number): FacadeBatch {
  // Share only within a polygon. It has one normal and tint, while two
  // coincident faces can have different finishes, normals or shadow owners.
  const vertices = batch.reduce((sum, surface) => sum + surface.vertices.length, 0);
  const Index = facadeIndexType(vertices);
  const indices = new Index((vertices - 2 * batch.length) * 3);
  const positions = new Float32Array(vertices * 3), normals = new Float32Array(vertices * 3);
  const colours = new Float32Array(vertices * 3);
  let cursor = 0, next = 0;
  for (const surface of batch) {
    const building = level.props?.[surface.propIndex];
    if (!building || building.kind !== 'building') throw new Error('Metric source owner disappeared before allocation');
    const rgb = appearance.colourFor(building, surface.colour ?? surface.finish);
    if (rgb.length !== 3 || !rgb.every(value => Number.isFinite(value) && value >= 0))
      throw new Error('Metric facade appearance must supply finite nonnegative linear RGB');
    const first = cursor / 3;
    for (const vertex of surface.vertices) {
      positions[cursor] = vertex.x - offsetX; positions[cursor + 1] = vertex.y; positions[cursor + 2] = vertex.z - offsetZ;
      normals[cursor] = surface.normal.x; normals[cursor + 1] = surface.normal.y; normals[cursor + 2] = surface.normal.z;
      colours[cursor] = rgb[0]; colours[cursor + 1] = rgb[1]; colours[cursor + 2] = rgb[2]; cursor += 3;
    }
    for (let triangle = 1; triangle < surface.vertices.length - 1; triangle++) {
      indices[next++] = first;
      indices[next++] = first + triangle;
      indices[next++] = first + triangle + 1;
    }
  }
  const roofCaster = batch[0].roofCaster === true;
  if (batch.some(surface => (surface.roofCaster === true) !== roofCaster)) throw new Error('Metric roof caster mixed with a non-casting facade batch');
  return { key, indices, positions, normals, colours, roofCaster };
}

/** The installed view (`GameRenderer.levelBuildSteps`): builds the view from the
 * prepared owner's plan, then releases the plan's surface records on both holders
 * (2026-10-17 audit §5). Nothing reads them after this: prices were taken during
 * preparation, terrain rebuilds and `metricSourcePrice` read `replacements`, and the
 * view's report was captured at creation. If the build throws, nothing is released. */
export function createInstalledMetricFacade(level: LevelPlan, prepared: PreparedMetricFacades,
  appearance: MetricFacadeAppearance, boot?: import('./bootScenery.ts').BootScenery): MetricFacade | null {
  const descriptors = prepared.descriptors;
  if (descriptors === null) return null;
  const restored = boot?.restored?.facade;
  if (restored && restored.descriptors === descriptors) {
    return installBatches(level, descriptors, appearance, restored);
  }
  if (descriptors.surfacesEmitted) throw new Error('Metric facade surfaces were released after emission');
  const batches: FacadeBatch[] | undefined = boot?.capture ? [] : undefined;
  const view = installBatches(level, descriptors, appearance, undefined, batches);
  prepared.releaseEmittedSurfaces();
  if (boot && batches) boot.facade = { descriptors: view.descriptors, price: prepared.price!, batches };
  return view;
}
