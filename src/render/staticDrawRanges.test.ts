/*! EUC Thrills — (c) 2026 VibezZzCoder — MIT — https://github.com/VibezZzCoder/EUC-thrills */
import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import * as THREE from 'three';
import { ENVIRONMENT_BATCHING } from '../data/tuning.ts';
import { freezeStaticTransforms } from './staticTransforms.ts';
import { StaticDrawRanges } from './staticDrawRanges.ts';

const run = ENVIRONMENT_BATCHING.rangeTriangles;
const stride = run * 3;

function fixture(grouped: boolean) {
  const geometry = new THREE.BufferGeometry();
  const material = new THREE.MeshBasicMaterial();
  // Offset the actual mesh to ensure bounds are tested in world space.
  // Only the tip of the second run reaches the frustum. Preserve the hole
  // between that run and the fourth one, plus a partial final group.
  const vertices: number[] = [];
  function triangles(x: number, count: number, tip = x + 1) {
    for (let i = 0; i < count; i++) vertices.push(x + 10, 0, -10, tip + 10, 0, -10, x + 10, 1, -10);
  }
  triangles(45, run); triangles(45, run, 0); triangles(-45, run);
  triangles(0, run); triangles(45, run); triangles(-45, 1);
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geometry.setIndex(Array.from({ length: vertices.length / 3 }, (_, i) => i));
  if (grouped) {
    geometry.addGroup(0, 5 * stride, 0);
    geometry.addGroup(5 * stride, 3, 1);
  }
  const mesh = new THREE.Mesh(geometry, grouped ? [material, material] : material);
  mesh.position.x = -10; freezeStaticTransforms(mesh);
  const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 100);
  return { geometry, mesh, camera, dispose: () => { geometry.dispose(); material.dispose(); } };
}

for (const grouped of [false, true]) test(`static triangle runs keep crossing corners, group order and reversible spans (grouped=${grouped})`, () => {
  const { geometry, mesh, camera, dispose } = fixture(grouped);
  const view = new StaticDrawRanges();
  const groups = geometry.groups, index = geometry.index!.array.slice();
  view.add(mesh);
  try {
    view.prepare(camera);
    if (grouped) assert.deepEqual(geometry.groups, [{ start: stride, count: 3 * stride, materialIndex: 0 }]);
    else assert.deepEqual(geometry.drawRange, { start: stride, count: 3 * stride });
    view.restore();
    camera.position.x = -45;
    view.prepare(camera);
    if (grouped) assert.deepEqual(geometry.groups, [
      { start: 2 * stride, count: stride, materialIndex: 0 },
      { start: 5 * stride, count: 3, materialIndex: 1 },
    ]);
    else assert.deepEqual(geometry.drawRange, { start: 2 * stride, count: 3 * stride + 3 });
    view.restore();
    camera.position.x = 100;
    view.prepare(camera); assert.equal(mesh.visible, false);
    view.restore(); view.restore(); assert.equal(mesh.visible, true);
    assert.equal(geometry.groups, groups);
    assert.deepEqual(geometry.drawRange, { start: 0, count: Infinity });
    assert.deepEqual(geometry.index!.array, index);
    mesh.visible = false;
    view.prepare(camera); view.restore(); assert.equal(mesh.visible, false);
    mesh.visible = true; mesh.frustumCulled = false;
    view.prepare(camera); assert.equal(mesh.visible, true); view.restore();
  } finally { view.restore(); dispose(); }
});

test('static views leave moving geometry, shadows and other owners of a draw range alone', () => {
  const { geometry, mesh, camera, dispose } = fixture(false);
  const view = new StaticDrawRanges();
  camera.position.x = 100;
  try {
    mesh.castShadow = true; view.add(mesh); mesh.castShadow = false;
    mesh.matrixWorldAutoUpdate = true; view.add(mesh); mesh.matrixWorldAutoUpdate = false;
    geometry.setDrawRange(0, 6); view.add(mesh);
    view.prepare(camera);
    assert.equal(mesh.visible, true);
    assert.deepEqual(geometry.drawRange, { start: 0, count: 6 });
  } finally { view.restore(); dispose(); }
});

test('unindexed paving trims the same directed runs without changing the source', () => {
  const { mesh, geometry, camera, dispose } = fixture(false);
  geometry.setIndex(null);
  const ranges = new StaticDrawRanges();
  ranges.add(mesh);
  try {
    ranges.prepare(camera);
    assert.deepEqual(geometry.drawRange, { start: stride, count: 3 * stride });
    ranges.restore();
    assert.deepEqual(geometry.drawRange, { start: 0, count: Infinity });
    assert.equal(geometry.index, null);
  } finally { ranges.restore(); dispose(); }
});

test('static instances keep crossing silhouettes, tier prefixes, colours and shadow owners intact', () => {
  const size = ENVIRONMENT_BATCHING.rangeInstances, count = size * 2 + 3;
  const geometry = new THREE.BoxGeometry(6, 1, 1), material = new THREE.MeshBasicMaterial();
  const mesh = new THREE.InstancedMesh(geometry, material, count), ranges = new StaticDrawRanges();
  const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 100);
  mesh.position.x = -10;
  for (let i = 0; i < count; i++) {
    // The centre misses, but the left end is on screen.
    mesh.setMatrixAt(i, new THREE.Matrix4().makeTranslation(i === 0 ? 18 : 65, 0, -10));
    mesh.setColorAt(i, new THREE.Color(i + 1, 2, 3));
  }
  freezeStaticTransforms(mesh); mesh.computeBoundingSphere(); mesh.count = 0;
  const original = mesh.instanceMatrix.array.slice(), colours = mesh.instanceColor!.array.slice();
  ranges.addInstances(mesh);
  try {
    mesh.count = count - 1;
    ranges.prepare(camera); assert.equal(mesh.count, size);
    ranges.restore(); assert.equal(mesh.count, count - 1);
    camera.position.x = 100;
    ranges.prepare(camera); assert.equal(mesh.visible, false);
    ranges.restore(); ranges.restore(); assert.equal(mesh.visible, true); assert.equal(mesh.count, count - 1);
    mesh.castShadow = true;
    ranges.prepare(camera); assert.equal(mesh.count, count - 1); ranges.restore();
    mesh.castShadow = false; mesh.visible = false;
    ranges.prepare(camera); ranges.restore(); assert.equal(mesh.visible, false);
    mesh.visible = true; mesh.instanceMatrix.needsUpdate = true;
    ranges.prepare(camera); assert.equal(mesh.count, count - 1); ranges.restore();
    assert.deepEqual(mesh.instanceMatrix.array, original); assert.deepEqual(mesh.instanceColor!.array, colours);
  } finally { ranges.restore(); mesh.dispose(); material.dispose(); geometry.dispose(); }
});
