/*! EUC Thrills — (c) 2026 VibezZzCoder — MIT — https://github.com/VibezZzCoder/EUC-thrills */
import { expect, test, type Page } from '@playwright/test';
import type { Mesh } from 'three';
import { bootToTitle, collectErrors } from './harness.ts';

const ROUTE = 'level=generated&seed=route-41';

/** Observe real IDB transactions without adding a diagnostic route to the game.
 * Mutate only the read result in the damaged-record case. */
async function observeStore(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const read = IDBObjectStore.prototype.get, write = IDBObjectStore.prototype.put;
    const counting = (name: string) => { sessionStorage.setItem(name, String(1 + Number(sessionStorage.getItem(name)))); };
    IDBObjectStore.prototype.get = function(key) {
      const result = read.call(this, key);
      if (this.name === 'city') result.addEventListener('success', () => {
        counting('reads');
        if (result.result && sessionStorage.getItem('damage')) {
          result.result.data.scenery.field.positions[0] += 1;
          counting('damaged');
        }
      });
      return result;
    };
    IDBObjectStore.prototype.put = function(value, key) {
      if (this.name === 'city') {
        counting('writes');
        if (sessionStorage.getItem('quota')) throw new DOMException('Full', 'QuotaExceededError');
      }
      return write.call(this, value, key);
    };
  });
}

async function cityAndRide(page: Page) {
  return page.evaluate(async () => {
    const g = window.game;
    g.loop.setRunning(false);
    // Hash actual installed data, independently of the cache's own checksum.
    const digest = async (bytes: Uint8Array<ArrayBuffer>) =>
      Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))).join('.');
    const dataHash = (value: unknown) => digest(new TextEncoder().encode(JSON.stringify(value,
      (_, v) => v instanceof Map ? [...v] : v)));
    const world = await dataHash([g.levelPlan, (g as unknown as { preparedPopulation: unknown }).preparedPopulation]);
    const buffers = new Set<ArrayBufferLike>();
    const meshes: unknown[] = [];
    g.renderer.scene.traverse(node => {
      if (!/^(level-heightfield|metric-facade\/|street-life-shopfronts)/.test(node.name)) return;
      const geometry = (node as Mesh).geometry;
      meshes.push([node.name, geometry.groups, Object.keys(geometry.attributes)]);
      for (const attr of [geometry.index, ...Object.values(geometry.attributes)]) if (attr) buffers.add(attr.array.buffer);
    });
    const bytes = Array.from(buffers, b => new Uint8Array(b).slice());
    const scene = await dataHash([meshes, await Promise.all(bytes.map(digest))]);
    g.setAppState('freeRide');
    for (let i = 0; i < 600 && !g.snapshot().app.acceptsRideInput; i++) g.advance(1);
    if (!g.snapshot().app.acceptsRideInput) throw new Error('Loading cover held rider input');
    g.placeRider(g.levelPlan.spawn.position, g.levelPlan.spawn.headingY);
    const ride = [];
    for (const [steer, throttle] of [[1, 0], [-1, 0.7], [0.55, 1], [0, -1]]) {
      g.setActions({ steer, throttle });
      g.advance(36);
      const euc = g.snapshot().euc;
      ride.push([euc.position.x, euc.position.z, euc.headingY, euc.speed]);
    }
    return { world, scene, count: meshes.length, ride, id: g.levelPlan.recordWorldId };
  });
}

test('a restored city installs the same plan, meshes and ride, and a damaged buffer is rebuilt', async ({ page }) => {
  const errors = collectErrors(page);
  await observeStore(page);
  await bootToTitle(page, ROUTE);
  const cold = await cityAndRide(page);
  expect(cold.id).toBe('generated-r6-route-41~living-r1');
  expect(cold.count).toBeGreaterThan(1);
  expect(cold.ride[2][3]).toBeGreaterThan(0);
  expect(await page.evaluate(() => sessionStorage.writes)).toBe('1');
  await bootToTitle(page, ROUTE);
  expect(await cityAndRide(page)).toEqual(cold);
  expect(await page.evaluate(() => [sessionStorage.reads, sessionStorage.writes])).toEqual(['2', '1']);
  await page.evaluate(() => { sessionStorage.damage = 'yes'; });
  await bootToTitle(page, ROUTE);
  expect(await cityAndRide(page)).toEqual(cold);
  expect(await page.evaluate(() => [sessionStorage.damaged, sessionStorage.writes])).toEqual(['1', '2']);
  expect(errors).toEqual([]);
});

test('a quota refusal preserves the previous city and denied storage still reaches play', async ({ page }) => {
  const errors = collectErrors(page);
  await observeStore(page);
  await bootToTitle(page, ROUTE);
  await page.evaluate(() => { sessionStorage.quota = 'yes'; });
  await bootToTitle(page, '');
  expect(await page.evaluate(() => window.game.levelPlan.recordWorldId)).toBe('generated-r6-euc~living-r1');
  await page.evaluate(() => { sessionStorage.removeItem('quota'); });
  await bootToTitle(page, ROUTE);
  expect(await page.evaluate(() => [sessionStorage.reads, sessionStorage.writes])).toEqual(['3', '2']);
  await page.addInitScript(() => Object.defineProperty(window, 'indexedDB', {
    get() { throw new DOMException('Blocked', 'SecurityError'); },
  }));
  await bootToTitle(page, ROUTE);
  expect((await cityAndRide(page)).ride[2][3]).toBeGreaterThan(0);
  expect(errors).toEqual([]);
});
