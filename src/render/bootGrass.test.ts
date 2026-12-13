/*! EUC Thrills — (c) 2026 VibezZzCoder — MIT — https://github.com/VibezZzCoder/EUC-thrills */
import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { packGrass, unpackGrass } from './bootGrass.ts';
import type { Clump, PreparedEnvironmentVegetation } from './environmentVegetationPlan.ts';
import { createSliceLevel } from '../level/sliceLevel.ts';

test('grass storage preserves rank, double precision, sharing, group order and both tier memberships', () => {
  const source = createSliceLevel();
  const clumps: Clump[] = [0, 1, 2, 3].map(i => ({
    x: -i, y: i / 19, z: i * Math.PI, nx: -0, ny: 1, nz: 0, height: 0.12,
    yaw: 0.17 * i, tint: 1 / 9, rank: i, corridor: i < 2,
  }));
  const grass: PreparedEnvironmentVegetation = { source, clumps, ordinaryClumps: 2, corridorClumps: 2,
    populationCapped: false, candidateChecks: 12, stride: 2,
    batches: new Map([['b', [1, 3]], ['a', [0, 2]]].map(([key, members]) =>
      [String(key), (members as number[]).map(i => ({ clump: clumps[i], ordinary: i < 2 }))])) };
  const packed = structuredClone(packGrass(grass));
  const copy = unpackGrass(packed, source);
  assert.deepEqual(copy, grass);
  assert.equal(copy.source, source);
  assert.deepEqual([...copy.batches.keys()], ['b', 'a']);
  assert.equal(copy.batches.get('a')![1].clump, copy.clumps[2]);
  assert.notEqual(copy.clumps[2], grass.clumps[2]);
  packed.members.get('b')![1] = 2;
  assert.throws(() => unpackGrass(packed, source), /member/);
});
