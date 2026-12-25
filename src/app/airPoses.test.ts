/*! EUC Thrills — (c) 2026 VibezZzCoder — MIT — https://github.com/VibezZzCoder/EUC-thrills */
import assert from 'node:assert/strict';
import test from 'node:test';
import { AIR_POSES } from '../data/tuning.ts';
import { createSkateparkLevel } from '../level/skateparkLevel.ts';
import { AirPoser, POSE } from './airPoses.ts';
import { ride, STEP, type RideRow, type RideScript } from './trickRide.fixture.ts';

const NEAR = 2 * STEP + 1e-6;
const never = (): boolean => false;
const most = (log: readonly RideRow[], key: 'sit' | 'tuck' | 'grab' | 'noFeet' | 'stretch' | 'flown'): number =>
  Math.max(...log.map((row) => row[key]));
/** The landing of the hop pressed at one second. */
const landing = (log: readonly RideRow[]): RideRow => {
  const row = log.find((each) => each.down && each.t > 1.2);
  assert.ok(row, 'the hop never landed');
  return row;
};

test('Charge held on the ground sits the rider down at any speed, and letting go stands them up', () => {
  for (const speed of [0, 6, 20]) {
    const log = ride({ speed, charge: [[0.5, 3]], length: 3.5 });
    const begun = log.find((row) => row.sit > 0)!;
    const whole = log.find((row) => row.sit === 1)!;
    assert.ok(Math.abs(begun.t - 0.5 - AIR_POSES.sitAfterSeconds) <= NEAR, `${speed} m/s: ${begun.t}`);
    assert.ok(whole.t - begun.t <= AIR_POSES.sitInSeconds + NEAR);
    assert.ok(log.find((row) => row.t >= 3 && row.sit === 0)!.t - 3 <= AIR_POSES.sitOutSeconds + NEAR);
  }
});

test('nobody sits where sitting is not allowed, and a mode that begins stands them up', () => {
  assert.equal(most(ride({ speed: 6, charge: [[0.5, 3]], length: 3, maySit: never }), 'sit'), 0);
  const log = ride({ speed: 6, charge: [[0.5, 4]], length: 4, maySit: (t) => t < 3 });
  assert.ok(log.find((row) => row.t >= 3 && row.sit === 0)!.t - 3 <= AIR_POSES.sitOutSeconds + NEAR);
});

test('a seated rider hops as high as a standing one, and is soon back in the seat', () => {
  const script: RideScript = { speed: 6, hop: [[3, 3.05]], charge: [[0.5, 6]], length: 6 };
  const seated = ride(script);
  const standing = ride({ ...script, maySit: never });
  assert.deepEqual(seated.map((row) => row.body), standing.map((row) => row.body));
  const landed = seated.find((row) => row.down && row.t > 3.2)!;
  const back = seated.find((row) => row.t > landed.t && row.sit === 1)!;
  assert.ok(back.t - landed.t <= AIR_POSES.resitAfterSeconds + AIR_POSES.sitInSeconds + NEAR, `${back.t - landed.t}`);
});

test('a bump does not throw a seated rider out of the seat', () => {
  const poser = new AirPoser();
  poser.maySit = true;
  const go = (isGrounded: boolean, seconds: number): void => {
    for (let i = 0; i < Math.round(seconds / STEP); i += 1) {
      poser.step({ isGrounded, crashed: false, flightIndex: 0, secondsToTouchdown: isGrounded ? 0 : 0.2 }, true, false, false, true, STEP);
    }
  };
  go(true, 2.2);
  go(false, 0.2);
  assert.equal(poser.shares.sit, 1);
  go(false, 0.5);
  assert.equal(poser.shares.sit, 0, 'a real flight leaves them seated in the air');
});

test('Charge in the air: only a new press poses, and everything is back at touchdown', () => {
  const hop: [number, number][] = [[1, 1.05]];
  const base = { speed: 8, length: 2.6, maySit: never };
  const kept = ride({ ...base, hop, charge: [[0.4, 2.6]] });
  assert.equal(most(kept, 'flown'), POSE.none, 'Charge kept down from the ground posed');
  const tuck = ride({ ...base, hop, charge: [[0.4, 1.05], [1.12, 2.6]] });
  assert.equal(most(tuck, 'tuck'), 1);
  assert.equal(landing(tuck).flown, POSE.tuck);
  const none = ride({ ...base, hop: [[1, 2.6]], charge: [[0.4, 1.05], [1.12, 2.6]] });
  assert.equal(most(none, 'noFeet'), 1);
  assert.equal(landing(none).flown, POSE.noFeet);
  for (const log of [tuck, none]) {
    const down = landing(log);
    assert.equal(Math.max(down.tuck, down.grab, down.noFeet, down.stretch), 0);
  }
  assert.equal(most(ride({ ...base, hop, charge: [[0.4, 1.05], [1.12, 1.22]] }), 'tuck'), 0, 'a tap posed');
  assert.equal(most(ride({ ...base, hop, charge: [[0.4, 1.05], [1.45, 2.6]] }), 'tuck'), 0, 'too late to pose, and it did');
});

test('the poses change no ride', () => {
  const script: RideScript = { speed: 8, hop: [[1, 2]], charge: [[0.4, 1.05], [1.12, 3]], length: 3 };
  assert.deepEqual(ride(script).map((row) => row.body), ride({ ...script, bare: true }).map((row) => row.body));
});

test("Foundry Yard's second kicker has air for a full stretch, and a crash in it clears at once", () => {
  const plan = createSkateparkLevel();
  const start = { speed: 12, plan, spawn: { position: { x: 112, y: 0, z: 124 }, headingY: Math.PI / 2 }, maySit: never };
  const edge = (126.45 - 0.1 * 12 - 112) / 12;
  const jump: RideScript = { ...start, hop: [[edge, 6]], charge: [[edge + 0.12, 6]], length: 3.4 };
  const log = ride(jump);
  const down = log.find((row) => row.down && row.t > edge + 0.4)!;
  assert.equal(down.flown, POSE.stretch);
  assert.equal(Math.max(down.noFeet, down.stretch), 0);
  // The same thumbs with a paddle in hand: no pose that needs both hands, seen or named.
  const armed = ride({ ...jump, handFull: true });
  assert.equal(Math.max(most(armed, 'noFeet'), most(armed, 'stretch'), most(armed, 'flown')), 0);
  assert.ok(armed.some((row) => row.oneFootAir), 'the paddle took the one foot too');
  const held: RideScript = { ...jump, hop: [[edge, edge + 0.05]] };
  assert.equal(most(ride(held), 'flown'), POSE.grab);
  const armedTuck = ride({ ...held, handFull: true });
  assert.deepEqual([most(armedTuck, 'grab'), most(armedTuck, 'flown')], [0, POSE.tuck]);
  const crash = ride({ ...jump, crashIn: 'stretch' });
  const at = crash.find((row) => row.crashed)!;
  const clear = crash.find((row) => row.t >= at.t && row.noFeet === 0 && row.stretch === 0)!;
  assert.ok(clear.t - at.t <= AIR_POSES.abortSeconds + NEAR, `${clear.t - at.t}`);
});
