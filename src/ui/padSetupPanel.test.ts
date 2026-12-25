/*! EUC Thrills — (c) 2026 VibezZzCoder — MIT — https://github.com/VibezZzCoder/EUC-thrills */
import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import type { SetupStep } from '../input/padSetup.ts';
import type { Control } from '../input/taughtPad.ts';
import { couchSeatLine, seatLineText, type CouchSeatView } from './menus.ts';
import { controlName, leanName, padHint, padQuestion, padSetupTemplate, type PadSetupView } from './padSetupPanel.ts';

/** The words. The page itself is `tests/controller-setup.spec.ts`. */

const view = (over: Partial<PadSetupView>): PadSetupView =>
  ({ step: 'hop', say: 'do-it', takenBy: null, anyPad: false, unsteady: false, ...over });

test('the large line is the question, but for letting go and for a controller that is gone', () => {
  assert.equal(padQuestion(view({})), 'Press or flip what you want for HOP');
  assert.equal(padQuestion(view({ say: 'now-let-go' })), 'Press or flip what you want for HOP');
  assert.equal(padQuestion(view({ say: 'let-go-of-all' })), 'Let go of everything');
  assert.equal(padQuestion(view({ say: 'unplugged' })), 'Controller unplugged');
  const steps: readonly SetupStep[] =
    ['find', 'forward', 'brake', 'right', 'left', 'hop', 'charge', 'reset', 'view', 'pause', 'swing', 'back', 'try'];
  assert.equal(new Set(steps.map((step) => padQuestion(view({ step })))).size, steps.length, 'no two ask the same');
});

test('the small line says what is going on', () => {
  assert.equal(padHint(view({ say: 'taken', takenBy: 'charge' })), 'That is CHARGE already');
  assert.equal(padHint(view({ say: 'taken', takenBy: 'steer' })), 'That is your steering already');
  assert.equal(padHint(view({ say: 'unsteady' })), 'This control does not hold still');
  assert.match(padHint(view({ unsteady: true })), /does not hold still/);
  assert.match(padHint(view({ say: 'two-at-once' }), 1), /only one/);
  assert.match(padHint(view({ say: 'two-at-once' }), 3), /does not mix its channels/);
  assert.match(padHint(view({}), 0, true), /^Without HOP/);
  assert.match(padHint(view({ step: 'find', say: 'find' })), /USB joystick/);
  assert.match(padHint(view({ step: 'find', say: 'find', anyPad: true })), /Every controller counts now/);
});

test('a control is named as a person counts', () => {
  const button = (index: number): Control => ({ kind: 'button', index, rest: 0, latches: false });
  const hat = (at: number): Control => ({ kind: 'hat', index: 9, at, latches: false });
  assert.equal(controlName(button(3)), 'Button 4');
  assert.equal(controlName({ kind: 'axis', index: 4, rest: -1, end: 1, latches: true }), 'Axis 5');
  assert.equal(leanName({ kind: 'axis', index: 1, sign: 1, lo: -1, mid: 0, hi: 1, stays: false }), 'Axis 2');
  assert.equal(leanName({ kind: 'pair', plus: hat(0), minus: hat(4) }), 'D-pad');
  assert.equal(leanName({ kind: 'pair', plus: button(1), minus: button(2) }), 'Button 2 + button 3');
  assert.equal(leanName({ kind: 'pair', plus: button(1), minus: null }), 'Button 2, one way');
});

test('the page has no style attribute, and Back is its last control', () => {
  const html = padSetupTemplate();
  assert.ok(!/\sstyle=/.test(html), 'the page\'s security policy refuses them');
  assert.ok(html.lastIndexOf('<button') < html.indexOf('data-menu="pad-back"'));
  assert.match(html, /id="euc-pad-heading"[^>]*tabindex="-1"/);
});

test('a seat names HOP beside A and Start only where a controller was taught', () => {
  const empty: CouchSeatView = { device: null, padNumber: null, awaiting: false, character: 'coolRider' as never, seated: true };
  const line = (seat: CouchSeatView, spare: 'both' | 'none', taught?: boolean): string => seatLineText(couchSeatLine(seat, spare, taught));
  assert.equal(line(empty, 'both'), 'Empty — press A or Start on a gamepad, or Enter on the keyboard.');
  assert.equal(line(empty, 'both', true), 'Empty — press A, Start or your HOP on a gamepad, or Enter on the keyboard.');
  assert.equal(line(empty, 'none', true), 'Empty — plug in a gamepad, then press A, Start or your HOP on it.');
  assert.equal(line({ ...empty, awaiting: true }, 'both'), 'Controller lost — press A on a pad, or Enter, to take this seat back.');
  assert.equal(line({ ...empty, awaiting: true }, 'both', true),
    'Controller lost — press A or your HOP on a pad, or Enter, to take this seat back.');
});
