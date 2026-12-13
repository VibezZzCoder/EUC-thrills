/*! EUC Thrills — (c) 2026 VibezZzCoder — MIT — https://github.com/VibezZzCoder/EUC-thrills */
/** Compare real colour buffers with and without the per-view optimizations.
 * Force full actor uploads and unfiltered terrain and grass as a control. */
import { test, expect } from '@playwright/test';
import type { InstancedMesh } from 'three';
import type { EnvironmentVegetation } from '../src/render/environmentVegetation.ts';
import type { PopulationView } from '../src/render/populationView.ts';
import type { StaticDrawRanges } from '../src/render/staticDrawRanges.ts';
import { bootAtTier, collectErrors } from './harness.ts';

for (const tier of ['medium', 'high', 'ultra'] as const) {
  test(`town terrain, grass and actors preserve rendered pixels across changing views on ${tier}`, async ({ page }) => {
    const errors = collectErrors(page);
    await page.setViewportSize(tier === 'medium' ? { width: 390, height: 844 } : { width: 1280, height: 720 });
    await bootAtTier(page, '', tier, { freezeAtStart: true, options: { showFps: false } });
    const checks = await page.evaluate(multi => {
      const game = window.game, renderer = game.renderer;
      if (game.snapshot().app.state !== 'freeRide') throw new Error('Expected a town ride');
      const controls = renderer as unknown as { vegetation: EnvironmentVegetation; staticRanges: StaticDrawRanges | null;
        population: PopulationView };
      const grass = controls.vegetation, prepare = grass.prepareView, ranges = controls.staticRanges;
      if (!ranges) throw new Error('Town was missing its static bounds');
      const gl = renderer.renderer.getContext(), width = gl.drawingBufferWidth, height = gl.drawingBufferHeight;
      const read = () => {
        const pixels = new Uint8Array(width * height * 4);
        gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
        if (!pixels.some((value, i) => i % 4 === 0 && value !== pixels[0])) throw new Error('Empty readback');
        return { pixels, triangles: renderer.renderer.info.render.triangles };
      };
      const check = () => {
        const population = controls.population, select = population.prepareView;
        const actors = population.group.children as InstancedMesh[];
        let partial = 0, forceFull = false;
        // Make the first pass exercise uploads even on a paused pose.
        for (const mesh of actors) mesh.instanceMatrix.needsUpdate = true;
        population.prepareView = (camera, shadow) => {
          select.call(population, camera, shadow);
          for (const mesh of actors) {
            const attr = mesh.instanceMatrix;
            if (forceFull) { attr.clearUpdateRanges(); attr.needsUpdate = true; }
            else if (mesh.visible && mesh.count && attr.updateRanges[0]?.count < attr.array.length) partial++;
          }
        };
        let compact, full;
        try {
          renderer.render(); compact = read();
          grass.resetView();
          grass.prepareView = () => {};
          controls.staticRanges = null;
          forceFull = true;
          renderer.render(); full = read();
        } finally {
          controls.staticRanges = ranges; grass.prepareView = prepare; population.prepareView = select;
        }
        renderer.render();
        const again = read();
        const different = full.pixels.findIndex((value, i) => value !== compact.pixels[i] || value !== again.pixels[i]);
        return { different, compact: compact.triangles, full: full.triangles, again: again.triangles,
          error: gl.getError(), panes: renderer.viewCount, partial };
      };
      game.clearActions(); game.advance(0);
      const results = [check()];
      game.setActions({ throttle: 0.76 }); game.advance(140);
      game.setActions({ throttle: 0.68, steer: 0.33 }); game.advance(84);
      results.push(check());
      game.clearActions();
      if (multi) {
        for (let seat = 1; seat < 4; seat++) game.spawnRider();
        game.advance(0);
      }
      // Turn in place, then leave the reuse region. Four panes operate on
      // the same instanced meshes, each with an independent camera.
      for (let i = 0; i < renderer.viewCount; i++) renderer.cameraFor(i).rotateY(Math.PI / 2 + i);
      results.push(check());
      for (let i = 0; i < renderer.viewCount; i++) renderer.cameraFor(i).position.x += (i + 1) * 38;
      results.push(check());
      return results;
    }, tier === 'high');
    expect(checks.at(-1)!.panes).toBe(tier === 'high' ? 4 : 1);
    expect(checks.some(check => check.partial > 0)).toBe(true);
    for (const check of checks) {
      expect(check.different).toBe(-1);
      expect(check.error).toBe(0);
      expect(check.compact).toBe(check.again);
      expect(check.compact).toBeLessThanOrEqual(check.full);
    }
    expect(checks[0].compact).toBeLessThan(checks[0].full);
    expect(errors).toEqual([]);
  });
}
