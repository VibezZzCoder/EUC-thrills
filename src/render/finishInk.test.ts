/*! EUC Thrills — (c) 2026 VibezZzCoder — MIT — https://github.com/VibezZzCoder/EUC-thrills */
import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { inkSheet, toSrgbBytes } from './inkKit.ts';
import { finishInk } from './finishInk.ts';

test('finished ink retains exact RGBA bytes and sign row order with or without early release', () => {
  for (const height of [1, 2, 3, 8, 13]) for (const order of ['as-painted', 'bottom-first'] as const) {
    for (const noTransfer of [false, true]) {
      const width = 9, row = width * 4, sheet = inkSheet(width, height, [0, 0, 0]);
      for (let i = 0; i < sheet.data.length; i++) sheet.data[i] = (i * 17 % 149) / 135;
      if (noTransfer) Object.defineProperty(sheet.data.buffer, 'transfer', { value: undefined });
      const canRelease = typeof Reflect.get(sheet.data.buffer, 'transfer') === 'function';
      const original = toSrgbBytes(sheet);
      assert.equal(sheet.data.length, width * height * 3);
      const result = finishInk(sheet, order);
      assert.equal(result.length, row * height);
      for (let i = 0; i < height; i++) {
        const from = order === 'as-painted' ? i : height - i - 1;
        assert.deepEqual(result.subarray(i * row, (i + 1) * row), original.subarray(from * row, (from + 1) * row));
      }
      assert.equal(sheet.data.length, canRelease ? 0 : width * height * 3);
    }
  }
});
