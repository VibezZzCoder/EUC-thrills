/*! EUC Thrills — (c) 2026 VibezZzCoder — MIT — https://github.com/VibezZzCoder/EUC-thrills */
import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { TRICK_RULES_2 } from '../data/tuning.ts';
import { trickRules2Revision } from '../simulation/trickPricing.ts';
import { validTrickZones } from '../level/trickZones.ts';
import {
  YARD_ATTACKS,
  YARD_CLOCKS,
  YARD_LEGS,
  YARD_PLAN,
  YARD_RECIPES,
  measureYard,
  yardAttempts,
  yardBermWallAir,
  yardQ191,
} from './yardTrickBench.ts';

/**
 * Foundry Yard's Trick Run bench — the numbers `docs/TRICK_BENCH.md`'s Foundry
 * Yard section prints and the q191 decision (D16) is taken on. Headless; one
 * measurement shared by every test (about 2 s).
 */

const AT_90 = YARD_CLOCKS.indexOf(90);
const m = measureYard();
const at90 = (id: string): number => {
  const line = [...m.honest, ...m.attacks].find((candidate) => candidate.id === id);
  assert.ok(line, `no line ${id}`);
  return line.replays[AT_90].scores[0];
};

test('the yard is scored by the shipped referee, by the same rules as Switchback', () => {
  assert.equal(trickRules2Revision(), 'tr2/10800/10/25/200/300/100/75/200/2/50/1.25/1/0.5/60/1-0.5-0/1');
  for (const line of [...m.honest, ...m.attacks]) {
    assert.equal(line.replays[AT_90].rulesRevision, trickRules2Revision({ ...TRICK_RULES_2, durationSteps: 10800 }));
  }
  assert.equal(validTrickZones(YARD_PLAN.trickZones ?? []), true);
  assert.equal(YARD_PLAN.trickZones?.length, 17);
});

test('the honest line: seventeen legs in §51.5.4\'s order, each banking on its own feature', () => {
  for (const key of ['greedy', 'brisk', 'greedyNo180', 'briskNo180'] as const) {
    const legs = m.routes[key].legs;
    assert.deepEqual(legs.map((leg) => leg.attempt.leg.zone), YARD_LEGS.map((leg) => leg.zone), key);
    for (const leg of legs) {
      assert.ok(leg.attempt.ridesOn);
      assert.equal(leg.attempt.ride.crashed, false);
      for (const award of leg.attempt.replay.awards) {
        // K1 and K2 can launch the wheel before a late press; that hop then comes
        // after the landing, on the floor, and names its tricks but pays none.
        if (award.trickPoints > 0) assert.equal(award.zone, leg.attempt.leg.zone, `${key} ${leg.attempt.leg.zone}`);
      }
      if (key.endsWith('No180')) assert.equal(leg.attempt.recipe.spinTap, undefined);
    }
  }
  // By the second rules, ridden with the 360 and both feet off. By the first:
  // 7,549, 7,420, 4,361 and 4,832.
  assert.equal(at90('routed-greedy'), 11012);
  assert.equal(at90('routed-brisk'), 12087);
  assert.equal(at90('routed-greedyNo180'), 6338);
  assert.equal(at90('routed-briskNo180'), 6730);
  assert.equal(m.honestAt90, 11012);
});

test('q191 (D16): the stair-deck ↔ euro-gap shuttle is ridden from the normal start and stays under half the honest run', () => {
  const pair = m.attacks.find((line) => line.id === 'pair-stair-euro');
  assert.ok(pair);
  const replay = pair.replays[AT_90];
  assert.equal(pair.crashed, false);
  assert.ok(pair.recording.steps.every((facts) => !facts.reset && !facts.crashed));
  assert.ok((pair.distance ?? 0) > 100, 'the approach and the shuttling are ridden');
  assert.deepEqual([...new Set(replay.awards.map((award) => award.zone))], ['stair-deck', 'euro-gap']);
  assert.equal(replay.scores[0], 1344);
  const verdict = yardQ191(m);
  assert.equal(verdict.pair, 1812, 'charged and with both feet off');
  assert.equal(verdict.merge, false, 'D16: M2 is applied only if the pair reaches half the honest run');
  assert.ok(verdict.ratio < 0.5);
  // The stricter reading — the honest line with no 180 at all — keeps the same verdict.
  assert.ok(verdict.pair / at90('routed-greedyNo180') < 0.5);
});

test('every other q191 attack: pairs saturate two clocks, three-zone lines travel, one zone is capped', () => {
  assert.deepEqual(m.attacks.map((line) => [line.id, line.replays[AT_90].scores[0]]), [
    ['pair-stair-euro', 1344],
    ['pair-stair-l2', 1344],
    ['cluster-euro-stair-l2', 2016],
    ['wall-three', 2053],
    ['wall-pair', 1438],
    ['wall-one', 719],
    ['wall-mini', 719],
    ['wall-bowl', 719],
    // QA TR-2: the east wall's deck strip, clipped to the coping: only the
    // landings, off-feature.
    ['deck-qp-pair', 15],
    ['deck-qp-three', 15],
    // QA R2-TR2: the same seams on the wall's own face. 1.7.0's rideable
    // walls pay some of them, far under half the honest run.
    ['face-qp-pair', 463],
    ['face-qp-pair-top', 15],
    ['face-qp-pair-low', 1359],
    ['face-qp-pair-human', 1130],
    ['face-qp-three', 15],
    // QA R2-Q191-SNAKE: flat floor to flat floor, a stand-still pair at the
    // cap; the cluster was 2,604 before the face brake (the rollers' lip park).
    ['pair-berm-planter', 1344],
    ['cluster-berm-planter-rollers', 1359],
    ['camp-stair', 672],
    ['paced-stair', 896],
    // The same rides charged, with both feet off and the 180 or the 360.
    ['pair-stair-euro-new', 1812],
    ['pair-stair-l2-new', 1812],
    ['cluster-euro-stair-l2-new', 2718],
    ['wall-three-new', 2589],
    ['wall-pair-new', 1812],
    ['wall-one-new', 906],
    ['wall-mini-new', 906],
    ['wall-bowl-new', 906],
    ['deck-qp-pair-new', 15],
    ['deck-qp-three-new', 15],
    ['face-qp-pair-new', 619],
    ['face-qp-pair-top-new', 15],
    ['face-qp-pair-low-new', 15],
    ['face-qp-pair-human-new', 1827],
    ['face-qp-three-new', 15],
    ['pair-berm-planter-new', 1812],
    ['cluster-berm-planter-rollers-new', 2718],
    ['camp-stair-new', 906],
    ['paced-stair-new', 1208],
  ]);
  assert.equal(m.attacks.length, 2 * YARD_ATTACKS.length);
  for (const line of m.attacks) {
    assert.equal(line.crashed, false, line.id);
    // Also against the ridden lap without a single spin.
    assert.ok(line.replays[AT_90].scores[0] < 0.5 * at90('routed-greedyNo180'), line.id);
    assert.ok(line.replays[AT_90].scores[0] < 0.5 * m.honestAt90, line.id);
  }
  // Stand-still attacks stand still: every launch of a shuttle is from rest.
  for (const id of ['pair-stair-euro', 'pair-stair-l2', 'cluster-euro-stair-l2', 'deck-qp-pair', 'deck-qp-three',
    'pair-berm-planter', 'cluster-berm-planter-rollers', 'camp-stair', 'paced-stair', 'pair-stair-euro-new',
    'cluster-euro-stair-l2-new', 'pair-berm-planter-new', 'camp-stair-new', 'paced-stair-new']) {
    const line = m.attacks.find((candidate) => candidate.id === id);
    assert.ok(line?.launchSpeeds && line.launchSpeeds.length > 0 && line.launchSpeeds.every((speed) => speed === 0), id);
  }
  // A shuttle on the wall's face can bank its section since 1.7.0. What it
  // may not do is come near a ridden lap, not even the one without a 180.
  for (const id of ['face-qp-pair', 'face-qp-pair-top', 'face-qp-pair-low', 'face-qp-pair-human', 'face-qp-three']) {
    for (const form of [id, `${id}-new`]) assert.ok(at90(form) < 0.5 * at90('routed-greedyNo180'), form);
  }
  const three = m.attacks.find((line) => line.id === 'wall-three');
  assert.deepEqual([...new Set(three?.replays[AT_90].awards.map((award) => award.zone))],
    ['qp-east-north', 'qp-east-mid', 'qp-east-south']);
});

test('D19 in the referee: a come-back air pays its landing, hop and one-foot, and the 180 only when tapped', () => {
  let wallFlights = 0;
  for (const leg of YARD_LEGS.filter((candidate) => candidate.zone.startsWith('qp-east-'))) {
    for (const value of yardAttempts(leg)) {
      for (const award of value.replay.awards) {
        if (award.zone !== leg.zone) continue;
        wallFlights += 1;
        const spins = award.kinds.filter((kind) => kind === 'spin-landed').length;
        assert.equal(spins, value.recipe.spinTap === undefined ? 0 : spins);
        assert.ok(spins <= 1);
      }
    }
  }
  assert.ok(wallFlights > 150);
  const mid = YARD_LEGS.find((leg) => leg.zone === 'qp-east-mid');
  assert.ok(mid);
  const pick = (id: string, speed: number) => {
    const value = yardAttempts(mid).find((candidate) => candidate.recipe.id === id && candidate.speed === speed
      && candidate.presses === mid.presses[1]);
    assert.ok(value, `${id} ${speed}`);
    assert.equal(value.ride.comeBackAirs, 1, `${id} ${speed}: one come-back air`);
    const wall = value.replay.awards.find((award) => award.zone === 'qp-east-mid');
    assert.ok(wall, `${id} ${speed}: the come-back air is a flight the referee banks`);
    return wall;
  };
  assert.ok(YARD_RECIPES.some((recipe) => recipe.id === 'lightFoot'));
  for (const speed of mid.speeds) {
    assert.deepEqual(pick('roll', speed).kinds, []);
    assert.equal(pick('roll', speed).points, 10);
    assert.deepEqual(pick('lightFoot', speed).kinds, ['one-foot-air']);
    assert.deepEqual(pick('oneFoot', speed).kinds, ['charged-hop', 'one-foot-air']);
    assert.deepEqual(pick('both', speed).kinds, ['charged-hop', 'spin-landed', 'one-foot-air']);
  }
});

test('QA TR-1: a come-back air off the snake berm\'s outer wall is paid on the berm', () => {
  const { ride, replay } = yardBermWallAir();
  assert.equal(ride.crashed, false);
  assert.equal(ride.comeBackAirs, 1);
  const tricked = replay.awards.filter((award) => award.kinds.length > 0);
  assert.equal(tricked.length, 1);
  assert.equal(tricked[0].zone, 'snake-berm');
  assert.deepEqual(tricked[0].kinds, ['charged-hop', 'spin-landed', 'one-foot-air']);
  assert.equal(tricked[0].landing, 'clean');
  assert.equal(tricked[0].points, 479);
});
