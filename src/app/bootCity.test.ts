/*! EUC Thrills — (c) 2026 VibezZzCoder — MIT — https://github.com/VibezZzCoder/EUC-thrills */
import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { packGrid, unpackGrid } from './bootCity.ts';
import type { Heightfield } from '../level/plan.ts';

test('city transport restores the same doubles, labels and optional cell overrides', () => {
  const grid: Heightfield = { originX: 2, originZ: -3, spacing: 0.5, columns: 4, rows: 2,
    heights: [0, -0, 1 / 3, 2 / 7, Number.MIN_VALUE, -4, 6, Math.PI],
    surfaces: ['grass', 'pavement', 'grass'], transition: { 1: true }, traction: { 2: 'wood' } };
  const original = structuredClone(grid);
  const packed = packGrid(grid);
  assert.equal(packed.heights.byteLength, grid.heights.length * 8);
  assert.equal(packed.surfaces.byteLength, 3);
  assert.deepEqual(packed.palette, ['grass', 'pavement']);
  assert.deepEqual(unpackGrid(structuredClone(packed)), original);
  packed.surfaces[0] = 3;
  assert.throws(() => unpackGrid(packed), /index/);
  assert.throws(() => unpackGrid({ ...packed, columns: 5 }), /grid/);
  assert.deepEqual(grid, original);
});
