/*! EUC Thrills — (c) 2026 VibezZzCoder — MIT — https://github.com/VibezZzCoder/EUC-thrills */
import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import * as THREE from 'three';
import { GrassView } from './grassView.ts';
import { VEGETATION_TIER_DETAIL } from '../data/tuning.ts';

test('each pane filters only fully faded roots and restores exact matrices, colours and tier count', () => {
  const fade = VEGETATION_TIER_DETAIL.low.grassFadeEndMetres;
  const roots = [-2, -90, -fade, -3, -100, -1, -5, -114, -15, -80, -4, -6, -7];
  const view = new GrassView(), camera = new THREE.PerspectiveCamera(60, 1, 0.1, 500);
  const geometry = new THREE.BoxGeometry(), material = new THREE.MeshStandardMaterial();
  const mesh = new THREE.InstancedMesh(geometry, material, roots.length);
  roots.forEach((z, i) => {
    mesh.setMatrixAt(i, new THREE.Matrix4().makeTranslation(0, 0, z));
    mesh.setColorAt(i, new THREE.Color(i + 1, 1, 0.5));
  });
  mesh.computeBoundingSphere();
  const matrices = mesh.instanceMatrix.array.slice(), colours = mesh.instanceColor!.array.slice();
  const draw = (expected: number[]) => {
    const count = mesh.count;
    view.prepare(camera, fade);
    assert.equal(mesh.count, expected.length);
    assert.equal(mesh.visible, expected.length > 0);
    for (const [at, from] of expected.entries()) {
      assert.equal(mesh.instanceMatrix.array[at * 16 + 14], roots[from]);
      assert.equal(mesh.instanceColor!.array[at * 3], from + 1);
    }
    view.restore(); view.restore();
    assert.equal(mesh.visible, true);
    assert.equal(mesh.count, count);
    assert.deepEqual(mesh.instanceMatrix.array, matrices);
    assert.deepEqual(mesh.instanceColor!.array, colours);
  };
  try {
    view.add(mesh);
    mesh.count = 6;
    draw([0, 2, 3, 5]);
    mesh.count = roots.length;
    draw([0, 2, 3, 5, 6, 8, 10, 11, 12]);
    camera.position.z = -75;
    draw([1, 2, 4, 7, 9]);
    // No upload between these draws. One pending range must still span the
    // largest overwritten prefix, even if the last pane rewrote less.
    for (const attr of [mesh.instanceMatrix, mesh.instanceColor!]) {
      assert.equal(attr.updateRanges.length, 1);
      assert.equal(attr.updateRanges[0].start, 0);
      assert.ok(attr.updateRanges[0].count >= 9 * attr.itemSize);
    }
    camera.position.z = 0;
    mesh.position.z = -50; mesh.updateMatrixWorld();
    draw([]);
    mesh.position.z = 0; mesh.updateMatrixWorld();
    mesh.frustumCulled = false;
    draw(roots.map((_, i) => i));
    mesh.frustumCulled = true;
    view.prepare(camera, fade);
    view.dispose(); view.dispose();
    assert.equal(mesh.count, roots.length);
    assert.deepEqual(mesh.instanceMatrix.array, matrices);
    assert.deepEqual(mesh.instanceColor!.array, colours);
    mesh.castShadow = true;
    assert.throws(() => view.add(mesh), /shadows/);
  } finally { view.dispose(); mesh.dispose(); geometry.dispose(); material.dispose(); }
});

test('a nearby eye reuses its uploaded prefix, a reset repairs the buffer even on an interrupted pane', () => {
  const fade = VEGETATION_TIER_DETAIL.low.grassFadeEndMetres;
  const view = new GrassView(), camera = new THREE.PerspectiveCamera();
  const geometry = new THREE.BoxGeometry(), material = new THREE.MeshStandardMaterial();
  const mesh = new THREE.InstancedMesh(geometry, material, 4);
  for (const [i, z] of [-100, -1, -fade - 1, -3].entries()) {
    mesh.setMatrixAt(i, new THREE.Matrix4().makeTranslation(0, 0, z));
    mesh.setColorAt(i, new THREE.Color(i + 1, 1, 0));
  }
  mesh.computeBoundingSphere(); view.add(mesh);
  const original = mesh.instanceMatrix.array;
  try {
    view.prepare(camera, fade);
    const prefix = mesh.instanceMatrix.array, version = mesh.instanceMatrix.version;
    assert.notEqual(prefix, original);
    assert.equal(mesh.count, 3);
    view.restore();
    mesh.instanceMatrix.clearUpdateRanges(); // model an upload
    camera.position.z = -1; camera.rotation.y = Math.PI;
    view.prepare(camera, fade);
    assert.equal(mesh.instanceMatrix.array, prefix);
    assert.equal(mesh.instanceMatrix.version, version);
    assert.equal(mesh.instanceMatrix.updateRanges.length, 0);
    view.restore();
    camera.position.z = 3;
    view.prepare(camera, fade);
    assert.equal(mesh.count, 2);
    assert.ok(mesh.instanceMatrix.version > version);
    view.restore();
    view.prepare(camera, fade + 10);
    assert.equal(mesh.count, 3);
    view.reset(); // no restore hook
    assert.equal(mesh.count, 4);
    assert.equal(mesh.instanceMatrix.array, original);
    assert.deepEqual(mesh.instanceMatrix.updateRanges, [{ start: 0, count: 64 }]);
    view.prepare(camera, fade); assert.equal(mesh.count, 2);
    view.restore();
  } finally { view.dispose(); mesh.dispose(); geometry.dispose(); material.dispose(); }
});

test('first buffer creation in a partial view still allows the entire cell to reappear', () => {
  const fade = VEGETATION_TIER_DETAIL.low.grassFadeEndMetres;
  const view = new GrassView(), camera = new THREE.PerspectiveCamera();
  const geometry = new THREE.BoxGeometry(), material = new THREE.MeshStandardMaterial();
  const mesh = new THREE.InstancedMesh(geometry, material, 4);
  for (const [i, z] of [-fade - 10, -1, -fade - 5, -2].entries()) {
    mesh.setMatrixAt(i, new THREE.Matrix4().makeTranslation(0, 0, z));
    mesh.setColorAt(i, new THREE.Color(i + 1, 1, 0));
  }
  mesh.computeBoundingSphere(); view.add(mesh);
  try {
    const attributes = [mesh.instanceMatrix, mesh.instanceColor!];
    const originals = attributes.map(a => a.array.slice());
    view.prepare(camera, fade);
    assert.equal(mesh.count, 2);
    // WebGL bufferData takes the whole array on first use or context
    // restoration, including the unused tail of the selected allocation.
    const buffers = attributes.map(a => a.array.slice());
    view.restore();
    camera.position.z = -fade / 2;
    view.prepare(camera, fade);
    assert.equal(mesh.count, 4);
    for (const [i, a] of attributes.entries()) {
      for (const { start, count } of a.updateRanges) buffers[i].set(a.array.subarray(start, start + count), start);
      assert.deepEqual(buffers[i], originals[i]);
    }
  } finally { view.dispose(); mesh.dispose(); geometry.dispose(); material.dispose(); }
});
