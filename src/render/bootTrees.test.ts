/*! EUC Thrills — (c) 2026 VibezZzCoder — MIT — https://github.com/VibezZzCoder/EUC-thrills */
import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { ordinaryTreeAtBoot } from './bootTrees.ts';
import type { BootScenery } from './bootScenery.ts';
import { ordinaryVegetationBuilders } from './sharedVegetation.ts';
import { vegetationDistanceRanges } from './vegetationDistance.ts';

test('stored ordinary tree forms keep all draw ranges and exact vertex and index data, with an independent owner', () => {
  for (const family of ['shrub', 'crown', 'coniferFoliage'] as const) {
    const cold: BootScenery = { paint: {}, capture: () => {} };
    const build = ordinaryVegetationBuilders(1, true)[family];
    const original = ordinaryTreeAtBoot(cold, family, family, build);
    const stored = structuredClone(cold.trees!);
    const warm = { restored: { trees: stored } };
    const restored = ordinaryTreeAtBoot(warm, family, family, () => assert.fail('valid form was rebuilt'));
    try {
      assert.notEqual(original, restored);
      assert.deepEqual(vegetationDistanceRanges(restored), vegetationDistanceRanges(original));
      assert.deepEqual(restored.drawRange, original.drawRange);
      assert.equal(original.name, restored.name);
      for (const lane of ['position', 'normal', 'color']) {
        const input = original.getAttribute(lane).array, output = restored.getAttribute(lane).array;
        assert.notEqual(output.buffer, input.buffer);
        assert.deepEqual(new Uint8Array(output.buffer), new Uint8Array(input.buffer));
      }
      assert.deepEqual(restored.index!.array, original.index!.array);
      stored.get(family)!.indices[0] = restored.getAttribute('position').count;
      let rebuilt = false;
      const fallback = ordinaryTreeAtBoot(warm, family, family, () => { rebuilt = true; return build(); });
      try { assert.ok(rebuilt); assert.deepEqual(fallback.index!.array, original.index!.array); }
      finally { fallback.dispose(); }
    } finally { restored.dispose(); original.dispose(); }
  }
});
