/*! EUC Thrills — (c) 2026 VibezZzCoder — MIT — https://github.com/VibezZzCoder/EUC-thrills */
import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { lacksWebGpu } from './onlineSupport.ts';

test('only a browser with a WebGPU adapter can run the online game', async () => {
  assert.equal(await lacksWebGpu({ requestAdapter: async () => ({}) }, true), false);
  assert.equal(await lacksWebGpu(null, true), true);
  assert.equal(await lacksWebGpu({ requestAdapter: async () => null }, true), true);
});

test('a failing check answers rather than throws, and an insecure page is never blamed', async () => {
  assert.equal(await lacksWebGpu({ requestAdapter: () => { throw new Error('no'); } }, true), true);
  assert.equal(await lacksWebGpu({ requestAdapter: () => Promise.reject(new Error('no')) }, true), true);
  assert.equal(await lacksWebGpu(null, false), false);
});
