/*! EUC Thrills — (c) 2026 VibezZzCoder — MIT — https://github.com/VibezZzCoder/EUC-thrills */
import * as THREE from 'three';
import { BuildingOcclusion } from './buildingOcclusion.ts';
import { ENVIRONMENT_BATCHING } from '../data/tuning.ts';

type Group = THREE.BufferGeometry['groups'][number];
interface Span {
  start: number;
  end: number;
  boxes: THREE.Box3[];
  selected: Group;
}
interface Batch {
  mesh: THREE.Mesh;
  groups: Group[];
  active: Group[];
  spans: Span[];
  bounds: THREE.Box3;
}

interface Instances {
  mesh: THREE.InstancedMesh;
  boxes: Float64Array;
  bounds: THREE.Box3;
  version: number;
  before: number;
}

const stride = ENVIRONMENT_BATCHING.rangeTriangles * 3;
const run = ENVIRONMENT_BATCHING.rangeInstances;

/**
 * Keep a single contiguous draw per material. The authored order has locality
 * (terrain rows, individual buildings), so often neither end of a draw can
 * reach the camera. A box encloses ALL corners of a run, never just roots or
 * centroids. Holes between visible runs stay in the draw. No index changes,
 * new uploads, material reordering, or dependence on previous camera motion.
 *
 * Only for uniquely owned draw ranges on frozen, undisplaced,
 * colour-only meshes. Shadow casters have a different frustum.
 */
export class StaticDrawRanges {
  readonly occlusion = new BuildingOcclusion();
  private readonly batches: Batch[] = [];
  private readonly projection = new THREE.Matrix4();
  private readonly frustum = new THREE.Frustum();
  private readonly touched: Batch[] = [];
  private readonly instances: Instances[] = [];
  private readonly box = new THREE.Box3();

  add(mesh: THREE.Mesh): void {
    const geometry = mesh.geometry, index = geometry.index;
    const position = geometry.getAttribute('position');
    const count = index?.count ?? position?.count;
    if (!count || mesh.castShadow || mesh.matrixWorldAutoUpdate ||
      mesh instanceof THREE.InstancedMesh || geometry.drawRange.start !== 0 || geometry.drawRange.count !== Infinity) return;
    const groups = geometry.groups;
    const bounds = new THREE.Box3(), point = new THREE.Vector3();
    const spans = (groups.length ? groups : [{ start: 0, count }]).map(group => {
      const end = group.start + group.count;
      const boxes: THREE.Box3[] = [];
      for (let start = group.start; start < end; start += stride) {
        const box = new THREE.Box3(), stop = Math.min(start + stride, end);
        for (let i = start; i < stop; ++i) box.expandByPoint(point.fromBufferAttribute(position, index ? index.array[i] : i));
        box.applyMatrix4(mesh.matrixWorld).expandByScalar(ENVIRONMENT_BATCHING.clipMarginMetres);
        boxes.push(box);
        bounds.union(box);
      }
      return { start: group.start, end, boxes, selected: { ...group } };
    });
    this.batches.push({ mesh, groups, spans, bounds, active: [] });
  }

  /** Kept in original order so proxy flags, colours and matrices always
   * address the same instance. Only the trailing off-screen runs can go.
   * All district tiers use prefixes of a fixed allocation. */
  addInstances(mesh: THREE.InstancedMesh): void {
    // Three must never derive the permanent culling sphere from a prefix.
    // The district owner computes it at full capacity before tier selection.
    if (mesh.castShadow || mesh.matrixWorldAutoUpdate || !mesh.frustumCulled || !mesh.boundingSphere) return;
    const { geometry, instanceMatrix } = mesh;
    if (!geometry.boundingBox) geometry.computeBoundingBox();
    const count = instanceMatrix.count;
    const boxes = new Float64Array(Math.ceil(count / run) * 6);
    const matrix = new THREE.Matrix4(), box = new THREE.Box3(), bounds = new THREE.Box3();
    for (let start = 0, at = 0; start < count; start += run, at += 6) {
      box.makeEmpty();
      for (let i = start; i < Math.min(count, start + run); ++i) {
        mesh.getMatrixAt(i, matrix);
        box.union(this.box.copy(geometry.boundingBox!).applyMatrix4(matrix.premultiply(mesh.matrixWorld)));
      }
      box.expandByScalar(ENVIRONMENT_BATCHING.clipMarginMetres);
      box.min.toArray(boxes, at); box.max.toArray(boxes, at + 3);
      bounds.union(box);
    }
    this.instances.push({ mesh, boxes, bounds, version: instanceMatrix.version, before: 0 });
  }

  prepare(camera: THREE.Camera): void {
    camera.updateMatrixWorld();
    this.projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    const view = this.frustum.setFromProjectionMatrix(this.projection, camera.coordinateSystem, camera.reversedDepth);
    for (const batch of this.instances) {
      const { mesh, bounds, boxes } = batch;
      if (!mesh.visible || !mesh.count || mesh.castShadow || !mesh.frustumCulled
        || mesh.instanceMatrix.version !== batch.version) continue;
      let end = view.intersectsBox(bounds) ? mesh.count : 0;
      while (end) {
        const block = Math.floor((end - 1) / run), at = block * 6;
        this.box.min.fromArray(boxes, at); this.box.max.fromArray(boxes, at + 3);
        if (view.intersectsBox(this.box)) break;
        end = block * run;
      }
      if (end === mesh.count) continue;
      batch.before = mesh.count;
      mesh.count = end;
      if (!end) mesh.visible = false;
    }
    for (const batch of this.batches) {
      const { mesh, groups, spans, active, bounds } = batch;
      if (!mesh.visible || mesh.castShadow || !mesh.frustumCulled) continue;
      this.touched.push(batch);
      active.length = 0;
      if (view.intersectsBox(bounds)) {
        for (const span of spans) {
          const { boxes, selected } = span;
          let first = 0, last = boxes.length - 1;
          while (first <= last && !view.intersectsBox(boxes[first])) first++;
          if (first > last) continue;
          while (last > first && !view.intersectsBox(boxes[last])) last--;
          selected.start = span.start + first * stride;
          selected.count = Math.min(span.end, span.start + (last + 1) * stride) - selected.start;
          active.push(selected);
        }
      }
      if (active.length === 0) mesh.visible = false;
      else if (groups.length) mesh.geometry.groups = active;
      else mesh.geometry.setDrawRange(active[0].start, active[0].count);
    }
    this.occlusion.prepare(camera, view);
  }

  restore(): void {
    this.occlusion.restore();
    for (const batch of this.instances) if (batch.before) {
      batch.mesh.count = batch.before;
      batch.mesh.visible = true;
      batch.before = 0;
    }
    for (const { mesh, groups } of this.touched) {
      mesh.visible = true;
      if (groups.length) mesh.geometry.groups = groups;
      else mesh.geometry.setDrawRange(0, Infinity);
    }
    this.touched.length = 0;
  }
}
