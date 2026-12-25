/*! EUC Thrills — (c) 2026 VibezZzCoder — MIT — https://github.com/VibezZzCoder/EUC-thrills */
import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { SIMULATION, TRICK_RULES_2 } from '../data/tuning.ts';
import {
  VisitClock,
  bestPose,
  priceFlight,
  trickRules2Revision,
  type FlightToPrice,
  type Landing2,
} from './trickPricing.ts';

const PLAIN: FlightToPrice = {
  charged: false, halfTurns: 0, oneFoot: false, held: 0,
  landing: 'clean', onFeature: true, visitsInWindow: 0,
};
const points = (flight: Partial<FlightToPrice>): number => priceFlight({ ...PLAIN, ...flight }).points;

const LANDINGS: readonly Landing2[] = ['clean', 'heavy', 'wobble'];

/** Every flight the rules can tell apart. */
function* everyFlight(): Generator<FlightToPrice> {
  for (const charged of [false, true]) for (const halfTurns of [0, 1, 2] as const)
    for (const oneFoot of [false, true]) for (const held of [0, 1, 2, 3, 4])
      for (const landing of LANDINGS) for (const onFeature of [false, true])
        for (const visitsInWindow of [0, 1, 2])
          yield { charged, halfTurns, oneFoot, held, landing, onFeature, visitsInWindow };
}

test('the guide\'s price table', () => {
  const table: readonly [string, Partial<FlightToPrice>, number][] = [
    ['nothing', {}, 10],
    ['charged hop', { charged: true }, 41],
    ['180', { halfTurns: 1 }, 260],
    ['360', { halfTurns: 2 }, 385],
    ['one foot', { oneFoot: true }, 135],
    ['tuck', { held: 1 }, 104],
    ['grab', { held: 2 }, 104],
    ['no feet', { held: 3 }, 260],
    ['stretch', { held: 4 }, 260],
    ['one foot and a tuck', { oneFoot: true, held: 1 }, 135],
    ['360 and no feet', { halfTurns: 2, held: 3 }, 698],
    ['360, no feet, charged', { halfTurns: 2, held: 3, charged: true }, 729],
    ['360 heavy', { halfTurns: 2, landing: 'heavy' }, 300],
    ['360 wobble', { halfTurns: 2, landing: 'wobble' }, 150],
    ['360 and no feet, off no feature', { halfTurns: 2, held: 3, onFeature: false }, 10],
    ['a plain heavy landing', { landing: 'heavy' }, 0],
  ];
  for (const [name, flight, expected] of table) assert.equal(points(flight), expected, name);
});

test('729 is the most one flight can pay', () => {
  let most = 0;
  for (const flight of everyFlight()) most = Math.max(most, priceFlight(flight).points);
  assert.equal(most, 729);
});

test('a flight counts its best pose only', () => {
  assert.equal(bestPose(false, 0), 0);
  assert.equal(bestPose(true, 2), bestPose(true, 0), 'one foot over a grab');
  assert.deepEqual(priceFlight({ ...PLAIN, oneFoot: true, held: 2 }).kinds, ['one-foot-air']);
  assert.deepEqual(priceFlight({ ...PLAIN, oneFoot: true, held: 3 }).kinds, ['no-feet']);
  assert.deepEqual(priceFlight({ ...PLAIN, held: 4, halfTurns: 2, charged: true }).kinds,
    ['charged-hop', 'spin-360', 'stretch']);
});

test('off the features the tricks are named and pay nothing', () => {
  const price = priceFlight({ ...PLAIN, halfTurns: 1, oneFoot: true, landing: 'heavy', onFeature: false });
  assert.deepEqual(price.kinds, ['spin-landed', 'one-foot-air']);
  assert.equal(price.points, 0);
  assert.equal(price.bonus, 0);
});

test('every flight\'s rows add up to what is banked, in whole points', () => {
  for (const flight of everyFlight()) {
    const price = priceFlight(flight);
    assert.equal(price.chargedPoints + price.spinPoints + price.posePoints, price.base);
    const quality = price.whole - price.cleanPoints - price.base - price.bonus;
    const visits = price.points - price.whole;
    assert.equal(price.cleanPoints + price.base + price.bonus + quality + visits, price.points);
    assert.ok(Number.isSafeInteger(price.points) && price.points >= 0);
    assert.ok(visits <= 0, 'coming back never pays more');
  }
});

/** The numbers written out are the first rules', `m38b/10800/10/25/200/100/2/50/1.25/1/0.5/60/0.5/0/60/1`. */
test('for the three old tricks a first and a second visit pay what the first rules paid', () => {
  for (const charged of [false, true]) for (const halfTurns of [0, 1] as const)
    for (const oneFoot of [false, true]) for (const landing of LANDINGS)
      for (const onFeature of [false, true]) for (const visitsInWindow of [0, 1]) {
        const kinds = Number(charged) + halfTurns + Number(oneFoot);
        const base = Number(charged) * 25 + halfTurns * 200
          + Number(oneFoot) * 100
          + (kinds >= 2 ? 50 : 0);
        const multiplier = { clean: 1.25, heavy: 1, wobble: 0.5 }[landing];
        const whole = (onFeature ? Math.round(base * multiplier) : 0)
          + (landing === 'clean' ? 10 : 0);
        assert.equal(points({ charged, halfTurns, oneFoot, landing, onFeature, visitsInWindow }),
          Math.round(whole * 0.5 ** visitsInWindow));
      }
});

test('the same feature again: whole, half, nothing, and whole after a minute away', () => {
  const clock = new VisitClock();
  const paid: number[] = [];
  const ride = (seconds: number, zone: string | null): number => {
    const step = Math.round(seconds * SIMULATION.hz);
    const visitsInWindow = clock.visits(zone, step);
    clock.mark(zone, step);
    return points({ halfTurns: 1, visitsInWindow });
  };
  for (const seconds of [0, 5, 10, 15]) paid.push(ride(seconds, 'kicker'));
  assert.deepEqual(paid, [260, 130, 0, 0]);
  assert.equal(ride(16, 'pyramid'), 260, 'another feature has a clock of its own');
  assert.equal(ride(75, 'kicker'), 130, 'at a minute to the step the last visit still counts');
  assert.equal(ride(135.1, 'kicker'), 260, 'over a minute after the last visit');
});

test('a third visit is stamped too, so staying at one ramp goes on paying nothing', () => {
  const clock = new VisitClock();
  const visits: number[] = [];
  for (let step = 0; step <= TRICK_RULES_2.durationSteps; step += 25 * SIMULATION.hz) {
    visits.push(clock.visits('kicker', step));
    clock.mark('kicker', step);
  }
  assert.deepEqual(visits, [0, 1, 2, 2]);
});

test('landings off every feature share one clock, and clear forgets', () => {
  const clock = new VisitClock();
  clock.mark(null, 0);
  assert.equal(clock.visits(null, 10), 1);
  assert.equal(clock.visits('kicker', 10), 0);
  clock.clear();
  assert.equal(clock.visits(null, 10), 0);
});

test('the revision carries every number', () => {
  const shipped = trickRules2Revision();
  assert.equal(shipped, 'tr2/10800/10/25/200/300/100/75/200/2/50/1.25/1/0.5/60/1-0.5-0/1');
  for (const key of Object.keys(TRICK_RULES_2) as (keyof typeof TRICK_RULES_2)[]) {
    const value: number | readonly number[] = TRICK_RULES_2[key];
    const moved = typeof value === 'number' ? value + 1 : value.map((n) => n + 1);
    assert.notEqual(trickRules2Revision({ ...TRICK_RULES_2, [key]: moved }), shipped, key);
  }
});
