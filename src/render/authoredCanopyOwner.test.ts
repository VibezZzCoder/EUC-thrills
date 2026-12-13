/*! EUC Thrills — (c) 2026 VibezZzCoder — MIT — https://github.com/VibezZzCoder/EUC-thrills */
import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import * as THREE from 'three';
import { createLevel } from '../level/levels.ts';
import { buildAuthoredCanopyAdapter, prepareAuthoredCanopies } from './authoredCanopyOwner.ts';
import { authoredSquareCapContact } from './authoredCanopySupport.ts';
import { withConstructionScope } from './constructionScope.ts';
import { ordinaryVegetationBuilders } from './sharedVegetation.ts';

test('two supports borrow one unpainted crown, preserve distinct finishes, and release on scope exit', () => {
  const plan = createLevel('slice'), all = prepareAuthoredCanopies(plan);
  const [a, b] = [...all.records.values()].filter(record => record.variant === 0);
  all.dispose();
  const prepared = prepareAuthoredCanopies(plan, { propIndices: [a.propIndex, b.propIndex] });
  const source = ordinaryVegetationBuilders(0, true).crown();
  const color = source.getAttribute('color'), position = source.getAttribute('position');
  const dispose = THREE.BufferGeometry.prototype.dispose;
  let releases = 0;
  THREE.BufferGeometry.prototype.dispose = function () {
    if (this.name === 'vegetation-form-crown-ordinary-0') releases++;
    dispose.call(this);
  };
  const supports: THREE.BufferGeometry[] = [];
  try {
    withConstructionScope(() => {
      const [first, second] = prepared.qualified('ordinary').values();
      const build = (row: typeof first) => buildAuthoredCanopyAdapter(prepared, row, 'ordinary', source).geometry;
      color.setXYZ(0, 0.25, 0.5, 0.75);
      supports.push(build(first));
      color.setXYZ(0, 0.875, 0.375, 0.125);
      supports.push(withConstructionScope(() => build(second)));
      assert.equal(releases, 0);
      assert.equal(color.getX(0), 0.875);
      assert.notEqual(supports[0].getAttribute('color').array.buffer, color.array.buffer);
      assert.equal(supports[0].getAttribute('color').getX(0), 0.25);
      assert.equal(supports[1].getAttribute('color').getX(0), 0.875);
    });
    assert.equal(releases, 1);
    position.setX(0, position.getX(0) + 1);
    assert.throws(() => withConstructionScope(() => {
      buildAuthoredCanopyAdapter(prepared, prepared.qualified('ordinary').get(a.propIndex)!, 'ordinary', source);
    }), /differs from exact adapter source/);
    assert.equal(releases, 2);
  } finally {
    THREE.BufferGeometry.prototype.dispose = dispose;
    for (const geometry of supports) geometry.dispose();
    source.dispose(); prepared.dispose();
  }
});

test('numeric cap edges still reject an open, reversed, duplicated or displaced shell', () => {
  const plan = createLevel('slice'), prepared = prepareAuthoredCanopies(plan);
  const [record] = prepared.qualified('ordinary').values();
  const source = ordinaryVegetationBuilders(record.variant, true).crown();
  const copy = new THREE.BufferGeometry();
  try {
    const { geometry, report } = buildAuthoredCanopyAdapter(prepared, record, 'ordinary', source);
    try {
      const root = report.rootTriangles;
      const original = new Float32Array(geometry.getAttribute('position').array.subarray(0, root * 9));
      const check = (data: Float32Array): boolean => {
        copy.setAttribute('position', new THREE.BufferAttribute(data, 3));
        return authoredSquareCapContact(copy, data.length / 9, record.prop, record.support);
      };
      assert.ok(check(original));
      assert.ok(!check(original.slice(9)));
      const reversed = original.slice();
      reversed.set(original.subarray(3, 6), 0);
      reversed.set(original.subarray(0, 3), 3);
      assert.ok(!check(reversed));
      const doubled = new Float32Array(original.length * 2);
      doubled.set(original); doubled.set(original, original.length);
      assert.ok(!check(doubled));
      const shifted = original.slice();
      for (let i = 0; i < shifted.length; i += 3) shifted[i] += 0.01;
      assert.ok(!check(shifted));
    } finally { geometry.dispose(); }
  } finally { copy.dispose(); source.dispose(); prepared.dispose(); }
});
