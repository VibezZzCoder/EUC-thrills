/*! EUC Thrills — (c) 2026 VibezZzCoder — MIT — https://github.com/VibezZzCoder/EUC-thrills */
import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { rectGrid, rectGridAny } from './rectGrid.ts';

test('compressed buckets retain all members in input order, even beside wide and unbounded items', () => {
  const corner = { minX: 0, maxX: 8, minZ: 0, maxZ: 8 };
  const far = { minX: 79, maxX: 80, minZ: 79, maxZ: 80 };
  const world = { minX: 0, maxX: 80, minZ: 0, maxZ: 80 };
  const values = [corner, world, far, undefined, corner, far, corner];
  const grid = rectGrid(values.map((_, id) => id), id => values[id]);
  assert.deepEqual(grid.wide, [1]);
  assert.deepEqual(grid.unbounded, [3]);
  assert.equal(grid.starts.at(-1), grid.entries.length);
  for (const [cell, ids] of [[0, [0, 4, 6]], [1, [0, 4, 6]], [3, []], [grid.starts.length - 2, [2, 5]]] as const) {
    assert.deepEqual([...grid.entries.subarray(grid.starts[cell], grid.starts[cell + 1])], ids);
  }
  const visited: number[] = [];
  assert.equal(rectGridAny(grid, world, id => { visited.push(id); return false; }), false);
  assert.deepEqual(visited, [3, 1, 0, 4, 6, 2, 5]);
  const empty = rectGrid([], () => undefined);
  assert.equal(rectGridAny(empty, world, () => true), false);
});

test('offsets widen before the 65,536th entry, independently of the largest input id', () => {
  const square = { minX: 0, maxX: 56, minZ: 0, maxZ: 56 }; // 64 cells
  for (const n of [1023, 1024]) {
    const grid = rectGrid(Array.from({ length: n }, (_, i) => i), () => square);
    assert.equal(grid.starts.BYTES_PER_ELEMENT, n === 1023 ? 2 : 4);
    assert.equal(grid.entries.BYTES_PER_ELEMENT, 2);
    assert.equal(grid.starts.at(-1), n * 64);
    assert.equal(grid.entries.at(-1), n - 1);
    const hits: number[] = [];
    rectGridAny(grid, square, i => { hits.push(i); return false; });
    assert.deepEqual(hits, grid.values);
  }
  const point = { minX: 0, maxX: 0, minZ: 0, maxZ: 0 };
  const ids = Array.from({ length: 65537 }, (_, i) => i);
  const sparse = rectGrid(ids, i => i === 65536 ? point : undefined);
  assert.equal(sparse.starts.BYTES_PER_ELEMENT, 2);
  assert.deepEqual([...sparse.entries], [65536]);
  const dense = rectGrid(ids, () => point);
  assert.equal(dense.starts[1], ids.length);
  assert.deepEqual([...dense.entries], ids);
});
