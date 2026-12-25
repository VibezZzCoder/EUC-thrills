/*! EUC Thrills — (c) 2026 VibezZzCoder — MIT — https://github.com/VibezZzCoder/EUC-thrills */
import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { EUC, INPUT, SIMULATION } from '../data/tuning.ts';
import { NEUTRAL_ACTIONS, type ActionSnapshot } from '../input/actions.ts';
import { EucController, copyPose, createPose, lerpPose } from './EucController.ts';
import type { GroundSample, TerrainSampler } from './world.ts';

/**
 * The 360 and its calm heading (`docs/PLANS.md` §52, step 1). Presses are
 * delivered as `app/Game.ts` delivers them: one latch, held for the action
 * buffer, claimed on the first step the controller can use it.
 */

const STEP = 1 / SIMULATION.hz;
const TURN = 2 * Math.PI;
const BUFFER = Math.round(INPUT.actionBufferSeconds / STEP);

/** Level pavement at `floor`, with a level block `height` tall from `fromZ` to `toZ`. */
function ground(block?: { fromZ: number; toZ: number; height: number }, count?: { samples: number }, floor = 0): TerrainSampler {
  return {
    sampleGround(_x: number, z: number, out: GroundSample): GroundSample {
      if (count !== undefined) count.samples += 1;
      out.height = block !== undefined && z >= block.fromZ && z <= block.toZ ? block.height : floor;
      out.normal.x = 0; out.normal.y = 1; out.normal.z = 0;
      out.surface = 'pavement';
      out.offCourse = false;
      return out;
    },
    raycast: () => null,
  };
}

function act(partial: Partial<ActionSnapshot> = {}): ActionSnapshot {
  return { ...NEUTRAL_ACTIONS, ...partial };
}

function riding(speed: number, terrain = ground()): EucController {
  const euc = new EucController(terrain, { tuning: { cutoutEnabled: 0 } });
  euc.reset({ position: { x: 0, y: 0, z: 0 }, headingY: 0 }, Math.max(0, speed));
  for (let guard = 0; speed < 0 && euc.snapshot().speed > speed; guard += 1) {
    assert.ok(guard < 4000, 'never reached the reverse speed');
    euc.step(STEP, act({ throttle: -1 }));
  }
  return euc;
}

const calm = (euc: EucController): number => euc.snapshot().headingY - euc.spinCalmTurn;

interface Jump {
  readonly turn: number;
  readonly halves: 0 | 1 | 2;
  readonly spins: number;
  readonly quality: string;
  readonly speed: number;
  readonly reversing: boolean;
  /** The step the 360 was accepted on, or −1. */
  readonly acceptedAt: number;
  /** The turn the 180 had made by then, rad. */
  readonly made: number;
  /** Spread of the calm heading from that step to the ground, rad. */
  readonly calmSpread: number;
  /** The most the calm heading moved in one step, rad. */
  readonly calmStep: number;
  /** Calm heading after the landing less the one before the hop, rad. */
  readonly calmMoved: number;
  readonly path: readonly number[];
}

/** One jump: `taps` in seconds from the first HOP press. */
function jump(
  euc: EucController,
  taps: readonly number[],
  options: { charge?: boolean; steer?: number } = {},
): Jump {
  if (options.charge === true) for (let i = 0; i < 90; i += 1) euc.step(STEP, act({ crouch: true }));
  const heading = euc.snapshot().headingY;
  const calmBefore = calm(euc);
  let made = 0, calmStep = 0;
  const spins = euc.snapshot().spins;
  const presses = taps.map((seconds) => Math.round(seconds / STEP));
  const path: number[] = [];
  let pressed = -1, acceptedAt = -1, low = Infinity, high = -Infinity;
  for (let step = 0; step < 600; step += 1) {
    if (presses.includes(step)) pressed = step;
    const full = euc.canAcceptFullSpin;
    const hop = pressed >= 0 && step - pressed <= BUFFER && (euc.canAcceptHop || euc.canAcceptSpin || full);
    if (hop) {
      pressed = -1;
      if (full) {
        acceptedAt = step;
        made = Math.abs(euc.snapshot().headingY - heading);
      }
    }
    const calmWas = calm(euc);
    euc.step(STEP, act({ hop, crouch: options.charge === true && step === 0, steer: hop ? options.steer ?? 0 : 0 }));
    calmStep = Math.max(calmStep, Math.abs(calm(euc) - calmWas));
    const now = euc.snapshot();
    path.push(now.position.z, now.position.y, now.headingY, now.speed);
    if (acceptedAt >= 0) {
      low = Math.min(low, calm(euc));
      high = Math.max(high, calm(euc));
    }
    assert.equal(now.crashed, false, `crashed at step ${step}`);
    if (euc.touchedDown) {
      return {
        turn: now.headingY - heading, halves: euc.spinHalfTurns, spins: now.spins - spins,
        quality: now.landingQuality, speed: now.speed, reversing: now.reversing, acceptedAt,
        made, calmStep, calmSpread: acceptedAt < 0 ? 0 : high - low, calmMoved: calm(euc) - calmBefore, path,
      };
    }
  }
  throw new Error('never landed');
}

const near = (actual: number, expected: number, message: string, slack = 1e-6): void =>
  assert.ok(Math.abs(actual - expected) <= slack, `${message}: ${actual} against ${expected}`);

/** Full charge, then HOP at these times: the ordinary way to a 360 on the flat. */
const FULL = [0, 0.08, 0.2];

test('a hop, a 180, and a third press too late for a 360 are what they were', () => {
  const hop = jump(riding(8), [0]);
  assert.deepEqual([hop.turn, hop.halves, hop.spins, hop.quality], [0, 0, 0, 'clean']);
  assert.ok(hop.speed > 0);

  const half = jump(riding(8), [0, 0.1]);
  near(half.turn, Math.PI, 'the 180');
  assert.deepEqual([half.halves, half.spins, half.quality, half.reversing], [1, 1, 'clean', true]);
  assert.ok(half.speed < 0, 'a 180 rolls on backward');
  near(half.calmMoved, Math.PI, 'the camera still swings round with a 180');

  const third = jump(riding(8), [0, 0.1, 0.2]);
  assert.equal(third.acceptedAt, -1, 'an uncharged hop has no room left at 0.2 s');
  assert.deepEqual(third.path, half.path, 'a refused press moved the ride');
});

test('one more press on a charged hop is one clean 360, and further presses add nothing', () => {
  for (const [steer, sign] of [[0, 1], [-1, 1], [1, -1]] as const) {
    const full = jump(riding(8), FULL, { charge: true, steer });
    // The held stick also steers a hair on its two steps.
    near(full.turn, sign * TURN, `the 360 with the stick at ${steer}`, steer === 0 ? 1e-6 : 0.05);
    assert.deepEqual([full.halves, full.spins, full.quality, full.reversing], [2, 1, 'clean', false]);
    assert.ok(full.speed > 6, `a 360 keeps its speed, landed at ${full.speed}`);
  }
  const mashed = jump(riding(8), [0, 0.08, 0.16, 0.24, 0.32, 0.4], { charge: true });
  near(mashed.turn, TURN, 'six presses');
  assert.deepEqual([mashed.halves, mashed.spins], [2, 1]);
});

test('a 360 from fakie stays fakie, and one from a standstill works', () => {
  const fakie = jump(riding(-4), FULL, { charge: true });
  near(fakie.turn, TURN, 'fakie');
  assert.ok(fakie.speed < 0 && fakie.reversing && fakie.halves === 2);
  const standing = jump(riding(0), FULL, { charge: true });
  near(standing.turn, TURN, 'standing');
  assert.deepEqual([standing.halves, standing.quality], [2, 'clean']);
});

test('nothing of a 360 is left over: the next hop and 180 are ordinary', () => {
  const euc = riding(8);
  jump(euc, FULL, { charge: true });
  for (let i = 0; i < 60; i += 1) euc.step(STEP, act({ throttle: 1 }));
  const before = euc.snapshot().headingY;
  let hopped = false, fastest = 0;
  for (let i = 0; i < 200 && !(hopped && euc.touchedDown); i += 1) {
    const press: boolean = !hopped ? euc.canAcceptHop : euc.canAcceptSpin;
    hopped ||= press;
    const heading = euc.snapshot().headingY;
    euc.step(STEP, act({ hop: press }));
    fastest = Math.max(fastest, (euc.snapshot().headingY - heading) / STEP);
  }
  near(euc.snapshot().headingY - before, Math.PI, 'the 180 after a 360');
  near(fastest, EUC.spinYawRate, 'its rate', 1e-6);
  assert.equal(euc.spinHalfTurns, 1);
});

test('the calm heading comes gently back when a 180 becomes a 360, and carries nothing out of it', () => {
  for (const steer of [0, 1]) {
    const euc = riding(8);
    for (let lap = 1; lap <= 3; lap += 1) {
      const full = jump(euc, FULL, { charge: true, steer });
      // The stick that chose the side is still steering, and the camera follows that.
      const steered = steer === 0 ? 1e-9 : 0.05;
      assert.ok(full.calmSpread <= full.made + steered, `the calm heading moved ${full.calmSpread} rad`);
      // Never faster than under a 180: dropping the made turn at the press threw the Chase view sideways.
      assert.ok(full.calmStep <= EUC.spinYawRate * STEP + 0.01, `${full.calmStep} rad in one step`);
      near(full.calmMoved, 0, `after 360 number ${lap}`, steered);
      near(Math.abs(euc.spinCalmTurn), lap * TURN, 'whole turns', 1e-9);
      for (let i = 0; i < 40; i += 1) euc.step(STEP, act({ throttle: 1 }));
    }
  }
});

test('the pose carries the calm turn, through the copy and the blend', () => {
  const euc = riding(8);
  const from = createPose(), to = createPose(), out = createPose();
  assert.equal(from.calmTurn, 0);
  jump(euc, FULL, { charge: true });
  euc.writePose(to);
  assert.equal(to.calmTurn, euc.spinCalmTurn);
  copyPose(to, from);
  assert.equal(from.calmTurn, to.calmTurn, 'copyPose lists its fields by hand');
  from.calmTurn = 0;
  lerpPose(from, to, 0.5, out);
  near(out.calmTurn, to.calmTurn / 2, 'the blend');
});

test('a 360 is refused while falling, before a 180, on the ground, in a come-back air and in a crash', () => {
  const euc = riding(8);
  assert.equal(euc.canAcceptFullSpin, false, 'on the ground');
  for (let i = 0; i < 90; i += 1) euc.step(STEP, act({ crouch: true }));
  euc.step(STEP, act({ crouch: true, hop: true }));
  while (!euc.canAcceptSpin) {
    assert.equal(euc.canAcceptFullSpin, false);
    euc.step(STEP, act());
  }
  assert.equal(euc.canAcceptFullSpin, false, 'a 180 comes first');
  euc.step(STEP, act({ hop: true }));
  assert.equal(euc.canAcceptFullSpin, true);

  const facts = euc as unknown as { comeBackFlight: boolean };
  facts.comeBackFlight = true;
  assert.equal(euc.canAcceptFullSpin, false, 'a come-back air has its own turn');
  facts.comeBackFlight = false;

  while (euc.verticalRate > 0) euc.step(STEP, act());
  assert.equal(euc.canAcceptFullSpin, false, 'falling');
  euc.hardKnock(3, 0);
  assert.equal(euc.canAcceptFullSpin, false, 'crashed');
});

test('a block or a face in the flight refuses the 360, and the air over open ground does not', () => {
  // The same jump each time; only what lies ahead of the takeoff differs.
  const at = (block?: { fromZ: number; toZ: number; height: number }): Jump =>
    jump(riding(8, ground(block)), FULL, { charge: true });
  const open = at();
  assert.equal(open.halves, 2);
  const plain = jump(riding(8), FULL.slice(0, 2), { charge: true });
  const zs = open.path.filter((_, index) => index % 4 === 0);
  const down = zs[zs.length - 1];

  // A pad the wheel would come down on early: it must stay the 180. At every
  // height, what is accepted finishes.
  let refused = 0;
  for (let height = 0.05; height < 0.6; height += 0.05) {
    const pad = at({ fromZ: down - 2.4, toZ: down + 20, height });
    assert.equal(pad.halves, pad.acceptedAt < 0 ? 1 : 2, `an unfinished 360 onto a ${height.toFixed(2)} m pad`);
    if (pad.acceptedAt < 0) refused += 1;
  }
  assert.ok(refused > 0 && refused < 11, `${refused} of 11 pads refused the 360`);
  // A block it clears, and one beyond the landing, cost nothing.
  assert.equal(at({ fromZ: down - 3.4, toZ: down - 2.6, height: 0.3 }).halves, 2);
  assert.equal(at({ fromZ: down + 1, toZ: down + 20, height: 0.4 }).halves, 2);
  assert.ok(plain.halves === 1);

  // A wall the climb would meet.
  const euc = riding(8, ground({ fromZ: down - 3.5, toZ: down + 20, height: 6 }));
  for (let i = 0; i < 90; i += 1) euc.step(STEP, act({ crouch: true }));
  euc.step(STEP, act({ crouch: true, hop: true }));
  while (!euc.canAcceptSpin) euc.step(STEP, act());
  euc.step(STEP, act({ hop: true }));
  while (euc.verticalRate > 0) {
    assert.equal(euc.canAcceptFullSpin, false, 'a 360 was taken into a wall');
    euc.step(STEP, act());
  }
});

test('an uncharged hop off a drop has room for a 360, though the ground under the press is high', () => {
  for (const drop of [0.5, 1, 3]) for (const speed of [4, 8, 13]) {
    // Passed just before a hop on the flat would land, long after the third press.
    const lip = speed * 0.45;
    const off = jump(riding(speed, ground({ fromZ: -50, toZ: lip, height: 0 }, undefined, -drop)), [0, 0.1, 0.2]);
    assert.ok(off.acceptedAt >= 0, `refused off a ${drop} m drop at ${speed} m/s`);
    assert.equal(off.halves, 2, `unfinished off a ${drop} m drop at ${speed} m/s`);
  }
});

test('neither the near face nor the far edge of a block slips between two looks ahead', () => {
  // Slow, so the wheel falls a good way between two samples of the look-ahead.
  const flat = jump(riding(2.5), FULL, { charge: true });
  const down = flat.path[flat.path.length - 4];
  let taken = 0;
  for (const height of [0.3, 0.35, 0.4, 0.45, 0.5]) for (let edge = down - 1; edge < down; edge += 0.01) {
    const over = jump(riding(2.5, ground({ fromZ: down - 1.2, toZ: edge, height })), FULL, { charge: true });
    if (over.acceptedAt < 0) continue;
    taken += 1;
    assert.equal(over.halves, 2, `a 360 ran out of air on a ${height} m block ending at ${edge.toFixed(2)} m`);
  }
  assert.ok(taken > 50, `${taken} taken`);
});

test('the look along the flight costs one short sweep of ground samples, only when asked', () => {
  const count = { samples: 0 };
  const euc = riding(8, ground(undefined, count));
  euc.step(STEP, act({ hop: true }));
  while (!euc.canAcceptSpin) euc.step(STEP, act());
  euc.step(STEP, act({ hop: true }));
  count.samples = 0;
  assert.equal(euc.canAcceptSpin, false);
  assert.equal(count.samples, 0);
  assert.equal(euc.canAcceptFullSpin, true);
  assert.ok(count.samples > 0 && count.samples <= 20, `${count.samples} samples for one press`);
});

/** Ride into a 360 and stop `steps` steps after it was accepted. */
function insideFullSpin(steps: number, laps = 0): EucController {
  const euc = riding(8);
  // Long enough on clean ground for a safe point after the reset.
  for (let i = 0; i < 180; i += 1) euc.step(STEP, act({ throttle: 1 }));
  for (let lap = 0; lap < laps; lap += 1) {
    jump(euc, FULL, { charge: true });
    for (let i = 0; i < 180; i += 1) euc.step(STEP, act({ throttle: 1 }));
  }
  for (let i = 0; i < 90; i += 1) euc.step(STEP, act({ crouch: true }));
  euc.step(STEP, act({ crouch: true, hop: true }));
  while (!euc.canAcceptSpin) euc.step(STEP, act());
  euc.step(STEP, act({ hop: true }));
  for (let i = 0; i < 12; i += 1) euc.step(STEP, act());
  assert.equal(euc.canAcceptFullSpin, true);
  euc.step(STEP, act({ hop: true }));
  for (let i = 0; i < steps; i += 1) euc.step(STEP, act());
  return euc;
}

test('a crash inside a 360 stops it dead, and neither camera nor wheel whirls to the recovery', () => {
  for (const laps of [0, 2]) {
    for (let steps = 0; steps < 42; steps += 3) {
      const euc = insideFullSpin(steps, laps);
      const label = `${laps} laps, ${steps} steps in`;
      const heading = euc.snapshot().headingY, calmBefore = calm(euc);
      const course = euc.headingLessFullSpins;
      near(course, 0, `${label}: the way he was riding`, 1e-6);
      euc.hardKnock(3, 0);
      assert.equal(euc.snapshot().spinning, false, label);
      near(calm(euc), calmBefore, `${label}: the camera at the crash`, 1e-9);
      near(euc.snapshot().headingY, heading, `${label}: the wheel at the crash`, 1e-9);

      let down = euc.snapshot().headingY, guard = 0;
      while (euc.crashed) {
        down = euc.snapshot().headingY;
        const calmWas = calm(euc);
        euc.step(STEP, act());
        assert.ok(Math.abs(calm(euc) - calmWas) <= EUC.spinYawRate * STEP + 1e-6, `${label}: the camera jumped`);
        assert.ok((guard += 1) < 2000, 'never recovered');
      }
      const up = euc.snapshot();
      near(calm(euc), course, `${label}: the camera at the recovery`, 1e-6);
      near(up.safeHeading, course, `${label}: the safe heading`, 1e-6);
      assert.ok(Math.abs(up.headingY - down) <= Math.PI + 1e-6,
        `${label}: a ghost would turn ${up.headingY - down} rad at the recovery`);
      near(Math.cos(up.headingY - course), 1, `${label}: facing the way it was riding`, 1e-6);

      // And it rides on as ever.
      for (let i = 0; i < 30; i += 1) euc.step(STEP, act({ throttle: 1 }));
      const half = jump(euc, [0, 0.1]);
      near(half.turn, Math.PI, `${label}: the 180 after it`);
    }
  }
});

test('a crash after a landed 360 recovers without unwinding it', () => {
  const euc = riding(8);
  for (let i = 0; i < 180; i += 1) euc.step(STEP, act({ throttle: 1 }));
  jump(euc, FULL, { charge: true });
  const heading = euc.snapshot().headingY, calmBefore = calm(euc);
  // Before the first safe point after the 360, so the stored one is older.
  euc.hardKnock(3, 0);
  for (let i = 0; i < 2000 && euc.crashed; i += 1) euc.step(STEP, act());
  near(euc.snapshot().headingY, heading, 'the wheel');
  near(calm(euc), calmBefore, 'the camera');
});

test('a reset clears the calm turn, inside a 360 and after one', () => {
  for (const euc of [insideFullSpin(10), insideFullSpin(0, 1)]) {
    euc.reset({ position: { x: 5, y: 0, z: 5 }, headingY: 1 }, 8);
    assert.deepEqual([euc.spinCalmTurn, euc.spinHalfTurns, euc.snapshot().spinning, euc.snapshot().headingY], [0, 0, false, 1]);
    near(jump(euc, [0, 0.1]).turn, Math.PI, 'the 180 after a reset');
  }
});

test('a 360 cut short by the ground keeps no turn for the next flight', () => {
  const euc = insideFullSpin(6);
  // Gravity cannot be asked for less air here, so take the air away directly.
  (euc as unknown as { verticalVelocity: number }).verticalVelocity = -6;
  while (!euc.touchedDown) euc.step(STEP, act());
  assert.equal(euc.spinHalfTurns, 0, 'an unfinished turn is no trick');
  assert.equal(euc.snapshot().spinning, false);
  if (!euc.crashed) near(euc.spinCalmTurn % TURN, 0, 'whole turns on a landing');
});
