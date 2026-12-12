/*! EUC Thrills — (c) 2026 VibezZzCoder — MIT — https://github.com/VibezZzCoder/EUC-thrills */
import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { bootChecksum } from './bootCache.ts';

test('a city survives structured clone with its aliases, sparse rows and typed data intact', () => {
  const owner = { id: 'course', values: [undefined, , -0, null, Infinity, NaN, false] };
  const bytes = new Uint8Array([31, 41, 59, 26, 53, 58, 97]);
  const data = { owner, sources: new Map([[owner, bytes]]), bytes };
  const clone = structuredClone(data);
  assert.equal(bootChecksum(clone), bootChecksum(data));
  assert.equal(clone.sources.get(clone.owner), clone.bytes);
  assert.notEqual(bootChecksum({ ...clone, owner }), bootChecksum(data), 'equal data with a detached source');
  for (let i = 0; i < bytes.length; i++) {
    clone.bytes[i] ^= 1;
    assert.notEqual(bootChecksum(clone), bootChecksum(data), `byte ${i}, including the partial tail`);
    clone.bytes[i] ^= 1;
  }
  for (const [a, b] of [[-0, 0], [[], Array(1)], [Array(1), [undefined]], [{}, { x: undefined }],
    [new Uint16Array(2), new Uint32Array(1)], [new Float32Array([1]), new Float32Array([1.000001])],
    [new Map([['a', 1], ['b', 2]]), new Map([['b', 2], ['a', 1]])]]) {
    assert.notEqual(bootChecksum(a), bootChecksum(b));
  }
});

test('unsupported or oversized payloads cannot be accepted as generated scenery', () => {
  assert.throws(() => bootChecksum(new Set()), TypeError);
  assert.throws(() => bootChecksum({ dispose() {} }), TypeError);
  assert.throws(() => bootChecksum(new Uint8Array(8).subarray(1)), RangeError);
  assert.throws(() => bootChecksum(new Array(1_000_000_000)), RangeError);
});
