/*! EUC Thrills — (c) 2026 VibezZzCoder — MIT — https://github.com/VibezZzCoder/EUC-thrills */
import { expect, test, type Page } from '@playwright/test';
import { bootToTitle, collectErrors, stubWebGpu } from './harness.ts';
import { PROVENANCE } from '../src/data/provenance.ts';

/**
 * The title's four groups (`DESIGN.md` §9u, §9v; four since 2.0.0): "Ride
 * solo", "Ride online", "More ways to ride" and "Other cities, solo".
 *
 * Row 1 is the town, Wheelhouse Wharf and Foundry Yard, each in its own colour
 * and none badged "New". Start ride (`data-menu="start"`) still rides whatever
 * is loaded — except while the Wharf or the yard is loaded, when it offers the
 * town (both stages have cards of their own). The stage cards
 * (`data-menu="start-place"`, `TITLE_STAGES` in `app/venues.ts`) ride their
 * stage in one press. Under them, the one wide banner that leaves for EUC
 * Thrills Online, then the modes, then the cities: EUC NYC, EUC SF and (1.5.0)
 * EUC San Juan, same-tab links to the spin-offs, three across like the
 * places, read from `PROVENANCE.spinOffs`. The fit of every
 * tier is held by the sweep at the end of this file and by the existing sweeps
 * (`tests/m22.spec.ts`, `tests/m25.spec.ts`, `tests/touch.spec.ts`), the pad
 * walk by `tests/m9.spec.ts` and the NYC card's journey by `tests/m40.spec.ts`.
 */

const TITLE = '.euc-menu--title';
const start = (page: Page) => page.locator(`${TITLE} [data-menu="start"]`);
const menuMode = (page: Page, menu: string) => page.locator(`${TITLE} .euc-mode[data-menu="${menu}"]`);
const stage = (page: Page, place: 'euclaude' | 'skatepark') => page.locator(`${TITLE} [data-menu="start-place"][data-place="${place}"]`);
const world = (page: Page) => page.evaluate(() => window.game.snapshot().world);
const state = (page: Page) => page.evaluate(() => window.game.snapshot().app.state);
const plan = (page: Page) => page.evaluate(() => window.game.levelPlan.recordWorldId ?? '');
const YARD_PLAN = /^foundry-yard-r\d+(~living-r1)?$/;
const WHARF_PLAN = /^euclaude-r\d+(~living-r1)?$/;
const toFreeRide = (page: Page) => page.waitForFunction(() => window.game.snapshot().app.state === 'freeRide', undefined, { timeout: 90_000 });

test('four groups in order: "Ride solo", the online banner, "More ways to ride" with an accent per mode, "Other cities, solo"', async ({ page }) => {
  const errors = collectErrors(page);
  await stubWebGpu(page, true);
  await bootToTitle(page, '');

  expect(await world(page)).toMatchObject({ levelId: 'generated', seed: 'euc' });
  await expect(start(page)).toBeFocused();
  const places = page.locator(`${TITLE} .euc-title__starts > .euc-start`);
  await expect(places).toHaveCount(3);
  expect(await places.locator('.euc-start__place').allTextContents())
    .toEqual(['The town', 'Wheelhouse Wharf', 'Foundry Yard']);
  expect(await places.locator('.euc-start__kicker').allTextContents())
    .toEqual(['Start ride', 'Jump island', 'Skate park']);
  // No "New" badge any more: the colours tell the cards apart.
  await expect(page.locator(`${TITLE} .euc-start__new, ${TITLE} [data-note="start-new"]`)).toHaveCount(0);
  // Names are words; pictures are decoration.
  await expect(stage(page, 'skatepark')).toHaveAccessibleName(/Foundry Yard/);

  const group = page.locator(`${TITLE} .euc-title__cities`);
  await expect(group).toHaveAttribute('role', 'group');
  await expect(group).toHaveAccessibleName('Other cities, solo');
  await expect(group.locator('.euc-title__cities-head')).toHaveText('Other cities, solo');
  const cities = group.locator('a.euc-start--out');
  await expect(cities).toHaveCount(3);
  expect(await cities.locator('.euc-start__place').allTextContents()).toEqual(['EUC NYC', 'EUC SF', 'EUC San Juan']);
  // Each leaves in this tab, to its github.io address only (§46), as a pad stop.
  const expected = [
    ['nyc', 'https://vibezzzcoder.github.io/euc-nyc/'],
    ['sf', 'https://vibezzzcoder.github.io/euc-sanfrancisco/'],
    ['sj', 'https://vibezzzcoder.github.io/euc-sanjuan/'],
  ];
  expect(PROVENANCE.spinOffs.map((spinOff) => [spinOff.id, spinOff.url])).toEqual(expected);
  for (const [index, [id, url]] of expected.entries()) {
    const card = cities.nth(index);
    await expect(card).toHaveClass(new RegExp(`euc-start--${id}`));
    expect(await card.getAttribute('href')).toBe(url);
    expect(await card.getAttribute('target')).toBeNull();
    expect(await card.getAttribute('rel')).toBe('noopener');
    for (const hook of ['data-menu', 'data-outbound', 'tabindex']) expect(await card.getAttribute(hook)).toBeNull();
  }

  // The banner: one plain same-tab link to the exact address, its own thing.
  const banner = page.locator(`${TITLE} a[href*="spawn.co"]`);
  await expect(banner).toHaveCount(1);
  expect(await banner.getAttribute('href')).toBe('https://www.spawn.co/@erodmen/euc-thrills-online');
  await expect(banner).toHaveAttribute('data-start-out', 'online');
  await expect(banner).toHaveAttribute('rel', 'noopener');
  for (const hook of ['target', 'data-menu', 'data-outbound', 'tabindex']) expect(await banner.getAttribute(hook)).toBeNull();
  await expect(banner).toHaveClass('euc-online');
  await expect(banner).toHaveAccessibleName('EUC Thrills Online With friends, as your own rider and wheel opens the online game');
  await expect(page.locator(`${TITLE} .euc-title__online`)).toHaveAccessibleName('Ride online');
  await expect(page.locator(`${TITLE} .euc-title__starts`)).toHaveAccessibleName('Ride solo');
  await expect(menuMode(page, 'couch')).toContainText('same screen');

  const cards = page.locator(`${TITLE} .euc-start`);
  for (const svg of await cards.locator('svg').all()) expect(await svg.getAttribute('aria-hidden')).toBe('true');
  const fills = await cards.evaluateAll((nodes) => nodes.map((node) => getComputedStyle(node).backgroundImage));
  expect(new Set(fills).size, `six different colours: ${fills.join(' | ')}`).toBe(6);
  // Top to bottom, on a window with room for full city cards: places, banner,
  // modes, cities; and each city under a place (the same three columns).
  await page.setViewportSize({ width: 1440, height: 900 });
  const tops = async (locator: typeof cards) => locator.evaluateAll((nodes) => nodes.map((node) => Math.round(node.getBoundingClientRect().top)));
  const placeTops = await tops(places);
  const cityTops = await tops(cities);
  expect(new Set(placeTops).size).toBe(1);
  expect(new Set(cityTops).size).toBe(1);
  const top = (selector: string) => page.locator(`${TITLE} ${selector}`).first().evaluate((node) => node.getBoundingClientRect().top);
  const down = [placeTops[0], await top('.euc-online'), await top('.euc-mode:not([hidden])'), await top('[data-menu="settings"]'), cityTops[0], await top('.euc-rider-chip')];
  expect(down, 'the groups are out of order').toEqual([...down].sort((a, b) => a - b));
  const lefts = async (locator: typeof cards) => locator.evaluateAll((nodes) => nodes.map((node) => Math.round(node.getBoundingClientRect().left)));
  expect(await lefts(cities)).toEqual(await lefts(places));
  // "More ways to ride": a heading names the modes' group, and each mode has its own
  // accent — an aria-hidden icon before its name and an edge in the same colour.
  const ways = page.locator(`${TITLE} .euc-title__modes`);
  await expect(page.locator(`${TITLE} .euc-title__ways-head`)).toHaveText('More ways to ride');
  await expect(page.locator(`${TITLE} .euc-title__ways-head`)).toBeVisible();
  await expect(ways).toHaveAccessibleName('More ways to ride');
  const modes = ways.locator('.euc-mode:not([hidden])');
  const accents = await modes.evaluateAll((nodes) => nodes.map((node) => {
    const icon = node.querySelector('.euc-mode__icon');
    return {
      menu: (node as HTMLElement).dataset.menu,
      icon: icon !== null && icon.getAttribute('aria-hidden') === 'true',
      stroke: icon === null ? '' : getComputedStyle(icon).stroke,
      edge: getComputedStyle(node).boxShadow,
    };
  }));
  expect(accents.length).toBeGreaterThanOrEqual(6);
  for (const accent of accents) {
    expect(accent.icon, `${accent.menu} has no hidden icon`).toBe(true);
    expect(accent.edge, `${accent.menu} has no accent edge`).toContain(accent.stroke);
  }
  expect(new Set(accents.map((accent) => accent.stroke)).size, 'every mode its own colour').toBe(accents.length);
  await expect(menuMode(page, 'chase')).toHaveAccessibleName(/^Police chase/);
  // Settings and Ultra stay plain: utilities, not ways to play.
  await expect(page.locator(`${TITLE} [data-menu="settings"] .euc-mode__icon`)).toHaveCount(0);

  // Keyboard order is the visual order.
  const order = await page.evaluate(() => [...document.querySelectorAll<HTMLElement>('.euc-menu--title :is(.euc-start, .euc-online, .euc-mode, [data-menu="settings"], [data-menu="ultra"], .euc-rider-chip)')]
    .map((node) => node.querySelector('.euc-start__place, .euc-online__name')?.textContent ?? node.dataset.menu));
  expect(order).toEqual(['The town', 'Wheelhouse Wharf', 'Foundry Yard', 'EUC Thrills Online',
    'couch', 'challenge', 'track-day', 'trick-run', 'knockabout', 'chase', 'routes', 'settings', 'ultra',
    'EUC NYC', 'EUC SF', 'EUC San Juan', 'riders']);
  expect(errors).toEqual([]);
});

test('each stage card rides its stage, and from a stage the first card offers the town', async ({ page }) => {
  test.setTimeout(240_000);
  const errors = collectErrors(page);
  await bootToTitle(page, '');

  await stage(page, 'skatepark').click();
  await toFreeRide(page);
  expect((await world(page)).levelId).toBe('skatepark');
  expect(await plan(page)).toMatch(YARD_PLAN);
  expect(new URL(page.url()).searchParams.get('level')).toBe('skatepark');

  await page.evaluate(() => window.game.setAppState('title'));
  await expect(start(page).locator('[data-note="start-place"]')).toHaveText('The town');
  await expect(start(page)).toHaveAttribute('data-place', 'town');
  // The loaded stage's own card rides it with no world swap.
  await stage(page, 'skatepark').click();
  expect(await state(page)).toBe('freeRide');
  expect((await world(page)).levelId).toBe('skatepark');

  await page.evaluate(() => window.game.setAppState('title'));
  await stage(page, 'euclaude').click();
  await toFreeRide(page);
  expect((await world(page)).levelId).toBe('euclaude');
  expect(await plan(page)).toMatch(WHARF_PLAN);

  await page.evaluate(() => window.game.setAppState('title'));
  await expect(start(page).locator('[data-note="start-place"]')).toHaveText('The town');
  await start(page).click();
  await toFreeRide(page);
  expect(await world(page)).toMatchObject({ levelId: 'generated', seed: 'euc' });

  // Back on the town, Start ride rides what is loaded, with no world swap.
  await page.evaluate(() => window.game.setAppState('title'));
  await expect(start(page)).not.toHaveAttribute('data-place', /.*/);
  await start(page).click();
  expect(await state(page)).toBe('freeRide');
  expect(await world(page)).toMatchObject({ levelId: 'generated', seed: 'euc' });
  expect(errors).toEqual([]);
});

test('a fresh route is named by its seed on Start ride, and a forged card is refused', async ({ page }) => {
  const errors = collectErrors(page);
  await bootToTitle(page, 'level=generated&seed=RIVER-42');
  await expect(start(page).locator('[data-note="start-place"]')).toHaveText('Fresh route · river-42');
  await expect(stage(page, 'euclaude').locator('[data-note="start-place"]')).toHaveText('Wheelhouse Wharf');
  await expect(stage(page, 'skatepark').locator('[data-note="start-place"]')).toHaveText('Foundry Yard');

  // A card naming a place the title does not offer does nothing.
  await stage(page, 'skatepark').evaluate((node) => { (node as HTMLElement).dataset.place = 'switchback'; });
  await page.locator(`${TITLE} [data-place="switchback"]`).click();
  expect(await state(page)).toBe('title');
  expect((await world(page)).levelId).toBe('generated');
  expect(errors).toEqual([]);
});

/**
 * **The fit, measured at 2.0.0** (`DESIGN.md` §9u addendum). At every sweep
 * size: nothing to scroll either way, every card inside the viewport, every
 * card's words inside its own box, and the layout the measured breakpoints
 * promise: three places across from 437 px wide (two and the yard under them
 * below), three cities in one row everywhere, as one-line chips where the
 * window is short, and the group headings only where they fit.
 * Run on a fine pointer here and on a coarse one below (44 px floors).
 */
const FIT_SIZES: readonly { width: number; height: number }[] = ([
  [360, 800], [375, 667], [390, 844], [412, 915], [320, 568], [430, 932],
  [667, 375], [844, 390], [740, 360], [740, 481], [1280, 485], [1000, 700], [1000, 560],
  [768, 1024], [1024, 768], [1280, 720], [1440, 900], [1600, 500], [1920, 1080], [2560, 1440],
  // Both sides of every 2.0.0 boundary: compact, headings, mode notes, chips, card notes.
  [1000, 576], [1000, 577], [1000, 624], [1000, 625], [1000, 696], [1000, 697], [1000, 760], [1000, 761], [1000, 880], [1000, 881],
  [360, 744], [360, 745], [360, 856], [360, 857], [360, 912], [360, 913], [600, 856], [600, 857], [600, 912], [600, 913],
  [594, 368], [382, 580], [382, 657],
] as [number, number][]).map(([width, height]) => ({ width, height }));

async function sweepTitleFit(page: Page, coarse: boolean): Promise<void> {
  for (const size of FIT_SIZES) {
    await page.setViewportSize(size);
    await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => done(null)))));
    const where = `${size.width}x${size.height}${coarse ? ' (coarse)' : ''}`;
    const facts = await page.evaluate(() => {
      const root = document.querySelector<HTMLElement>('.euc-menu--title')!;
      const cards = [...root.querySelectorAll<HTMLElement>('.euc-start, .euc-online')];
      const outside: string[] = [];
      const spills: string[] = [];
      for (const card of cards) {
        const box = card.getBoundingClientRect();
        const name = card.querySelector('.euc-start__place, .euc-online__name')?.textContent ?? '?';
        if (box.top < -0.5 || box.bottom > innerHeight + 0.5) outside.push(name);
        const style = getComputedStyle(card);
        const left = box.left + parseFloat(style.borderLeftWidth) + parseFloat(style.paddingLeft);
        const right = box.right - parseFloat(style.borderRightWidth) - parseFloat(style.paddingRight);
        for (const piece of card.querySelectorAll('.euc-start__kicker, .euc-start__place, .euc-start__note, .euc-online__name, .euc-online__line, .euc-online__note')) {
          if (getComputedStyle(piece).display === 'none') continue;
          const range = document.createRange();
          range.selectNodeContents(piece);
          for (const rect of range.getClientRects()) {
            const past = Math.max(left - rect.left, rect.right - right);
            if (rect.width > 0 && past > 0.5) spills.push(`"${piece.textContent?.trim()}" by ${past.toFixed(1)}px`);
          }
        }
      }
      const rowsOf = (selector: string) => new Set([...root.querySelectorAll<HTMLElement>(selector)]
        .map((node) => Math.round(node.getBoundingClientRect().top))).size;
      const sf = root.querySelector<HTMLElement>('.euc-start--sf')!;
      return {
        overflow: root.scrollHeight - root.clientHeight,
        sideways: root.scrollWidth - root.clientWidth,
        outside,
        spills,
        placeRows: rowsOf('.euc-title__starts > .euc-start'),
        cityRows: rowsOf('.euc-start--out'),
        chip: getComputedStyle(sf.querySelector('.euc-start__art')!).display === 'none',
        citiesHead: getComputedStyle(root.querySelector('.euc-title__cities-head')!).display !== 'none',
        heads: ['solo', 'online', 'ways'].map((group) => getComputedStyle(root.querySelector(`.euc-title__${group}-head`)!).display !== 'none'),
        leaves: getComputedStyle(root.querySelector('.euc-online__note')!).display !== 'none',
        minHeight: Math.min(...cards.map((card) => card.getBoundingClientRect().height)),
      };
    });
    expect(facts.overflow, `the title has ${facts.overflow}px to scroll at ${where}`).toBeLessThanOrEqual(1);
    expect(facts.sideways, `the title scrolls sideways at ${where}`).toBe(0);
    expect(facts.outside, `cards outside the viewport at ${where}`).toEqual([]);
    expect(facts.spills, `words outside their card at ${where}`).toEqual([]);
    expect(facts.placeRows, `place rows at ${where}`).toBe(size.width >= 437 ? 1 : 2);
    expect(facts.cityRows, `the cities left one row at ${where}`).toBe(1);
    const phone = size.width <= 544;
    const narrow = size.width <= 766;
    expect(facts.chip, `city chips at ${where}`).toBe(size.height <= (narrow ? 912 : 760));
    // The headings are the last thing to go; the cities' own stays beside its
    // chips except on a phone upright.
    const headless = size.height <= (phone ? 744 : 624);
    expect(facts.heads, `the group headings at ${where}`).toEqual([!headless, !headless, !headless]);
    expect(facts.citiesHead, `the "Other cities, solo" heading at ${where}`).toBe(!(phone && headless));
    expect(facts.leaves, `the banner does not say it leaves at ${where}`).toBe(true);
    if (coarse) expect(facts.minHeight, `a card under 44 px at ${where}`).toBeGreaterThanOrEqual(43.5);
  }
}

test('the four groups fit every sweep size with nothing to scroll, and the cities become chips when short (1.4.1; three cities 1.5.0)', async ({ page }) => {
  const errors = collectErrors(page);
  await bootToTitle(page, '');
  await sweepTitleFit(page, false);
  // The compact tier is one line per city: its name beside the "Other cities, solo"
  // heading, no kicker (1.5.0), no picture, no note.
  await page.setViewportSize({ width: 844, height: 390 });
  await expect(page.locator(`${TITLE} .euc-title__cities-head`)).toBeVisible();
  for (const id of ['nyc', 'sf', 'sj']) {
    const chip = page.locator(`${TITLE} .euc-start--${id}`);
    await expect(chip.locator('.euc-start__place')).toBeVisible();
    await expect(chip.locator('.euc-start__kicker')).toBeHidden();
    await expect(chip.locator('.euc-start__art')).toBeHidden();
    await expect(chip.locator('.euc-start__note')).toBeHidden();
    const height = await chip.evaluate((node) => node.getBoundingClientRect().height);
    expect(height, `${id} chip is not one line`).toBeLessThan(40);
  }
  expect(errors).toEqual([]);
});

test.describe('the title fit on a coarse pointer', () => {
  test.use({ hasTouch: true });
  test('every sweep size, with the 44 px floor on every card (1.4.1)', async ({ page }) => {
    const errors = collectErrors(page);
    await bootToTitle(page, '');
    expect(await page.evaluate(() => matchMedia('(pointer: coarse)').matches), 'not a coarse pointer').toBe(true);
    await sweepTitleFit(page, true);
    expect(errors).toEqual([]);
  });
});

/**
 * Track Day's two tracks are place cards too (1.4.1): BelVar Circuit in Track
 * Day's green with the chequered flag, Switchback Park in hillside ochre with
 * its pines, every word shown (the title's height tiers do not reach this
 * panel), stacked one per row at 434 px and narrower and side by side from
 * 435 (measured). A pad walks them: Right crosses, Down reaches Back.
 */
test('Track Day offers its two tracks as coloured place cards, and a pad walks them (1.4.1)', async ({ page }) => {
  const errors = collectErrors(page);
  await page.addInitScript(() => {
    const pad = {
      index: 0, id: 'fake standard pad', connected: true, mapping: 'standard', axes: [0, 0, 0, 0],
      buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0, touched: false })),
    };
    (window as unknown as { fakePad: typeof pad }).fakePad = pad;
    navigator.getGamepads = () => [pad, null, null, null] as never;
  });
  await bootToTitle(page, '');
  await page.waitForFunction(() => window.game.snapshot().gamepadConnected);
  await page.locator(`${TITLE} [data-menu="track-day"]`).click();
  const panel = page.locator('.euc-menu--tracks');
  const cards = panel.locator('[data-menu="lap-venue"]');
  await expect(cards).toHaveCount(2);
  await expect(cards.first()).toHaveClass(/euc-start/);
  expect(await cards.locator('.euc-start__place').allTextContents()).toEqual(['BelVar Circuit', 'Switchback Park']);
  expect(await cards.locator('.euc-start__kicker').allTextContents()).toEqual(['Paved circuit', 'Hillside jump park']);
  expect(await cards.locator('.euc-start__note').allTextContents())
    .toEqual(['Flowing corners and fast laps', 'Drops, jumps and tight turns']);
  for (const svg of await cards.locator('svg').all()) expect(await svg.getAttribute('aria-hidden')).toBe('true');
  const fills = await cards.evaluateAll((nodes) => nodes.map((node) => getComputedStyle(node).backgroundImage));
  expect(new Set(fills).size, `two colours: ${fills.join(' | ')}`).toBe(2);
  expect(fills.some((fill) => fill.includes('59, 139, 255')), 'a track card kept the town blue').toBe(false);

  for (const size of [
    { width: 320, height: 568, across: 1 }, { width: 390, height: 844, across: 1 }, { width: 434, height: 800, across: 1 },
    { width: 435, height: 800, across: 2 }, { width: 844, height: 390, across: 2 }, { width: 1000, height: 520, across: 2 },
    { width: 1440, height: 900, across: 2 },
  ]) {
    await page.setViewportSize(size);
    await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => done(null)))));
    const where = `${size.width}x${size.height}`;
    const facts = await panel.evaluate((root) => {
      const nodes = [...root.querySelectorAll<HTMLElement>('[data-menu="lap-venue"]')];
      return {
        scroll: root.scrollHeight - root.clientHeight,
        rows: new Set(nodes.map((node) => Math.round(node.getBoundingClientRect().top))).size,
        heights: nodes.map((node) => node.getBoundingClientRect().height),
        notes: nodes.every((node) => getComputedStyle(node.querySelector('.euc-start__note')!).display !== 'none'),
        onScreen: [...root.querySelectorAll('button')].every((node) => {
          const box = node.getBoundingClientRect();
          return box.left >= 0 && box.right <= innerWidth && box.top >= 0 && box.bottom <= innerHeight && box.height >= 44;
        }),
      };
    });
    expect(facts.scroll, `the panel scrolls at ${where}`).toBeLessThanOrEqual(1);
    expect(facts.rows, `track rows at ${where}`).toBe(size.across === 2 ? 1 : 2);
    expect(facts.notes, `a note is hidden at ${where}`).toBe(true);
    expect(facts.onScreen, `a control is off screen or under 44 px at ${where}`).toBe(true);
    // One line of kicker beside the picture: no card grows past its roomy height.
    for (const height of facts.heights) expect(height, `a card grew at ${where}`).toBeLessThan(112);
  }

  await page.setViewportSize({ width: 1000, height: 700 });
  const pulse = async (button: number): Promise<void> => page.evaluate(async (index) => {
    const pad = (window as unknown as { fakePad: { buttons: { pressed: boolean; value: number }[] } }).fakePad;
    const frame = () => new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
    pad.buttons[index].pressed = true;
    pad.buttons[index].value = 1;
    await frame();
    pad.buttons[index].pressed = false;
    pad.buttons[index].value = 0;
    await frame();
  }, button);
  const venue = (id: string) => panel.locator(`[data-venue="${id}"]`);
  await venue('track').focus();
  await pulse(15);
  await expect(venue('switchback')).toBeFocused();
  await pulse(14);
  await expect(venue('track')).toBeFocused();
  await pulse(13);
  await expect(panel.locator('[data-menu="tracks-back"]')).toBeFocused();
  await pulse(12);
  await expect(venue('track')).toBeFocused();
  // B leaves without loading a world.
  await pulse(1);
  await expect(page.locator(`${TITLE} [data-menu="track-day"]`)).toBeFocused();
  expect((await world(page)).levelId).toBe('generated');
  expect(errors).toEqual([]);
});

test('without WebGPU the online banner opens a notice, by mouse, key and pad, and "Try anyway" still leaves (2.0.1)', async ({ page }) => {
  const errors = collectErrors(page);
  await stubWebGpu(page, false);
  await page.addInitScript(() => {
    const pad = {
      index: 0, id: 'fake standard pad', connected: true, mapping: 'standard', axes: [0, 0, 0, 0],
      buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0, touched: false })),
    };
    (window as unknown as { fakePad: typeof pad }).fakePad = pad;
    navigator.getGamepads = () => [pad, null, null, null] as never;
  });
  await page.route(/^https:\/\/www\.spawn\.co\//, (route) => route.fulfill({ contentType: 'text/html', body: '<!doctype html><p>stub</p>' }));
  await bootToTitle(page);
  await page.waitForFunction(() => window.game.snapshot().gamepadConnected);
  const pulse = async (index: number) => page.evaluate(async (button) => {
    const pad = (window as unknown as { fakePad: { buttons: { pressed: boolean; value: number }[] } }).fakePad.buttons[button];
    const frame = () => new Promise<void>((done) => { requestAnimationFrame(() => requestAnimationFrame(() => done())); });
    Object.assign(pad, { pressed: true, value: 1 });
    await frame();
    Object.assign(pad, { pressed: false, value: 0 });
    await frame();
  }, index);
  const menu = () => page.evaluate(() => window.game.snapshot().app.menu);
  const banner = page.locator(`${TITLE} .euc-online`);
  const notice = page.locator('.euc-menu--online');
  const back = notice.locator('[data-menu="online-back"]');
  const anyway = notice.locator('a');

  // The banner says so, and is otherwise the same link.
  await expect(banner.locator('.euc-online__note')).toHaveText('Needs a newer browser');
  expect(await banner.getAttribute('href')).toBe(PROVENANCE.online.url);

  // Mouse in, each of the three ways back, focus on the banner each time.
  await banner.click();
  await expect(notice).toBeVisible();
  await expect(back).toBeFocused();
  await expect(notice).toContainText('Update your browser or use the Spawn app.');
  await back.click();
  await expect(banner).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(notice).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(banner).toBeFocused();
  await pulse(0);
  await expect(back).toBeFocused();
  await pulse(1);
  await expect(banner).toBeFocused();
  expect(await menu()).toBe('title');

  // Nothing scrolls or spills, on the title with the longer note or in the notice.
  for (const [width, height] of [[320, 568], [390, 844], [844, 390], [667, 360], [1000, 697], [1440, 900]]) {
    await page.setViewportSize({ width, height });
    for (const root of [TITLE, '.euc-menu--online']) {
      if (root !== TITLE) await banner.click();
      const fit = await page.locator(root).evaluate((node) => ({
        down: node.scrollHeight - node.clientHeight, across: node.scrollWidth - node.clientWidth,
        spills: [...node.querySelectorAll<HTMLElement>('.euc-online__note, .euc-online__name, .euc-menu__title, .euc-online-notice p, .euc-menu__actions > *')]
          .filter((part) => part.offsetParent !== null && part.scrollWidth > part.clientWidth + 1 && getComputedStyle(part).display !== 'inline')
          .map((part) => part.className || part.textContent),
        low: node.matches('.euc-menu--online') ? Math.min(...[...node.querySelectorAll<HTMLElement>('.euc-button')].map((part) => part.offsetHeight)) : 44,
      }));
      expect(fit, `${root} at ${width}x${height}`).toEqual({ down: 0, across: 0, spills: [], low: expect.any(Number) });
      expect(fit.low).toBeGreaterThanOrEqual(44);
      if (root !== TITLE) await page.keyboard.press('Escape');
    }
  }

  // "Try anyway", with the pad: the same address, the same tab.
  expect(await anyway.getAttribute('href')).toBe(PROVENANCE.online.url);
  for (const hook of ['target', 'data-outbound']) expect(await anyway.getAttribute(hook)).toBeNull();
  expect(errors).toEqual([]);
  await banner.focus();
  await pulse(0);
  await pulse(13);
  await expect(anyway).toBeFocused();
  await pulse(0).catch(() => undefined);
  await page.waitForURL(PROVENANCE.online.url);
  expect(page.context().pages()).toHaveLength(1);
});
