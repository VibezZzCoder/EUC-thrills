/*! EUC Thrills — (c) 2026 VibezZzCoder — MIT — https://github.com/VibezZzCoder/EUC-thrills */
import * as THREE from 'three';
import { ENVIRONMENT_BATCHING, ENVIRONMENT_VEGETATION } from '../data/tuning.ts';

interface Cell {
  readonly mesh: THREE.InstancedMesh;
  readonly matrices: THREE.InstancedBufferAttribute['array'];
  readonly colours: THREE.InstancedBufferAttribute['array'];
  readonly eye: THREE.Vector3;
  readonly world: THREE.Matrix4;
  selected: { matrices: Float32Array; colours: Float32Array } | null;
  count: number;
  fade: number;
  kept: number;
  filtered: boolean;
}

// Coalesce the dirty prefix even when a draw was culled or interrupted
// before Three uploaded anything.
function dirty(cell: Cell, count: number): void {
  for (const attribute of [cell.mesh.instanceMatrix, cell.mesh.instanceColor!]) {
    const ranges = attribute.updateRanges, words = count * attribute.itemSize;
    if (ranges.length) ranges[0].count = Math.max(ranges[0].count, words);
    else attribute.addUpdateRange(0, words);
    attribute.needsUpdate = true;
  }
}

function restoreBuffer(cell: Cell): void {
  // On first use or after a context loss, bufferData uploads the entire
  // selected allocation. Its unused tail need not contain original roots.
  // A return to unfiltered drawing must repair that tail as well.
  if (cell.filtered) dirty(cell, cell.mesh.instanceMatrix.count);
  cell.filtered = false;
}

function full(cell: Cell): void {
  restoreBuffer(cell);
  cell.count = 0;
}

/**
 * One per installed world. Select before Three uploads, in source order.
 * Only the existing distance fade can reject grass. Keep a ring beyond it:
 * until the eye moves by that ring's width every omitted root is still fully
 * collapsed, including while turning or looking behind. Reuse that upload.
 *
 * The original CPU arrays are restored between panes. The GPU holds the
 * selected prefix until the eye, world transform, population or fade changes.
 * Unfiltered warm-up and activation draws request the full upload explicitly.
 * No additional GPU buffers, batches, shader variants or per-camera storage.
 */
export class GrassView {
  private readonly cells = new Map<THREE.InstancedMesh, Cell>();
  private readonly active: Cell[] = [];
  private readonly eye = new THREE.Vector3();
  private readonly root = new THREE.Vector3();
  private readonly identity = new THREE.Matrix4();
  private readonly bounds = new THREE.Sphere();

  add(mesh: THREE.InstancedMesh): void {
    if (!mesh.instanceColor || mesh.castShadow || !mesh.boundingSphere)
      throw new Error('Expected a bounded grass cell with instance tints and no shadows');
    this.cells.set(mesh, { mesh, matrices: mesh.instanceMatrix.array, colours: mesh.instanceColor.array,
      eye: new THREE.Vector3(), world: new THREE.Matrix4(), selected: null, count: 0, fade: 0, kept: 0, filtered: false });
  }

  remove(mesh: THREE.InstancedMesh): void { this.cells.delete(mesh); }
  dispose(): void { this.reset(); this.cells.clear(); }
  reset(): void { this.restore(); for (const cell of this.cells.values()) full(cell); }

  prepare(camera: THREE.Camera, fadeEnd: number): void {
    camera.updateMatrixWorld();
    this.eye.setFromMatrixPosition(camera.matrixWorld);
    const slack = ENVIRONMENT_BATCHING.grassReuseMetres;
    const radius = fadeEnd + slack + ENVIRONMENT_VEGETATION.footprintRadius;
    for (const cell of this.cells.values()) {
      const { mesh } = cell;
      if (!mesh.visible || !mesh.count) continue;
      if (!mesh.frustumCulled) { full(cell); continue; }
      if (cell.count !== mesh.count || cell.fade !== fadeEnd || !cell.world.equals(mesh.matrixWorld)
        || cell.eye.distanceToSquared(this.eye) > slack * slack) {
        cell.count = mesh.count; cell.fade = fadeEnd;
        cell.world.copy(mesh.matrixWorld); cell.eye.copy(this.eye);
        this.select(cell, radius);
      }
      if (cell.kept === cell.count) continue;
      this.active.push(cell);
      if (!cell.kept) mesh.visible = false;
      else {
        mesh.instanceMatrix.array = cell.selected!.matrices;
        mesh.instanceColor!.array = cell.selected!.colours;
      }
      mesh.count = cell.kept;
    }
  }

  restore(): void {
    for (const { mesh, matrices, colours, count } of this.active) {
      mesh.instanceMatrix.array = matrices;
      mesh.instanceColor!.array = colours;
      mesh.count = count; mesh.visible = true;
    }
    this.active.length = 0;
  }

  private select(cell: Cell, radius: number): void {
    const { mesh, count, matrices, colours, world, eye } = cell;
    const bounds = this.bounds.copy(mesh.boundingSphere!).applyMatrix4(world);
    const distance = eye.distanceTo(bounds.center);
    if (distance - bounds.radius > radius) { cell.kept = 0; return; }
    let kept = count;
    if (distance + bounds.radius > radius) {
      const direct = world.equals(this.identity), limit = radius * radius;
      kept = 0;
      for (let i = 0; i < count; i++) {
        const at = i * 16 + 12;
        if (direct) {
          const dx = matrices[at] - eye.x, dy = matrices[at + 1] - eye.y, dz = matrices[at + 2] - eye.z;
          if (dx * dx + dy * dy + dz * dz > limit) continue;
        } else if (eye.distanceToSquared(this.root.fromArray(matrices, at).applyMatrix4(world)) > limit) continue;
        const selected = cell.selected ??= {
          matrices: new Float32Array(matrices.length), colours: new Float32Array(colours.length),
        };
        for (let k = 0; k < 16; k++) selected.matrices[kept * 16 + k] = matrices[i * 16 + k];
        for (let k = 0; k < 3; k++) selected.colours[kept * 3 + k] = colours[i * 3 + k];
        kept++;
      }
    }
    cell.kept = kept;
    if (kept === count) restoreBuffer(cell);
    else if (kept) {
      cell.filtered = true;
      dirty(cell, kept);
    }
  }
}
