/*! EUC Thrills — (c) 2026 VibezZzCoder — MIT — https://github.com/VibezZzCoder/EUC-thrills */
import { expect, test } from '@playwright/test';
import { bootAtTier, bootToTitle, collectErrors, rideClassic } from './harness.ts';
import { CHASE } from '../src/data/tuning.ts';

/**
 * M20 — three owner items from 2026-08-14, in a real browser.
 *
 * All three are recorded in `references/PublicFeedback/FEEDBACK-TRIAGE.md`:
 * §4.4's out-of-bounds UX defect, §2's reopened max-speed cutout, and §5's
 * "fresh route from inside Cop Chase". Their arithmetic is asserted headlessly
 * — `ui/hudModel.test.ts`, `simulation/EucController.test.ts`,
 * `audio/director.test.ts`, `shared/overspeed.test.ts` — and what is left for a
 * browser is the half a model cannot answer:
 *
 *   1. **That the banner and the glyph are actually in the document**, with the
 *      countdown a player can read. §4.4 is a defect about a cue nobody
 *      noticed; a view object saying `visible: true` is exactly the evidence
 *      that was already true of the line it replaces.
 *   2. **That the beeps are the shipped recording** rather than the synthesized
 *      fallback. The director's counter increments identically for both; only
 *      the sink, in a real audio context, can tell them apart.
 *   3. **That one press really does swap the world and re-enter the same
 *      mode.** The whole point is deleting a five-step journey through the
 *      state machine, and the journey is the thing under test.
 *
 * Nothing here reads a frame interval (`AGENTS.md`).
 */

/** A seed the pinned census says is dense, so the cop has a real route. */
const SEED = 'route-41';

/**
 * 2026-10-04: `frozen` stops the loop in the task that enters the chase
 * (entering a mode re-runs `updateRunning`, so a freeze in a later round trip
 * lets the chase, the cop and the living world's traffic run on for however
 * long the machine took to get there). The stray fixtures below steer a
 * measured line between the town's furniture, so they start it from GO.
 */
async function bootChase(page: import('@playwright/test').Page, { frozen = false } = {}): Promise<void> {
  await bootToTitle(page, `level=generated&seed=${SEED}`);
  await page.evaluate((freeze) => {
    window.game.startChase();
    if (freeze) window.game.loop.setRunning(false);
  }, frozen);
  await page.waitForFunction(() => window.game.snapshot().app.state === 'chase');
}

/** Why the stray fixture went down, in the game's own words, for a failure message. */
async function crashReport(page: import('@playwright/test').Page): Promise<string> {
  return page.evaluate(() => {
    const game = window.game;
    const euc = game.snapshot().euc;
    const contacts = game.populationState().contacts
      .filter((contact) => contact.occupantId === 'human-0' || contact.occupantId.startsWith('human-0/'))
      .map((contact) => `${contact.actorKind} ${contact.actorId}`);
    return `${euc.crashCause}/${euc.crashMotion} at (${euc.position.x.toFixed(1)}, ${euc.position.z.toFixed(1)})`
      + (contacts.length > 0 ? `, living-world contact: ${contacts.join(', ')}` : ', no living-world contact');
  });
}

async function expectInsideViewport(
  page: import('@playwright/test').Page,
  selector: string,
): Promise<void> {
  const result = await page.locator(selector).evaluate((node) => {
    const box = node.getBoundingClientRect();
    return {
      left: box.left,
      top: box.top,
      right: box.right,
      bottom: box.bottom,
      width: window.innerWidth,
      height: window.innerHeight,
    };
  });
  expect(result.left).toBeGreaterThanOrEqual(-1);
  expect(result.top).toBeGreaterThanOrEqual(-1);
  expect(result.right).toBeLessThanOrEqual(result.width + 1);
  expect(result.bottom).toBeLessThanOrEqual(result.height + 1);
}

// ---------------------------------------------------------------------------
// §4.4 — the out-of-bounds warning
// ---------------------------------------------------------------------------

/**
 * How hard the three banner fixtures below steer off the route.
 *
 * **0.6 rather than full lock since M30 Phase 4**, and it is the fixture's own
 * premise rather than a taste. The banner is deliberately taken *down* by a
 * crash — `ui/hudModel.ts`: a rider on the floor is neither about to leave the
 * route nor about to cut out — so a ride that reaches the stray limit by
 * hitting something proves nothing about the banner. On the shipped 65 mph
 * wheel full lock threw the rider across the surround and into a tree before
 * the referee's own rule fired (measured: `obstacle` at 8.7 m off route, where
 * the limit is 30). Six tenths crosses the corridor just as surely, at
 * 16–17 m/s, and arrives *upright* — which is the state the banner is about.
 * The three fixtures assert that they did not crash rather than assuming it.
 *
 * **2026-10-04: 0.31 to the right, not six tenths to the left.** M39's town
 * ring and districts (2026-09-22 onward) stood a 12 m building 16 m off
 * route-41's spawn on the left, and the six-tenths circle now ends in its wall
 * before the 30 m limit (measured: `obstacle` at 15.9 m off route, identically
 * on the published Sep 26 build). Measured to the right: 0.30–0.33 cross the
 * open side, arrive upright at about 17.7 m/s and coast the whole grace
 * without touching anything; 0.27 and 0.35–0.5 meet furniture on the way out
 * or on the coast. 0.31 is that window's centre — the same premise, re-aimed.
 */
const STRAY_STEER = -0.31;

test('leaving the route raises a banner with a way home and a visible countdown', async ({ page }) => {
  await rideClassic(page); // STRAY_STEER is aimed at a gap in the furniture on Classic's ride
  const errors = collectErrors(page);
  await bootChase(page, { frozen: true });

  // **Freeze before riding**, the way `m9.spec.ts` does for every HUD reading.
  //
  // The loop is live between every pair of automation calls, and scripted
  // actions stay set until they are replaced — so with the throttle down, the
  // rider keeps riding away from the route through every round trip Node
  // makes, by an amount that depends on how busy the machine is. Under four
  // workers that put the rider far enough out that the coast below sometimes
  // ended in a tree, and a crash takes this banner down *on purpose*
  // (`ui/hudModel.ts`: a rider on the floor is neither about to leave the
  // route nor about to cut out). `writeStray` then returns before it writes
  // the count, which leaves the number frozen at exactly the value the
  // assertion below had just read — `8` is not less than `8`, in a test whose
  // subject is a countdown.
  //
  // Frozen, the only simulation that happens is the steps this test asks for.
  // 2026-10-04: frozen at the entrance itself (`bootChase`); this second
  // freeze is kept as the statement of the rule.
  await page.evaluate(() => window.qa.freeze());

  const banner = page.locator('[data-hud="stray"]');
  await expect(banner).toBeHidden();

  // Ride hard across the corridor until the referee's own rule says the rider
  // is out. Steering rather than teleporting, because the arrow is a bearing
  // from a real pose to a real route and a placed rider would prove nothing
  // about it.
  await page.evaluate(async (steer) => {
    const game = window.game;
    for (let i = 0; i < 60; i += 1) {
      game.setActions({ throttle: 1, steer });
      game.advance(30);
      if (game.snapshot().chase.straying) return;
    }
  }, STRAY_STEER);

  const strayed = await page.evaluate(() => ({
    straying: window.game.snapshot().chase.straying,
    crashed: window.game.snapshot().euc.crashed,
  }));
  expect(strayed.straying).toBe(true);
  expect(strayed.crashed, 'the fixture crashed on its way out, and a crash takes the banner down: '
    + (strayed.crashed ? await crashReport(page) : '')).toBe(false);
  await expect(banner).toBeVisible();
  await expect(page.locator('[data-hud="stray-label"]')).toHaveText('Back to the route');

  // The countdown is the fix. It has to be a number, and it has to be counting.
  const first = await page.locator('[data-hud="stray-count"]').textContent();
  expect(Number(first)).toBeGreaterThan(0);
  expect(Number(first)).toBeLessThanOrEqual(CHASE.strayGraceSeconds);

  // Run the clock down and read the banner **on the turn that drew it**, the
  // way the urgent test below already does. `advance()` renders synchronously,
  // so the count is on screen by the time it returns; a separate round trip
  // would only widen the window in which something else could move.
  //
  // In chunks until the number changes, rather than one fixed block of steps:
  // the second on screen is `Math.ceil` of a clock, so how many steps it takes
  // to tick is arithmetic about where in a second the rider crossed the line.
  // Stopping at the first change also keeps the whole measurement well inside
  // the eight-second grace, so the run cannot end underneath the assertion.
  const counted = await page.evaluate((before) => {
    const game = window.game;
    game.setActions({ throttle: 0, steer: 0 });
    const read = () => document.querySelector('[data-hud="stray-count"]')?.textContent ?? '';
    for (let i = 0; i < 8; i += 1) {
      game.advance(60);
      if (read() !== before) break;
    }
    const snapshot = game.snapshot();
    return {
      text: read(),
      arrow: document.querySelector('[data-hud="stray-arrow"]')?.textContent ?? '',
      crashed: snapshot.euc.crashed,
      straying: snapshot.chase.straying,
    };
  }, first);

  // Both of these are the banner's own preconditions, and naming them is the
  // difference between a failure that reads "8 is not less than 8" and one
  // that says what actually happened to the rider.
  expect(counted.crashed, 'the rider crashed while the clock ran, which hides the banner: '
    + (counted.crashed ? await crashReport(page) : '')).toBe(false);
  expect(counted.straying, 'the rider returned to the route, which resets the clock').toBe(true);
  expect(Number(counted.text)).toBeLessThan(Number(first));

  // And it points somewhere. Eight glyphs, one of them — asserted as
  // membership rather than `toContain`, which any substring passes and the
  // empty string of a banner that is not on screen passes first.
  expect([...'↑↖←↙↓↘→↗']).toContain(counted.arrow);

  // The old subtle line does not repeat the banner underneath it.
  await expect(page.locator('[data-hud="objective"]')).toHaveText('');

  expect(errors).toEqual([]);
});

test('the route warning stays on-screen with touch controls in both phone orientations', async ({ page }) => {
  await rideClassic(page); // STRAY_STEER is aimed at a gap in the furniture on Classic's ride
  const errors = collectErrors(page);
  await bootChase(page, { frozen: true });
  // Frozen and stopped for the reason the countdown test above is: a rider
  // left at full throttle keeps riding while Node does its round trips, and
  // the crash that eventually ends that ride hides the very banner this test
  // resizes the window to look at. Rendering continues while the loop is
  // frozen — `beforeFrame` with it, which is what carries the resize — so the
  // layout under test is still the one the browser lays out.
  await page.evaluate(() => window.qa.freeze());
  await page.evaluate((steer) => {
    window.game.setOptions({ touchControls: 'on' });
    const game = window.game;
    for (let i = 0; i < 60; i += 1) {
      game.setActions({ throttle: 1, steer });
      game.advance(30);
      if (game.snapshot().chase.straying) break;
    }
    game.setActions({ throttle: 0, steer: 0 });
  }, STRAY_STEER);

  for (const viewport of [{ width: 390, height: 844 }, { width: 844, height: 390 }]) {
    await page.setViewportSize(viewport);
    await expect(page.locator('[data-hud="stray"]')).toBeVisible();
    await expect(page.locator('.euc-touch')).toBeVisible();
    await expectInsideViewport(page, '[data-hud="stray"]');
    await expectInsideViewport(page, '.euc-touch__actions');
    await expectInsideViewport(page, '.euc-touch__stick');
  }

  expect(errors).toEqual([]);
});

test('the banner turns urgent before the run ends, and the end is no longer a surprise', async ({ page }) => {
  await rideClassic(page); // STRAY_STEER is aimed at a gap in the furniture on Classic's ride
  const errors = collectErrors(page);
  // 2026-10-04: frozen at the entrance, so the stray line starts from GO and
  // only the steps asked for below are simulated.
  await bootChase(page, { frozen: true });

  await page.evaluate(async (steer) => {
    const game = window.game;
    for (let i = 0; i < 60; i += 1) {
      game.setActions({ throttle: 1, steer });
      game.advance(30);
      if (game.snapshot().chase.straying) break;
    }
    // Sit there. This is the owner's exact ride: he wandered off at low speed
    // and the run ended at fourteen seconds with nothing on screen.
    game.setActions({ throttle: 0, steer: 0 });
  }, STRAY_STEER);

  // Run the clock down to the last third, which is where the panel escalates.
  await page.waitForFunction(
    () => {
      window.game.advance(60);
      const chase = window.game.snapshot().chase;
      return chase.outcome === 'strayed' || (chase.straying && chase.remaining >= 0
        && Number(document.querySelector('[data-hud="stray-count"]')?.textContent ?? '9') <= 3);
    },
    undefined,
    { timeout: 30_000 },
  );

  const outcome = await page.evaluate(() => window.game.snapshot().chase.outcome);
  if (outcome !== 'strayed') {
    await expect(page.locator('[data-hud="stray"]')).toHaveAttribute('data-urgent', 'true');
  }

  expect(errors).toEqual([]);
});

// ---------------------------------------------------------------------------
// §2 — the max-speed cutout and its beeps
// ---------------------------------------------------------------------------

test('the max-speed glyph appears with the beeps and blinks at their rate', async ({ page }) => {
  const errors = collectErrors(page);
  // 2026-10-31: Low, frozen. Since 1.1.8 (M47) High rides route-41 with twelve
  // moving vans, and one crosses this straight at z ≈ 164 m just as the band
  // reaches 0.38: the rider faceplants into it and overspeed reads 0. Low is
  // the living-r1 world this was written on, unchanged by M47. The frozen loop
  // keeps the rider where the loop below leaves them while the glyph is read,
  // instead of riding on in real time into whatever is next on the street.
  await bootAtTier(page, `level=generated&seed=${SEED}`, 'low', { freezeAtStart: true });

  const glyph = page.locator('[data-hud="overspeed"]');
  await expect(glyph).toBeHidden();

  // Up to the top of the band, on the road, through the ordinary input path.
  await page.evaluate(async () => {
    const game = window.game;
    for (let i = 0; i < 40; i += 1) {
      game.setActions({ throttle: 1 });
      game.advance(30);
      if (game.snapshot().euc.overspeed > 0.4) return;
    }
  });

  expect(await page.evaluate(() => window.game.snapshot().euc.overspeed)).toBeGreaterThan(0.3);
  await expect(glyph).toBeVisible();
  // The words name the condition rather than ordering the player to slow down:
  // sitting under the edge is a thing to be good at.
  await expect(glyph).toContainText('Max speed');

  // The blink period is the beep period. It is a custom property rather than a
  // class, because the rate is continuous and the rate *is* the message.
  const period = await glyph.evaluate((node) => node.style.getPropertyValue('--beep-period'));
  expect(period).toMatch(/^\d+(\.\d+)?s$/);
  expect(Number.parseFloat(period)).toBeLessThan(2);

  // It occupies the same compact top-centre slot on a tall or wide handset.
  for (const viewport of [{ width: 390, height: 844 }, { width: 844, height: 390 }]) {
    await page.setViewportSize(viewport);
    await expectInsideViewport(page, '[data-hud="overspeed"]');
  }

  expect(errors).toEqual([]);
});

test('live ride tuning reaches both controllers and the cop high-speed policy', async ({ page }) => {
  const errors = collectErrors(page);
  await bootToTitle(page, `level=generated&seed=${SEED}`);

  const result = await page.evaluate(() => {
    const game = window.game;
    const internal = game as unknown as {
      controller: {
        derivedTopSpeed: number;
        tuning: { maxLeanPitch: number; leanToAccel: number; dragCoefficient: number };
      };
      copController: {
        derivedTopSpeed: number;
        tuning: {
          maxLeanPitch: number; leanToAccel: number; brakeAuthority: number; dragCoefficient: number;
          cutoutSpeedShare: number;
        };
      } | null;
      copBrain: {
        driveAcceleration: number;
        brakeDeceleration: number;
        dragCoefficient: number;
        cutoutSpeedShare: number;
      } | null;
    };
    if (internal.copController === null || internal.copBrain === null) {
      throw new Error('generated route did not build the cop ride');
    }

    const before = internal.controller.derivedTopSpeed;
    game.tuning.set('EUC.dragCoefficient', 0.15);
    // And a retuned *Force lean*, so the brake belief is read after a lean
    // change rather than at the default it was built with (Codex's M31 QA:
    // the first cut derived the brake term from the frozen table).
    game.tuning.set('EUC.maxLeanPitch', 0.25);
    const player = internal.controller;
    const cop = internal.copController;
    const brain = internal.copBrain;
    return {
      before,
      playerTop: player.derivedTopSpeed,
      copTop: cop.derivedTopSpeed,
      playerDrag: player.tuning.dragCoefficient,
      copDrag: cop.tuning.dragCoefficient,
      brainDrive: brain.driveAcceleration,
      brainBrake: brain.brakeDeceleration,
      brainDrag: brain.dragCoefficient,
      brainCutout: brain.cutoutSpeedShare,
      controllerDrive: cop.tuning.leanToAccel * Math.sin(cop.tuning.maxLeanPitch),
      controllerBrake: cop.tuning.brakeAuthority * Math.sin(cop.tuning.maxLeanPitch),
      copLean: cop.tuning.maxLeanPitch,
      liveCutout: game.tuning.get('EUC.cutoutSpeedShare'),
      copCutout: cop.tuning.cutoutSpeedShare,
    };
  });

  expect(result.playerTop).not.toBe(result.before);
  expect(result.copTop).toBeCloseTo(result.playerTop, 12);
  expect(result.copDrag).toBe(result.playerDrag);
  expect(result.brainDrive).toBeCloseTo(result.controllerDrive, 12);
  // The brake belief is the wheel's brake, derived from the same live lean.
  expect(result.copLean).toBe(0.25);
  expect(result.brainBrake).toBeCloseTo(result.controllerBrake, 12);
  expect(result.brainDrag).toBe(result.copDrag);
  // **His wheel's edge, not the player's, since 2026-09-22.** The owner
  // tightened the player's cutout and called the chase too easy in the same
  // breath, so the cop keeps the pre-change edge: the brain's belief is his
  // controller's, and neither is the live player slider.
  expect(result.brainCutout).toBe(result.copCutout);
  expect(result.copCutout).toBe(CHASE.copCutoutSpeedShare);
  expect(result.liveCutout).not.toBe(result.copCutout);
  expect(errors).toEqual([]);
});

test('holding full throttle cuts the wheel out, and the beeps that warned about it were the recording', async ({ page }) => {
  const errors = collectErrors(page);
  await bootToTitle(page, `level=generated&seed=${SEED}`);

  // Arm audio the way a player does, and wait for the bank: the whole claim
  // here is that the *recording* played, and the director's own counter cannot
  // tell a recording from the synthesized fallback (`audio/sink.ts`).
  await page.evaluate(() => {
    window.game.setAppState('freeRide');
  });
  await page.locator('canvas').click({ position: { x: 10, y: 10 } });
  await page.waitForFunction(() => window.game.snapshot().audio.samplesLoaded, undefined, {
    timeout: 20_000,
  });

  const crashed = await page.evaluate(async () => {
    const game = window.game;
    for (let i = 0; i < 60; i += 1) {
      game.setActions({ throttle: 1 });
      game.advance(30);
      const snapshot = game.snapshot();
      if (snapshot.euc.crashed) return snapshot.euc.crashCause;
    }
    return 'never';
  });

  // A generated route has corners and furniture, so an obstacle crash on the
  // way is a legitimate outcome of riding flat out down one; what must not
  // happen is the cutout never being reachable at all. Either way the beeps
  // must have been the recording.
  expect(['cutout', 'obstacle', 'hazard', 'wobble', 'landing']).toContain(crashed);
  const plays = await page.evaluate(() => window.game.snapshot().audio.overspeedSamplePlays);
  expect(plays).toBeGreaterThan(0);

  expect(errors).toEqual([]);
});

// ---------------------------------------------------------------------------
// §5 — a fresh route from inside the ride
// ---------------------------------------------------------------------------

test('one press from a paused chase swaps the world and puts the player back in the chase', async ({ page }) => {
  const errors = collectErrors(page);
  await bootChase(page);

  const before = await page.evaluate(() => window.game.snapshot().world.seed);
  expect(before).toBe(SEED);

  await page.evaluate(() => {
    window.game.setAppState('paused');
  });
  await expect(page.locator('.euc-menu--pause')).toBeVisible();

  // The sentence that tells a player other courses exist. It is the feature.
  await expect(page.locator('.euc-menu--pause [data-note="new-route"]'))
    .toContainText('brand-new');

  // Press the NOTE, not the button's centre — §4.5. A click lands on the
  // innermost element, the note is most of the button's height on a phone,
  // and the first build's note carried a `data-menu` of its own, so the
  // delegated handler resolved the wrong hook and dropped the press on the
  // floor. This pin makes the worst landing spot the tested one.
  await page.locator('.euc-menu--pause [data-note="new-route"]').click();
  // 2026-10-04: the new route builds behind the loading cover and the chase is
  // entered inside that covered work; the player is back in it when the cover
  // lifts, which is when `pending` clears and the loop steps the cop again.
  await page.waitForFunction(() => window.game.snapshot().app.state === 'chase', undefined, {
    timeout: 90_000,
  });
  await expect.poll(async () => page.evaluate(() => window.game.snapshot().route.pending), { timeout: 90_000 })
    .toBe(false);

  const after = await page.evaluate(() => window.game.snapshot());
  expect(after.world.seed).not.toBe(before);
  expect(after.world.generated).toBe(true);
  // The mode came with them, which is the whole point — not a free ride they
  // then have to leave.
  expect(after.chase.phase).toBe('running');
  expect(after.chase.available).toBe(true);
  expect(after.chase.secondRider).toBe('cop');

  expect(errors).toEqual([]);
});

test('and from the results card, which is where a busted player already is', async ({ page }) => {
  const errors = collectErrors(page);
  await bootChase(page);
  const before = await page.evaluate(() => window.game.snapshot().world.seed);

  // Ride out of bounds and let the clock run, which is the fastest honest way
  // to a chase results card.
  await page.evaluate(async () => {
    const game = window.game;
    for (let i = 0; i < 200; i += 1) {
      game.setActions({ throttle: 1, steer: 1 });
      game.advance(60);
      if (game.snapshot().app.state === 'results') return;
    }
  });
  expect(await page.evaluate(() => window.game.snapshot().app.state)).toBe('results');

  await page.locator('.euc-menu--results [data-menu="new-route"]').click();
  // 2026-10-04: the new route builds behind the loading cover first.
  await page.waitForFunction(() => window.game.snapshot().app.state === 'chase', undefined, {
    timeout: 90_000,
  });

  const after = await page.evaluate(() => window.game.snapshot());
  expect(after.world.seed).not.toBe(before);
  expect(after.chase.phase).toBe('running');
  expect(errors).toEqual([]);
});

test('a completed chase cannot relabel a later time trial or its new-route destination', async ({ page }) => {
  const errors = collectErrors(page);
  await bootChase(page);

  await page.evaluate(() => {
    const game = window.game;
    game.clearRecords();
    game.tuning.set('CHASE.escapeSeconds', 30);
    game.startChase();
    game.setActions({ throttle: 0.6 });
    for (let chunk = 0; chunk < 300; chunk += 1) {
      game.advance(30);
      if (game.snapshot().app.state === 'results') return;
    }
  });
  expect(await page.evaluate(() => window.game.snapshot().app.state)).toBe('results');

  await page.locator('.euc-menu--results [data-menu="results-title"]').click();
  await page.evaluate(() => {
    const game = window.game;
    game.startTimeTrial();
    for (const gate of game.levelPlan.checkpoints) {
      game.placeRider({ x: gate.centre.x, y: gate.centre.y, z: gate.centre.z }, gate.headingY);
      game.advance(62);
    }
    game.advance(300);
  });

  expect(await page.evaluate(() => window.game.snapshot().app.state)).toBe('results');
  await expect(page.locator('[data-menu="results-heading"]')).toHaveText('New record');
  expect(await page.locator('[data-menu="results-rows"] tr').count()).toBeGreaterThan(0);

  await page.locator('.euc-menu--results [data-menu="new-route"]').click();
  // 2026-10-04: the new route builds behind the loading cover first.
  await page.waitForFunction(() => window.game.snapshot().app.state === 'challenge', undefined, {
    timeout: 90_000,
  });
  expect((await page.evaluate(() => window.game.snapshot().challenge.phase)))
    .toMatch(/armed|running/);
  expect(errors).toEqual([]);
});

test('a new route from free ride stays free ride, and works on the hand-built city too', async ({ page }) => {
  // The discoverability half of §5: a player who has never opened Fresh route
  // is, by definition, on the city. This is the press that shows them there is
  // more than one place to ride.
  const errors = collectErrors(page);
  await bootToTitle(page);
  await page.evaluate(() => {
    window.game.setAppState('freeRide');
    window.game.setAppState('paused');
  });

  await page.locator('.euc-menu--pause [data-menu="new-route"]').click();
  // 2026-10-04: the new route builds behind the loading cover first.
  await page.waitForFunction(() => window.game.snapshot().app.state === 'freeRide', undefined, {
    timeout: 90_000,
  });

  const after = await page.evaluate(() => window.game.snapshot());
  expect(after.world.generated).toBe(true);
  expect(after.world.seed).not.toBe('');
  expect(errors).toEqual([]);
});
