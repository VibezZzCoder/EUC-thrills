/*! EUC Thrills — (c) 2026 VibezZzCoder — MIT — https://github.com/VibezZzCoder/EUC-thrills */
import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import * as THREE from 'three';
import { compactGround } from './compactGround.ts';
import { releaseBuildScratch } from './buildScratch.ts';

test('ground reuses only complete equal words and owns just the used storage', () => {
  const geometry = new THREE.BufferGeometry();
  // 0 and 1 coincide exactly. Each of 2–6 differs in one channel. Corner 7
  // was replaced during seam emission and has no triangle left.
  const xyz = new Float32Array(3 * 8);
  xyz[2 * 3 + 1] = -0;
  const normal = new THREE.Float32BufferAttribute(3 * 8, 3);
  normal.setZ(3, 1);
  const tint = new THREE.Float16BufferAttribute(3 * 8, 3);
  tint.setY(4, 0.25);
  const flag = new THREE.Uint8BufferAttribute(8, 1, true);
  flag.name = 'appearance'; flag.array[5] = 127;
  const ink = new THREE.Float32BufferAttribute(3 * 8, 3);
  ink.setX(6, 0.125);
  geometry.setAttribute('position', new THREE.BufferAttribute(xyz, 3));
  geometry.setAttribute('normal', normal);
  geometry.setAttribute('tint', tint);
  geometry.setAttribute('mode', flag);
  geometry.setAttribute('color', ink);
  const index = new THREE.Uint32BufferAttribute([0, 1, 2, 3, 4, 5, 0, 6, 1], 1);
  geometry.setIndex(index);
  geometry.addGroup(0, 3, 1); geometry.addGroup(3, 6, 0);
  try {
    compactGround(geometry);
    assert.equal(xyz.length, 24, 'borrowed attributes must remain usable');
    assert.equal(geometry.index, index);
    assert.deepEqual([...index.array], [0, 0, 1, 2, 3, 4, 0, 5, 0]);
    assert.deepEqual(geometry.groups, [
      { start: 0, count: 3, materialIndex: 1 }, { start: 3, count: 6, materialIndex: 0 },
    ]);
    assert.ok(Object.is(geometry.getAttribute('position').getY(1), -0));
    assert.equal(geometry.getAttribute('normal').getZ(2), 1);
    assert.equal(geometry.getAttribute('tint').getY(3), 0.25);
    assert.equal(geometry.getAttribute('mode').array[4], 127);
    assert.equal(geometry.getAttribute('mode').name, 'appearance');
    assert.equal(geometry.getAttribute('mode').normalized, true);
    assert.equal(geometry.getAttribute('color').getX(5), 0.125);
    for (const attribute of Object.values(geometry.attributes)) {
      assert.equal(attribute.count, 6);
      assert.equal(attribute.array.byteLength, attribute.array.buffer.byteLength);
    }
    index.array[0] = 6;
    assert.throws(() => compactGround(geometry), /index/);
  } finally { geometry.dispose(); }
});

test('only the owned staging arrays retire, including when transfer is unavailable', () => {
  for (const fallback of [false, true]) {
    const geometry = new THREE.BufferGeometry();
    const source = new THREE.Float32BufferAttribute([0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 1], 3);
    if (fallback) Object.defineProperty(source.array.buffer, 'transfer', { value: undefined });
    const canRelease = typeof Reflect.get(source.array.buffer, 'transfer') === 'function';
    releaseBuildScratch(source.array.subarray(0, 3));
    assert.equal(source.array.length, 12);
    geometry.setAttribute('position', source);
    const index = new THREE.Uint16BufferAttribute([0, 1, 3], 1);
    geometry.setIndex(index);
    try {
      compactGround(geometry, true);
      assert.equal(source.array.length, canRelease ? 0 : 12);
      assert.deepEqual([...index.array], [0, 1, 2]);
      assert.deepEqual([...geometry.getAttribute('position').array], [0, 0, 0, 1, 0, 0, 0, 0, 1]);
    } finally { geometry.dispose(); }
  }
});
