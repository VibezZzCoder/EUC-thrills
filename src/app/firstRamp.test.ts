/*! EUC Thrills — (c) 2026 VibezZzCoder — MIT — https://github.com/VibezZzCoder/EUC-thrills */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createLevel } from '../level/levels.ts';
import { createSkateparkLevel } from '../level/skateparkLevel.ts';
import { createSwitchbackLevel } from '../level/switchbackLevel.ts';
import { PlanTerrainSampler } from '../simulation/planSampler.ts';
import { FirstRamp } from './firstRamp.ts';

const EAST = Math.PI / 2;

test('Foundry sends them from the spawn straight at the opener', () => {
  const plan = createSkateparkLevel();
  const ramp = new FirstRamp(plan);
  assert.equal(ramp.here, true);
  assert.equal(ramp.curvedWalls, true);
  const { x, z } = plan.spawn.position;
  const terrain = new PlanTerrainSampler(plan);
  // For as long as they stand there: the pyramid is nearer, and off to the side.
  let way = ramp.way(terrain, x, z, plan.spawn.headingY, 1 / 60)!;
  for (let t = 0; t < 4; t += 1 / 60) way = ramp.way(terrain, x, z, plan.spawn.headingY, 1 / 60)!;
  assert.ok(Math.abs(way.bearing) < 0.02, `ahead, got ${way.bearing}`);
  assert.ok(Math.abs(way.metres - 24.5) < 0.1, `24.5 m, got ${way.metres}`);
});

test('past the opener it turns to one that can be ridden straight at, and not at once', () => {
  const plan = createSkateparkLevel();
  const terrain = new PlanTerrainSampler(plan);
  const ramp = new FirstRamp(plan);
  // On open floor beside the opener, which would be met from its side.
  const ask = (seconds: number) => {
    let way = null;
    for (let t = 0; t < seconds; t += 1 / 60) way = ramp.way(terrain, 122, 133, EAST, 1 / 60);
    return way!.metres;
  };
  const first = ask(0.1);
  assert.ok(Math.abs(first - 9.34) < 0.1, `still the opener, got ${first}`);
  const later = ask(3);
  assert.ok(Math.abs(later - 5.72) < 0.1, `the pyramid, got ${later}`);
});

test('Switchback has the one plain ramp, and an ordinary route has none', () => {
  const park = createSwitchbackLevel();
  const ramp = new FirstRamp(park);
  assert.equal(ramp.here, true);
  assert.equal(ramp.curvedWalls, false);
  const way = ramp.way(new PlanTerrainSampler(park), -60, 39.5, EAST, 1 / 60)!;
  assert.ok(Math.abs(way.bearing) < 0.02 && Math.abs(way.metres - 37) < 0.1);

  const route = createLevel('generated', 'first-ramp');
  assert.equal(new FirstRamp(route).here, false);
  assert.equal(new FirstRamp(route).way(new PlanTerrainSampler(route), 0, 0, 0, 1 / 60), null);
});
