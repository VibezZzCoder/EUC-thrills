/*! EUC Thrills — (c) 2026 VibezZzCoder — MIT — https://github.com/VibezZzCoder/EUC-thrills */
import { lacksWebGpu } from './onlineSupport.ts';
import { CAMERA_VIEW_CYCLE, CAMERA_VIEW_LABELS, CAMERA_VIEW_SHORT_LABELS } from '../render/cameraPresets.ts';
import { GNARWHEEL_LOGO_PNG_BASE64, GNARWHEEL_LOGO_ASPECT } from '../data/gnarwheelLogoAsset.ts';
import {
  CHARACTERS,
  COP_CHARACTER,
  characterSpec,
  isPlayableCharacter,
  type CharacterId,
  type PlayableCharacterId,
} from '../data/riders.ts';
import {
  BINDINGS,
  CLAIM_CODES,
  RESERVED_CODES,
  boundCodes,
  keyLabel,
  type BindableAction,
} from '../input/bindings.ts';
import {
  MV_LOGO_HEIGHT,
  MV_LOGO_PNG_BASE64,
  MV_LOGO_WIDTH,
} from '../data/mvLogoAsset.ts';
import {
  WIM_LOGO_HEIGHT,
  WIM_LOGO_PNG_BASE64,
  WIM_LOGO_WIDTH,
} from '../data/wimLogoAsset.ts';
import {
  FOV_TRIM_MAX,
  FOV_TRIM_MIN,
  FRAME_RATE_LIMITS,
  QUALITY_LEVELS,
  SPEED_UNITS,
  STEERINGS,
  TOUCH_CONTROL_MODES,
  TOUCH_SCALE_MAX,
  TOUCH_SCALE_MIN,
  type FrameRateLimit,
  type GameOptions,
  type QualityLevel,
  type TouchControlsMode,
} from '../app/options.ts';
import {
  COUCH_RIDES,
  COUCH_RIDE_LABELS,
  COUCH_SEATS,
  type CouchRide,
} from '../app/couch.ts';
import type { QualitySwitch, QualityStateView } from '../app/renderTier.ts';
import {
  TITLE_STAGES,
  TRACK_VENUE_IDS,
  TRICK_RUN_DESTINATION,
  VENUE_IDS,
  isVenueId,
  offersTrickRun,
  type VenueId,
} from '../app/venues.ts';
import { rowNeighbour, rowStep, type ControlRect } from './menuRows.ts';
import { PadSetupPanel, padSetupTemplate } from './padSetupPanel.ts';
import type { PadSetup } from '../input/padSetup.ts';
import type { PadLesson } from '../input/taughtPad.ts';
import { watchSideRail } from './sideRail.ts';
import { PROVENANCE, devlogHandle, versionStamp, type SpinOff } from '../data/provenance.ts';

/**
 * Title, pause, and settings — the menu surfaces M9 owes, and the file that
 * replaces `ui/notice.ts`'s placeholder pause card. M10 adds a fourth, the
 * results screen, and M12 Phase 4 a fifth, the fresh-route panel; both are
 * built to exactly the same rules rather than as special cases, and the
 * paragraphs below apply to them unchanged.
 *
 * **The fifth one brought the first text input this game has ever had**, which
 * is worth flagging to anyone adding another. Three of the rules below were
 * written when every control was a button, a slider, a checkbox or a select,
 * and a field tests all three: the capture-phase keydown handler has to let a
 * typed character through (it does — it returns on anything that is not Tab or
 * Escape, and the rebinding branch only arms on the settings screen), the
 * gamepad's confirm has to mean something on a control a pad cannot operate
 * (see `confirm()`), and the coarse-pointer target floor has to cover it
 * (`DESIGN.md` §9c).
 *
 * **Accessibility here is structural, not a pass at the end** (`docs/PLANS.md`
 * §8.2, master §14.1). The rule that shaped every decision below is that an
 * ARIA role is a *description* of behaviour that already exists, never a
 * substitute for it. So:
 *
 *   - Every control is the native element for the job — `<button>` and
 *     `<input type="range">`. Each arrives with keyboard behaviour and an
 *     accessible name, and a slider its value announcement, that no amount of
 *     `role="slider"` on a `<div>` would have reproduced correctly. **Since
 *     1.2.0 a setting with a fixed set of values is a row of `aria-pressed`
 *     buttons** (`choiceTemplate`), never a `<select>` or a checkbox: every
 *     value is on screen, and a mouse, a finger, Tab and Enter, and a pad's
 *     d-pad and A all choose one the same way.
 *   - The panel is a real modal dialog: `role="dialog"`, `aria-modal`, a
 *     label, a focus trap on Tab, Escape to leave, and focus **restored** to
 *     whatever had it before the menu opened. A trap without a restore is how
 *     a keyboard user ends up back at the top of the document every time they
 *     close a menu.
 *   - Groups are `<fieldset>`/`<legend>`, so a screen reader announces which
 *     section a control is in rather than reading nine sliders in a row.
 *
 * **The rebinding capture is the one place a raw key event is read outside
 * `input/`,** and it is deliberate: while a row is listening, the key the
 * player presses is not an action, it is a *name*. That is why the game's own
 * keyboard layer ignores it — `input/keyboard.ts` already declines any event
 * aimed at a focused control — and why this handler runs in the capture phase
 * and stops the event dead.
 *
 * Nothing here touches the simulation, and nothing here is imported by it.
 * The panel reads a `GameOptions` and reports edits back through one callback;
 * `app/Game.ts` is what turns those into behaviour (the options firewall,
 * invariant 5).
 */

export type MenuScreen =
  | 'none' | 'title' | 'tracks' | 'online' | 'pause' | 'settings' | 'about' | 'padSetup' | 'results' | 'routes' | 'riders' | 'couch';

/**
 * The touch-mode row's words.
 *
 * "Automatic" says nothing on its own, so each option says what it *does* —
 * a player deciding whether to force the controls on needs to know that the
 * default already handles the ordinary case.
 */
const TOUCH_MODE_LABELS: Readonly<Record<TouchControlsMode, string>> = Object.freeze({
  auto: 'Automatic',
  on: 'Always show',
  off: 'Never show',
});

/** Which touch state the controls section is describing. */
export type TouchStatus = 'shown' | 'waiting' | 'forced' | 'disabled';

export interface MenuCallbacks {
  onStartRide(): void;
  /**
   * A title place card (2026-10-22; four cards since the owner's 1.4.0 ride):
   * ride a place now — one of `TITLE_STAGES` (Wheelhouse Wharf, Foundry Yard)
   * or `'town'` (the `euc` town the game opens on). The caller installs it if
   * it is not loaded and refuses anything else.
   */
  onStartPlace(place: string): void;
  onResume(): void;
  onOpenSettings(): void;
  onCloseSettings(): void;
  onQuitToTitle(): void;
  onChange(patch: Partial<GameOptions>): void;
  onResetOptions(): void;
  /** The player chose the time trial from the title screen. */
  onStartChallenge(): void;
  /**
   * The player chose Knockabout from the title screen — M14.
   *
   * The button is always there (§13 q13), so this may well be reached on a
   * world with nothing to hit; deciding what that means is the caller's, not
   * this screen's.
   */
  onStartKnockabout(): void;
  /**
   * Start a police chase from the title — M18.
   *
   * `onStartKnockabout`'s twin, and always offered for the same reason: a
   * button that appears and disappears is a mode nobody learns exists. On a
   * world that cannot host a chase this opens the fresh-route panel and says
   * so, which is the caller's decision rather than this screen's.
   */
  onStartChase(): void;
  /**
   * The player chose Track Day — M23.
   *
   * Unlike `onStartChallenge`, this one is never refused for want of a world:
   * the mode brings its own circuit, so the button is always live and pressing
   * it is also how a player reaches BelVar at all.
   */
  onStartTrackDay(venue: string): void;
  /**
   * The player pitted, from the pause card — M23.
   *
   * **The only control in the game that ends a ride from a menu.** Every other
   * mode ends by crossing something or by running a clock out; a track day ends
   * when the rider decides they are done, and there is nowhere else for that
   * decision to live.
   */
  onEndSession(): void;
  /**
   * The player chose Trick Run — M38 §38.6.
   *
   * **One callback for two controls**, because both mean the same thing: the
   * title's entry keeps a loaded park that hosts a run and otherwise brings
   * the first one (`TRICK_RUN_DESTINATION`), and the routes panel's
   * contextual action is offered only once such a park is already loaded. Which
   * of those is possible from where the player is standing is the caller's
   * decision (`Game.enterTrickRun`), exactly as `onStartTrackDay`'s is.
   */
  onStartTrickRun(): void;
  /**
   * Start the attempt again from the pause card — M38 §38.3's Retry.
   *
   * A fresh clock, every seat's points and observer reset, and the start laid
   * out again. Drawn only inside a run, because "again" means nothing on a
   * pause taken in a mode with no clock.
   */
  onRetryRun(): void;
  /** Ride the same route again, from the results screen. */
  onRetryChallenge(): void;
  /** Leave the results screen for the title. */
  onResultsToTitle(): void;

  // -- M12 Phase 4 ------------------------------------------------------------
  /** Open the fresh-route panel from the title. */
  onOpenRoutes(): void;
  /** Leave the fresh-route panel for the title. */
  onCloseRoutes(): void;
  /** Build this seed's route and ride it, untimed. */
  onRideRoute(seed: string): void;
  /** Build this seed's route and start a timed run on it. */
  onTimeTrialRoute(seed: string): void;
  /** Put a seed that is known to build into the field. */
  onSurpriseSeed(): void;
  /**
   * Ride at this hand-built place — M36 Phase 5, and `onRideTheCity`'s
   * replacement.
   *
   * **One control for three places, where there was one control for one.** The
   * old button said "go back to the hand-built city" and was the only venue
   * control the game had; a second circuit made that a list with one entry
   * missing, and a third would have made it two. The chooser names every place
   * and lights the one that is loaded, so "which of these am I on" and "take me
   * to that one" are the same control rather than two.
   *
   * **A plain string, validated downstream** — `onSetCouchRide`'s contract
   * exactly, and for its reason: a stale `data-venue` left in markup must be
   * refused by the door (`app/venues.ts`'s `isVenueId`) rather than reaching
   * `createLevel` as a builder nobody wrote.
   *
   * **It does not navigate.** The world swaps behind the open panel, which is
   * what the rider chooser has always done with characters and is the same
   * statement about identity: a player choosing a place should see the place.
   */
  onPickVenue(venue: string): void;
  /** Copy a link to the loaded world. */
  onCopyLink(): void;

  // -- M20 --------------------------------------------------------------------
  /**
   * Generate a brand-new route and ride it in the mode already being played.
   *
   * Reachable from the pause menu and from the results card. **Which mode is
   * the caller's to decide**, exactly as `onStartChase` is: this screen knows a
   * player pressed a button, and `app/Game.ts` knows whether they were being
   * chased.
   */
  onNewRoute(): void;

  // -- M14.5 ------------------------------------------------------------------
  /** Open the rider chooser from the title. */
  onOpenRiders(): void;
  /** Leave the rider chooser for the title. */
  onCloseRiders(): void;
  /** Ride as this one from now on. Applies immediately; the panel stays open. */
  onPickRider(id: PlayableCharacterId): void;

  // -- M25 Phase 5 ------------------------------------------------------------
  /** Open the couch join panel from the title — two, three or four chairs. */
  onOpenCouch(): void;
  /** Leave the join panel for the title. The guest seats go with it. */
  onCloseCouch(): void;
  /** Both seats are held; ride. */
  onStartCouch(): void;
  /**
   * Step one seat's rider card along the roster.
   *
   * The seat is a number rather than "player" or "guest" because this screen
   * has no opinion about which card is the machine's owner — and because what
   * the cards *do* differs (seat 0's choice is saved, the guests' are not) in
   * `app/Game.ts`, which is where the options firewall lives.
   */
  onCycleCouchRider(seat: number, delta: 1 | -1): void;

  // -- M26 Phase 5 ------------------------------------------------------------
  /**
   * Choose what this couch session is for — q78.
   *
   * **Deliberately not `onChange`**, which is the door to `GameOptions`. A
   * separate callback for a different kind of state is the options firewall
   * drawn in the callback list: what a session is for is not a saved
   * preference, and a control routed through the options path would be saved,
   * would reach `simulation/` through the store, and would be a physical
   * quantity in the player's record — all three of which invariant 5 refuses.
   *
   * The ride crosses as a plain string and `Game` refuses one it does not offer
   * (`app/couch.ts`'s `isCouchRide`), because a stale value left in the markup
   * would otherwise reach the state machine as a mode nobody built.
   *
   * `onSetCouchContact` used to sit beside this one. It is gone with its
   * control — the owner's 2026-08-27 ride: *"i think now that the toggle for
   * the bump is completely unnecessary. remove it and keep it always on"*
   * (§26.3, q81 amended).
   */
  onSetCouchRide(ride: string): void;

  // -- M26 Phase 5's ride repairs (2026-08-27) --------------------------------
  /**
   * Change what a *running* couch session is for, from the pause menu.
   *
   * **A different callback from `onSetCouchRide`, because it is a different
   * verb.** That one writes a choice a panel will act on when Start is
   * pressed; this one is the press — two people mid-session decide they would
   * rather fight, and the alternative today is quitting to the title and
   * seating both devices again. The owner asked for exactly that: *"2P pause
   * menu should allow 2P mode to change to another 2p mode without having to
   * quit to main menu."*
   */
  onSwitchCouchRide(ride: string): void;

  // -- M39 (PLANS §39.6, q201) ------------------------------------------------
  /**
   * The title's **Ultra Graphics** shortcut was pressed.
   *
   * **A door, not a value.** The toggle is a shortcut to the one quality
   * preference, so this callback carries nothing: what "on" and "off" mean —
   * remember the ordinary tier for the session, restore it or High, refuse in
   * multiplayer — is `app/Game.ts`'s, because the session facts live there.
   *
   * **And the button never writes its own state.** A press reaches here and
   * nowhere else; the pressed look and the On/Off words arrive afterwards,
   * through `Menus.sync`, from whatever the composition root actually did.
   * A toggle that lit itself optimistically would be a second opinion about
   * the preference, and the one place it would be wrong is exactly the place
   * that matters — a press Game refused.
   */
  onToggleUltra(): void;

  // -- PLANS §52: any controller ----------------------------------------------
  /** Open the controller set-up. `kind`: the lesson behind "Set up again". */
  onOpenPadSetup(kind: string | null): void;
  /** The set-up is off the screen, whichever way it went. */
  onClosePadSetup(): void;
  onKeepPad(): void;
  onForgetPad(kind: string): void;
}

/**
 * Which world is loaded, as facts rather than as a sentence.
 *
 * The words are this file's — `app/Game.ts` knows whether a route is generated
 * and what its seed is, and knowing how to say that in English is not its job.
 * It is the same split the results screen uses in the other direction: numbers
 * are formatted upstream because two places must not disagree about what
 * 92.005 seconds looks like, and prose is written here because there is only
 * one place it appears.
 */
/**
 * What each hand-built world is called, in the title's own voice.
 *
 * The generated case is not here because it is not a name — it is a seed, and
 * `setWorld` composes it. The proving ground is a diagnostic nobody reaches
 * from a menu and gets a line anyway, because "reachable only by typing a URL"
 * is not the same as "may show the wrong world's description".
 */
const WORLD_LINES: Readonly<Record<WorldView['world'], string>> = Object.freeze({
  slice: 'The hand-built city — the route everything else is measured against.',
  track: 'BelVar Circuit — a kart-scale technical lap, built to be raced.',
  proving: 'The proving ground — a flat instrument, not a place.',
  switchback: 'Switchback Park — a forested hillside jump lap.',
  euclaude: 'Wheelhouse Wharf — a harbour island built to jump: pads, rooftops, gaps.',
  skatepark: 'Foundry Yard — a concrete skate park: bowl, ramps, tricks, no racing.',
  generated: '',
});

export interface WorldView {
  /**
   * Which world is loaded, as `level/levels.ts` names it.
   *
   * **A name rather than the `generated` boolean it replaced** — M23. That flag
   * asked one question ("is this a seeded route") and three controls read it as
   * if it answered another ("is this not the city"), which was the same
   * statement while the game had exactly two hand-built worlds and stopped
   * being one the day BelVar arrived: the circuit wore the city's own sentence
   * on the title, the pause card and the route panel, and the panel's way back
   * to the city was hidden on the one world where it was the thing a player
   * most needed.
   */
  readonly world: 'slice' | 'proving' | 'generated' | 'track' | 'switchback' | 'euclaude' | 'skatepark';
  /** The loaded route's seed. Empty on every world but a generated one. */
  readonly seed: string;
  /**
   * Is this the world the game opens on — the default generated town? The
   * title calls it "The town" rather than by its seed (2026-10-22). Optional,
   * so a view that does not say is simply not home.
   */
  readonly home?: boolean;
  /**
   * Does the loaded plan close a ring? — M36 Phase 5.
   *
   * **The plan's own fact, carried rather than inferred.** Two sentences on
   * this screen name a venue — the Track Day button's note and the couch
   * chooser's race clause — and both are naming *where that button would take
   * you*, which is "the loaded world if it laps, BelVar otherwise". That is
   * precisely what `enterTrackDay` decides from `LevelPlan.lap`, so the screen
   * asks the same field rather than keeping a list of which venues lap: a list
   * is a branch on venue identity (invariant 2) and would be a second thing to
   * edit the day a sixth producer emits a lap.
   */
  readonly lap: boolean;
}

/**
 * What each place is called, on a control rather than in a sentence.
 *
 * **Its own map rather than a slice of `WORLD_LINES`**, on `ui/idlePane.ts`'s
 * stated rule: "the first clause of that sentence" is a rule that breaks the
 * day somebody rewrites the sentence. The lines describe a world to somebody
 * deciding; these are the words on the button and in the two notes that name a
 * venue, and they have to be short enough to sit in a segmented row.
 *
 * Only the venues are here. A generated route has a seed rather than a name
 * and the proving ground is an instrument — neither is on the chooser, and
 * `app/venues.ts` says why.
 */
const VENUE_LABELS: Readonly<Record<VenueId, string>> = Object.freeze({
  slice: 'Original city',
  track: 'BelVar Circuit',
  switchback: 'Switchback Park',
  euclaude: 'Wheelhouse Wharf',
  skatepark: 'Foundry Yard',
});

/**
 * The venue a lap ride would be ridden at, from what is loaded.
 *
 * `enterTrackDay`'s rule said in words: a world that closes a ring is kept,
 * and a world that does not brings BelVar with it. The couch chooser's race
 * clause follows that entrance rule; the solo title now offers tracks directly.
 */
function lapVenueName(view: WorldView): string {
  if (!view.lap) return VENUE_LABELS.track;
  // Any venue by its own name (M44: a chain that spelled the three old ones
  // out would name BelVar the day a fourth place closed a ring).
  return isVenueId(view.world) ? VENUE_LABELS[view.world] : VENUE_LABELS.track;
}

/**
 * The park a Trick Run would be ridden at, from what is loaded — 1.4.0.
 *
 * `enterTrickRun`'s rule said in words, `lapVenueName`'s twin: a place on the
 * Trick Run roster is kept, and anywhere else brings the roster's first entry
 * with it. So the three sentences that name the park (the title's note, the
 * routes panel's contextual action and the couch chooser's paragraph) name
 * Foundry Yard while Foundry Yard is loaded and Switchback Park everywhere
 * else, and none of them knows which places are parks — the roster does.
 */
function trickVenueName(view: WorldView): string {
  return offersTrickRun(view.world) ? VENUE_LABELS[view.world] : VENUE_LABELS[TRICK_RUN_DESTINATION];
}

/** The note on both Trick Run buttons, for the park `trickVenueName` names. */
function trickRunNote(venue: string): string {
  return `Score tricks at ${venue}`;
}

/**
 * What the fresh-route panel is currently saying about a seed.
 *
 * A tagged union rather than a string, for the reason above and for one more:
 * `refused` is the state the owner's q6 answer turns on — *"the entrance says
 * plainly that the seed doesn't make a route and stays on seed entry — no
 * silent world swap, ever."* A message the caller composes is a message a
 * caller could compose wrongly.
 */
export type RouteStatus =
  | { readonly kind: 'idle' }
  | { readonly kind: 'building'; readonly seed: string }
  | { readonly kind: 'ready'; readonly seed: string }
  | { readonly kind: 'blank' }
  | { readonly kind: 'no-route'; readonly seed: string }
  | { readonly kind: 'copied' }
  | { readonly kind: 'copy-failed'; readonly link: string }
  /**
   * The player chose Knockabout on a world with nothing to hit — M14, §13 q13.
   *
   * The entrance is always visible rather than hidden on a target-free world,
   * because a mode that appears and disappears is a mode nobody learns exists.
   * What it does instead is bring them here and say what the mode needs, which
   * is the same shape as `no-route` above: name the fix, do not apologise, and
   * never silently swap the world for one that would have worked.
   */
  | { readonly kind: 'needs-targets' }
  /**
   * A room of three or four chose Knockabout on a route whose start cannot
   * stand them outside each other's reach — M37 §37.4, the repair pass.
   *
   * `needs-targets`' third sibling, on the same terms. A bout's start is
   * proposed and validated as a whole (`simulation/groupSpawn.ts`); §37.4
   * forbids falling back to N independently chosen slots, because two of them
   * can be the same slot. So the entrance refuses instead, and refuses the way
   * this panel's other refusals do: name the fix, do not apologise, never
   * silently swap the world.
   *
   * `count` is how many were trying to fight, because a route that cannot hold
   * four may well hold three and a message that did not say so would send the
   * player to build a route they did not need.
   */
  | { readonly kind: 'needs-room'; readonly count: number }
  /**
   * The player chose the chase on a world that cannot host one — M18, §13 q26.
   *
   * `needs-targets`' twin, on the same terms and for the same reason. The
   * chase runs on generated routes only, because the cop follows the route's
   * own through line and the hand-authored city has one the mode was never
   * measured on. Same shape again: name the fix, do not apologise, never
   * silently swap the world.
   */
  | { readonly kind: 'needs-route' }
  /**
   * The venue chooser swapped the world behind this panel — M36 Phase 5.
   *
   * **The one press on this panel that succeeds without making a route**, and
   * before this line it was also the one press that said nothing: the player
   * chose a place, the panel went idle, and `Ride this route` then refused
   * them about a seed they had never been asked for — a refusal about seeds
   * arriving one press after a question about places. So the panel says what
   * happened and where the ride is, which is `Back`.
   *
   * **The venue crosses as an id, never as a sentence.** `app/Game.ts` knows
   * which place it installed and nothing else about how it is spoken of; the
   * name comes from `VENUE_LABELS` here, on this file's own rule that a caller
   * which could compose the message is a caller which could compose it
   * wrongly.
   */
  | { readonly kind: 'venue-ready'; readonly venue: VenueId };

/** Why the player arrived at Fresh route. The chooser must not erase it. */
export type RoutePurpose = 'ride' | 'knockabout' | 'chase';

/**
 * What the rows underneath are, in words — M26 Phase 6's QA repair.
 *
 * **The card grew four more modes and kept Time Trial's vocabulary.** The
 * caption said "Splits" and the columns said "Checkpoint", "Time" and "vs
 * best" on every screen this game can end on, so a finished couch match
 * printed `Knockdowns (first to 5) | 5 – 2` under a heading claiming it was a
 * checkpoint time compared against a personal best — three words, none of them
 * true, and all three of them read aloud by a screen reader ahead of every
 * value in the table.
 *
 * This is `totalCaption`'s lesson arriving a second time and one row lower
 * down: **words that describe numbers travel with the numbers.** The two big
 * captions above the table learned it at M23 when a track day's headline
 * stopped being "this run"; the table itself was left behind because nothing
 * about a *timed* run was wrong with it, and four modes were added before
 * anybody read it in one of theirs.
 */
export interface ResultsTable {
  /**
   * A fourth column, or empty for the four modes that have three — M27 Phase 4.
   *
   * The race's best lap: §27.4 asks the card for position, rider, time, gap
   * **and** best lap, which is one more figure than five milestones of this
   * table had a column for. Empty hides the heading *and* the cells rather
   * than leaving a nameless column, which is the defect M26 Phase 6 found in
   * this very table — three modes had been drawing an unlabelled empty third
   * since M10 because `table-layout: fixed` takes its columns from the first
   * row and nobody was looking.
   */
  readonly extra?: string;
  /** The `<caption>`. What the whole table is.  */
  readonly caption: string;
  /** The first column: what each row *is*. */
  readonly label: string;
  /** The second column: what each row's figure is. */
  readonly value: string;
  /**
   * The third column, or `''`.
   *
   * Empty means the rows carry no comparison — which is true of three of the
   * five modes, because only a timed run and a track day have a record to
   * measure a row against. The column stays (the table is `table-layout:
   * fixed`, and its widths are the same on every card) and loses its heading,
   * because a heading over a column of blanks is the defect this type exists
   * to remove rather than a smaller version of it.
   */
  readonly delta: string;
}

/** One checkpoint's line on the results screen. */
export interface ResultsRow {
  /** The fourth column's value. Ignored unless `ResultsTable.extra` is set. */
  readonly extra?: string;
  readonly label: string;
  readonly time: string;
  readonly delta: string;   // '' when there is no record to compare
  readonly ahead: boolean;
}

/**
 * One rider's trick counts, ready to write — M36 §36.6.
 *
 * **Counts as strings, and no words** — the split every other type on this
 * screen keeps, pointed at the one place it would have been easiest to break.
 * The numbers are formatted upstream so a count on this card and a count on a
 * debug panel cannot disagree; the *words* for what each number is live below,
 * in `TRICK_LABELS`, because they are this screen's vocabulary and nothing in
 * `app/` or `simulation/` should be choosing them.
 *
 * `rider` is the exception and it is a name rather than a word: a race's card
 * shows one of these per rider and has to say whose is whose, and the name
 * comes from the roster exactly as the finishing rows' names do. It is empty
 * on a card with one rider, where naming them would be furniture.
 *
 * There is deliberately **no total**. §36.6: counts with short labels, no
 * grand total called a score.
 */
export interface TricksCounts {
  /** Whose these are, or `''` on a card with a single rider. */
  readonly rider: string;
  /** The session's own count, not the observer's — §36.6's one-place rule. */
  readonly cleanLandings: string;
  readonly chargedHops: string;
  readonly spinsLanded: string;
  readonly oneFootAirs: string;
  /** Sent by a Trick Run, which counts every held air pose; it takes the one-foot count's place. */
  readonly airPoses?: string;
}

/**
 * A finished run, ready to write.
 *
 * Every field is already a string. The results screen does no arithmetic and
 * no formatting — `ui/hudModel.ts`'s `formatRunTime` and `formatDelta` are what
 * produce these, so the clock in the corner of the frame and the total on this
 * screen cannot disagree about what 92.005 seconds looks like.
 */
export interface ResultsView {
  readonly heading: string;        // 'New record' | 'Run complete'
  readonly isRecord: boolean;
  /**
   * What the big number is, in words — M23.
   *
   * **The two captions used to be markup and stopped being true when a fourth
   * mode arrived.** "This run" over a number is right for a timed lap, a
   * Knockabout score and a chase; a track day's headline is the best lap of
   * an afternoon, and calling that "this run" is a small lie on the one screen
   * whose whole job is to be believed. So the words travel with the numbers,
   * like every other string here.
   */
  readonly totalCaption: string;
  /** What the number beside it is. Usually the record standing before the run. */
  readonly bestCaption: string;
  readonly total: string;
  readonly best: string;           // '—' when this run is the first
  readonly deltaToBest: string;    // '' when this run is the record
  readonly ahead: boolean;
  /** What the table below the summary is, in this mode's own words. */
  readonly table: ResultsTable;
  readonly rows: readonly ResultsRow[];
  /**
   * The Tricks summary — M36 §36.6. Omitted on a card with no session tally.
   *
   * **Its own region, and never a row in the table.** Three browser specs pin
   * the number of rows on this card (M10's five, M23's three, M27's two)
   * because the rows *are* the mode's own figures — sectors, riders — and a
   * count of 180s appended to them would be a fourth kind of thing wearing a
   * sector's clothes. The region sits between the table and the notes, which
   * is where a summary of the ride belongs: below the times that were earned
   * and above the quiet sentences that score nothing.
   *
   * **Present with zeros, absent with no session.** A lap session and a race
   * both always produce a tally, so their cards always carry this — reading
   * `0` against four labels is how a player learns what is counted, and a
   * block that vanished when nobody landed anything would be a feature only
   * visible to players who had already found it. The four cards with no
   * session behind them (a timed run, Knockabout, a chase, and any lap card
   * built without a session) omit the field, and the region is hidden — an
   * empty container with a heading would be a promise this screen is not
   * keeping.
   */
  readonly tricks?: readonly TricksCounts[];
  /**
   * Which card this is, where a stylesheet has to tell two of them apart — M38.
   *
   * **A mode, not a shape.** The solo Trick Run card prints the four trick
   * counts in the table's own Count column, so the Tricks region above the
   * notes repeats them — four labels and four numbers the card has already
   * said — and 72.6 px of a panel whose contract is that every control on it
   * can be reached without scrolling. The couch Trick Run card's table carries
   * *points* per seat and no counts at all, so its region is the only place
   * those numbers appear and it stays.
   *
   * Keyed on the mode rather than on the group count for exactly that reason:
   * `:has(...:nth-child(2))` asks how many riders there are, which is the
   * right question for §9m's one-line-a-seat rule and the wrong one here — a
   * one-rider card is not what makes the region a repeat. Every other card
   * leaves this unset, because no rule asks about them.
   */
  readonly mode?: 'trickRun' | 'trickRunCouch';
  readonly notes: readonly string[];
}

export interface MenuOptions {
  readonly callbacks: MenuCallbacks;
  readonly parent?: HTMLElement;
  /**
   * The longest seed the field will accept.
   *
   * Handed in rather than imported, so `ui/` learns nothing about `level/`.
   * The number is derived from the record store's level-id cap and lives in
   * `level/levels.ts` beside the function that enforces it; a field that let a
   * player type past it would produce a personal best that is silently never
   * saved.
   */
  readonly seedMaxLength: number;
}

/**
 * The way into the roster — M23, and the third time this game has answered the
 * same question.
 *
 * The owner's report: the chip *"is so small and what not some casual players
 * might not even realize there is a change rider setting"*. That is exactly
 * M20's finding about fresh routes (*"casual players might not figure the
 * convoluted UI out"*) and M14.5's about the one-word title buttons, and the
 * fix is the same shape both times: **the affordance introduces itself, rather
 * than waiting to be found.** Three changes, each doing a different job.
 *
 * **It says how many riders there are, without a sentence.** The single swatch
 * became one dot per rider in the roster's own colours, the current one filled
 * and ringed and the rest small. A player who has never opened this panel can
 * now see that there are five people behind it and that they are riding one of
 * them — which is the fact the old chip never carried, and the reason "Change
 * rider" read as a setting rather than as a cast list. It is built from
 * `CHARACTERS`, so a sixth rider adds a sixth dot and nothing here changes.
 *
 * **It looks like a control.** A transparent pill in dim ink beside four solid
 * buttons reads as a caption; it now carries the panel's own surface, a border,
 * and a chevron, which is the same visual grammar as everything above it.
 *
 * **And it advertises itself exactly once, ever.** `data-attract` is set while
 * `seenRiderChooser` is false and never again after the player opens the panel
 * — the arcade attract-loop idea the owner asked for ("like those insert coin
 * messages"), bounded by the standing rule that nothing may be annoying. The
 * bound is what makes it acceptable: a returning player has already been told,
 * so telling them again every launch would be nagging rather than teaching.
 * The animation is the *decoration* of that state and not the state itself —
 * under `prefers-reduced-motion` the movement stops and the emphasis stays,
 * which is the rule the tilt-back pulse and M20's two cues already follow.
 *
 * The dots are `aria-hidden`: a screen reader is told "Riding as Cool Rider,
 * change rider" by the text, and five unlabelled colours would add nothing but
 * noise to it.
 */
function riderChipTemplate(): string {
  const dots = CHARACTERS.map((character) => `
      <span class="euc-rider-chip__dot" data-rider-dot="${character.id}"
            data-rider-swatch="${character.swatch}"></span>`).join('');

  return `
  <button type="button" class="euc-rider-chip" data-menu="riders" data-attract="false">
    <span class="euc-rider-chip__roster" aria-hidden="true">${dots}
    </span>
    <span class="euc-rider-chip__label">Riding as <strong data-rider-name>Cool Rider</strong></span>
    <span class="euc-rider-chip__more">Change rider</span>
    <span class="euc-rider-chip__chevron" aria-hidden="true">›</span>
  </button>`;
}

// -- M39: one quality preference, two entrances -------------------------------

/**
 * The helper's first sentence, without its full stop — the **compact title's
 * visible GPU warning** (Codex QA C3, `docs/M39_ULTRA.md` A28).
 *
 * Wherever a tier has no room for the helper as a note (a phone upright, the
 * compact three-column title, the couch title at 40rem and below), these words
 * stand as a small second line inside the toggle instead, so nobody can press
 * Ultra without seeing that it costs GPU. The line is `aria-hidden`: the
 * button's description is still the whole helper, so a screen reader hears
 * the warning once, not twice. "Single player only" is left to the state word,
 * which says it whenever it is true. The helper below is built from this
 * constant, so the two cannot drift apart.
 */
export const ULTRA_TOGGLE_WARNING = 'Higher GPU demand';

/**
 * The title toggle's helper line — PLANS §39.6's suggested words, verbatim.
 *
 * **Exported so a test can read the words a player reads**, rather than a
 * copy of them. Two contracts lean on this sentence: it is the GPU-demand
 * warning q201 asks to stand beside the control, and it is scanned by the
 * phone's offers check (`tests/touch.spec.ts`), which fails any title text
 * that mentions a second player on a device that can never seat one. "Single
 * player only" is the phrase that has to pass that scan, so the wording is
 * pinned headlessly as well (`menus.test.ts`).
 */
export const ULTRA_TOGGLE_HELP = `${ULTRA_TOGGLE_WARNING}. Single player only.`;

/**
 * The Settings warning beside the quality control — PLANS §39.6, verbatim.
 *
 * A tradeoff explanation, not a promise: it names what varies (smoothness,
 * battery) and never a rate a device will hold. It is a note, not a modal and
 * not a benchmark, because the plan forbids both before a deliberate press.
 */
export const QUALITY_ULTRA_WARNING =
  'Requires a capable GPU; smoothness and battery use vary by device.';

/**
 * What the two entrances say about the quality preference, as data.
 *
 * `kind` is the stylesheet's hook and `state` the words; they travel together
 * so the look and the sentence cannot disagree (the same rule the rider card's
 * `aria-pressed` and "Riding now" follow). `readout` is the Settings line and
 * is empty when there is nothing to explain.
 */
export interface QualityWords {
  /** `aria-pressed`: the player *asked* for Ultra. Never what is drawn. */
  readonly pressed: boolean;
  /** A multiplayer session owns the frame, so neither entrance may choose Ultra. */
  readonly disabled: boolean;
  readonly kind: 'on' | 'off' | 'fallback' | 'unavailable';
  /** 'On' | 'Off' | 'Using High' | 'Single player only'. */
  readonly state: string;
  readonly readout: string;
}

/**
 * The title toggle's state and the Settings readout, from the requested tier
 * and the renderer's answer — pure, so every wording is pinned headlessly.
 *
 * **"On" means drawn, never asked for.** PLANS §39.6 forbids "an Ultra active
 * label over the ordinary path", so the word is earned only by an effective
 * Ultra frame. A request the renderer has not confirmed — no view yet, a view
 * describing a different request, a refusal, a diagnostic override — reads
 * "Using High", and the pressed look carries the request on its own.
 *
 * `requested` is the saved preference (`GameOptions.quality`, which is what
 * `Menus.sync` holds). The view is trusted only while it describes that same
 * request: `app/Game.ts` pushes options and tier facts in separate calls, and
 * a view left over from the previous request must not light the new one.
 * `ultraOffered` is the exception — whether a multiplayer session owns the
 * frame is a fact about the session, not about the request, so a stale view
 * still carries it.
 */
export function qualityStateWords(
  requested: QualityLevel,
  view: QualityStateView | null,
): QualityWords {
  const offered = view?.ultraOffered ?? true;
  const current = view !== null && view.requested === requested ? view : null;
  const pressed = requested === 'ultra';
  const effective: QualityLevel = current?.effective ?? (pressed ? 'high' : requested);
  const suspension = current?.suspension ?? null;

  const readout = suspension === 'multiplayer'
    ? 'Single player only — this session uses High'
    : suspension === 'presentation-override'
      ? 'Diagnostic override — using High'
      : suspension === 'refused'
        ? refusalReadout(current?.reason ?? null)
        : '';

  if (!offered) {
    return { pressed, disabled: true, kind: 'unavailable', state: 'Single player only', readout };
  }
  if (pressed && effective === 'ultra') {
    return { pressed, disabled: false, kind: 'on', state: 'On', readout };
  }
  if (pressed) {
    return { pressed, disabled: false, kind: 'fallback', state: 'Using High', readout };
  }
  return { pressed, disabled: false, kind: 'off', state: 'Off', readout };
}

/**
 * The loading notice — the owner's desktop and iPhone rides, 2026-09-25
 * ("needs like a 'loading...' message … so it is obvious why it frozen";
 * "don't want players to start mashing recklessly cause they don't know if its
 * working or not").
 *
 * Exported so a test reads the words a player reads. The switch they describe
 * is `renderTier.ts:UltraSwitch`; entering is the long one, so it gets the
 * word he asked for.
 */
export const ULTRA_LOADING_NOTICE = 'Loading Ultra graphics…';
export const ULTRA_LEAVING_NOTICE = 'Turning Ultra off…';
/** A change among Low, Medium and High (`renderTier.ts:qualitySwitchFor`). */
export const QUALITY_CHANGING_NOTICE = 'Changing graphics…';

/**
 * A switch across Ultra under way, as the menus are told it by `app/Game.ts`.
 *
 * `from` is the saved tier when the press landed and `to` the one being
 * switched to: the toggle keeps showing `from` (its pressed tint and state)
 * under the notice until the work is done, so the new state lands in one write
 * with the notice's clearing, and the select shows `to`, the choice the player
 * just made.
 */
export interface QualityBusy {
  readonly direction: QualitySwitch;
  readonly from: QualityLevel;
  readonly to: QualityLevel;
}

/** The busy words: the toggle's (covered) state word, and the notice itself. */
export interface QualityBusyWords {
  readonly state: string;
  readonly notice: string;
}

export function qualityBusyWords(busy: QualityBusy): QualityBusyWords {
  if (busy.direction === 'entering') return { state: 'Loading…', notice: ULTRA_LOADING_NOTICE };
  if (busy.direction === 'leaving') return { state: 'Switching…', notice: ULTRA_LEAVING_NOTICE };
  return { state: 'Switching…', notice: QUALITY_CHANGING_NOTICE };
}

/**
 * Write `attribute="true"` or remove it, touching the DOM only on a change —
 * absent rather than "false" when idle, so an idle control's markup is
 * exactly what it was before the busy state existed.
 */
function setBusy(node: HTMLElement, busy: boolean, attribute = 'aria-busy'): void {
  if (busy && node.getAttribute(attribute) !== 'true') node.setAttribute(attribute, 'true');
  else if (!busy && node.hasAttribute(attribute)) node.removeAttribute(attribute);
}

/**
 * "Ultra couldn't start here — using High (<reason>)".
 *
 * The reason is the renderer's own words, carried through `app/Game.ts`, and
 * a sentence inside brackets does not end with a full stop of its own — so a
 * trailing one is dropped rather than printed as "(… .)". No reason at all
 * drops the brackets rather than printing an empty pair.
 */
function refusalReadout(reason: string | null): string {
  const said = (reason ?? '').trim().replace(/\.+$/, '').trim();
  return said === ''
    ? 'Ultra couldn’t start here — using High'
    : `Ultra couldn’t start here — using High (${said})`;
}

/** One value of a choice row: what it stores, and the word on its button. */
export interface ChoiceSpec {
  readonly value: string;
  readonly label: string;
  /** The button's accessible name when the word on it is a short form (1.3.0). */
  readonly name?: string;
}

/** The two values of an on/off setting, Off first, as the row reads. */
export const ON_OFF_CHOICES: readonly ChoiceSpec[] = Object.freeze([
  { value: 'off', label: 'Off' },
  { value: 'on', label: 'On' },
]);

/** The settings stored as booleans and drawn as an Off/On row. */
const BOOLEAN_CHOICES: ReadonlySet<string> = new Set([
  'showFps', 'muted', 'gamepadEnabled', 'touchSwapSides',
]);

/**
 * A settings row's values as buttons — 1.2.0, the owner's report on the old
 * dropdowns: *"kind of awkward … especially on desktop playing with a
 * controller … you have to press a button and it kind of scrolls through
 * them."*
 *
 * The couch mode picker's grammar (`DESIGN.md` §9i), for the same reasons:
 * every value is visible, so nothing is hidden behind a closed list; each is a
 * real `<button>` with `aria-pressed`, so the pad's walk stops on every one
 * and A presses it exactly as a click or a tap does; and `role="group"` named
 * by the row's label tells a screen reader which setting the buttons belong
 * to. A choice is chosen by moving to it, never by cycling through the others.
 *
 * `data-option` is on the group, and the buttons carry `data-choice` (the
 * setting) and `data-value`: the click dispatch reads those two and nothing
 * else, so a new row is markup only.
 */
export function choiceTemplate(
  option: string,
  labelId: string,
  choices: readonly ChoiceSpec[],
  attributes = '',
): string {
  const shape = choices.length === 2 ? ' euc-choice--pair' : choices.length > 6 ? ' euc-choice--grid' : '';
  const buttons = choices.map((choice) => `
          <button type="button" class="euc-choice__option" data-choice="${option}"
                  data-value="${choice.value}" aria-pressed="false"${
                    choice.name === undefined ? '' : ` aria-label="${choice.name}"`}>${choice.label}</button>`).join('');
  return `<div class="euc-choice${shape}" role="group" aria-labelledby="${labelId}"
             data-option="${option}"${attributes}>${buttons}
        </div>`;
}

/**
 * How far above the measured display rate a limit may sit and still count as
 * the display's own rate. A screen's refresh is measured from animation-frame
 * timestamps and lands a hair either side of its nominal figure (59.94 for a
 * 60 Hz panel, 119.9 for a 120 Hz one), so the limit matching it must survive
 * that wobble; 5 % is far below the gap between neighbouring limits.
 */
export const FRAME_RATE_OFFER_TOLERANCE = 1.05;

/**
 * Which frame rate limits are worth showing on a display of `displayHz`, or
 * all of them while the rate is unknown. **The display's own rate is offered**
 * (the owner, 1.3.0: a 60 Hz screen showing only Auto and 30 hid the number
 * players were looking for); a limit clearly faster than the screen does
 * nothing there, so it is not. Auto always is.
 */
export function frameRateOffers(displayHz: number | null): readonly FrameRateLimit[] {
  if (displayHz === null) return FRAME_RATE_LIMITS;
  const ceiling = displayHz * FRAME_RATE_OFFER_TOLERANCE;
  return FRAME_RATE_LIMITS.filter((limit) => limit === 'auto' || Number(limit) <= ceiling);
}

/** Settings → Default camera (1.3.0, §50): every view, in the cycle's order, by its short name. */
const CAMERA_CHOICES: readonly ChoiceSpec[] = CAMERA_VIEW_CYCLE.map((view) => ({
  value: view,
  label: CAMERA_VIEW_SHORT_LABELS[view],
  name: CAMERA_VIEW_LABELS[view],
}));

const SPEED_UNIT_CHOICES: readonly ChoiceSpec[] = SPEED_UNITS.map((unit) => ({
  value: unit,
  label: unit === 'kph' ? 'km/h' : 'mph',
}));

const STEERING_CHOICES: readonly ChoiceSpec[] = STEERINGS.map((style) => ({
  value: style,
  label: style === 'natural' ? 'Natural' : 'Classic',
}));

const FRAME_RATE_CHOICES: readonly ChoiceSpec[] = FRAME_RATE_LIMITS.map((limit) => ({
  value: limit,
  label: limit === 'auto' ? 'Auto' : limit,
}));

/**
 * The title's utility row: Settings, and the **Ultra Graphics** shortcut
 * beside it — M39, q201, and the owner's 2026-09-22 layout note ("use roughly
 * half its desktop row for Settings and put the clearly labeled Ultra enabling
 * control beside it").
 *
 * **The wrapper has no `data-menu`**, because it is a layout box and not a
 * control: a click landing in the gap between the two buttons must resolve to
 * nothing rather than to a hook the dispatch does not know. Everything the
 * row does at each window size is `game.css`'s (`DESIGN.md` §9g's M39 block):
 * one row of two in the stack, the pair inside Settings' old cell on the couch
 * grid, and `display: contents` where three columns would otherwise split it.
 *
 * **The toggle is one `<button>` with `aria-pressed`**, the rider card's
 * grammar (§9d): a single preference the player turns on and off, where a
 * checkbox would read as a second setting beside the quality select, which is
 * the one thing PLANS says this is not. Its name is fixed by `aria-label` —
 * "Ultra Graphics" at every size, including the phone tier that shows only
 * "Ultra" — and the helper line is its description, visible where there is
 * room and hidden from the eye (never removed) where there is not. **Where it
 * is hidden, `ULTRA_TOGGLE_WARNING` stands in as a visible second line**
 * (Codex QA C3): `aria-hidden`, because the description already says it, and
 * shown by the same tiers that hide the helper, so exactly one of the two is
 * on screen at every size. The state word and the pressed tint are written by
 * `Menus.sync` and nothing else.
 *
 * **The flame is static inline SVG, and deliberately so.** No flicker (the
 * spec's rejected list): an animated accent on the title is a thing that
 * moves while the player is reading, and the state it would decorate is
 * already carried by a word and a tint. An outline when off, lit when on —
 * two paths and a class, and forced-colours mode keeps the text.
 *
 * **The busy face** (the loading notice, 2026-09-25): while a switch across
 * Ultra runs, `Menus.writeQuality` sets `aria-busy` and fills
 * `[data-ultra-busy-text]`, and the stylesheet lays that line and a sweep bar
 * over the button's own face, which keeps its box (`visibility`), so the busy
 * state never reflows the title. The line is `aria-hidden` — the button's name
 * and description stay what they were — and the same words go to
 * `[data-ultra-status]`, a visually hidden polite status region beside the
 * button (a live region inside a `<button>` is not one a screen reader
 * reliably hears). Neither hook is a `data-menu`: they live inside and beside
 * a control (§14.5's rule).
 */
const ULTRA_UTILITY = `
    <div class="euc-menu__utility">
      <button type="button" class="euc-button" data-menu="settings">
        <span class="euc-button__label">Settings</span>
      </button>
      <button type="button" class="euc-button euc-button--ultra" data-menu="ultra"
              aria-pressed="false" aria-label="Ultra Graphics" aria-describedby="euc-ultra-help"
              data-ultra-state="off">
        <span class="euc-ultra__head">
          <svg class="euc-ultra__flame" viewBox="0 0 16 20" aria-hidden="true" focusable="false">
            <path class="euc-ultra__flame-body"
                  d="M8.4 1.2c.5 3.1 2.6 4.6 3.9 6.7 1 1.6 1.5 3.2 1.5 4.9 0 3.6-2.6 6.2-5.8 6.2
                     S2.2 16.4 2.2 13c0-2.6 1.2-4.4 2.9-5.8-.1 1.6.4 2.8 1.4 3.4-.4-3.5.3-6.8 1.9-9.4z"/>
            <path class="euc-ultra__flame-core"
                  d="M8.3 10.4c.3 1.5 1.1 2.2 1.7 3.1.4.6.6 1.2.6 1.9 0 1.5-1.1 2.6-2.6 2.6
                     s-2.6-1-2.6-2.5c0-1.4.8-2.3 1.8-3 0 .7.3 1.2.8 1.4-.2-1.3 0-2.4.3-3.5z"/>
          </svg>
          <span class="euc-button__label euc-ultra__label">Ultra<span class="euc-ultra__long"> Graphics</span></span>
          <span class="euc-ultra__state" data-ultra-text>Off</span>
        </span>
        <span class="euc-ultra__warn" aria-hidden="true">${ULTRA_TOGGLE_WARNING}</span>
        <span class="euc-button__note euc-ultra__help" id="euc-ultra-help">${ULTRA_TOGGLE_HELP}</span>
        <span class="euc-ultra__busy" aria-hidden="true">
          <span class="euc-ultra__busy-text" data-ultra-busy-text></span>
          <span class="euc-busy-sweep euc-ultra__sweep"><span class="euc-busy-sweep__bar"></span></span>
        </span>
      </button>
      <span class="euc-ultra__status" role="status" data-ultra-status></span>
    </div>`;

/**
 * The title screen.
 *
 * Two changes at M14.5, and both are about a player who has never seen the
 * game before knowing what is behind a word.
 *
 * **Every entrance now says what it gives you.** `Fresh route` was the third of
 * four one-or-two-word buttons and read as a synonym for the others; the owner's
 * report was that players did not realise other courses existed at all. A
 * second line inside the same button costs nothing structurally — it is still
 * one `<button>`, still one `data-menu`, still in the same place in the Tab
 * order, and the browser spec that walks the pad down this list still names the
 * same stops — and it turns four verbs into four offers.
 *
 * **"Riding as Cool Rider." became a control.** It was a full stop; it is now
 * the way in to the chooser, which is where the owner's 2026-08-05 note said a
 * rider-select entrance should go once a second rider existed. Putting it here
 * rather than adding a fifth action button also respects a decision already
 * taken once: `Controls` was removed from this screen after playtest for
 * duplicating Settings, and this screen does not want to grow.
 *
 * **M39 grew it anyway, and says so** (`DESIGN.md` §9g). q201 asks for a
 * *prominent* main-menu Ultra Graphics toggle, which a chip or a Settings row
 * would not be, so the one recorded exception to "not meant to grow" is a
 * control that takes half of Settings' own row rather than a row of its own:
 * `ULTRA_UTILITY` above. It sits after Fresh route in the DOM, so the Tab
 * order runs routes → Settings → Ultra → rider chip → credit, and a pad's
 * Right from Settings is the Ultra toggle.
 *
 * **The credit line is the game's only anchor.** People share the play link
 * without naming the author, so the title screen — the one surface inside
 * every share and screenshot — carries the credit itself. It is an `<a>`
 * because it navigates rather than acts, and it does not join the action
 * list above: it is a colophon, not a fifth offer. `focusableSelector()`
 * already walks `[href]`, so keyboard and pad reach it with no new code.
 */
/**
 * The title's colophon: the credit link and the build stamp (M40).
 *
 * **Read from `PROVENANCE`, never typed.** The link was a hard-coded copy of
 * the repository URL until M40 (§40.2 Finding 4) — the one origin string on
 * the page nothing checked against the source of truth.
 *
 * **The stamp is text, not a control.** A span with no tabindex and no
 * `data-menu`, inside the paragraph the credit already occupied, so it adds no
 * pad stop and no row: the title's fit tiers and `tests/m9.spec.ts`'s walk are
 * exactly as they were (AGENTS, "A new title button is a fit problem…"). It is
 * `data-note`, the spelling for a hook that is never an action.
 */
export function titleCreditTemplate(): string {
  return `<p class="euc-credit">An open-source game by
    <a class="euc-credit__link" href="${PROVENANCE.repositoryUrl}"
      target="_blank" rel="noopener">${PROVENANCE.author}</a>
    <span class="euc-credit__stamp" data-note="stamp">${versionStamp()}</span></p>`;
}

/**
 * Settings → About and licences (M40, §40.4 q8).
 *
 * A Settings subpanel built like Track Day's: opening or closing it never
 * loads a world, and it is reachable wherever Settings is — the title and the
 * pause card — with no title button of its own.
 *
 * The two long texts are **not** in this template. They arrive in the page as
 * `<script type="text/plain">` blocks written by `vite.config.ts` from the
 * project's own `LICENSE` and `NOTICE.md`, and `Menus.openAbout` copies them
 * in through `textContent` at open time — never `innerHTML`, so nothing in
 * either file is ever parsed as markup. The stamp is the title's.
 *
 * The text region is a stop of its own (`tabindex="0"`) and the panel's first
 * focus: the safe control to land on by accident is the one that only
 * scrolls, never an external link. Its hook is `data-about`, not `data-menu`,
 * because a click anywhere inside it must not resolve to an action.
 */
export function aboutTemplate(): string {
  return `
<div class="euc-menu__panel" role="dialog" aria-modal="true" aria-labelledby="euc-about-heading">
  <h2 class="euc-menu__title" id="euc-about-heading">About and licences</h2>

  <div class="euc-about">
    <p class="euc-about__name">${PROVENANCE.title}
      <span class="euc-about__stamp" data-note="about-stamp">${versionStamp()}</span></p>
    <p class="euc-about__origin">An open-source game by
      <a class="euc-about__link" data-about="author" href="${PROVENANCE.authorUrl}"
         target="_blank" rel="noopener">${PROVENANCE.author}</a></p>
    <div class="euc-about__links">
      <a class="euc-about__link euc-about__link--out" data-about="play" href="${PROVENANCE.homepageUrl}"
         target="_blank" rel="noopener">Play online</a>
      <a class="euc-about__link euc-about__link--out" data-about="source" href="${PROVENANCE.repositoryUrl}"
         target="_blank" rel="noopener">Source</a>
      <a class="euc-about__link euc-about__link--out" data-about="devlog" href="${PROVENANCE.devlogUrl}"
         target="_blank" rel="noopener">${devlogHandle()} on YouTube</a>
${PROVENANCE.spinOffs.map((spinOff) => `      <a class="euc-about__link euc-about__link--out" data-about="spin-off-${spinOff.id}" href="${spinOff.url}"
         target="_blank" rel="noopener">${spinOff.title}, the ${SPIN_OFF_PLACES[spinOff.id]} spin-off</a>
`).join('')}      <a class="euc-about__link euc-about__link--out" data-about="online" href="${PROVENANCE.online.url}"
         target="_blank" rel="noopener">${PROVENANCE.online.title}, the online multiplayer game</a>
    </div>

    <p class="euc-about__guide">Below: the code licence, then the notices and credits for every rider. Scroll to read them all.</p>
    <div class="euc-about__text" data-about="text" tabindex="0" role="region"
         aria-label="Licence and notices" data-focus-first>
      <h3 class="euc-about__heading">Code licence (MIT)</h3>
      <pre class="euc-about__pre" data-about="licence"></pre>
      <h3 class="euc-about__heading">Notices and credits</h3>
      <pre class="euc-about__pre" data-about="notice"></pre>
      <p class="euc-about__missing" data-about="missing" hidden>
        The licence (LICENSE) and the notices (NOTICE.md) are not in this copy of
        the page. Both travel with the game's source.
      </p>
    </div>

    <div class="euc-menu__actions">
      <button type="button" class="euc-button euc-button--primary" data-menu="about-back">Back</button>
    </div>
  </div>
</div>
`;
}

/**
 * The title's place cards (2026-10-22 as two; four since the owner's 1.4.0
 * ride; split into two groups at 1.4.1). Each card has its own colour and no
 * "New" badge.
 *
 * - **The first** rides whatever is loaded — the town the game opens on, or
 *   whatever a player chose on the fresh-route panel — and is still
 *   `data-menu="start"`, so it stays the first stop and Enter's target. While
 *   a stage that has its own card is loaded, the first card offers the town
 *   instead (a `data-place` on it), so no place is named twice.
 * - **The Wharf and the yard** (`TITLE_STAGES`) ride their stage in one press.
 * - **"Other cities, solo"** (1.4.1; under the modes since 2.0.0) holds one
 *   link per `PROVENANCE.spinOffs` entry (EUC NYC, EUC SF, and EUC San Juan
 *   since 1.5.0), three across like the places: see `spinOffCardTemplate`.
 *
 * Pictures are inline SVG keyed by place, `aria-hidden`, so a card's name is
 * its words; every hook inside a card is `data-note`, never `data-menu`.
 */
export type StartPlace = 'town' | 'route' | 'slice' | 'track' | 'switchback' | 'euclaude' | 'skatepark' | 'proving';

const START_NAMES: Readonly<Record<StartPlace, string>> = Object.freeze({
  town: 'The town',
  route: 'Fresh route',
  slice: 'Original city',
  track: 'BelVar Circuit',
  switchback: 'Switchback Park',
  euclaude: 'Wheelhouse Wharf',
  skatepark: 'Foundry Yard',
  proving: 'Proving ground',
});

const START_NOTES: Readonly<Record<StartPlace, string>> = Object.freeze({
  town: 'Streets, a park, a river ford and traffic',
  route: 'Your own generated town',
  slice: 'The hand-built city loop',
  track: 'A kart-scale technical lap',
  switchback: 'A forested hillside jump lap',
  euclaude: 'A harbour island built to jump',
  skatepark: 'A concrete skate park built for tricks',
  proving: 'A flat instrument, not a place',
});

const CITY_PICTURE = '<path class="euc-start__ink" d="M4 34V16h8v18M14 34V8h10v26M26 34V20h7v14M35 34V12h9v22M46 34V18h7v16"/>'
  + '<path class="euc-start__lit" d="M17 12h2v2h-2zm4 0h2v2h-2zm-4 5h2v2h-2zm4 0h2v2h-2zm17-1h2v2h-2zm0 5h2v2h-2zM7 20h2v2H7z"/>'
  + '<path class="euc-start__ground" d="M1 35h55"/>';
const START_PICTURES: Readonly<Record<StartPlace, string>> = Object.freeze({
  town: CITY_PICTURE,
  route: CITY_PICTURE,
  slice: CITY_PICTURE,
  // A wheelhouse on a quay over water, and the jump arc from its roof.
  euclaude: '<path class="euc-start__ink" d="M6 28V18h12v10M3 28h20M28 28V14h10v14M26 28h14"/>'
    + '<path class="euc-start__lit" d="M9 21h6v3H9zM31 17h4v3h-4z"/>'
    + '<path class="euc-start__arc" d="M14 12h.01M18 8.5h.01M23 7h.01M27 8.5h.01"/>'
    + '<path class="euc-start__water" d="M1 33c3-2 5-2 8 0s5 2 8 0 5-2 8 0 5 2 8 0 5-2 8 0 5 2 8 0M5 37c3-2 5-2 8 0s5 2 8 0 5-2 8 0 5 2 8 0 5-2 8 0"/>',
  // A chequered flag on its pole.
  track: '<path class="euc-start__ink" d="M14 35V5M14 6h24v12H14"/>'
    + '<path class="euc-start__lit" d="M14 6h6v6h-6zm12 0h6v6h-6zm-6 6h6v6h-6zm12 0h6v6h-6z"/>'
    + '<path class="euc-start__ground" d="M1 35h55"/>',
  switchback: '<path class="euc-start__ink" d="M10 32l7-20 7 20zM26 32l8-24 8 24z"/><path class="euc-start__ground" d="M1 35c12-6 22-6 34-2s14 2 20 0"/>',
  // A mini ramp: two quarter-pipes on their decks, lit copings, and the arc
  // of an air out of one and back into it.
  skatepark: '<path class="euc-start__ink" d="M2 35V14h7c0 13 6 20 17 20h5c11 0 17-7 17-20h7v21"/>'
    + '<path class="euc-start__lit" d="M8 12.5h2v2H8zm39 0h2v2h-2z"/>'
    + '<path class="euc-start__arc" d="M51 9h.01M49 5h.01M45.5 3h.01M42 4.5h.01"/>'
    + '<path class="euc-start__ground" d="M1 35h55"/>',
  proving: '<path class="euc-start__ground" d="M1 30h55M8 34h41"/>',
});

/** Each stage card's kicker, in its own words rather than "New". */
const STAGE_KICKERS: Readonly<Record<typeof TITLE_STAGES[number], string>> = Object.freeze({
  euclaude: 'Jump island',
  skatepark: 'Skate park',
});

function startPicture(place: StartPlace): string {
  return `<svg class="euc-start__picture" viewBox="0 0 57 40" aria-hidden="true" focusable="false">${START_PICTURES[place]}</svg>`;
}

/**
 * What the first card names, from the loaded world: `here` is what is loaded,
 * `first` is the card's place, and `loadsTown` says the card offers the town
 * because the loaded world is a stage with a card of its own. Pure, so
 * `menus.test.ts` holds the rule without a document.
 */
export function startPlacesFor(world: WorldView['world'], home: boolean | undefined):
  { readonly here: StartPlace; readonly first: StartPlace; readonly loadsTown: boolean } {
  const here: StartPlace = world === 'generated' ? (home === true ? 'town' : 'route') : world;
  const loadsTown = (TITLE_STAGES as readonly string[]).includes(here);
  return { here, first: loadsTown ? 'town' : here, loadsTown };
}

function startCardTemplate(action: 'start' | 'start-place', slot: string, kicker: string, place: StartPlace): string {
  const here = action === 'start';
  return `
    <button type="button" class="euc-start euc-start--${slot}${here ? ' euc-start--here' : ''}" data-menu="${action}"${here ? '' : ` data-place="${place}"`}>
      <span class="euc-start__art" data-note="start-art">${startPicture(place)}</span>
      <span class="euc-start__words">
        <span class="euc-start__kicker" data-note="start-kicker">${kicker}</span>
        <span class="euc-start__place" data-note="start-place">${START_NAMES[place]}</span>
        <span class="euc-start__note" data-note="start-note">${START_NOTES[place]}</span>
      </span>
    </button>`;
}

/** Where each spin-off city is, as its About link names it. */
const SPIN_OFF_PLACES: Readonly<Record<SpinOff['id'], string>> = Object.freeze({
  nyc: 'Manhattan',
  sf: 'San Francisco',
  sj: 'Old San Juan',
});

/**
 * Each spin-off card's picture, generic on purpose: never a named landmark,
 * bridge, roundel, slogan or wordmark.
 *
 * - **EUC NYC**: a yellow cab in front of three plain blocks and a rooftop
 *   water tower.
 * - **EUC SF** (1.4.1): a cable car climbing a steep street under its cable,
 *   with three row houses stepping up the hill behind it.
 * - **EUC San Juan** (1.5.0): a domed sentry box on the corner of a city wall,
 *   the sea and a low sun beside it, in the ink-on-ivory of the spin-off's own
 *   postcard menus. A garita is a building type found all over the island's
 *   old walls, not one named fort.
 */
const SPIN_OFF_PICTURES: Readonly<Record<SpinOff['id'], string>> = Object.freeze({
  nyc: `<path class="euc-start__city"
                d="M1 11V4.6h4.4V11zM6 11V2h4.6v9zM11.2 11V6h4.8v5zM12.4 4.7V2.5l1.2-1.2 1.2 1.2v2.2z
                   M12.7 6V4.7h.5V6zM14 6V4.7h.5V6z"/>
          <path class="euc-start__cab" fill-rule="evenodd"
                d="M2 10.2l3.2-.2 1.6-2.8h1.8V6.3h1.8v.9h2l2.2 2.8 2.8.4c.6.1 1 .6 1 1.2V13H1.8l-.2-1
                   c0-1 .1-1.6.4-1.8zM7.4 9.6l1-1.7h.9v1.7zM9.9 7.9h2.2l1.3 1.7H9.9z"/>
          <path class="euc-start__wheels"
                d="M4.1 13.2a1.5 1.5 0 1 0 3 0a1.5 1.5 0 1 0-3 0zM13.1 13.2a1.5 1.5 0 1 0 3 0a1.5 1.5 0 1 0-3 0z"/>`,
  sf: `<path class="euc-start__city" d="M10 11.6V6.5l1.5-1.5 1.5 1.5v5.1zM13.4 10.4V4.5l1.4-1.4 1.4 1.4v5.9zM16.6 9.3V3l1.2-1.2L19 3v6.3z"/>
          <path class="euc-start__hill" d="M1 14.5L19 8M1 8L9.5 4.9"/>
          <g transform="rotate(-19.8 6 12.7)">
            <path class="euc-start__cab" fill-rule="evenodd"
                  d="M3 12.2V9h6v3.2zM3.8 9.7h1.2v1.2H3.8zM5.4 9.7h1.2v1.2H5.4zM7 9.7h1.2v1.2H7zM2.6 9V8.3h6.8V9z"/>
            <path class="euc-start__hill" d="M6 8.3V6.6"/>
            <path class="euc-start__wheels" d="M3.65 12.6a.55.55 0 1 0 1.1 0a.55.55 0 1 0-1.1 0zM7.25 12.6a.55.55 0 1 0 1.1 0a.55.55 0 1 0-1.1 0z"/>
          </g>`,
  sj: `<circle class="euc-start__sun" cx="4.6" cy="5" r="2.3"/>
          <path class="euc-start__sea" d="M.8 12.4c1-.7 1.9-.7 2.9 0s1.9.7 2.9 0M1.6 14.9c1-.7 1.9-.7 2.9 0s1.9.7 2.9 0"/>
          <path class="euc-start__city" d="M8.4 16l1.5-5.2H20V16z"/>
          <path class="euc-start__garita" d="M12.9 10.8V6.9h4.2v3.9zM12.4 6.9V6.1h5.2v.8zM12.9 6.1c0-2 .9-3.1 2.1-3.4 1.2.3 2.1 1.4 2.1 3.4zM14.65 2.8V1.5h.7v1.3z"/>
          <path class="euc-start__slit" d="M14.7 7.6h.6v2.3h-.6z"/>`,
});

/**
 * One spin-off card (§46; the "Other cities, solo" row). A link, not a
 * control: it leaves this game for the owner's other game in the same tab, so
 * Thrills unloads and one game runs at a time. It is a pad stop like the
 * place cards (no `data-outbound`), and About carries the same address.
 */
export function spinOffCardTemplate(spinOff: SpinOff): string {
  return `
    <a class="euc-start euc-start--out euc-start--${spinOff.id}" data-start-out="spin-off" href="${spinOff.url}" rel="noopener">
      <span class="euc-start__art">
        <svg class="euc-start__picture" viewBox="0 0 20 16" aria-hidden="true" focusable="false">
          ${SPIN_OFF_PICTURES[spinOff.id]}
        </svg>
      </span>
      <span class="euc-start__words">
        <span class="euc-start__kicker">Spin-off</span>
        <span class="euc-start__place">${spinOff.title}</span>
        <span class="euc-start__note">${spinOff.note}</span>
      </span>
    </a>`;
}

/**
 * The "Ride online" banner (2.0.0): one wide link to EUC Thrills Online, a
 * separate game on another host. It keeps the city cards' contract (a plain
 * same-tab `<a>`, so Thrills unloads, and a pad stop) but is neither a city
 * card nor a mode tile: its own class, its own violet, a globe, and an arrow
 * out of a box beside "opens the online game", which say that it leaves.
 */
export function onlineBannerTemplate(): string {
  const { url, title, line, note } = PROVENANCE.online;
  return `
    <a class="euc-online" data-start-out="online" href="${url}" rel="noopener">
      <svg class="euc-online__globe" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 2.6 4.3 5.6 4.3 9S15 18.4 12 21c-3-2.6-4.3-5.6-4.3-9S9 5.6 12 3z"/></svg>
      <span class="euc-online__words">
        <span class="euc-online__name">${title}</span>
        <span class="euc-online__line">${line}</span>
      </span>
      <span class="euc-online__note">${note}</span>
      <svg class="euc-online__out" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M10 5H5v14h14v-5M14 4h6v6M20 4l-9 9"/></svg>
    </a>`;
}

/** The banner's note where this browser cannot run the online game (2.0.1). */
export const ONLINE_MISSING_NOTE = 'Needs a newer browser';

/**
 * What the banner opens instead of leaving, only where `lacksWebGpu` says so
 * (2.0.1). A title subpanel like Track Day's, with the same three ways back.
 * "Try anyway" is the banner's own plain link: the check can be wrong.
 */
export function onlineNoticeTemplate(): string {
  const { url, title } = PROVENANCE.online;
  return `
<div class="euc-menu__panel" role="dialog" aria-modal="true" aria-labelledby="euc-online-heading" aria-describedby="euc-online-text">
  <h2 class="euc-menu__title" id="euc-online-heading">${title}</h2>
  <div class="euc-online-notice" id="euc-online-text">
    <p>The online game needs WebGPU, a graphics feature this browser does not offer.</p>
    <p>Update your browser or use the Spawn app. On an iPhone or iPad, updating iOS updates every browser.</p>
  </div>
  <div class="euc-menu__actions">
    <button type="button" class="euc-button euc-button--primary" data-menu="online-back" data-focus-first>Back</button>
    <a class="euc-button euc-button--quiet" data-start-out="online" href="${url}" rel="noopener">Try anyway</a>
  </div>
</div>`;
}

/**
 * Each title mode's picture (1.4.1, the owner's pick of the mode-tile
 * mockups): a small stroked icon before the mode's name, in the mode's own
 * accent colour (`game.css`, `--mode-accent`), so the modes read as things to
 * play beside the bright place cards without competing with them. Generic
 * shapes, `aria-hidden`, so a tile's name is still its words.
 */
const MODE_ICONS: Readonly<Record<string, string>> = Object.freeze({
  // Two riders side by side.
  couch: '<circle cx="8" cy="8" r="3"/><path d="M2.5 20c0-3.2 2.4-5.5 5.5-5.5s5.5 2.3 5.5 5.5"/>'
    + '<circle cx="16.5" cy="8" r="3"/><path d="M11 20c0-3.2 2.4-5.5 5.5-5.5S22 16.8 22 20"/>',
  // A stopwatch.
  challenge: '<circle cx="12" cy="13.5" r="7"/><path d="M12 13.5V9.5M9.5 2.5h5M12 2.5v4M18.2 6.8l1.6-1.6"/>',
  // A flag on its pole.
  'track-day': '<path d="M5 21.5V3.5M5 4h13l-2.5 4.5L18 13H5"/>',
  // A spin arrow.
  'trick-run': '<path d="M5 15.5a7.5 7.5 0 1 1 2.6 4.6"/><path d="M4 21v-5.5h5.5"/>',
  // A paddle.
  knockabout: '<circle cx="9.5" cy="9.5" r="6"/><path d="M14 14l6.5 6.5"/>',
  // A siren light.
  chase: '<path d="M6.5 18.5v-5a5.5 5.5 0 0 1 11 0v5M4.5 18.5h15v3h-15zM12 2.5V5M3.8 6l1.8 1.8M20.2 6l-1.8 1.8"/>',
  // A map pin.
  routes: '<path d="M12 21.5s-6.5-6.2-6.5-11.5a6.5 6.5 0 0 1 13 0c0 5.3-6.5 11.5-6.5 11.5z"/><circle cx="12" cy="10" r="2.3"/>',
});

function modeIcon(menu: string): string {
  return `<svg class="euc-mode__icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">${MODE_ICONS[menu]}</svg>`;
}

const TITLE_TEMPLATE = `
<div class="euc-menu__panel euc-title" role="dialog" aria-modal="true" aria-labelledby="euc-title-heading">
  <div class="euc-title__head">
    <h1 class="euc-menu__title" id="euc-title-heading">EUC&nbsp;<span class="accent">THRILLS</span></h1>
    <p class="euc-menu__tagline">One wheel. Total freedom. Ride anywhere.</p>
  </div>
  <div class="euc-title__solo">
  <p class="euc-title__group-head euc-title__solo-head" id="euc-title-solo">Ride solo</p>
  <div class="euc-title__starts" role="group" aria-labelledby="euc-title-solo">${startCardTemplate('start', 'town', 'Start ride', 'town')}${startCardTemplate('start-place', 'wharf', STAGE_KICKERS.euclaude, 'euclaude')}${startCardTemplate('start-place', 'yard', STAGE_KICKERS.skatepark, 'skatepark')}
  </div>
  </div>
  <div class="euc-title__online" role="group" aria-labelledby="euc-title-online">
    <p class="euc-title__group-head euc-title__online-head" id="euc-title-online">Ride online</p>${onlineBannerTemplate()}
  </div>
  <div class="euc-title__ways">
  <p class="euc-title__group-head euc-title__ways-head" id="euc-title-ways">More ways to ride</p>
  <div class="euc-title__modes" role="group" aria-labelledby="euc-title-ways">
    <button type="button" class="euc-button euc-mode" data-menu="couch" hidden>
      <span class="euc-button__label">${modeIcon('couch')}2–4 Players</span>
      <span class="euc-button__note">Up to four riders, same screen</span>
    </button>
    <button type="button" class="euc-button euc-mode" data-menu="challenge">
      <span class="euc-button__label">${modeIcon('challenge')}Time trial</span>
      <span class="euc-button__note">Race the clock through the checkpoints</span>
    </button>
    <button type="button" class="euc-button euc-mode" data-menu="track-day">
      <span class="euc-button__label">${modeIcon('track-day')}Track Day</span>
      <span class="euc-button__note">Choose a track. Your best lap rides with you</span>
    </button>
    <button type="button" class="euc-button euc-mode" data-menu="trick-run">
      <span class="euc-button__label">${modeIcon('trick-run')}Trick Run</span>
      <span class="euc-button__note">${trickRunNote(VENUE_LABELS[TRICK_RUN_DESTINATION])}</span>
    </button>
    <button type="button" class="euc-button euc-mode" data-menu="knockabout">
      <span class="euc-button__label">${modeIcon('knockabout')}Knockabout</span>
      <span class="euc-button__note">Swing a paddle at everything you pass</span>
    </button>
    <button type="button" class="euc-button euc-mode" data-menu="chase">
      <span class="euc-button__label">${modeIcon('chase')}Police chase</span>
      <span class="euc-button__note">Stay ahead of Officer Dorkins for five minutes</span>
    </button>
    <button type="button" class="euc-button euc-mode" data-menu="routes">
      <span class="euc-button__label">${modeIcon('routes')}Fresh route</span>
      <span class="euc-button__note">Generate a brand-new town to ride</span>
    </button>${ULTRA_UTILITY}
  </div>
  </div>
  <div class="euc-title__cities" role="group" aria-labelledby="euc-title-cities">
    <p class="euc-title__group-head euc-title__cities-head" id="euc-title-cities">Other cities, solo</p>
    <div class="euc-title__city-row">${PROVENANCE.spinOffs.map(spinOffCardTemplate).join('')}
    </div>
  </div>
  <div class="euc-title__foot">
  ${riderChipTemplate()}
  ${titleCreditTemplate()}
  </div>
</div>
`;

/**
 * Track selection is a title subpanel: opening or cancelling it never loads a
 * world. Since 1.4.1 each track is a place card like the title's
 * (`.euc-start`: picture, kicker, name, note) in its own colour, so the two
 * tracks read as places to go rather than as two more grey buttons: BelVar
 * Circuit in Track Day's green with the chequered flag, Switchback Park in
 * hillside ochre with its pines. The hooks (`data-menu="lap-venue"`,
 * `data-venue`) are unchanged.
 */
function tracksTemplate(): string {
  const words: Record<typeof TRACK_VENUE_IDS[number], { readonly kicker: string; readonly note: string }> = {
    track: { kicker: 'Paved circuit', note: 'Flowing corners and fast laps' },
    switchback: { kicker: 'Hillside jump park', note: 'Drops, jumps and tight turns' },
  };
  return `
<div class="euc-menu__panel" role="dialog" aria-modal="true" aria-labelledby="euc-tracks-heading">
  <h2 class="euc-menu__title" id="euc-tracks-heading">Track Day</h2>
  <p class="euc-menu__tagline">Choose your track. Your best lap rides with you.</p>
  <div class="euc-tracks" role="group" aria-label="Tracks">
    ${TRACK_VENUE_IDS.map((venue) => `
    <button type="button" class="euc-start euc-start--lap-${venue}" data-menu="lap-venue" data-venue="${venue}">
      <span class="euc-start__art" data-note="start-art">${startPicture(venue)}</span>
      <span class="euc-start__words">
        <span class="euc-start__kicker" data-note="start-kicker">${words[venue].kicker}</span>
        <span class="euc-start__place" data-note="start-place">${VENUE_LABELS[venue]}</span>
        <span class="euc-start__note" data-note="start-note">${words[venue].note}</span>
      </span>
    </button>`).join('')}
  </div>
  <div class="euc-menu__actions">
    <button type="button" class="euc-button euc-button--quiet" data-menu="tracks-back">Back</button>
  </div>
</div>`;
}

/**
 * What each rider is, in words and in a picture.
 *
 * **Kept here rather than in `data/riders.ts` on purpose**, and it is the same
 * split this file already makes for the fresh-route panel: the *roster* — who
 * exists, what they are called, what colour they are — is a fact about the game
 * and lives in `data/`; a sentence and a portrait are words and pictures, and
 * there is exactly one screen they appear on.
 *
 * The portraits are inline SVG. Nothing in this UI has ever shipped an image
 * and this does not start: an SVG costs no request, scales to any card, and
 * respects the colour tokens, where a PNG would be a build asset, a hashed
 * filename, and a second thing to keep in step with the geometry it depicts.
 * They are `aria-hidden` because the name beside them already says who it is —
 * a portrait that announces itself reads the character's name twice.
 */
/**
 * Where her mark sits on her card, in the portraits' own 96 × 96 units.
 *
 * The height is *derived* from the artwork's pixels and never typed, which is
 * the whole point: `MV_LOGO_ASSET_PACK`'s README forbids stretching the mark
 * in X against Y, and a hand-typed height is a stretch waiting for somebody to
 * change the width. Fifteen units wide is as much as the card's chest has —
 * the collar is at 68 and the shoulders end at 82 — so it starts at 64 and
 * runs to 81.9, which is the last unit of suit there is.
 */
const MV_CARD_MARK = (() => {
  const width = 17;
  return {
    x: (96 - width) / 2,
    y: 75,
    width,
    height: Number(((width * MV_LOGO_HEIGHT) / MV_LOGO_WIDTH).toFixed(2)),
  };
})();

/**
 * Where Wheel in Motion's mark sits on his card, in the same 96 × 96 units —
 * M28 Phase 0, on `MV_CARD_MARK`'s rule: the height is derived from the
 * artwork's pixels and never typed, because a hand-typed height is a stretch
 * waiting for somebody to change the width. His mark is wide (2.27 : 1 against
 * hers at 1.2 : 1), so it spans the jersey's chest rather than sitting on a
 * collar: 26 units wide across a torso that runs 18–78, centred, at the height
 * the target render prints it — below the collar, above the belly.
 */
const WIM_CARD_MARK = (() => {
  const width = 26;
  return {
    x: (96 - width) / 2,
    y: 79,
    width,
    height: Number(((width * WIM_LOGO_HEIGHT) / WIM_LOGO_WIDTH).toFixed(2)),
  };
})();

const RIDER_CARDS: Readonly<Record<PlayableCharacterId, { blurb: string; portrait: string }>> = {
  'cool-rider': {
    blurb: 'Black moto gear, reflective blue, full-face lid. '
      + 'Rides like he has nothing to prove.',
    portrait: `
      <svg viewBox="0 0 96 96" class="euc-rider-card__art" aria-hidden="true" focusable="false">
        <path d="M20 58c0-19 12-31 28-31s28 12 28 31c0 6-2 11-5 14H25c-3-3-5-8-5-14z"
              fill="#50555e"/>
        <path d="M23 52c3-14 12-22 25-22s22 8 25 22c-6-4-15-6-25-6s-19 2-25 6z"
              fill="#5c626c"/>
        <path d="M26 55c4-4 12-7 22-7s18 3 22 7c-1 7-3 11-6 13H32c-3-2-5-6-6-13z"
              fill="#22252b"/>
        <path d="M28 56c4-3 11-5 20-5s16 2 20 5c-1 5-2 8-4 9H32c-2-1-3-4-4-9z"
              fill="#2f7fe8" opacity="0.92"/>
        <path d="M18 76c6-5 17-8 30-8s24 3 30 8v6H18z" fill="#474b53"/>
        <path d="M30 74c5-2 11-3 18-3s13 1 18 3l-2 8H32z" fill="#2f7fe8"/>
      </svg>`,
  },
  trollina: {
    blurb: 'Wild magenta hair, a skater dress over black tights, knee pads and a grin. '
      + 'Started life as a joke drawing and refused to leave.',
    portrait: `
      <svg viewBox="0 0 96 96" class="euc-rider-card__art" aria-hidden="true" focusable="false">
        <ellipse cx="48" cy="34" rx="27" ry="24" fill="#e0389f"/>
        <g stroke="#e0389f" stroke-width="3.4" stroke-linecap="round" fill="none">
          <path d="M48 28 42 5M48 28 58 7M48 28 30 9M48 28 70 12M48 28 20 22M48 28 82 25"/>
          <path d="M48 32 14 36M48 32 84 42M48 32 17 52M48 32 81 56M48 36 26 64M48 36 72 66"/>
        </g>
        <path d="M28 44c0-12 8.5-21 20-21s20 9 20 21c0 14-8.5 24-20 24s-20-10-20-24z"
              fill="#c08e6e"/>
        <path d="M27 44c1-13 9.5-22 21-22s20 9 21 22c-4-8-11-12-21-12s-17 4-21 12z"
              fill="#e0389f"/>
        <ellipse cx="39.5" cy="46" rx="6.6" ry="8" fill="#f4efe6"/>
        <ellipse cx="56.5" cy="46" rx="6.6" ry="8" fill="#f4efe6"/>
        <ellipse cx="41" cy="47" rx="3" ry="4" fill="#241f22"/>
        <ellipse cx="55" cy="47" rx="3" ry="4" fill="#241f22"/>
        <ellipse cx="42" cy="45" rx="1.1" ry="1.4" fill="#f4f7fb"/>
        <ellipse cx="56" cy="45" rx="1.1" ry="1.4" fill="#f4f7fb"/>
        <path d="M31 36c2-2 5-3 8-2M65 36c-2-2-5-3-8-2" stroke="#241f22"
              stroke-width="2.4" stroke-linecap="round" fill="none"/>
        <path d="M40 58c2.5 4.5 13.5 4.5 16 0c-2 1.4-14 1.4-16 0z" fill="#241f22"/>
        <path d="M40 58c3 4 13 4 16 0" stroke="#241f22" stroke-width="2.6"
              stroke-linecap="round" fill="none"/>
        <path d="M20 84c4-8 9-13 15-15l4 5h18l4-5c6 2 11 7 15 15z" fill="#c22c8a"/>
        <path d="M36 76h24l1.6 4H34.4z" fill="#2c2e34"/>
      </svg>`,
  },
  /**
   * Red Rider — M19, and built from Cool Rider's portrait rather than a new
   * drawing, because they are the same silhouette: a full-face lid over a
   * visor over shoulders. What separates them on a card is what separates them
   * at 30 m — the colour field, and the black harness across the chest.
   *
   * **His name is deliberately not drawn into the art**, although the reference
   * plate on his wheel carries it and the plan first said it would go here.
   * The card already renders "Red Rider" in the name span two lines below, and
   * this file's own rule is the one that settles it: a portrait that announces
   * itself reads the character's name twice. The legible wordmark is therefore
   * the name element that was always going to be there.
   *
   * His bolted nameplate was then drawn here as a wordless *badge*, and removed
   * again after looking at it: with nothing to attach to it floated below his
   * shoulder like a sticker, and neither of the portraits above carries a
   * detached element. The plate belongs on the machine it is bolted to, which
   * is where Phase 3 puts it. What stands in for it here is the harness buckle
   * on his chest — connected, and the same piece of hardware his rig carries in
   * three dimensions.
   *
   * The colours are the authored albedos from `BLOCKOUT_COLOURS.redRider*`,
   * exactly as the two cards above use theirs. A card is lit by nothing and a
   * rider is lit by the sun, so these will read a little deeper here than on
   * the wheel — which is the right direction, and the same discrepancy the
   * other two portraits have always carried.
   */
  'red-rider': {
    blurb: 'Gloss red lid, dark visor, red over black armour, and a wheel he built to match. '
      + 'A real rider, in the game because he asked.',
    portrait: `
      <svg viewBox="0 0 96 96" class="euc-rider-card__art" aria-hidden="true" focusable="false">
        <path d="M18 76c6-5 17-8 30-8s24 3 30 8v6H18z" fill="#ba262b"/>
        <path d="M31 71 47 82M65 71 49 82" stroke="#26282e" stroke-width="4.6"
              stroke-linecap="round" fill="none"/>
        <rect x="41" y="78" width="14" height="6" rx="1.6" fill="#26282e"/>
        <path d="M20 58c0-19 12-31 28-31s28 12 28 31c0 6-2 11-5 14H25c-3-3-5-8-5-14z"
              fill="#ba262b"/>
        <path d="M23 52c3-14 12-22 25-22s22 8 25 22c-6-4-15-6-25-6s-19 2-25 6z"
              fill="#d4333a"/>
        <path d="M26 55c4-4 12-7 22-7s18 3 22 7c-1 7-3 11-6 13H32c-3-2-5-6-6-13z"
              fill="#101216"/>
        <path d="M28 56c4-3 11-5 20-5s16 2 20 5c-1 5-2 8-4 9H32c-2-1-3-4-4-9z"
              fill="#1b1d22"/>
        <path d="M30 58c4-2 10-3.4 18-3.4S62 56 66 58c-1 1.6-2 2.6-3.4 3.2-4-1.6-9-2.4-14.6-2.4
                 s-10.6.8-14.6 2.4C32 60.6 31 59.6 30 58z" fill="#2f343d"/>
        <path d="M27 68c5 2.6 12.6 4 21 4s16-1.4 21-4c-.8 2.4-1.8 4-3 5H30c-1.2-1-2.2-2.6-3-5z"
              fill="#d4333a"/>
      </svg>`,
  },
  /**
   * Adonisb2 — M22, the fourth card, and this `Record` doing its declared job:
   * the compiler refused the widened `PlayableCharacterId` until this entry
   * existed (`docs/PLANS.md` §22.5).
   *
   * Built from the same head-and-shoulders silhouette as the two helmeted
   * cards above, because he shares it — a full-face lid over a visor over
   * shoulders. What separates him at 30 m is what separates him here: the
   * black field, the neon-green striping, and a **pale mirrored visor** where
   * every other card's visor is dark. The visor's diagonal streaks are the
   * card's shorthand for "mirror" the way Red Rider's sheen band is his
   * shorthand for "smoke". The backpack straps sit a step darker than the
   * jacket — black webbing on black kit, which is what the photograph shows,
   * so the card does not invent contrast the rider does not have.
   *
   * **His name is not drawn into the art** — Red Rider's entry above records
   * why (a portrait that announces itself reads the name twice), and the
   * legible wordmark §22.5 requires is the name span two lines below the
   * portrait, rendering the spelling he typed. The colours are the authored
   * albedos from `BLOCKOUT_COLOURS.adonisb2*`, reading a little deeper on an
   * unlit card exactly as the three portraits above do.
   */
  adonisb2: {
    blurb: 'Black kit under big neon-green guards, a mirrored visor, and a wheel that glares back. '
      + 'A real rider, in the game so he could share it.',
    portrait: `
      <svg viewBox="0 0 96 96" class="euc-rider-card__art" aria-hidden="true" focusable="false">
        <path d="M18 76c6-5 17-8 30-8s24 3 30 8v6H18z" fill="#2b2d31"/>
        <path d="M31 71 47 82M65 71 49 82" stroke="#46474b" stroke-width="4.6"
              stroke-linecap="round" fill="none"/>
        <path d="M20 58c0-19 12-31 28-31s28 12 28 31c0 6-2 11-5 14H25c-3-3-5-8-5-14z"
              fill="#34373d"/>
        <path d="M23 52c3-14 12-22 25-22s22 8 25 22c-6-4-15-6-25-6s-19 2-25 6z"
              fill="#3f434a"/>
        <path d="M36 32l3.4 9M60 32l-3.4 9" stroke="#6fc814" stroke-width="3.4"
              stroke-linecap="round" fill="none"/>
        <path d="M26 55c4-4 12-7 22-7s18 3 22 7c-1 7-3 11-6 13H32c-3-2-5-6-6-13z"
              fill="#9cabb9"/>
        <path d="M28 56c4-3 11-5 20-5s16 2 20 5c-1 5-2 8-4 9H32c-2-1-3-4-4-9z"
              fill="#b9c7d3"/>
        <path d="M35 56l7 11M45 55l7 12" stroke="#e2ecf3" stroke-width="2.6"
              stroke-linecap="round" opacity="0.85" fill="none"/>
        <path d="M26 53c4.4-4 12.6-6.4 22-6.4s17.6 2.4 22 6.4" stroke="#6fc814"
              stroke-width="3" stroke-linecap="round" fill="none"/>
        <path d="M27 68c5 2.6 12.6 4 21 4s16-1.4 21-4c-.8 2.4-1.8 4-3 5H30c-1.2-1-2.2-2.6-3-5z"
              fill="#6fc814"/>
      </svg>`,
  },
  /**
   * Maribel Vargas — M23, the fifth card, and the first one drawn from a
   * reference that is itself already in this game's visual language: the owner
   * had a low-poly render made of her, and it agrees with her photographs on
   * every point that matters here.
   *
   * Three things separate her at a glance. **The visor is bright cyan and
   * mirrored** where Cool Rider's is deep blue and Red Rider's is smoked — the
   * loudest single element she has. **The accents are asymmetric**: aqua on
   * one side, coral on the other, which no other card does and which is the
   * detail her friends would name first. And **her own mark sits on the
   * collar** (below).
   *
   * **The ponytail is not here, and it was — removed on the owner's look at
   * the finished card.** It is still hers and still committed for the rig in
   * Phase A1, where a head seen from six angles has somewhere to put it; on a
   * front-facing emblem it can only hang off the side of the shell, and at
   * this size a brown shape beside a dark helmet reads as a smudge rather than
   * as hair. The card's three-shape budget was already spent on the silhouette,
   * the visor and the mark — this is that rule collecting.
   *
   * **Viewer-left is her right, and the sides are not decorative.** Aqua sits
   * at her right hand and coral at her left, on her suit and on her knee
   * guards, so a portrait facing the viewer wears aqua on the left of the
   * image (`docs/PLANS.md` §23.2 — the brief's "left" is viewer-relative and
   * flipping it would mirror a real person). Phase A1 carries the same
   * handedness into three dimensions, where it becomes −X and +X.
   *
   * **Nothing purple is drawn here, although her swatch is purple**, and that
   * is the honest version rather than an oversight: the violet is her
   * *machine* — the pads on her wheel and the mark she rides under — and the
   * card wears it as the border, the swatch dot and the "Riding now" pill,
   * where it identifies her without claiming she wears a colour she does not.
   * The values below are measured off the render rather than picked by eye,
   * and Phase A1 authors the albedos the sun actually falls on.
   *
   * **The mark on her chest is her own logo, with her permission** — the
   * grinning devil over the M and the V she rides under, which she confirmed
   * and then sent a clean copy of unprompted (`docs/PLANS.md` §23.5,
   * `NOTICE.md`). It replaced
   * an invented white chevron that was standing in for the brand wings on the
   * real suit, and it is the better mark for the same reason it is the safer
   * one: it is hers.
   *
   * **It is her file, not a drawing of one — and that replaced a drawing that
   * had been defended here at length.** Two paragraphs used to stand in this
   * spot explaining why the card carried the monogram half of her lockup, hand
   * drawn as two strokes, because at 120 px on a card and 58 px on a phone the
   * devil's head resolves to a purple smudge while the M's zigzag survives all
   * the way down. That reasoning is still true and no longer decides anything:
   * `MV_LOGO_ASSET_PACK` is the authority the owner declared, it forbids
   * drawing the M from scratch anywhere, and `AGENTS.md` carries the rule. So
   * the card shows the same PNG the suit, the back and the wheel show — the
   * `<image>` below is `src/data/mvLogoAsset.ts`, byte for byte.
   *
   * **The smudge is real and it is the price.** At this size the head is about
   * seven pixels of purple. The alternative is a shape of ours wearing her
   * colours on the screen that names her, and the owner has now twice called
   * that unacceptable. It also fixes the thing he did not have to argue: the
   * V under the M is *hers*, at her proportions, without anybody having to
   * check whether we got the middle's plunge the right way up — which a first
   * pass here did not, and which he caught with *"what about the V under the
   * M?"*
   *
   * Her name is rendered by the name span below the portrait rather than drawn
   * into the art — the rule Red Rider's entry above established.
   *
   * **The loose hair arrived with Phase A1b**, and it belongs on the card for
   * the reason it belongs on the character: it is the identity that survives
   * being small. A helmet is a dark oval on every rider in this game, and hers
   * is the only one with a light mass falling either side of it — which is
   * exactly the read a 96-pixel emblem has room for. Two authored values, the
   * same pair the mesh carries: dark at the crown, ashy at the ends.
   */
  'maribel-vargas': {
    blurb: 'Black race leathers, a mirrored blue visor, aqua one side and pink the other, '
      + 'on a purple wheel. A real racer, in the game because she asked.',
    portrait: `
      <svg viewBox="0 0 96 96" class="euc-rider-card__art" aria-hidden="true" focusable="false">
        <path d="M26 40c-8 10-12 26-11 42h13c-2-16 0-30 5-39z" fill="#4c3e35"/>
        <path d="M70 40c8 10 12 26 11 42H68c2-16 0-30-5-39z" fill="#4c3e35"/>
        <path d="M15.4 68c-.4 5-.5 10-.4 14h13c-.5-4-.7-9-.6-14z" fill="#c0b6a5"/>
        <path d="M80.6 68c.4 5 .5 10 .4 14h-13c.5-4 .7-9 .6-14z" fill="#c0b6a5"/>
        <path d="M18 76c6-5 17-8 30-8s24 3 30 8v20H18z" fill="#2f3238"/>
        <path d="M20 58c0-19 12-31 28-31s28 12 28 31c0 6-2 11-5 14H25c-3-3-5-8-5-14z"
              fill="#23262b"/>
        <path d="M23 52c3-14 12-22 25-22s22 8 25 22c-6-4-15-6-25-6s-19 2-25 6z"
              fill="#2e323a"/>
        <path d="M26 55c4-4 12-7 22-7s18 3 22 7c-1 7-3 11-6 13H32c-3-2-5-6-6-13z"
              fill="#14161a"/>
        <path d="M28 56c4-3 11-5 20-5s16 2 20 5c-1 5-2 8-4 9H32c-2-1-3-4-4-9z"
              fill="#1b9ae0"/>
        <path d="M30 58c4-2 10-3.4 18-3.4S62 56 66 58c-1 1.6-2 2.6-3.4 3.2-4-1.6-9-2.4-14.6-2.4
                 s-10.6.8-14.6 2.4C32 60.6 31 59.6 30 58z" fill="#58d8fb"/>
        <path d="M27 68c5 2.6 12.6 4 21 4s16-1.4 21-4c-.8 2.4-1.8 4-3 5H30c-1.2-1-2.2-2.6-3-5z"
              fill="#24272c"/>
        <path d="M18.6 75.6c6-4.6 16.6-7.4 29.4-7.4v6.2c-11.6 0-21.8 2.4-27.6 5.8z"
              fill="#4fd6cf"/>
        <path d="M77.4 75.6c-6-4.6-16.6-7.4-29.4-7.4v6.2c11.6 0 21.8 2.4 27.6 5.8z"
              fill="#e8446a"/>
        <image href="data:image/png;base64,${MV_LOGO_PNG_BASE64}"
               x="${MV_CARD_MARK.x}" y="${MV_CARD_MARK.y}"
               width="${MV_CARD_MARK.width}" height="${MV_CARD_MARK.height}"
               preserveAspectRatio="xMidYMid meet"/>
      </svg>`,
  },
  /**
   * Wheel in Motion — M28, the sixth card, and the `Record` doing its job a
   * third time: the compiler refused the widened `PlayableCharacterId` until
   * this entry existed (`docs/PLANS.md` §28.7).
   *
   * Three shapes, decided at 58 px — the size a phone card gets. **The lid
   * is the road shell the helmeted cards share, in his blue with a yellow
   * chin bar** over a dark visor: Phase 1 drew an off-road lid here — peak,
   * goggles, an orange chin bar — and the owner's look pass (2026-09-01)
   * struck it with the rider's ("a normal helmet like the other characters",
   * "don't use orange on helmet"); orange is his wheel's. Blue over yellow on
   * the head is his colour pair before a letter is read. **The jersey is blue
   * over yellow** — the two saturated hues the reference photograph and the
   * target render agree on, with the yellow arriving as shoulder panels the
   * way the print does, and the two pack straps over them, so the card is
   * not a blue card with a yellow stripe painted on. **And his mark sits on
   * the chest**, as an `<image>` of `src/data/wimLogoAsset.ts`, byte for
   * byte — the second use of the rights-boundary exception `DESIGN.md` §9d
   * records for artwork this project may not redraw, for the reason it was
   * recorded: the brief forbids a drawing of it, and a portrait of him
   * without it is a portrait of a blue helmet.
   *
   * The visor is the dark mirror the photograph shows (`docs/PLANS.md`
   * §28.2's lens rule), with one cool sheen across it, because the card is a
   * portrait of the rider the chooser puts on the wheel and the two must
   * agree. The mark's white plate is the artwork's own ground and not
   * something added here. Nothing drawn is a letter, and his name is
   * rendered by the name span below the portrait, the rule Red Rider's entry
   * established. The colours are the authored albedos
   * `BLOCKOUT_COLOURS.wheelInMotion*` — one blue for jersey, shell and
   * trousers, the yellow, the gear black, the visor.
   */
  'wheel-in-motion': {
    blurb: 'Blue lid with yellow stripes and a yellow chin over a dark visor, a blue-and-yellow jersey '
      + 'with his mark on the chest, blue trousers and white knee armour. A real rider with a channel, in the game by permission.',
    portrait: `
      <svg viewBox="0 0 96 96" class="euc-rider-card__art" aria-hidden="true" focusable="false">
        <path d="M18 76c6-5 17-8 30-8s24 3 30 8v20H18z" fill="#1490dc"/>
        <path d="M18 76c4-3.4 9.6-6 16.6-7.2L30 96H18z" fill="#fad414"/>
        <path d="M78 76c-4-3.4-9.6-6-16.6-7.2L66 96h12z" fill="#fad414"/>
        <path d="M29.4 70.8c1.6-.8 3.2-1.4 5-1.9L32.6 96H28z" fill="#2e3136"/>
        <path d="M66.6 70.8c-1.6-.8-3.2-1.4-5-1.9L63.4 96H68z" fill="#2e3136"/>
        <path d="M20 58c0-19 12-31 28-31s28 12 28 31c0 6-2 11-5 14H25c-3-3-5-8-5-14z" fill="#1490dc"/>
        <path d="M23 52c3-14 12-22 25-22s22 8 25 22c-6-4-15-6-25-6s-19 2-25 6z" fill="#3ba6ea"/>
        <path d="M28.5 50.5L43.5 33.5h3.5L32.5 50.5z" fill="#fad414"/>
        <path d="M67.5 50.5L52.5 33.5H49L63.5 50.5z" fill="#fad414"/>
        <path d="M26 55c4-4 12-7 22-7s18 3 22 7c-1 7-3 11-6 13H32c-3-2-5-6-6-13z" fill="#2b343c"/>
        <path d="M28 56c4-3 11-5 20-5s16 2 20 5c-1 5-2 8-4 9H32c-2-1-3-4-4-9z" fill="#3a4652"/>
        <path d="M30 57.4c3.6-1.8 8.4-2.8 14-2.8h2.4L36.6 65H32c-1.2-1-2-2.6-2-4.2z"
              fill="#6b8c96" opacity="0.6"/>
        <path d="M26.4 66.4c5.4 3 13 4.8 21.6 4.8s16.2-1.8 21.6-4.8c-.6 2.4-1.6 4.2-3.2 5.6H29.6
                 c-1.6-1.4-2.6-3.2-3.2-5.6z" fill="#fad414"/>
        <rect x="44" y="67.8" width="8" height="3" rx="1" fill="#2e3136"/>
        <image href="data:image/png;base64,${WIM_LOGO_PNG_BASE64}"
               x="${WIM_CARD_MARK.x}" y="${WIM_CARD_MARK.y}"
               width="${WIM_CARD_MARK.width}" height="${WIM_CARD_MARK.height}"
               preserveAspectRatio="xMidYMid meet"/>
      </svg>`,
  },
  /**
   * The Drunkard — M29 Phase 0, the seventh card, and the `Record` doing its
   * job a fourth time: the compiler refused the widened `PlayableCharacterId`
   * until this entry existed (`docs/PLANS.md` §29.8).
   *
   * Three shapes, decided at 58 px. **The hat** is the whole identity: an
   * amber crown under a darker peak with a can strapped to each side, cream
   * at the top where the foam would be, and the two drinking tubes drawn as
   * arcs from the cans to the mouth, meeting under the peak — the beer-hat
   * silhouette reads before any detail does. **The shades and the grin**:
   * dark lenses with a bridge and one glint each rather than a band, because
   * a dark slab across a face is a blindfold (the cop's lens rule, §29.3
   * fact 9), over the widest grin on the roster. **The jersey** is amber over
   * cream shoulders with a brown waist band, and his mark — a hop cone,
   * drawn, three scale lines — sits on the chest where the print will put
   * it. No `<image>`: nothing on him is a right this project may not redraw,
   * so `DESIGN.md` §9d's exception stays used exactly twice.
   *
   * No brand, no lettering, no real can: the cans are amber cylinders with a
   * cream top band and nothing written on them. The colours are the card's
   * own; the albedos the sun falls on are `BLOCKOUT_COLOURS.drunkard*`.
   * **Phase 2 built the look and the card followed it**: the foam mound on
   * the crown, dripping onto the shell, turned out to be the hat's strongest
   * read in every capture, so the card's hat carries a cream cap with drips;
   * and the tubes are amber on the rider (the same ink as the shell), so
   * they are drawn a stop darker than the hat here rather than cream, which
   * on the rider they never were.
   */
  drunkard: {
    blurb: 'A two-can beer hat, three drinking tubes and a backpack full of the wrong drink. '
      + 'Not a real rider — the joke the comments kept asking for, kept off everybody who is.',
    portrait: `
      <svg viewBox="0 0 96 96" class="euc-rider-card__art" aria-hidden="true" focusable="false">
        <path d="M28 46c0-11 9-19 20-19s20 8 20 19c0 13-9 23-20 23S28 59 28 46z" fill="#d9a578"/>
        <path d="M24 44c2-14 11-22 24-22s22 8 24 22c-7-3-15-5-24-5s-17 2-24 5z" fill="#e8951f"/>
        <path d="M30 31c4-6 10-9 18-9s14 3 18 9c-2 1.5-3 4-4.5 3.5c-1.5-.5-1.5-3-3-2.5c-1.5.5-1 3-2.5 3
                 c-1.5 0-2-2.5-3.5-2.5s-2 2.5-3.5 2.5c-1.5 0-2-2.5-3.5-3c-1.5-.5-1.5 2-3 2.5c-1.5.5-2.5-2-4.5-3.5z"
              fill="#f3e2b8"/>
        <rect x="11" y="23" width="12" height="21" rx="2.5" fill="#e8951f"/>
        <rect x="11" y="23" width="12" height="4.5" rx="1.8" fill="#f3e2b8"/>
        <rect x="73" y="23" width="12" height="21" rx="2.5" fill="#e8951f"/>
        <rect x="73" y="23" width="12" height="4.5" rx="1.8" fill="#f3e2b8"/>
        <path d="M20 44c8-3 18-5 28-5s20 2 28 5c-1 3-3 4.5-5 4.5H25c-2 0-4-1.5-5-4.5z" fill="#b86a12"/>
        <path d="M17 44c0 12 13 19 30 21M79 44c0 12-13 19-30 21"
              stroke="#c8781a" stroke-width="2.2" stroke-linecap="round" fill="none"/>
        <rect x="30.5" y="50" width="15" height="9" rx="3" fill="#1f2126"/>
        <rect x="50.5" y="50" width="15" height="9" rx="3" fill="#1f2126"/>
        <rect x="45" y="52.6" width="6" height="2.2" rx="1" fill="#1f2126"/>
        <path d="M33.5 52.6c2-1.4 5-1.9 8-1.5M53.5 52.6c2-1.4 5-1.9 8-1.5"
              stroke="#9fb4c2" stroke-width="1.4" stroke-linecap="round" fill="none" opacity="0.7"/>
        <path d="M38.5 63.5c3 5.5 16 5.5 19 0c-2 2-17 2-19 0z" fill="#241f22"/>
        <path d="M18 78c6-5 17-8 30-8s24 3 30 8v18H18z" fill="#e8951f"/>
        <path d="M18 78c4-3.4 9.6-6 16.6-7.2L30 96H18z" fill="#f3e2b8"/>
        <path d="M78 78c-4-3.4-9.6-6-16.6-7.2L66 96h12z" fill="#f3e2b8"/>
        <rect x="18" y="91.5" width="60" height="4.5" fill="#7a4a12"/>
        <path d="M48 75.5c4 3 6.5 7 6.5 10.5c0 4-3 7.5-6.5 8.5c-3.5-1-6.5-4.5-6.5-8.5c0-3.5 2.5-7.5 6.5-10.5z"
              fill="#5f9a2c"/>
        <path d="M48 79v13M44 83.5l4 2 4-2M44 88.5l4 2 4-2"
              stroke="#3e6b1c" stroke-width="1.2" stroke-linecap="round" fill="none"/>
      </svg>`,
  },
  /**
   * FloWithZo — M34 Phase 0, the eighth card, and the `Record` doing its job a
   * fifth time: the compiler refused the widened `PlayableCharacterId` until
   * this entry existed (`docs/PLANS.md` §34.7).
   *
   * Three shapes, decided at 58 px, and no more — the compact tier now hands
   * a card about 49 px of height, so a card that needs a fourth read is a card
   * nobody reads. **The lid** is the identity: a rounded pewter dome with one
   * pale crown highlight and *no peak*, because what makes his helmet his on
   * the roster is that it is a smooth road shell where Wheel in Motion's is
   * striped and Cool Rider's is slabbed. **The visor** is the largest dark
   * mass on the card, ear to ear with one cool sheen across it, no band and no
   * bridge (a dark slab across a *face* is the cop's blindfold rule, §29.3
   * fact 9; a full-face lid has no face to hide). **The suit** is the silver
   * ground with the mid-grey panel under the chin and down the chest, and the
   * hem band at the card's bottom edge: **cyan on the card's left, gold on its
   * right**, which is cyan on *his right hip* and gold on his left — the rear
   * photograph's handedness, the same way round as the paint the look carries,
   * so the card and the rider never disagree (`docs/PLANS.md` §34.4;
   * `floWithZo.test.ts` holds the rider's side of it).
   *
   * **Four of those reads moved with the r1 gauntlet's confirmed findings**
   * (`flo-views/_scratch/gauntlet-r1-record.md`), because a card that shows a
   * rider the game no longer builds is a card that lies at 58 px: the dome is
   * a near-neutral pewter rather than a warm tan (1a/6a, the round's only
   * blocker); the visor sits lower, leaving the brow half the shell (1c); the
   * band under the chin is the panel grey and not the gear black, since the
   * near-black yoke was the second thing the chase camera got wrong (2a/6b);
   * and the hem band is a **sash at the hips with the front left plain**,
   * which is where the paint puts it now (4c).
   *
   * No `<image>` and no lettering: nothing on him is a mark this project may
   * not redraw, so `DESIGN.md` §9d's exception stays used exactly twice
   * (Maribel's logo and Wheel in Motion's). No manufacturer, no sponsor, no
   * number. The colours here are the card's own, at the albedo values
   * `BLOCKOUT_COLOURS.floWithZo*` carries.
   *
   * **Four more reads moved with the r2 gauntlet's confirmed findings**
   * (`flo-views/_scratch/gauntlet-r2-record.md`): the mid-grey tier is two
   * stops lighter, because the rendered vest measured 0.43 × the suit beside it
   * where PHOTO 1 gives 0.56–0.67 and a critic asked for the shoulder caps to
   * be deleted as charcoal (2b/2c); the visor's lower edge lifts so a
   * shell-coloured chin band reads under it, which is the helmet piece's
   * standing LOSE (1a); and the hem band is deeper on his right and stops short
   * of his left hip, which is the sash PHOTO 2 actually shows (6b/4d).
   *
   * **The blurb moved with them.** `tests/m22.spec.ts:113` measures it against
   * `CHARACTERS[].blurb` in `src/data/riders.ts`, so the two copies are one
   * string in two files; the word "bronze" outlived the colour by two rounds
   * and both now say **pewter**, which is what `0xa8a5a1` is.
   */
  'flo-with-zo': {
    blurb: 'Light silver race suit with a cyan band at the hip, a pewter full-face lid over a dark visor, '
      + 'and big white knee armour. A real racer, in the game by permission.',
    portrait: `
      <svg viewBox="0 0 96 96" class="euc-rider-card__art" aria-hidden="true" focusable="false">
        <path d="M20 48c0-15.5 12.5-27 28-27s28 11.5 28 27c0 16-12.5 28-28 28S20 64 20 48z"
              fill="#a8a5a1"/>
        <path d="M27 38c4-9 11-14 21-14s17 5 21 14c-6-5-13-8-21-8s-15 3-21 8z"
              fill="#d9d7d3" opacity="0.5"/>
        <path d="M23 48.5c7-5.5 43-5.5 50 0c-2 10.2-5.2 15.6-8 18.7H31C28.2 64.1 25 58.7 23 48.5z"
              fill="#3b4148"/>
        <path d="M27.6 51.1c5.4-2 11.6-3.1 18.4-3.2c-6.2 1.4-11.4 4-15.6 7.8c-1.2-1.4-2.1-3-2.8-4.6z"
              fill="#6b7a86" opacity="0.5"/>
        <path d="M15 96c1-10.4 14-17.4 33-17.4S80 85.6 81 96z" fill="#dcdad3"/>
        <path d="M36 79.6c3.6-1 7.6-1.6 12-1.6s8.4.6 12 1.6c-1.6 3.4-6 5.6-12 5.6s-10.4-2.2-12-5.6z"
              fill="#acaba5"/>
        <path d="M48 86.6c7 0 13 2.4 16.8 6.2l.6 3.2H30.6l.6-3.2c3.8-3.8 9.8-6.2 16.8-6.2z"
              fill="#acaba5"/>
        <rect x="18" y="89.6" width="20" height="6.4" fill="#1eb4cc"/>
        <rect x="60" y="91.6" width="17" height="4.4" fill="#dcae5c"/>
      </svg>`,
  },
  /**
   * Seal on a Wheel — M35 Phase 0, the ninth card, and the `Record` doing its
   * job a sixth time: the compiler refused the widened `PlayableCharacterId`
   * until this entry existed (`docs/PLANS.md` §35.8).
   *
   * **This is the first card that has to carry a wheel**, because he is the
   * first rider whose machine is half his identity from across a street: the
   * cyan-and-pink wheel is third in the brief's own fidelity order, above the
   * garment, the pack and the pads. So the 96-unit box is divided three ways —
   * the lid to 52, the body to 78, the wheel below it — rather than being the
   * bust every other card is.
   *
   * Three reads, decided at the size the compact tier actually hands the art
   * (2.4rem — about 38 px, so a unit here is four tenths of a pixel and
   * anything under four units is not a shape, it is a smudge):
   *
   *   - **The lid**, and it is the only tri-colour helmet on the roster: a red
   *     shell with a pale crown pair, a black brow band over a dark eye port,
   *     white angular flashes at the temples and a black chin bar under it.
   *     Area order **red > black > white**, which is what the photographs give
   *     and what keeps it from reading as a white helmet with red on it. The
   *     two fore-aft pinstripes the references show are 4.4 units here rather
   *     than the 1.8 they measure, because at 38 px the honest width is
   *     invisible and a pale crown patch is the read that survives.
   *   - **The body**, black to the shoulders with the **light-grey sweatshirt
   *     knotted at the waist** across it — the knot left of centre and a short
   *     tail falling past it, which is the one silhouette nobody else on this
   *     roster wears and the thing a viewer will name before the card does.
   *   - **The wheel**, a cyan slab with the pink bar across the flank — and it
   *     is the one read here that is knowingly *not* to scale, so a critic
   *     scoring the card against §35.2's proportions is not surprised. The
   *     references give a near-square body (**1.08 : 1**) standing 33–37 % of
   *     head-to-ground; this one is 30 × 17 units, **1.76 : 1**, and 19 % of
   *     the 89.5 units between the lid's crown and the ground. The lid spent
   *     that budget first: a figure at 5.7 helmet-heights would leave it 15.7
   *     of those units — 6 px at the compact tier, which cannot carry a
   *     five-colour blocking — so it takes 45, and the wheel gets the band
   *     left under the shoulders, drawn wide so the pink bar has a run rather
   *     than tall so the profile is right. **The balance is the references'**:
   *     cyan dominant, pink **0.25** of it by area, inside their 0.23–0.44
   *     rather than the target render's pink-heavier translation.
   *
   * No `<image>` and no lettering: nothing on him is a mark this project may
   * not redraw — no manufacturer, no sponsor, and not the small white chest
   * wordmark the photographs show, which `AGENTS.md`'s rule and M34's
   * `FLOWWITHZO` ruling both refuse on a real person's garment. So
   * `DESIGN.md` §9d's exception stays used exactly twice (Maribel's logo and
   * Wheel in Motion's). The colours here are the card's own, at the albedo
   * values `BLOCKOUT_COLOURS.seal*` and `machineSeal*` carry; the visor is
   * down, which is the deliberate departure from three photographs that all
   * have it up (§35.2).
   */
  'seal-on-a-wheel': {
    blurb: 'Black kit, a light-grey sweatshirt tied at the waist, a red-white-black full-face lid, a backpack '
      + 'and a cyan wheel trimmed hot pink. A real rider, in by permission.',
    portrait: `
      <svg viewBox="0 0 96 96" class="euc-rider-card__art" aria-hidden="true" focusable="false">
        <path d="M39 46h18v7c10 1 16 5 19 13l5 13q1 6-4 7t-7-5l-4-11-2 19H53l-5-10-5 10H32l-2-19-4 11q-2 6-7 5t-4-7l5-13c3-8 9-12 19-13z" fill="#464850"/>
        <path d="M26 28c0-12.2 9.9-21.5 22-21.5s22 9.3 22 21.5c0 12.6-9.9 23.5-22 23.5S26 40.6 26 28z"
              fill="#da3048"/>
        <rect x="41.4" y="7.4" width="4.4" height="17" rx="2.2" fill="#d0d8e3"/>
        <rect x="50.2" y="7.4" width="4.4" height="17" rx="2.2" fill="#d0d8e3"/>
        <path d="M27.2 25.4c12.6-3.4 28.6-3.4 41.6 0l-.6 4.8c-13.2-3.2-27.2-3.2-40.4 0z" fill="#44444d"/>
        <path d="M29.6 30.2c7.4-3.6 29.4-3.6 36.8 0c-1.4 7-3.8 11-6 13H35.6c-2.2-2-4.6-6-6-13z"
              fill="#292f39"/>
        <path d="M27.2 32.4l8.8 2.4-2.8 8c-2.8-2.6-4.8-6-6-10.4z" fill="#d0d8e3"/>
        <path d="M68.8 32.4l-8.8 2.4 2.8 8c2.8-2.6 4.8-6 6-10.4z" fill="#d0d8e3"/>
        <path d="M32 45.2c4.6 2.4 10 3.6 16 3.6s11.4-1.2 16-3.6c-2.6 4.4-8.6 7-16 7s-13.4-2.6-16-7z"
              fill="#44444d"/>

        <path d="M21.6 70.8c7.6-3 16.8-4.6 26.4-4.6s18.8 1.6 26.4 4.6l.9 5c-8.1-3.2-17.4-5-27.3-5
                 s-19.2 1.8-27.3 5z" fill="#dadce5"/>
        <path d="M40.6 67.4c3.1 0 5.2 2 5.2 4.6s-2.1 4.6-5.2 4.6s-5.2-2-5.2-4.6s2.1-4.6 5.2-4.6z"
              fill="#dadce5"/>
        <path d="M33.8 73.4l6.2 1.2-2.6 9.4-5.4-1.6z" fill="#dadce5"/>
        <rect x="33" y="79" width="30" height="17" rx="3.2" fill="#14aad8"/>
        <rect x="35.4" y="85.8" width="25.2" height="5" rx="1.8" fill="#e23086"/>
      </svg>`,
  },
  /**
   * Wyldist — M41. The shirt leads: a turquoise tropical field around a bare
   * chest V, under a red full-face lid. A few broad red flowers and pale wave
   * shapes survive the compact portrait; the small charcoal/red wheel is the
   * third read. The rear-only 50 decal is not invented on the front helmet,
   * and SMLS stays off the chooser. No embedded image or sponsor lettering.
   */
  wyldist: {
    blurb: 'Turquoise Hawaiian shirt open at the chest, a red 50 helmet and black cargos, '
      + 'on a charcoal wheel with red accents. A real rider, in by permission.',
    portrait: `
      <svg viewBox="0 0 96 96" class="euc-rider-card__art" aria-hidden="true" focusable="false">
        <path d="M38 45h20v13H38z" fill="#d9a17b"/>
        <path d="M27 62l-6 20q-2 6 3 7t7-5l7-18zM69 62l6 20q2 6-3 7t-7-5l-7-18z"
              fill="#d9a17b"/>
        <path d="M37 53l-12 8-4 13 13 4 3-7-2 19h26l-2-19 3 7 13-4-4-13-12-8-11 17z"
              fill="#079bc0"/>
        <path d="M40 53h16l-8 17z" fill="#d9a17b"/>
        <path d="M35 87h26l2 9H33z" fill="#42464c"/>
        <path d="M28 17c3-8 11-12 20-12s17 4 20 12l3 16-5 19-9 8H39l-9-8-5-19z"
              fill="#da3035"/>
        <path d="M29 28q19-10 38 0l-3 13H32z" fill="#252b30"/>
        <path d="M34 31q14-7 28 0l-3 10H37z" fill="#d9a17b"/>
        <path d="M33 42l8 6h14l8-6-3 12H36z" fill="#252b30"/>
        <path d="M30 25q18-9 36 0l1 4q-19-8-38 0z" fill="#252b30"/>
        <path d="M24 63q7-4 12 0M55 82q8-5 13-1M31 81q5-4 10-1"
              fill="none" stroke="#e9ece4" stroke-width="3"/>
        <path d="M29 59l2 4 5-1-2 4 3 4-5-1-2 4-1-5-5-1 4-3zM59 65l2 4 5-1-2 4 3 4-5-1-2 4-1-5-5-1 4-3z"
              fill="#da3035"/>
        <path d="M38 74l2 4 5-1-2 4 2 4-4-1-2 3-1-4-4-1 3-3z" fill="#da3035"/>
        <circle cx="48" cy="90" r="10" fill="#252b30"/>
        <path d="M40 79h16l5 6-2 10H37l-2-10z" fill="#414448"/>
        <path d="M38 82l6 2-3 9-4-2zM58 82l-6 2 3 9 4-2z" fill="#c02d32"/>
      </svg>`,
  },
  gnarwheel: {
    blurb: 'Black hoodie and full-face lid, chin camera and white brush logo, on a cyan-and-black wheel with a lime rim. A real rider, in by permission.',
    portrait: `
      <svg viewBox="0 0 96 96" class="euc-rider-card__art" aria-hidden="true" focusable="false">
        <path d="M32 48q-10 4-13 17l-6 20 8 4 12-21-2 28h34l-2-28 12 21 8-4-6-20q-3-13-13-17z" fill="#35363b"/>
        <path d="M31 48q17-8 34 0l-5 12H36z" fill="#262930"/>
        <path d="M28 17q4-13 20-13t20 13l3 18-7 18-10 6H42l-10-6-7-18z" fill="#3f434b"/>
        <path d="M28 27q20-7 40 0l-3 17q-17 5-34 0z" fill="#101721"/>
        <path d="M31 30l7-2v11l-7-1z" fill="#5b6471"/>
        <path d="M38 49h20l-5 10H43z" fill="#2a3039"/>
        <path d="M46 54h4v9h-4z" fill="#181d25"/>
        <rect x="39" y="48" width="18" height="12" rx="2" fill="#bec5cc"/>
        <rect x="41" y="50" width="14" height="8" rx="1" fill="#37414d"/>
        <circle cx="45" cy="54" r="3.2" fill="#111924"/>
        <image href="data:image/png;base64,${GNARWHEEL_LOGO_PNG_BASE64}" x="33" y="67" width="30" height="${30 / GNARWHEEL_LOGO_ASPECT}"/>
        <path d="M16 83l-3 6 5 5 7-8zM80 83l3 6-5 5-7-8z" fill="#4a405d"/>
        <circle cx="48" cy="92" r="10" fill="#222832"/>
        <circle cx="48" cy="92" r="7" fill="none" stroke="#9fce24" stroke-width="1.5"/>
        <path d="M40 81h16l2 3-1 12H39l-1-12z" fill="#30363e"/>
        <path d="M38 84h6v10h-6zM52 84h6v10h-6zM39 79h18l2 5H37z" fill="#079fda"/>
      </svg>`,
  },
};

/**
 * The rider chooser — M14.5, and the state `app/appState.ts` has been holding
 * open since 2026-08-05.
 *
 * Four decisions, each of which could have gone the other way:
 *
 *   - **A card is a `<button>`, not a styled `<div>`.** Everything on this
 *     screen has to work on a keyboard, a pad and a thumb, and a native button
 *     arrives with all three plus a focus ring, an accessible name, and a place
 *     in the Tab order. The one extra thing it needs is `aria-pressed`, because
 *     these are not four actions — they are one choice with two positions.
 *   - **Choosing applies immediately and the panel stays open.** The world is
 *     live behind every menu in this game, so picking a rider swaps the rider
 *     *on the wheel*, two metres behind the card. Closing on select would hide
 *     the only thing worth showing; making the player confirm would ask them to
 *     agree to something they can already see.
 *   - **The way back is on this panel**, which is the same argument the
 *     fresh-route panel makes about the hand-built city: this is where a rider
 *     is chosen, and putting half that choice on the title would be two screens
 *     answering one question.
 *   - **Nothing here mentions stats, speed, or difficulty**, because there are
 *     none. Both riders are the same ride, deliberately and by construction
 *     (`data/riders.ts`), and a card that hinted otherwise would be a promise
 *     the simulation cannot keep.
 */
function ridersTemplate(): string {
  const cards = CHARACTERS.map((character) => {
    const card = RIDER_CARDS[character.id];
    return `
      <button type="button" class="euc-rider-card" data-menu="pick-rider"
              data-rider="${character.id}" aria-pressed="false"
              data-rider-swatch="${character.swatch}">
        ${card.portrait}
        <span class="euc-rider-card__name">${character.name}</span>
        <span class="euc-rider-card__blurb">${card.blurb}</span>
        <span class="euc-rider-card__state" aria-hidden="true">Riding now</span>
      </button>`;
  }).join('');

  return `
<div class="euc-menu__panel euc-riders" role="dialog" aria-modal="true"
     aria-labelledby="euc-riders-heading">
  <h2 class="euc-menu__title euc-riders__heading" id="euc-riders-heading">Choose your rider</h2>
  <p class="euc-menu__tagline">
    Same wheel for everyone — same speed, grip and brakes, and your best times carry across.
    The Drunkard weaves when your hands are off; the wheel still goes where you point it.
    Swap whenever you like; the game remembers.
  </p>

  <fieldset class="euc-riders__grid">
    <legend class="euc-riders__legend">Rider</legend>
    ${cards}
  </fieldset>

  <div class="euc-menu__actions">
    <button type="button" class="euc-button euc-button--primary" data-menu="riders-back">Done</button>
  </div>
</div>
`;
}

/**
 * One seat, as the join panel needs to draw it — M25 Phase 5.
 *
 * Every field is already decided. This screen does not ask the router
 * anything, does not know what a `DeviceId` is, and cannot compose a device
 * name wrongly, which is the same split the fresh-route panel makes between a
 * tagged status and the sentence it prints.
 */
export interface CouchSeatView {
  /** What is driving this seat, or `null` while nothing is. */
  readonly device: 'keyboard' | 'gamepad' | null;
  /**
   * Which pad, counting from 1, when `device` is `'gamepad'`.
   *
   * A number rather than a name, because naming it is prose and prose belongs
   * to this screen (M12 Phase 4's rule). `app/Game.ts` knows the pad is at
   * index 1; only this file decides that a player reads that as "Gamepad 2".
   */
  readonly padNumber: number | null;
  /** True while this seat's device has gone and the seat is being held. */
  readonly awaiting: boolean;
  /**
   * Who this seat will ride as.
   *
   * **`CharacterId` since M39 Part P, not `PlayableCharacterId`** (§39.6b.3b,
   * q215): on the chase ride the wheel offers Officer Dorkins once
   * (`cycleSeatCharacter`), and the seat that holds him is the cop. Off the
   * chase `rosterForRide` re-deals him before anything is written, so every
   * other ride still only ever hands this a playable rider.
   */
  readonly character: CharacterId;
  /**
   * Whether this chair is out — M27 Phase 1.
   *
   * The panel draws `COUCH_SEATS` cards whatever happens, and a *seat* is a
   * rider standing in the world; one is only created when the room still has a
   * device that could take it (`Game.growCouch`). So a card can be showing a
   * chair that is not out yet, and it has to say something different from "an
   * empty seat, press to sit down" — which is a promise to a room that has
   * nothing left to press with.
   */
  readonly seated: boolean;
}

/**
 * What is still available to sit down with — M25 Phase 5.
 *
 * **The panel has to be able to say "there is nothing left to press".** The
 * title's entrance predicate is deliberately loose — a desktop with a mouse
 * and no pad passes it, because a pad may be plugged in at any moment — and
 * the claim step is what actually proves a second device exists. Without this,
 * a keyboard-only machine reads "press Enter on the keyboard" beside a seat
 * the keyboard is already holding, and the panel looks broken rather than
 * honest.
 */
export type CouchSpare = 'both' | 'pad' | 'keyboard' | 'none';

/** Both seats, and whether the panel may leave. */
export interface CouchView {
  readonly seats: readonly CouchSeatView[];
  /** True once every seat is held. What arms Start. */
  readonly ready: boolean;
  /** What an empty seat could still be claimed with. */
  readonly spare: CouchSpare;
  /**
   * What this session is *for* — M26 Phase 5 (q78).
   *
   * Free ride, Knockabout, or the race — **which was built at M27 Phase 3**,
   * where this comment used to say "when it is built". What a room sitting
   * down is about to play is a property of the session, not a saved
   * preference, so it lives on `Game` and never reaches `GameOptions`.
   *
   * **This is not a sixth ride.** M25's finding holds — a couch is a session
   * shape — so the couch carries the `freeRide`, `knockabout` and `trackDay`
   * rows the game already has, and this chooses which.
   *
   * `contact` sat beside this until the owner's 2026-08-27 ride retired the
   * toggle it reported. Contact is still session state on `Game` and still not
   * an option; it simply has no control any more, because it is always on.
   */
  readonly ride: CouchRide;
  /**
   * Rides this room cannot start into — M27 Phase 1.
   *
   * The join panel had no blocked list while every couch was two seats and
   * every world it could open on had discs. Both stopped being true at once:
   * Knockabout was a two-player fight until q94 was opened, so a room of three
   * must not be *offered* the mode its own door would then refuse.
   *
   * **q94 is opened (M37, §37.1), so the join panel's list is empty again** —
   * two, three and four are all legal Knockabout rooms. The field stays
   * because the pause and results copies of the chooser still use it for the
   * `no-targets` refusal, which is about the world rather than about the room.
   */
  readonly blocked: readonly CouchRide[];
  /** Why, so the note under the buttons can say which of the two it is. */
  readonly blockReason: CouchBlockReason;
}

/**
 * Light whichever mode button is the current one, wherever the chooser is.
 *
 * A *report* of what `Game` holds, in both places the chooser stands, written
 * only where it differs — the panel's own rule, and the reason the pause menu's
 * copy could not simply latch its own last press.
 */
function writeModeChooser(root: HTMLElement, ride: CouchRide): void {
  for (const button of root.querySelectorAll<HTMLElement>('[data-couch-mode]')) {
    const pressed = button.dataset.couchMode === ride ? 'true' : 'false';
    if (button.getAttribute('aria-pressed') !== pressed) {
      button.setAttribute('aria-pressed', pressed);
    }
  }
}

/**
 * The couch's mode picker, wherever it is standing — M26 Phase 5's ride
 * repairs (2026-08-27).
 *
 * **Two buttons, both visible, rather than a `<select>`**, and the owner's ride
 * is the whole of the argument: *"the game mode thing is kinda small and
 * secretive, makes it seems like we don't want players to change the default
 * mode. it's kinda cumbersome to change modes."* A closed dropdown shows one
 * choice and hides the fact that there is another; a segmented pair shows both
 * and costs one press to move between them.
 *
 * It also fixes a thing nobody had reported, because the panel is walked with a
 * gamepad: opening a native `<select>` from a pad is a control the pad cannot
 * finish (M25 Phase 5 found the same shape one control earlier), while two
 * buttons are two more stops on the walk `focusableSelector` already makes.
 *
 * **`aria-pressed`, not `role="radio"`.** A radiogroup takes every unselected
 * option out of the tab order, and the pad cursor walks exactly that order —
 * so the correct ARIA for a segmented control would have hidden the choice
 * from the device most likely to be making it. Toggle buttons keep both stops
 * and say the same thing to a screen reader.
 *
 * Emitted from `COUCH_RIDES` rather than written twice, so the couch race
 * arrives in both places at once when it is built.
 */
/**
 * Why a couch needs another world, as a fact rather than as a sentence.
 *
 * **One reason again since M37 (§37.1).** M27 Phase 1 added a second —
 * `'too-many-seats'`, *"a couch with three people on it is not fixed by
 * anything the player can do this session"* — because Knockabout was a
 * two-seat fight until q94 was opened. It is opened, three and four are legal,
 * and the member is gone so the compiler names every site that assumed it.
 *
 * A world with nothing to hit is fixed by building a route. Pause/results
 * switches request that route automatically; the join panel opens its chooser. `Game` knows when that is true; only this file
 * knows how to say it, and the union stays a union because the next refusal
 * will want it.
 *
 * **The next refusal arrived in M37's own repair pass**: `'no-room'` is a
 * world whose start cannot stand three or four riders outside each other's
 * reach (§37.4). It is the same kind of fact as `'no-targets'` — about the
 * world rather than about the people — and it has the same fix, which is why
 * it says so in the same words.
 */
export type CouchBlockReason = 'no-targets' | 'no-room' | null;

/**
 * The note under the mode chooser, whichever answer it is giving.
 *
 * `venue` is the place a race would be ridden at — M36 Phase 5. The room is
 * about to be told "three laps" and the one thing that sentence was missing is
 * three laps of *where*, which stopped being a constant the day a second lap
 * venue existed.
 */
function couchBlockNote(reason: CouchBlockReason, venue: string, trickVenue: string): string {
  if (reason === 'no-targets') {
    return 'Choose Knockabout to build a fresh course with targets for everybody.';
  }
  if (reason === 'no-room') {
    // Names the fix and does not explain the validator: what the player can do
    // about it is take another route, which is the same answer the sentence
    // above gives and the same one the routes panel repeats.
    return 'Choose Knockabout to build a fresh course with room for everybody.';
  }
  // The `'too-many-seats'` branch stood here until M37 (§37.1) and said
  // *"Knockabout is a two-player fight. Race and free ride take everybody."*
  // Nothing composes that reason any more, so nothing says it.
  return modeChooserNote(venue, trickVenue);
}

/**
 * What the rides are, in one paragraph under the chooser.
 *
 * **The chase's sentence says both faces in one clause** — M39 Part P
 * (§39.6b.3b, q215): with nobody on the wheel's cop the slot is CPU Dorkinses,
 * and with somebody on it he is the cop. "Rides as him" is the wheel's own
 * verb and it is true on all three cards this note stands on — the pause and
 * results copies cannot change a seat's rider, but the sentence does not ask
 * them to; it says what the ride is.
 *
 * **It says "points" and never "score" — M38.** The word is not a preference:
 * §36.6 forbids a Track Day's Tricks region calling its counts a score, and
 * this paragraph sits inside the results card's own markup, hidden on a solo
 * card but still in its text (`tests/m36_3.spec.ts` reads the panel, not the
 * region). A sentence describing a *different* mode is not a licence to put
 * that word on a card that must not use it, and "points for what they land"
 * is the truer description of the rule anyway. `trickVenue` is the park that
 * clock runs at (`trickVenueName`, 1.4.0), Switchback Park unless the loaded
 * place hosts a run of its own.
 *
 * **"Everybody" rather than "two players" since M37** (§37.1, q167/q168):
 * Knockabout is a free-for-all at two, three and four, and the sentence that
 * named two was the player-facing half of the q94 lock-out. First to five is
 * unchanged — q168 kept it — and the paragraph is no longer than it was,
 * because it sits under a segmented control on a panel with a measured fit
 * (`tests/m25.spec.ts`'s twelve-viewport loop).
 */
export function modeChooserNote(
  venue: string,
  trickVenue: string = VENUE_LABELS[TRICK_RUN_DESTINATION],
): string {
  return 'Free ride is riding, with nothing to win. Race is three laps of '
    + `${venue} from a standing grid. Knockabout gives everybody a paddle: `
    + 'first to five knockdowns takes the match. Trick Run gives everybody one '
    + `clock at ${trickVenue} and points for what they land. Police chase sets `
    + 'Officer Dorkins on everybody, unless one of you rides as him.';
}

/**
 * The mode chooser.
 *
 * **The label is the caller's, because the same control answers a different
 * question on each card it stands on.** The pause card reports a session in
 * progress (`Playing`) and the results card offers the next one (`Play next`),
 * while the join panel — where nothing has started and a guest is meeting the
 * control for the first time — asks it outright: *What to play*. That is the
 * owner's 2026-09-12 note after his first couch ride (`DESIGN.md` §9n):
 * a row of options a casual player does not read as a question is a row they
 * never touch, so the panel that introduces the control names the field in
 * plain words and draws it as one (`game.css`, `.euc-couch__modes`).
 */
function modeChooserTemplate(action: string, idBase: string, label = 'Playing'): string {
  const buttons = COUCH_RIDES.map((ride) => `
        <button type="button" class="euc-couch__mode-button" data-menu="${action}"
                data-couch-mode="${ride}" aria-pressed="false">${COUCH_RIDE_LABELS[ride]}</button>`).join('');
  return `
  <div class="euc-couch__mode">
    <span class="euc-couch__mode-label" id="${idBase}-label">${label}</span>
    <div class="euc-couch__modes" role="group" aria-labelledby="${idBase}-label"
         aria-describedby="${idBase}-note">${buttons}
    </div>
    <p class="euc-field__note" id="${idBase}-note">${modeChooserNote(VENUE_LABELS.track)}</p>
  </div>
`;
}

/**
 * A place's small picture on its chooser button — M44 (`docs/PLANS.md` §44,
 * D3; `DESIGN.md` §9t).
 *
 * **Decoration, in the Ultra flame's exact terms** (`ULTRA_UTILITY` above):
 * static inline SVG, `aria-hidden="true"` and `focusable="false"`, and **no
 * `<title>`** — so the button's name is its label and nothing else, its
 * `textContent` trimmed is exactly the words `VENUE_LABELS` gives it (the
 * browser census in `tests/m36_5.spec.ts` reads it that way), and a screen
 * reader hears a place rather than a picture of one. The text, the focus ring
 * and `aria-pressed` carry the meaning; the picture only says it again. An
 * outline when the place is not loaded and lit when it is — one path for the
 * buildings, one for their windows, one for the arc, and a class rule on
 * `aria-pressed` — and forced-colours mode keeps the shapes in the text
 * colour (`game.css`).
 *
 * **A map rather than a branch.** A venue with an entry gets its picture in
 * front of its name; a venue without one gets its name alone, and nothing
 * anywhere asks which venue a button is in order to decide what it does —
 * this is presentation keyed by id, exactly as `VENUE_LABELS` is, and the day
 * another place earns a picture it is one more entry here and no markup
 * change.
 *
 * **Wheelhouse Wharf (id `euclaude`): two flat-roofed buildings and a dotted jump arc from the
 * taller roof to the lower one** — the venue's own idea (a rooftop line with
 * a real gap, `docs/PLANS.md` §44.3) and nothing else. Deliberately plain
 * geometry: no starburst, asterisk, spark or sunburst, nothing that could be
 * read as any company's mark.
 *
 * **Redrawn in the M44 repair pass** (the critic: about 12 px, single-pixel
 * dots, "two blue boxes"). A 17 × 18 grid drawn at about 19 px tall (`game.css`),
 * the canvas filled rather than a third of it: the takeoff building three
 * storeys of a two-by-three window grid, the landing building two and 3.5
 * units lower (a drop line, never a climb), the gap between them 2.4 units
 * clear so it reads as a gap. The windows are what make a box a building, in
 * both states — ink squares in the outline, lit squares in the accent fill.
 * The arc is five round dots, each a zero-length run with round caps at a
 * fixed point on the curve, so every renderer draws all five at the stroke's
 * full width (2.1 units, past 2 px at 1x) — the first clear of the takeoff
 * roof, the last clear of the landing roof, so neither reads as a chimney.
 */
const VENUE_ICONS: Readonly<Partial<Record<VenueId, string>>> = Object.freeze({
  euclaude: '<svg class="euc-venue__icon" viewBox="0 0 17 18" aria-hidden="true" focusable="false">'
    + '<path class="euc-venue__icon-buildings" d="M0.7 17.3V6.5h6v10.8zM10.5 17.3V10h5.8v7.3z"/>'
    + '<path class="euc-venue__icon-windows" d="M1.8 8.35h1.4v1.5h-1.4zm2.4 0h1.4v1.5h-1.4zm-2.4 2.8h1.4v1.5h-1.4z'
    + 'm2.4 0h1.4v1.5h-1.4zm-2.4 2.8h1.4v1.5h-1.4zm2.4 0h1.4v1.5h-1.4zM11.5 11.5h1.4v1.5h-1.4zm2.4 0h1.4v1.5h-1.4z'
    + 'm-2.4 2.8h1.4v1.5h-1.4zm2.4 0h1.4v1.5h-1.4z"/>'
    + '<path class="euc-venue__icon-arc" d="M3.7 3.8h.01M6 1.5h.01M9.2 2h.01M11.5 4.4h.01M13.4 7.2h.01"/>'
    + '</svg>',
});

/**
 * One place on the venue chooser: its picture if it has one, then its name.
 *
 * The label stays a bare text node after the picture, as it was before M44,
 * so nothing that reads a venue button's words had to change. Exported so
 * `menus.test.ts` reads the markup the player's browser parses.
 */
export function venueButtonTemplate(venue: VenueId): string {
  return `
        <button type="button" class="euc-couch__mode-button" data-menu="venue"
                data-venue="${venue}" aria-pressed="false">${VENUE_ICONS[venue] ?? ''}${VENUE_LABELS[venue]}</button>`;
}

/**
 * The venue chooser — M36 Phase 5, and the control that replaced *Go back to
 * the hand-built city*.
 *
 * **A place is not a mode and not a preference, so it is drawn where places
 * are already chosen**: the fresh-route panel, whose own state doc says it
 * "changes which place the player is about to ride", and the join panel, which
 * is a one-way door away from that panel and would otherwise have to send a
 * room of four back to the title to change where they race. No new title
 * button: the title's eight-stop grid is walked by a pad and named stop by
 * stop in two browser specs, and a ninth would be a stop between a player and
 * Start ride on the one screen everybody meets.
 *
 * **It wears the mode chooser's own markup and classes**, which is a statement
 * rather than a saving: the two controls are the same shape of question — one
 * of a short list, the others right there, the current one lit — and a player
 * who has learned one has learned the other. It also inherits that control's
 * finger-sized floor and its pad behaviour for free, which is the class of
 * thing a hand-rolled second segmented control gets wrong.
 *
 * `aria-pressed` rather than `role="radio"` for `modeChooserTemplate`'s
 * reason, written out there: a radiogroup takes every unselected option out of
 * the tab order, and the pad cursor walks exactly that order.
 *
 * The loaded venue is `disabled` as well as pressed. Rebuilding the world you
 * are standing on is a no-op the door refuses anyway (`Game.pickVenue`), and
 * `disabled` is what keeps the pad's walk from stopping on it.
 *
 * **Five places since 1.4.0** (Foundry Yard is the fifth), and the row's fit
 * is `game.css`'s (`DESIGN.md` §9t, §9z): one row sized by its words on the
 * join panel (still one line of labels at its 832 px), three and two on the
 * fresh-route panel, and two columns on a phone with the odd place taking the
 * whole last row.
 */
function venueChooserTemplate(idBase: string, note = '', label = 'Riding at'): string {
  const buttons = VENUE_IDS.map((venue) => venueButtonTemplate(venue)).join('');
  // **The note is optional and the join panel declines it.** That panel is the
  // one screen in the game measured against a 1000 x 520 window with four seat
  // cards on it (`tests/m26.spec.ts`), the short-window tier already hides
  // every note it has, and the sentence this one would carry is the sentence
  // the mode chooser two blocks down is about to say anyway.
  const described = note === '' ? '' : ` aria-describedby="${idBase}-note"`;
  const paragraph = note === '' ? '' : `
    <p class="euc-field__note" id="${idBase}-note">${note}</p>`;
  return `
  <div class="euc-couch__mode euc-couch__venue" data-menu="venue-chooser">
    <span class="euc-couch__mode-label" id="${idBase}-label">${label}</span>
    <div class="euc-couch__modes" role="group"
         aria-labelledby="${idBase}-label"${described}>${buttons}
    </div>${paragraph}
  </div>
`;
}

/**
 * Light the loaded venue wherever the chooser stands, and take it out of the
 * walk.
 *
 * `writeModeChooser`'s twin, and a *report* on the same terms: `app/Game.ts`
 * holds which world is installed, and a chooser that latched its own last
 * press would disagree with the world the moment the door refused one.
 */
function writeVenueChooser(root: HTMLElement, world: WorldView['world']): void {
  for (const button of root.querySelectorAll<HTMLButtonElement>('[data-venue]')) {
    const here = button.dataset.venue === world;
    const pressed = here ? 'true' : 'false';
    if (button.getAttribute('aria-pressed') !== pressed) {
      button.setAttribute('aria-pressed', pressed);
    }
    if (button.disabled !== here) button.disabled = here;
  }
}

/**
 * The line under a seat card's arrows — the owner's 2026-08-27 ride ("players
 * might not even realize u can swap charachters"). Exported so a test reads
 * the words a player reads.
 */
export const COUCH_RIDER_HINT = 'Change rider';

/**
 * The same line on the seat holding Officer Dorkins — M39 Part P (q215).
 *
 * The room's answer to "who is the cop?", on the card itself: the cop slot is
 * whichever seat picked him on the wheel, and a seat card that only said his
 * name would read as a costume rather than a role. `setCouchView` says why it
 * stands here rather than beside the name (a fit, measured in §9k's terms).
 */
export const COUCH_COP_HINT = 'The cop';

/**
 * The couch join panel — M25 Phase 5 (`docs/PLANS.md` §25.5), two to four seats.
 *
 * **A menu, not a mode.** Nothing on this screen is a ride: it exists to get
 * two, three or four people holding their own devices and wearing their own
 * riders, and then to hand that arrangement to free ride. The state machine
 * says the same thing — `couchJoin` is a sibling of `riderSelect`, not a sixth
 * entry in `RIDE_STATES` — because "couch players" is *who* is riding rather
 * than what the ride is for.
 *
 * **Nobody is asked to configure anything.** The one instruction is "press the
 * button you are going to play with", which is also the only instruction that
 * can be followed by somebody who has just been handed a controller. That is
 * why the seats are claimed by *pressing* rather than assigned from a list:
 * a dropdown of device names is a screen a guest cannot use, and it would be
 * wrong the moment two identical pads were plugged in.
 *
 * **The claim press is not also a menu press**, and that is a real rule rather
 * than an implementation detail — see `setSuppressConfirmKeys` and
 * `app/Game.ts`'s `claimsFirst`. Without it the second player's Enter would
 * seat them *and* activate whatever button happened to have focus, which at
 * the moment the panel arms is Start.
 *
 * **Every card cycles the roster and no two can ever agree** (q68). Each
 * card steps over the riders its neighbours are wearing rather than landing on
 * one and being corrected, so there is no invalid state for the panel to
 * recover from. What differs between the cards is invisible here and
 * load-bearing there: the player's choice is written to `GameOptions`, and the
 * guests' are session state that never reaches the saved record.
 *
 * The status lines are `role="status"` for the reason the route panel's is:
 * "Player 2 is in" is an announcement, and a player using a screen reader is
 * exactly the player who cannot see the card light up.
 */
function couchTemplate(): string {
  // **Emitted from `COUCH_SEATS` rather than written twice** — M27 Phase 1, on
  // `modeChooserTemplate`'s exact argument. The panel's markup was fixed at two
  // cards while the couch was two seats; the day the constant moved, a
  // hand-written pair would have been a panel that could not show the seats the
  // game had.
  //
  // **Seat 0's first arrow carries `data-focus-first`** — M36 Phase 5, on the
  // rule `focusFirst` was given for the pause card's mode switch. The venue row
  // above these cards is now the panel's first focusable node, and it is a
  // control that changes what the *whole room* is riding: a cursor parked there
  // is one confirm press away from swapping the world out from under four
  // people who have just sat down. The panel starts where it always started.
  const seats = Array.from({ length: COUCH_SEATS }, (_unused, seat) => `
      <div class="euc-couch__seat" data-couch-seat="${seat}" data-claimed="false">
        <h3 class="euc-couch__player">Player ${seat + 1}</h3>
        <p class="euc-couch__status" data-couch-status="${seat}" role="status"></p>
        <div class="euc-couch__rider">
          <button type="button" class="euc-couch__step" data-menu="couch-prev"
                  data-couch-step="${seat}"${seat === 0 ? ' data-focus-first' : ''}
                  aria-label="Previous rider for player ${seat + 1}">&#8249;</button>
          <span class="euc-couch__pick">
            <span class="euc-couch__dot" aria-hidden="true"></span>
            <span class="euc-couch__name" data-couch-rider="${seat}"></span>
          </span>
          <button type="button" class="euc-couch__step" data-menu="couch-next"
                  data-couch-step="${seat}" aria-label="Next rider for player ${seat + 1}">&#8250;</button>
        </div>
        <p class="euc-couch__hint" aria-hidden="true">${COUCH_RIDER_HINT}</p>
      </div>`).join('');

  return `
<div class="euc-menu__panel euc-couch" role="dialog" aria-modal="true"
     aria-labelledby="euc-couch-heading">
  <h2 class="euc-menu__title euc-couch__heading" id="euc-couch-heading">Players</h2>
  <p class="euc-menu__tagline">
    One screen, one world, and two to four riders. Each player takes their own
    controller — a gamepad, or this keyboard — and presses to sit down. Then
    pick where to ride and what to play.
  </p>

  ${venueChooserTemplate('euc-couch-venue', '', 'Where to ride')}

  <fieldset class="euc-couch__seats">
    <legend class="euc-couch__legend">Seats</legend>
    ${seats}
  </fieldset>
  <p class="euc-controls-note euc-stranger-note" data-note="pad-stranger" hidden>
    One controller is not set up. Settings, Controls, Set up a controller.
  </p>

  ${modeChooserTemplate('couch-mode', 'euc-couch-mode', 'What to play')}

  <div class="euc-menu__actions">
    <button type="button" class="euc-button euc-button--primary" data-menu="couch-start" disabled>
      <span class="euc-button__label">Start riding</span>
    </button>
    <button type="button" class="euc-button" data-menu="couch-back">
      <span class="euc-button__label">Back</span>
    </button>
  </div>
</div>
`;
}

/**
 * The fresh-route panel — M12 Phase 4, reworked for a casual player at M14.5.
 *
 * **The shape is the owner's and only the wording is mine.** He settled it on
 * 2026-08-08: the hand-authored slice stays the default world, and generated
 * routes are *"a clearly labelled second entry — a 'fresh route' offering with
 * its seed visible, plus a way to enter a seed — rather than a replacement for
 * free ride."* So this is a fourth title-screen button and not a mode switch,
 * nothing here is reachable without asking for it, and a new player never
 * lands in a generated route by accident. All of that is unchanged.
 *
 * **What changed at M14.5, and why.** The owner's report was that players did
 * not realise they could play anything but the city — that "seed" and
 * "surprise me" are read instantly by anyone who grew up on roguelikes and
 * mean nothing to everybody else. Four things were wrong, and none of them was
 * the shape:
 *
 *   - **The first control was a demand.** An empty box labelled `Seed` was the
 *     first focusable thing on the panel, so the first thing a new player met
 *     was a field asking for a word they had no way to invent. It is now a
 *     `<fieldset>` further down, opened by a legend that asks a question
 *     instead — *Got a route name?* — which is a control you can decline.
 *   - **The one control anybody could use was the smallest.** `Surprise me`
 *     sat in the third column beside the field while `Ride this route`, which
 *     does nothing until the field has content, carried the primary style.
 *     They have swapped: Surprise me is first, full width, and says what it
 *     does underneath its own name — the phrase is kept because it is the one
 *     the game has always used and it still reads correctly to somebody who
 *     already knew.
 *   - **Nothing said what a route *was*.** The tagline explained the property
 *     ("the same seed always builds the same one") before ever saying that the
 *     game builds you a whole new place to ride. It now says the second thing
 *     first.
 *   - **The panel had one emphasis for its whole life.** It has two states now
 *     — before a route is built and after — carried on `data-stage`, so `Ride
 *     this route` becomes the primary action at the moment there is a route to
 *     ride. CSS decides what that looks like; this file only ever writes the
 *     value (`DESIGN.md` §9).
 *
 * **The soft keyboard argument that put the field first still holds, and is
 * answered differently.** A phone keyboard eats the bottom half of the screen,
 * so the field and the line that judges it must both be visible while typing.
 * The status line now sits *above* the field rather than below it, and the
 * field carries `aria-describedby` to both it and its own hint — so the two
 * things a player needs are on the half of the screen the keyboard leaves.
 *
 * Four earlier decisions are unchanged and must stay:
 *
 *   - **"Surprise me" exists because a gamepad cannot type.** It is also the
 *     one affordance the owner's q6 answer explicitly permits to skip failing
 *     seeds internally — *"choosing a different seed is not the repair master
 *     §6.4 forbids"* — so the pad's path to a route is never a dead end. It is
 *     now also the panel's first focusable control, which is strictly better
 *     parity than the field it replaced there.
 *   - **The panel is in two halves, and the split is the route you are
 *     *choosing* against the route you are *on*.** They are different routes
 *     for as long as it takes to type a name, and a refused one leaves them
 *     different indefinitely — so "copy a link to it" had to stop saying "it".
 *   - **The status line is `role="status"`**, so a rejection is announced
 *     rather than merely printed, and it reserves its height while empty.
 *   - **The words on this screen belong to this screen.** Every sentence is
 *     composed here from a tagged status and a two-field world record. A caller
 *     that could compose the refusal message is a caller that could compose it
 *     wrongly, and that message is the one the owner specified.
 */
function routesTemplate(seedMaxLength: number): string {
  return `
<div class="euc-menu__panel euc-routes" role="dialog" aria-modal="true"
     aria-labelledby="euc-routes-heading">
  <h2 class="euc-menu__title euc-routes__heading" id="euc-routes-heading">Fresh route</h2>
  <p class="euc-menu__tagline">
    The game can procedurally generate a whole new place to ride — its own
    roads, kerbs, jumps and shortcuts. Every route has a name, and the same name always
    builds the same route, so one worth riding is one worth sending to a friend.
  </p>

  <div class="euc-routes__actions" data-menu="route-stage" data-stage="pick"
       data-purpose="ride">
    <button type="button" class="euc-button euc-routes__pick" data-menu="surprise">
      <span class="euc-button__label">Surprise me</span>
      <span class="euc-button__note">Procedurally generate a brand-new route, no typing</span>
    </button>

    <p class="euc-routes__status" id="euc-routes-status" data-menu="route-status"
       role="status" data-tone="idle"></p>

    <div class="euc-menu__actions">
      <button type="button" class="euc-button" data-menu="ride-route">Ride this route</button>
      <button type="button" class="euc-button" data-menu="trial-route">Time trial on it</button>
    </div>
  </div>

  <fieldset class="euc-routes__entry">
    <legend class="euc-routes__legend">Got a route name?</legend>
    <label class="euc-field__label" for="euc-seed">Route name</label>
    <input id="euc-seed" class="euc-seed" type="text" data-menu="seed"
           maxlength="${seedMaxLength}"
           autocomplete="off" autocapitalize="none" autocorrect="off"
           spellcheck="false" enterkeyhint="go"
           aria-describedby="euc-routes-status euc-routes-hint"
           placeholder="ember-quay" />
    <p class="euc-field__note" id="euc-routes-hint">
      Type one a friend sent you, or invent one — most words make a route.
      Old hands call it the seed.
    </p>
  </fieldset>

  <div class="euc-routes__loaded">
    <p class="euc-world" data-menu="world"></p>
    ${venueChooserTemplate(
      'euc-routes-venue',
      'These places are built by hand rather than generated, and they stay where '
      + 'they are. Track Day and Race need one that closes a lap.',
      'Where to ride',
    )}
    <div class="euc-menu__actions">
      <!-- **Contextual, and hidden rather than refused** — M38 §38.6. The venue
           chooser above still only *selects* a place; this appears when that
           place hosts a Trick Run and withdraws when it does not, so the
           panel's primary action is never left trying to validate a seed for a
           hand-built park. -->
      <button type="button" class="euc-button" data-menu="trick-run" hidden>
        <span class="euc-button__label">Trick Run</span>
        <span class="euc-button__note">${trickRunNote(VENUE_LABELS[TRICK_RUN_DESTINATION])}</span>
      </button>
      <button type="button" class="euc-button" data-menu="copy-link" hidden>
        Copy a link to the route above
      </button>
    </div>
  </div>

  <div class="euc-menu__actions">
    <button type="button" class="euc-button euc-button--quiet" data-menu="routes-back">Back</button>
  </div>
</div>
`;
}

/**
 * The one-press way to a brand-new course — M20, and the owner's own report.
 *
 * Cop Chase always starts on the same route, and the only way to a different
 * one was: back out to the title, open Fresh route, generate, quit, re-enter
 * the mode. His words: *"casual players might not figure the convoluted UI
 * out"* — meaning most players are riding one course forever without knowing
 * regeneration exists at all.
 *
 * **So it is one button, in the two places a player already is when they want
 * one**: the pause menu of any ride, and the results card at the end of a run.
 * It generates and drops them straight back into *the mode they were in* — no
 * typing, no seed, no journey through the title. The Fresh route panel keeps
 * everything it had (typing a friend's seed, copying a link, the time-trial
 * entrance); this is the affordance underneath it, for the player who does not
 * yet know any of that is there.
 *
 * `data-menu` is on the `<button>` and the label is a `<span>` inside it,
 * because M14.5 recorded that a click lands on the innermost element and a hook
 * inside a control is a silent no-op.
 *
 * **The note's own hook is `data-note`, and it must never be `data-menu`** —
 * the first build spelled it `data-menu="new-route-note"` and thereby walked
 * straight into the trap the paragraph above describes: `onClick` resolves the
 * nearest `data-menu` ancestor, so a tap landing on the note — which is most
 * of the button's height on a phone — resolved to an action nobody handles
 * and died silently. On the owner's handset that read as "the first tap after
 * Busted takes several presses" (§4.5): taps on the note line did nothing,
 * taps on the label line worked, and which one a thumb hits is luck.
 */
const NEW_ROUTE_BUTTON = `
    <button type="button" class="euc-button" data-menu="new-route">
      <span class="euc-button__label">New route</span>
      <span class="euc-button__note" data-note="new-route"></span>
    </button>`;

/**
 * The results screen.
 *
 * **A real dialog, exactly like the other three**, and for the reason stated at
 * the top of this file: the role is a description of behaviour that already
 * exists. It gets `role="dialog"`, `aria-modal`, a heading it is labelled by, a
 * focus trap on Tab, focus restored on close, and two native `<button>`s — so
 * the gamepad's `navigate()` walks it with no special case, because there is
 * nothing here that is not already in the panel's own Tab order.
 *
 * The splits are a real `<table>` with a `<caption>` and column headers rather
 * than a grid of `<div>`s. It is tabular data — three columns, one row per
 * checkpoint — and a screen reader reading "Curb run, 0:24.31, minus 1.24"
 * with the column names attached is the entire difference between a results
 * screen and a wall of numbers.
 *
 * Retry is the primary action and is first in the Tab order, because the reason
 * anyone reads a results screen is to decide whether to go again.
 */
/**
 * What each trick count is, in words — M36 §36.6.
 *
 * Here rather than in `app/Game.ts` because they are words, and because both
 * cards that carry them would otherwise have written their own copy: a race
 * card calling them "180s" and a lap card calling them "Spins landed" is the
 * defect `ResultsTable`'s own header records, one screen later.
 *
 * Short on purpose. They sit in a grid that has to survive four riders in
 * portrait, and "Spins landed" is the longest thing here that still says what
 * it counts.
 */
const TRICK_LABELS = Object.freeze({
  cleanLandings: 'Clean landings',
  chargedHops: 'Charged hops',
  spinsLanded: 'Spins landed',
  oneFootAirs: 'One-foot airs',
  airPoses: 'Air poses',
});

const RESULTS_TEMPLATE = `
<div class="euc-menu__panel euc-results" role="dialog" aria-modal="true"
     aria-labelledby="euc-results-heading" data-menu="results-panel" data-record="false">
  <h2 class="euc-menu__title euc-results__heading" id="euc-results-heading"
      data-menu="results-heading">Run complete</h2>

  <div class="euc-results__summary">
    <div class="euc-results__stat">
      <span class="euc-results__caption" data-menu="results-total-caption">This run</span>
      <span class="euc-results__total" data-menu="results-total">0:00.00</span>
    </div>
    <div class="euc-results__stat">
      <span class="euc-results__caption" data-menu="results-best-caption">Best</span>
      <span class="euc-results__best" data-menu="results-best">—</span>
      <span class="euc-results__delta" data-menu="results-delta" data-ahead="false"></span>
    </div>
  </div>

  <table class="euc-results__table" data-menu="results-table" data-compare="true">
    <caption class="euc-results__caption" data-menu="results-table-caption">Splits</caption>
    <thead>
      <tr>
        <th scope="col" data-menu="results-column-label">Checkpoint</th>
        <th scope="col" data-menu="results-column-value">Time</th>
        <th scope="col" data-menu="results-column-delta">vs best</th>
        <th scope="col" data-menu="results-column-extra" hidden></th>
      </tr>
    </thead>
    <tbody data-menu="results-rows"></tbody>
  </table>

  <section class="euc-results__tricks" data-menu="results-tricks" hidden
           aria-labelledby="euc-results-tricks-caption">
    <h3 class="euc-results__tricks-caption" id="euc-results-tricks-caption">Tricks</h3>
    <div class="euc-results__tricks-groups" data-menu="results-tricks-groups"></div>
  </section>

  <ul class="euc-results__notes" data-menu="results-notes" hidden></ul>

  <div class="euc-results__couch" data-menu="results-couch" hidden>
${modeChooserTemplate('switch-mode', 'euc-results-mode', 'Play next')}
  </div>

  <div class="euc-menu__actions">
    <button type="button" class="euc-button euc-button--primary" data-menu="retry"
            data-focus-first>Ride it again</button>
${NEW_ROUTE_BUTTON}
    <button type="button" class="euc-button" data-menu="results-title">Back to title</button>
  </div>
</div>
`;

const PAUSE_TEMPLATE = `
<div class="euc-menu__panel" role="dialog" aria-modal="true" aria-labelledby="euc-pause-heading">
  <h2 class="euc-menu__title" id="euc-pause-heading">Paused</h2>
  <div class="euc-pause__couch" data-menu="pause-couch" hidden>
${modeChooserTemplate('switch-mode', 'euc-pause-mode')}
  </div>
  <div class="euc-menu__actions">
    <button type="button" class="euc-button euc-button--primary" data-menu="resume"
            data-focus-first>Resume</button>
    <button type="button" class="euc-button" data-menu="end-session" hidden>
      <span class="euc-button__label">End session</span>
      <span class="euc-button__note">Pit in and see your best lap</span>
    </button>
    <button type="button" class="euc-button" data-menu="retry-run" hidden>
      <span class="euc-button__label">Retry run</span>
      <span class="euc-button__note">Start the clock again from the top</span>
    </button>
${NEW_ROUTE_BUTTON}
    <button type="button" class="euc-button" data-menu="settings">Settings</button>
    <button type="button" class="euc-button euc-button--quiet" data-menu="quit">Quit to title</button>
  </div>
  <div class="euc-stranger" data-note="pad-stranger" role="status" hidden>
    <p class="euc-stranger__words">This controller is not set up yet.</p>
    <button type="button" class="euc-button euc-stranger__button" data-menu="pad-setup">Set it up</button>
    <button type="button" class="euc-button euc-button--quiet euc-stranger__button" data-menu="pad-not-now">Not now</button>
  </div>
  <p class="euc-world" data-menu="world"></p>
  <p class="euc-controls-note">Escape resumes.</p>
</div>
`;

export class Menus {
  private readonly callbacks: MenuCallbacks;
  private readonly parent: HTMLElement;

  private readonly title: HTMLDivElement;
  private readonly tracks: HTMLDivElement;
  private readonly pause: HTMLDivElement;
  private readonly settings: HTMLDivElement;
  private readonly results: HTMLDivElement;
  private readonly routes: HTMLDivElement;
  private readonly riders: HTMLDivElement;
  private readonly couch: HTMLDivElement;
  /** Settings → About and licences (M40): a Settings subpanel, as `tracks` is the title's. */
  private readonly about: HTMLDivElement;
  /** The WebGPU notice (2.0.1), and whether the banner opens it rather than leaving. */
  private readonly online: HTMLDivElement;
  /** Settings → Set up a controller (§52): a Settings subpanel, as `about` is. */
  private readonly padSetup: HTMLDivElement;
  private readonly padPanel: PadSetupPanel;
  /** Whether any controller was taught here: the words that name A and Start then name HOP too. */
  private padsTaught = false;
  /** Once a visit: the pause card's line is gone after either answer. */
  private strangerAnswered = false;
  private strangers = false;
  private strangerBeside = false;
  private onlineMissing = false;
  /** The seed field, held because it is read as well as written. */
  private readonly seedField: HTMLInputElement | null;

  private screen: MenuScreen = 'none';
  /** What had focus before a menu opened, so it can be given back. */
  private returnFocus: HTMLElement | null = null;

  /** The binding row currently capturing a key, or null. */
  private listening: BindableAction | null = null;

  private options: GameOptions;

  /**
   * Whether Enter and Space are a seat claim rather than a button press — M25
   * Phase 5. See `setSuppressConfirmKeys`.
   */
  private claimKeys = false;
  /** Whether the last key down was a held one repeating. Its clicks do not say so. */
  private keyHeld = false;

  // -- M36 Phase 5 -------------------------------------------------------------
  /**
   * The venue a lap ride would be ridden at, as `setWorld` last composed it.
   *
   * Held because the sentences that name it are written by four different
   * methods on three panels, and the world can change while any of them is on
   * screen. One cached string is what lets a venue press rewrite them all
   * without every caller having to know a venue exists.
   */
  private lapVenue = VENUE_LABELS.track;

  /**
   * The park a Trick Run would be ridden at, as `setWorld` last composed it —
   * 1.4.0, `lapVenue`'s twin for the same reason: the couch paragraph that
   * names it is rewritten on a press, not only on a world change.
   */
  private trickVenue = VENUE_LABELS[TRICK_RUN_DESTINATION];

  /**
   * Whether the loaded world closes a ring, as `setWorld` was last told.
   *
   * The plan's own fact rather than a list of which venues lap — the same
   * `WorldView.lap` the couch race note is composed from, held for the same
   * reason `lapVenue` is: the sentence that needs it is written on a press
   * rather than on the world change that supplies it. It is what keeps the
   * venue-ready line from offering the city a lap it would have to take at
   * BelVar.
   */
  private lapsHere = false;

  /**
   * Why the fresh-route panel was opened, as `setRoutePurpose` last set it.
   *
   * Kept for the venue row's own visibility, which is a function of the
   * purpose and of nothing else — and which has to be re-decided on a purpose
   * change as well as on a world change.
   */
  private purpose: RoutePurpose = 'ride';

  /** The last block reason each copy of the mode chooser was given. */
  private joinBlockReason: CouchBlockReason = null;
  private pauseBlockReason: CouchBlockReason = null;
  private resultsBlockReason: CouchBlockReason = null;

  // -- M39 ---------------------------------------------------------------------
  /**
   * What the renderer last said about the quality preference, or null before
   * `app/Game.ts` has said anything.
   *
   * Held rather than written straight to the DOM because the words it feeds
   * depend on the *saved* preference too, and that arrives through `sync` —
   * two inputs, one writer (`writeQuality`), so the title toggle, the Settings
   * option and the readout are always composed from the same pair.
   */
  private qualityState: QualityStateView | null = null;
  /**
   * A switch across Ultra under way (`setQualityBusy`), or null. The third
   * input to `writeQuality`, and the reason both entrances refuse a press:
   * while it is set, the toggle's click and the select's input do nothing but
   * put the select back on the tier being loaded.
   */
  private qualityBusy: QualityBusy | null = null;
  /**
   * The highest display rate the loop has reported this session (1.2.0), or
   * null before it has. Only ever rises, so a busy stretch of slow frames
   * never takes a limit away while the player is looking at it.
   */
  private displayHz: number | null = null;
  private loadingBusy = false;

  /** Refuse all controls while the shared full-screen load owns input. */
  setLoadingBusy(busy: boolean): void {
    this.loadingBusy = busy;
    for (const menu of [this.title, this.tracks, this.online, this.pause, this.settings, this.about, this.padSetup, this.results, this.routes, this.riders, this.couch]) {
      menu.inert = busy;
    }
  }

  /** Stops the watch that tells `game.css` about a system rail (`sideRail.ts`). */
  private readonly stopSideRail: () => void;

  constructor(initial: GameOptions, config: MenuOptions) {
    this.callbacks = config.callbacks;
    this.parent = config.parent ?? document.body;
    this.options = initial;

    this.title = this.mount('euc-menu--title', TITLE_TEMPLATE);
    this.tracks = this.mount('euc-menu--tracks', tracksTemplate());
    this.pause = this.mount('euc-menu--pause', PAUSE_TEMPLATE);
    this.settings = this.mount('euc-menu--settings', this.settingsTemplate());
    this.results = this.mount('euc-menu--results', RESULTS_TEMPLATE);
    this.routes = this.mount('euc-menu--routes', routesTemplate(config.seedMaxLength));
    this.riders = this.mount('euc-menu--riders', ridersTemplate());
    this.couch = this.mount('euc-menu--couch', couchTemplate());
    this.about = this.mount('euc-menu--about', aboutTemplate());
    this.online = this.mount('euc-menu--online', onlineNoticeTemplate());
    this.padSetup = this.mount('euc-menu--pad-setup', padSetupTemplate());
    this.padPanel = new PadSetupPanel(this.padSetup);
    void this.checkOnline();
    this.seedField = this.routes.querySelector<HTMLInputElement>('[data-menu="seed"]');

    this.stopSideRail = watchSideRail();
    this.parent.addEventListener('click', this.onClick);
    // `input` rather than `change`, so a slider reports while it is being
    // dragged: the whole point of a volume control is that the player hears
    // the result before letting go.
    this.settings.addEventListener('input', this.onInput);
    // **The join panel is deliberately not listened to here.** It had a root
    // `input` listener of its own from M26 Phase 2 until 2026-08-27, kept off
    // `onInput` because every path through that handler ends at
    // `callbacks.onChange` — the door to `GameOptions` — and neither of the
    // panel's settings is an option. Both of those controls are now buttons on
    // the click dispatch, so the separation is structural rather than
    // maintained: there is nothing on that panel for an options handler to
    // hear. `tests/m26.spec.ts` asserts that, so a `<select>` arriving here
    // fails rather than working by accident.

    // **Scoped to the field, not to the window**, unlike everything else this
    // file listens for. Enter inside a text box means "I have finished typing
    // this", which is a fact about the box; a window-level handler would have
    // to work out which control the player was in, and would then be a second
    // opinion about focus alongside the browser's own.
    //
    // It also matters most on the device that has no other way to say it: a
    // phone's soft keyboard shows a "go" key (`enterkeyhint`) and dismisses
    // itself when it is pressed, and without this that key would do nothing at
    // all while the player watched the keyboard slide away.
    this.seedField?.addEventListener('keydown', this.onSeedKeyDown);
    // Capture, so a listening rebind row sees the key before anything else can
    // act on it — including the browser's own focus handling for Tab.
    window.addEventListener('keydown', this.onKeyDown, true);

    this.sync(initial);
  }

  get current(): MenuScreen {
    return this.screen;
  }

  /**
   * Show a screen, or `none`.
   *
   * Focus moves to the panel's first control on open and back to wherever it
   * came from on close. The rider chooser is the one deliberate exception: it
   * focuses the selected rider, so a saved third card is not opened below the
   * fold on a phone. Both halves matter: without the first a keyboard user has
   * to Tab in from the document, and without the second they are returned to
   * the top of the page every time.
   */
  show(screen: MenuScreen): void {
    if (screen === this.screen) return;

    const opening = this.screen === 'none' && screen !== 'none';
    if (opening) {
      const active = document.activeElement;
      this.returnFocus = active instanceof HTMLElement ? active : null;
    }

    this.stopListening();
    this.title.hidden = screen !== 'title';
    this.tracks.hidden = screen !== 'tracks';
    this.online.hidden = screen !== 'online';
    this.pause.hidden = screen !== 'pause';
    this.settings.hidden = screen !== 'settings';
    this.results.hidden = screen !== 'results';
    this.routes.hidden = screen !== 'routes';
    this.riders.hidden = screen !== 'riders';
    this.couch.hidden = screen !== 'couch';
    this.about.hidden = screen !== 'about';
    this.padSetup.hidden = screen !== 'padSetup';
    // Here and not in `closePadSetup`: a lost picture or a state change takes
    // the panel away without asking, and the set-up has to end then too.
    const leftPadSetup = this.screen === 'padSetup';
    this.screen = screen;
    if (leftPadSetup) {
      this.padPanel.close();
      this.callbacks.onClosePadSetup();
    }

    if (screen === 'none') {
      this.setPadCursor(null);
      this.returnFocus?.focus();
      this.returnFocus = null;
      return;
    }

    if (screen === 'riders') {
      const selected = [...this.riders.querySelectorAll<HTMLElement>('[data-rider]')]
        .find((card) => card.dataset.rider === this.options.character);
      if (selected !== undefined) {
        selected.focus();
        this.setPadCursor(this.padDriving ? selected : null);
        return;
      }
    }

    this.focusFirst(this.panelFor(screen));
  }

  /**
   * Focus the shown panel after a shared loading cover. The cover makes every
   * panel inert, so a panel `show` opened underneath it could not take focus,
   * and Enter or pad A then pressed nothing until a direction was used.
   */
  recoverFocusAfterLoad(): void {
    if (this.screen === 'none' || this.loadingBusy) return;
    const panel = this.panelFor(this.screen);
    const active = document.activeElement;
    if (panel === null || (active instanceof HTMLElement && panel.contains(active) && active.offsetParent !== null)) return;
    if (this.screen === 'riders') {
      const selected = [...this.riders.querySelectorAll<HTMLElement>('[data-rider]')]
        .find((card) => card.dataset.rider === this.options.character);
      if (selected !== undefined) {
        selected.focus();
        this.setPadCursor(this.padDriving ? selected : null);
        return;
      }
    }
    this.focusFirst(panel);
  }

  /** All three Back inputs return focus to the button that opened the chooser. */
  closeTracks(): boolean {
    if (this.screen !== 'tracks') return false;
    this.show('title');
    const button = this.title.querySelector<HTMLElement>('[data-menu="track-day"]');
    button?.focus();
    this.setPadCursor(this.padDriving ? button : null);
    return true;
  }

  /** Ask once, in the background; only a "no" changes the banner (2.0.1). */
  private async checkOnline(): Promise<void> {
    if (!await lacksWebGpu()) return;
    this.onlineMissing = true;
    const note = this.title.querySelector('.euc-online__note');
    if (note !== null) note.textContent = ONLINE_MISSING_NOTE;
  }

  /** All three Back inputs return to the banner that opened the notice. */
  closeOnline(): boolean {
    if (this.screen !== 'online') return false;
    this.show('title');
    const banner = this.title.querySelector<HTMLElement>('.euc-online');
    banner?.focus();
    this.setPadCursor(this.padDriving ? banner : null);
    return true;
  }

  /**
   * Open Settings → About and licences (M40). Settings only: the panel is a
   * subpanel of that screen, and the app state stays `settings` underneath it,
   * so nothing about the ride, the world or the pad's menu mode moves.
   *
   * The texts are copied in on every open, from the page's two raw-text blocks
   * and through `textContent` alone. A page without them (a test harness, a
   * hand-edited copy) shows one line naming both files rather than an empty
   * box or an exception.
   */
  openAbout(): boolean {
    if (this.screen !== 'settings') return false;
    const licence = document.getElementById('euc-licence-text')?.textContent ?? null;
    const notice = document.getElementById('euc-notice-text')?.textContent ?? null;
    const missing = licence === null || notice === null;
    for (const [hook, text] of [['licence', licence], ['notice', notice]] as const) {
      const pre = this.about.querySelector<HTMLElement>(`[data-about="${hook}"]`);
      if (pre === null) continue;
      pre.textContent = missing ? '' : hook === 'licence' ? reflowParagraphs(text ?? '') : plainNotice(text ?? '');
      pre.hidden = missing;
      const heading = pre.previousElementSibling;
      if (heading instanceof HTMLElement) heading.hidden = missing;
    }
    const line = this.about.querySelector<HTMLElement>('[data-about="missing"]');
    if (line !== null) line.hidden = !missing;
    this.show('about');
    const region = this.aboutText();
    if (region !== null) region.scrollTop = 0;
    return true;
  }

  /**
   * All three Back inputs return to Settings with the cursor on the row that
   * opened the panel — the mirror of `closeTracks`.
   */
  closeAbout(): boolean {
    if (this.screen !== 'about') return false;
    this.show('settings');
    const row = this.settings.querySelector<HTMLElement>('[data-menu="about"]');
    row?.focus();
    row?.scrollIntoView({ block: 'nearest' });
    this.setPadCursor(this.padDriving ? row : null);
    return true;
  }

  /** Settings → Set up a controller (§52). The state underneath stays `settings`, as under About. */
  openPadSetup(setup: PadSetup): boolean {
    if (this.screen !== 'settings') return false;
    this.answerStranger();
    this.show('padSetup');
    this.padPanel.open(setup, performance.now() / 1000, this.options.gamepadDeadZone);
    this.padSetup.scrollTop = 0;
    return true;
  }

  /**
   * Back, Escape and B: to Settings, with the cursor on the button that opens
   * it. Nothing is saved. From one row asked again only back to "Try it": the
   * other answers are not to be lost with it.
   */
  closePadSetup(): boolean {
    if (this.screen !== 'padSetup') return false;
    const row = this.padPanel.leaveRow(performance.now() / 1000, this.options.gamepadDeadZone);
    if (row !== null) {
      row.focus();
      this.setPadCursor(this.padDriving ? row : null);
      return true;
    }
    this.show('settings');
    this.focusPadSetupButton();
    return true;
  }

  /** Every frame while the panel is up: the set-up lives on what the controller does. */
  drawPadSetup(): void {
    if (this.screen !== 'padSetup') return;
    if (this.padPanel.draw(performance.now() / 1000, this.options.gamepadDeadZone)) this.setPadCursor(null);
  }

  private focusPadSetupButton(): void {
    const button = this.settings.querySelector<HTMLElement>('[data-menu="pad-setup"]');
    button?.focus();
    button?.scrollIntoView({ block: 'center' });
    this.setPadCursor(this.padDriving ? button : null);
  }

  /** The taught controllers, as rows in Settings. Their names come from the plugged-in thing: text only. */
  setTaughtPads(lessons: readonly PadLesson[]): void {
    this.padsTaught = lessons.length > 0;
    const list = this.settings.querySelector<HTMLElement>('[data-note="pads"]');
    if (list === null) return;
    const button = (action: string, words: string, label: string, kind: string): HTMLButtonElement => {
      const node = document.createElement('button');
      node.type = 'button';
      node.className = 'euc-button euc-pads__button';
      node.dataset.menu = action;
      node.dataset.padKind = kind;
      node.textContent = words;
      node.setAttribute('aria-label', label);
      return node;
    };
    const held = list.contains(document.activeElement);
    list.replaceChildren(...lessons.map((lesson) => {
      const row = document.createElement('li');
      row.className = 'euc-pads__row';
      const name = document.createElement('span');
      name.className = 'euc-pads__name';
      name.textContent = lesson.name || 'Controller';
      row.append(name, button('pad-again', 'Set up again', `Set up ${name.textContent} again`, lesson.kind),
        button('pad-forget', 'Forget', `Forget ${name.textContent}`, lesson.kind));
      return row;
    }));
    list.hidden = lessons.length === 0;
    // Forget takes away the row it stands in.
    if (held && this.screen === 'settings') this.focusPadSetupButton();
  }

  /**
   * Whether a controller is plugged in that nobody has set up: the pause card's
   * line and the join panel's. `beside`: another one works, and it is that one
   * the player holds.
   */
  setStrangers(connected: boolean, beside = this.strangerBeside): void {
    this.strangers = connected;
    this.strangerBeside = beside;
    const line = this.pause.querySelector<HTMLElement>('[data-note="pad-stranger"]');
    if (line !== null) {
      line.querySelector('p')!.textContent = `${beside ? 'Another' : 'This'} controller is not set up yet.`;
      line.hidden = !connected || this.strangerAnswered;
    }
    const join = this.couch.querySelector<HTMLElement>('[data-note="pad-stranger"]');
    if (join !== null) join.hidden = !connected;
  }

  private answerStranger(): void {
    this.strangerAnswered = true;
    this.setStrangers(this.strangers);
  }

  /** The About panel's scrollable text, when that panel is the one on screen. */
  private aboutText(): HTMLElement | null {
    return this.about.querySelector<HTMLElement>('[data-about="text"]');
  }

  /**
   * Scroll the About text by one input step, or report that it cannot move
   * that way (M40). `'up' | 'down'` are the pad's and the arrow keys' step;
   * the page and end forms are the keyboard's. Instant rather than smooth, so
   * a held d-pad's repeats and a test's assertion read the same position.
   */
  private scrollAboutText(region: HTMLElement, how: 'up' | 'down' | 'pageUp' | 'pageDown' | 'home' | 'end'): boolean {
    const max = Math.max(0, region.scrollHeight - region.clientHeight);
    const before = region.scrollTop;
    const line = aboutScrollStep(region.clientHeight);
    const page = Math.max(line, Math.round(region.clientHeight * 0.9));
    const target = how === 'up' ? before - line
      : how === 'down' ? before + line
        : how === 'pageUp' ? before - page
          : how === 'pageDown' ? before + page
            : how === 'home' ? 0
              : max;
    const next = Math.min(max, Math.max(0, target));
    if (Math.abs(next - before) < 1) return false;
    region.scrollTop = next;
    return true;
  }

  /** Push a new options record into the controls. Called on every change. */
  sync(options: GameOptions): void {
    this.options = options;

    this.setRider(options.character);
    // The attract state is a fact about the player, not about this screen, so
    // it is read from the record on every sync rather than latched here: the
    // moment the composition root writes `seenRiderChooser`, the chip settles.
    this.setRiderAttract(!options.seenRiderChooser);

    this.setValue('fieldOfViewTrim', options.fieldOfViewTrim);
    this.setText('fieldOfViewTrim-value', `${options.fieldOfViewTrim > 0 ? '+' : ''}${options.fieldOfViewTrim}°`);
    // While a switch is loading, the select keeps the choice being loaded
    // rather than snapping back to the saved tier for a frame or two.
    this.setChoice('quality', this.qualityBusy?.to ?? options.quality);
    this.setChoice('speedUnit', options.speedUnit);
    this.setChoice('showFps', options.showFps ? 'on' : 'off');
    this.setChoice('frameRateLimit', options.frameRateLimit);
    this.setChoice('defaultCamera', options.defaultCamera);
    this.writeFrameRateOffers();

    this.setValue('volumeMaster', Math.round(options.volumeMaster * 100));
    this.setText('volumeMaster-value', `${Math.round(options.volumeMaster * 100)}%`);
    this.setValue('volumeSfx', Math.round(options.volumeSfx * 100));
    this.setText('volumeSfx-value', `${Math.round(options.volumeSfx * 100)}%`);
    this.setValue('volumeUi', Math.round(options.volumeUi * 100));
    this.setText('volumeUi-value', `${Math.round(options.volumeUi * 100)}%`);
    this.setChoice('muted', options.muted ? 'on' : 'off');

    this.setChoice('steering', options.steering);
    this.setChoice('gamepadEnabled', options.gamepadEnabled ? 'on' : 'off');
    const setUp = this.settings.querySelector<HTMLButtonElement>('[data-menu="pad-setup"]');
    if (setUp !== null) setUp.disabled = !options.gamepadEnabled;
    const why = this.settings.querySelector<HTMLElement>('[data-note="pad-setup"]');
    if (why !== null) why.textContent = options.gamepadEnabled ? PAD_SETUP_NOTE : 'Switch Gamepad on first.';
    this.setValue('gamepadDeadZone', Math.round(options.gamepadDeadZone * 100));
    this.setText('gamepadDeadZone-value', `${Math.round(options.gamepadDeadZone * 100)}%`);

    this.setChoice('touchControls', options.touchControls);
    this.setChoice('touchSwapSides', options.touchSwapSides ? 'on' : 'off');
    this.setValue('touchScale', Math.round(options.touchScale * 100));
    this.setText('touchScale-value', `${Math.round(options.touchScale * 100)}%`);

    this.renderBindings();
    // Last, after the row has taken the saved value: disabling the Ultra
    // button must never be what moves the selection off it.
    this.writeQuality();
  }

  /**
   * The quality preference's two entrances and its readout, from one place.
   *
   * **The single writer of the toggle's pressed state and words** (§6.3 W2),
   * reached only from `sync` — `setQualityState` stores its view and calls
   * `sync` rather than writing anything itself. Every write is guarded, like
   * every other write in this file, so a redundant call changes no attribute
   * a screen reader or a stylesheet could notice.
   *
   * **The Ultra button is disabled, never removed or unpressed**, in a
   * multiplayer session: the row keeps showing a saved Ultra (the readout
   * says why this session draws High), a pad's walk passes over it (a
   * disabled button is not a stop), and nothing here writes the preference
   * back — that is the "do not silently overwrite the saved preference" half
   * of q201.
   */
  private writeQuality(): void {
    // **While a switch runs, the toggle keeps the state it was pressed in**
    // (the loading notice, 2026-09-25): `from`'s pressed tint under the busy
    // face, so the new state — tint, word and `aria-pressed` — lands in one
    // write, as the notice clears, rather than a frame or two before the
    // switch is done and presses are taken again.
    const busy = this.qualityBusy;
    const words = qualityStateWords(busy?.from ?? this.options.quality, this.qualityState);
    const busyWords = busy === null ? null : qualityBusyWords(busy);
    const kind = busyWords === null ? words.kind : 'busy';
    const state = busyWords?.state ?? words.state;
    const notice = busyWords?.notice ?? '';

    const toggle = this.title.querySelector<HTMLButtonElement>('[data-menu="ultra"]');
    if (toggle) {
      const pressed = words.pressed ? 'true' : 'false';
      if (toggle.getAttribute('aria-pressed') !== pressed) toggle.setAttribute('aria-pressed', pressed);
      if (toggle.disabled !== words.disabled) toggle.disabled = words.disabled;
      if (toggle.dataset.ultraState !== kind) toggle.dataset.ultraState = kind;
      const stateNode = toggle.querySelector<HTMLElement>('[data-ultra-text]');
      if (stateNode && stateNode.textContent !== state) stateNode.textContent = state;
      setBusy(toggle, busy !== null);
      const line = toggle.querySelector<HTMLElement>('[data-ultra-busy-text]');
      if (line && line.textContent !== notice) line.textContent = notice;
    }
    const status = this.title.querySelector<HTMLElement>('[data-ultra-status]');
    if (status && status.textContent !== notice) status.textContent = notice;

    const row = this.settings.querySelector<HTMLElement>('[data-option="quality"]');
    if (row) setBusy(row, busy !== null);
    const ultra = this.settings.querySelector<HTMLButtonElement>(
      '[data-choice="quality"][data-value="ultra"]',
    );
    if (ultra && ultra.disabled !== words.disabled) ultra.disabled = words.disabled;

    // The readout is already the panel's polite live region, so the notice
    // rides in it: beside the row, in the pause menu's Settings as well as
    // the title's, where the toggle is not on screen.
    const readout = this.settings.querySelector<HTMLElement>('[data-readout="quality-state"]');
    if (readout) {
      const text = busyWords?.notice ?? words.readout;
      if (readout.textContent !== text) readout.textContent = text;
      const hidden = text === '';
      if (readout.hidden !== hidden) readout.hidden = hidden;
      setBusy(readout, busy !== null, 'data-busy');
    }
    const sweep = this.settings.querySelector<HTMLElement>('[data-quality-sweep]');
    if (sweep && sweep.hidden !== (busy === null)) sweep.hidden = busy === null;
  }

  /**
   * A switch across Ultra has started, or (null) finished — the loading notice
   * (the owner's rides, 2026-09-25).
   *
   * `app/Game.ts` calls this with the busy state *before* the work and lets
   * the loop draw two frames, so the notice is on screen while the game is
   * frozen; it clears it two frames after the work, once the presses queued
   * behind the freeze have been delivered to a control that refuses them.
   * Stored and written through `sync`, like the tier state, so the toggle,
   * the select and the readout keep their one writer.
   */
  setQualityBusy(busy: QualityBusy | null): void {
    this.qualityBusy = busy;
    this.sync(this.options);
  }

  /**
   * The display's refresh rate, as the loop measures it (1.2.0). Called every
   * drawn frame; writes only when the rate rises past a limit's threshold.
   */
  setDisplayRate(hz: number): void {
    if (this.displayHz !== null && hz <= this.displayHz) return;
    const before = frameRateOffers(this.displayHz).length;
    this.displayHz = hz;
    if (frameRateOffers(hz).length !== before) this.writeFrameRateOffers();
  }

  /**
   * Hide the limits this display cannot use — except the one saved, which
   * stays visible and pressed so the row always shows the truth.
   */
  private writeFrameRateOffers(): void {
    const offered = frameRateOffers(this.displayHz);
    for (const button of this.settings.querySelectorAll<HTMLElement>('[data-choice="frameRateLimit"]')) {
      const value = button.dataset.value as FrameRateLimit;
      const hidden = !offered.includes(value) && value !== this.options.frameRateLimit;
      if (button.hidden !== hidden) button.hidden = hidden;
    }
  }

  /**
   * Say who is on the wheel, on the title chip and on the chooser.
   *
   * Two surfaces and one source, for the same reason `setWorld` writes the
   * world line on three panels: the answer to "who am I riding as" has to be
   * the same wherever it is asked, and the only way to guarantee that is for
   * one method to write all of them.
   *
   * `aria-pressed` rather than a class is what carries the state to a screen
   * reader — the "Riding now" pill is decorative and marked so, because a card
   * that announces both its name and its own selected-ness reads twice.
   */
  private setRider(id: CharacterId): void {
    const character = CHARACTERS.find((entry) => entry.id === id) ?? CHARACTERS[0];

    const name = this.title.querySelector<HTMLElement>('[data-rider-name]');
    if (name && name.textContent !== character.name) name.textContent = character.name;

    // The chip's own `--rider-swatch` is what its border and its attract glow
    // are drawn in, so the way in to the roster is always in the colour of the
    // rider the player is currently wearing.
    const chip = this.title.querySelector<HTMLElement>('.euc-rider-chip');
    chip?.style.setProperty('--rider-swatch', character.swatch);
    for (const dot of this.title.querySelectorAll<HTMLElement>('[data-rider-dot]')) {
      const current = dot.dataset.riderDot === character.id ? 'true' : 'false';
      if (dot.dataset.current !== current) dot.dataset.current = current;
    }

    for (const card of this.riders.querySelectorAll<HTMLElement>('[data-rider]')) {
      const active = card.dataset.rider === character.id;
      const pressed = active ? 'true' : 'false';
      if (card.getAttribute('aria-pressed') !== pressed) card.setAttribute('aria-pressed', pressed);
    }
  }

  /**
   * Have the chip advertise the roster, or stop.
   *
   * An attribute rather than a class, and CSS decides what it looks like — the
   * same division `data-stage` makes on the fresh-route panel (`DESIGN.md` §9).
   * It is deliberately *not* announced to a screen reader: the button's name
   * already says "change rider", and a live region firing on the title screen
   * would be an interruption where this is only an invitation.
   */
  private setRiderAttract(attract: boolean): void {
    const chip = this.title.querySelector<HTMLElement>('.euc-rider-chip');
    const value = attract ? 'true' : 'false';
    if (chip && chip.dataset.attract !== value) chip.dataset.attract = value;
  }

  /**
   * Tell the player their settings will not survive a reload.
   *
   * Shown only when it is true. A player in a private window who is never told
   * simply learns that this game forgets their settings, which is a bug report
   * nobody can act on.
   */
  setPersistenceWarning(persistent: boolean): void {
    const node = this.settings.querySelector<HTMLElement>('[data-menu="persistence"]');
    if (node) node.hidden = persistent;
  }

  /**
   * The requested-versus-effective quality facts (M39, `app/renderTier.ts`).
   *
   * Called by `app/Game.ts` at every tier trigger — boot, an options change,
   * a couch session opening or closing, a world swap — with what the renderer
   * actually drew. **Stored, then written through `sync`**, so the toggle and
   * the Settings panel have exactly one writer and are composed from the saved
   * preference and this view together (`qualityStateWords` says how a view that
   * describes a different request is treated).
   *
   * Nothing is announced on the title: the toggle's state word is ordinary
   * text inside the button. The Settings readout is a polite live region,
   * because the one time it changes while being looked at is a player choosing
   * Ultra and being told, in the same breath, that it could not start.
   */
  setQualityState(state: QualityStateView): void {
    this.qualityState = state;
    this.sync(this.options);
  }

  /**
   * Fill the results screen. Called once, just before it is shown.
   *
   * Everything arrives pre-formatted (see `ResultsView`), so this method is
   * only DOM writing. The two rebuilt regions — the split rows and the notes —
   * are cleared and re-created rather than diffed, which would be the wrong
   * trade in the HUD and is the right one here: this runs once per finished
   * run, and a diffing table is a great deal of code to avoid building six
   * rows.
   */
  setResults(view: ResultsView): void {
    const panel = this.results.querySelector<HTMLElement>('[data-menu="results-panel"]');
    if (panel) panel.dataset.record = view.isRecord ? 'true' : 'false';
    // **The card says which card it is** — see `ResultsView.mode`. Written on
    // every card, cleared on the ones that name no mode, so a rule scoped to
    // one of them cannot be left behind on the next card the panel draws.
    if (panel) panel.dataset.resultsMode = view.mode ?? '';

    this.setResultsText('results-heading', view.heading);
    this.setResultsText('results-total-caption', view.totalCaption);
    this.setResultsText('results-total', view.total);
    this.setResultsText('results-best-caption', view.bestCaption);
    this.setResultsText('results-best', view.best);
    this.setResultsText('results-delta', view.deltaToBest);

    const delta = this.results.querySelector<HTMLElement>('[data-menu="results-delta"]');
    if (delta) delta.dataset.ahead = view.ahead ? 'true' : 'false';

    // **The table says what it is, in the mode's own words** — see
    // `ResultsTable`. `data-compare` is the fact a stylesheet or a spec can
    // ask about without parsing a heading: whether these rows are measured
    // against anything.
    this.setResultsText('results-table-caption', view.table.caption);
    this.setResultsText('results-column-label', view.table.label);
    this.setResultsText('results-column-value', view.table.value);
    this.setResultsText('results-column-delta', view.table.delta);
    const table = this.results.querySelector<HTMLElement>('[data-menu="results-table"]');
    if (table) table.dataset.compare = view.table.delta === '' ? 'false' : 'true';
    const extra = view.table.extra ?? '';
    const extraHead = this.results.querySelector<HTMLElement>('[data-menu="results-column-extra"]');
    if (extraHead) {
      extraHead.textContent = extra;
      extraHead.hidden = extra === '';
    }

    const body = this.results.querySelector<HTMLElement>('[data-menu="results-rows"]');
    if (body) {
      body.textContent = '';
      for (const row of view.rows) {
        const tr = document.createElement('tr');

        // The checkpoint's name is the row's header, not a cell. That is what
        // lets a screen reader announce "Curb run" ahead of each value in the
        // row instead of reading three unlabelled numbers.
        const label = document.createElement('th');
        label.scope = 'row';
        label.className = 'euc-results__row-label';
        label.textContent = row.label;
        tr.appendChild(label);

        const time = document.createElement('td');
        time.className = 'euc-results__row-time';
        time.textContent = row.time;
        tr.appendChild(time);

        const rowDelta = document.createElement('td');
        rowDelta.className = 'euc-results__row-delta';
        rowDelta.dataset.ahead = row.ahead ? 'true' : 'false';
        rowDelta.textContent = row.delta;
        tr.appendChild(rowDelta);

        // The fourth column exists only while the table names it, so a mode
        // with three columns emits three cells rather than a blank fourth.
        if (extra !== '') {
          const rowExtra = document.createElement('td');
          rowExtra.className = 'euc-results__row-extra';
          rowExtra.textContent = row.extra ?? '';
          tr.appendChild(rowExtra);
        }

        body.appendChild(tr);
      }
    }

    // **The Tricks summary, in its own region** — M36 §36.6, and see
    // `ResultsView.tricks` for why it is not a row. Cleared and rebuilt the
    // same way the rows above are; one group per rider, and a group that is
    // not named is a card with one rider on it.
    const tricks = this.results.querySelector<HTMLElement>('[data-menu="results-tricks"]');
    const trickGroups = this.results
      .querySelector<HTMLElement>('[data-menu="results-tricks-groups"]');
    if (tricks !== null && trickGroups !== null) {
      const counts = view.tricks ?? [];
      trickGroups.textContent = '';
      for (const rider of counts) {
        const group = document.createElement('div');
        group.className = 'euc-results__trick-group';
        if (rider.rider !== '') {
          const name = document.createElement('span');
          name.className = 'euc-results__trick-rider';
          name.textContent = rider.rider;
          group.appendChild(name);
        }
        const list = document.createElement('dl');
        list.className = 'euc-results__trick-list';
        // The words are this screen's and the order is this screen's: the
        // landing everybody makes first, then the three things a rider chose
        // to do. `app/` hands over four numbers and no vocabulary.
        for (const [label, value] of [
          [TRICK_LABELS.cleanLandings, rider.cleanLandings],
          [TRICK_LABELS.chargedHops, rider.chargedHops],
          [TRICK_LABELS.spinsLanded, rider.spinsLanded],
          rider.airPoses === undefined
            ? [TRICK_LABELS.oneFootAirs, rider.oneFootAirs]
            : [TRICK_LABELS.airPoses, rider.airPoses],
        ] as const) {
          const pair = document.createElement('div');
          pair.className = 'euc-results__trick';
          const term = document.createElement('dt');
          term.textContent = label;
          const count = document.createElement('dd');
          count.textContent = value;
          pair.appendChild(term);
          pair.appendChild(count);
          list.appendChild(pair);
        }
        group.appendChild(list);
        trickGroups.appendChild(group);
      }
      // A heading over nothing is worse than no heading, and the four cards
      // with no session behind them send no counts at all.
      tricks.hidden = counts.length === 0;
    }

    const notes = this.results.querySelector<HTMLElement>('[data-menu="results-notes"]');
    if (notes) {
      notes.textContent = '';
      for (const note of view.notes) {
        const item = document.createElement('li');
        item.textContent = note;
        notes.appendChild(item);
      }
      // An empty `<ul>` still occupies its own margins, so the panel would gain
      // a gap for a list that is not there.
      notes.hidden = view.notes.length === 0;
    }
  }

  /**
   * Offer the time trial, or do not.
   *
   * A level with no authored route cannot be timed — the proving ground is a
   * measuring instrument rather than a place and carries no checkpoints — and
   * `ChallengeRun.available` has always answered the question. Nothing asked
   * it, so the button sat on the title screen doing precisely nothing when
   * clicked: no state change, no message, no focus movement. A control that
   * silently ignores the player is worse than one that is not there.
   */
  setChallengeAvailable(available: boolean): void {
    // Two buttons offer the same mode from two screens, and from M12 Phase 4
    // the answer can change while the game is running — a world swap is a new
    // plan, and whether a plan carries a route is a property of the plan.
    const title = this.title.querySelector<HTMLElement>('[data-menu="challenge"]');
    if (title) title.hidden = !available;
    const routes = this.routes.querySelector<HTMLElement>('[data-menu="trial-route"]');
    if (routes) routes.hidden = !available;
  }

  /**
   * Offer to pit, or do not — M23.
   *
   * **Not the mirror of `setChallengeAvailable`, and the difference is worth
   * stating.** That one hides an entrance on a world that cannot host the mode;
   * this hides an *exit* that only means anything inside one. A pause taken in
   * free ride offering "End session" would be a control with no session behind
   * it, and pressing it would have to do nothing — the exact failure the method
   * above was written for.
   *
   * There is no title-screen half: Track Day brings its own circuit, so its
   * entrance is always live.
   */
  setEndSessionAvailable(
    available: boolean,
    words: { readonly label: string; readonly note: string } | null = null,
  ): void {
    const button = this.pause.querySelector<HTMLElement>('[data-menu="end-session"]');
    if (button) button.hidden = !available;
    // **The words travel with the control** — M38, and M26 Phase 6's rule
    // applied to a button rather than to a table: one slot ends two different
    // sessions, and a card offering "see your best lap" over a trick score
    // would be three false words on the one screen whose job is to be
    // believed. Written only when the caller says which session it is, so a
    // hide never rewrites the label behind the player's back.
    if (words === null || button === null) return;
    const label = button.querySelector<HTMLElement>('.euc-button__label');
    if (label && label.textContent !== words.label) label.textContent = words.label;
    const note = button.querySelector<HTMLElement>('.euc-button__note');
    if (note && note.textContent !== words.note) note.textContent = words.note;
  }

  /**
   * Offer to start the attempt again, or do not — M38 §38.3's Retry.
   *
   * `setEndSessionAvailable`'s twin: an *exit* that only means anything inside
   * one mode, hidden everywhere else rather than drawn and made to do nothing.
   */
  setRetryRunAvailable(available: boolean): void {
    const button = this.pause.querySelector<HTMLElement>('[data-menu="retry-run"]');
    if (button) button.hidden = !available;
  }

  // -- Two players (M25 Phase 5) ----------------------------------------------

  /**
   * Offer a couch session, or do not.
   *
   * `setChallengeAvailable`'s shape and not its reason. That one hides an
   * entrance on a world that cannot host the mode; this hides one on a
   * *machine* that cannot host it — a phone has one screen's width and one
   * pair of hands, and an entrance leading to a panel that could never arm is
   * worse than no entrance at all.
   *
   * The answer can change while the game is running, which is why this is a
   * method rather than a construction-time flag: a window dragged wider, or
   * the first gamepad of the session appearing, both make it true.
   */
  setCouchAvailable(available: boolean): void {
    const button = this.title.querySelector<HTMLElement>('[data-menu="couch"]');
    if (button) button.hidden = !available;
    // **And the panel says how many entrances it is holding**, because an
    // eighth one is a layout question as well as an offer: seven stacked
    // buttons fit an ordinary laptop and eight do not (M23's finding, one
    // button later). One data attribute, and the stylesheet owns every
    // consequence of it — the same division `data-stage` and `data-split`
    // make (`DESIGN.md` §9). Keying the layout off the *cause* rather than off
    // a second copy of the width threshold is what stops the two drifting.
    const value = available ? 'true' : 'false';
    if (this.title.dataset.couch !== value) this.title.dataset.couch = value;
  }

  /**
   * Draw every seat, and arm or disarm Start.
   *
   * Every sentence on the panel is composed here from the facts in the view,
   * for the reason the fresh-route panel's refusals are: a caller that could
   * compose "Player 2 is in" is a caller that could compose it wrongly, and
   * this is the screen where a wrong word is the difference between a guest
   * pressing the right button and giving up.
   */
  setCouchView(view: CouchView): void {
    for (let seat = 0; seat < view.seats.length; seat += 1) {
      const card = this.couch.querySelector<HTMLElement>(`[data-couch-seat="${seat}"]`);
      if (card === null) continue;
      const entry = view.seats[seat];
      const claimed = entry.device !== null;
      const value = claimed ? 'true' : 'false';
      if (card.dataset.claimed !== value) card.dataset.claimed = value;

      // `characterSpec` rather than a find over `CHARACTERS`, because the cop is
      // deliberately not in the playable roster (M18) and a seat holding him on
      // the chase ride (q215) must be drawn as him, not as the roster's first.
      const character = characterSpec(entry.character);
      card.style.setProperty('--rider-swatch', character.swatch);

      const name = card.querySelector<HTMLElement>(`[data-couch-rider="${seat}"]`);
      if (name && name.textContent !== character.name) name.textContent = character.name;

      // **The seat holding Dorkins says it holds the slot** — M39 Part P
      // (q215): the room has to know who the cop is before Start, and the
      // name alone reads as a costume. The words go in the hint line under
      // the arrows rather than after the name, and the reason is a fit: the
      // name track is a 10.5rem card's (§9k) and `Officer Dorkins — the cop`
      // wraps it to two lines, which lifts that card's arrows off the row the
      // pad walks (`ui/menuRows.ts` clusters by geometry). `The cop` is
      // shorter than `Change rider`, so it costs no height anywhere; and it
      // stops being `aria-hidden` on that card only, so a screen reader hears
      // "Officer Dorkins, the cop" where a sighted player reads it.
      const hint = card.querySelector<HTMLElement>('.euc-couch__hint');
      if (hint) {
        const cop = entry.character === COP_CHARACTER.id;
        const words = cop ? COUCH_COP_HINT : COUCH_RIDER_HINT;
        if (hint.textContent !== words) hint.textContent = words;
        const hidden = cop ? 'false' : 'true';
        if (hint.getAttribute('aria-hidden') !== hidden) hint.setAttribute('aria-hidden', hidden);
        const role = cop ? 'cop' : 'outlaw';
        if (card.dataset.couchRole !== role) card.dataset.couchRole = role;
      }

      const status = card.querySelector<HTMLElement>(`[data-couch-status="${seat}"]`);
      const line = couchSeatLine(entry, view.spare, this.padsTaught);
      const text = seatLineText(line);
      // Compared as prose and drawn as segments — `renderSeatLine` says why the
      // two cannot disagree, and the comparison is what keeps a redraw from
      // rebuilding a line a player is halfway through reading.
      if (status && status.textContent !== text) renderSeatLine(status, line);
    }

    // The mode choice: a *report* of what `Game` holds, written only when it
    // differs, so the pad walking the panel and a claim redrawing it cannot
    // fight each other mid-press.
    //
    // The contact toggle used to be reported on the same terms. It is gone with
    // its control (the owner's 2026-08-27 ride); contact is on, always, and
    // nothing on this screen says otherwise.
    writeModeChooser(this.couch, view.ride);
    // **And grey out what this room cannot have** — M27 Phase 1, the pause
    // menu's rule brought to the entrance. `disabled` is the same right
    // spelling here as there: the pad's walk steps over a stop it could not
    // use, and a pointer gets the game's own unavailable styling for free.
    for (const button of this.couch.querySelectorAll<HTMLButtonElement>('[data-couch-mode]')) {
      const id = button.dataset.couchMode;
      const off = id !== undefined && view.blocked.includes(id as CouchRide);
      if (button.disabled !== off) button.disabled = off;
    }
    // Held as well as written, because the sentence names a venue now (M36
    // Phase 5) and the venue can change without the room's blocked list
    // changing — a press on this panel's own venue row does exactly that.
    this.joinBlockReason = view.blockReason;
    this.writeCouchNote(this.couch.querySelector<HTMLElement>('.euc-field__note'), view.blockReason);

    const start = this.couch.querySelector<HTMLButtonElement>('[data-menu="couch-start"]');
    // **Disabled rather than hidden.** A player who can see the control they
    // are working towards knows the panel is going somewhere; one that appears
    // out of nowhere the instant the second seat fills is also one that can be
    // pressed by the very keystroke that filled it.
    if (start) start.disabled = !view.ready;
  }

  /**
   * Show — or hide — the pause menu's mode switch, and light the current one.
   *
   * **Hidden rather than absent, and hidden by the same rule `end-session`
   * uses**: a control that exists only in some sessions is a control the pad's
   * walk has to be able to skip, and `focusableControls` skips a `hidden`
   * subtree for free. Passing `null` is "this is not a couch session", which is
   * every single-player pause in the game and therefore the common case.
   *
   * The chooser is a report here exactly as it is on the join panel: `Game`
   * holds what the session is for, and a switch that latched its own last press
   * would disagree with the ride the moment a mode entrance refused.
   */
  setPauseCouchRide(
    ride: CouchRide | null,
    blocked: readonly CouchRide[] = [],
    reason: CouchBlockReason = null,
  ): void {
    this.writeCouchSwitch(this.pause, 'pause-couch', ride, blocked, reason);
  }

  /**
   * The same control on the results card — the owner's 2026-08-28 ride.
   *
   * **The same method, the same words, a different card**, and that is the
   * whole design: a player who learned to change mode from the pause menu must
   * not have to learn a second control at the end of a match. Its own label
   * ("Play next" rather than "Playing") is the one thing that differs, because
   * a finished match is not a session in progress and a chooser that said
   * `Playing` over a results card would be reporting a ride nobody is on.
   *
   * `null` is every single-player results card in the game, which is almost all
   * of them.
   */
  setResultsCouchRide(
    ride: CouchRide | null,
    blocked: readonly CouchRide[] = [],
    reason: CouchBlockReason = null,
  ): void {
    this.writeCouchSwitch(this.results, 'results-couch', ride, blocked, reason);
  }

  /** One writer for both copies of the switch, so the two cannot drift. */
  private writeCouchSwitch(
    panel: HTMLElement,
    hook: string,
    ride: CouchRide | null,
    blocked: readonly CouchRide[],
    reason: CouchBlockReason = null,
  ): void {
    // Recorded before the early exit, for `setCouchView`'s reason: a venue
    // press has to be able to rewrite this note without a switch being offered.
    if (hook === 'pause-couch') this.pauseBlockReason = reason;
    else this.resultsBlockReason = reason;

    const block = panel.querySelector<HTMLElement>(`[data-menu="${hook}"]`);
    if (block === null) return;
    const hidden = ride === null;
    if (block.hidden !== hidden) block.hidden = hidden;
    if (ride === null) return;
    writeModeChooser(block, ride);

    // **A mode this world cannot carry is disabled rather than dead**, and
    // `disabled` is the exact right spelling twice over: `focusableSelector`
    // excludes it, so the pad's walk steps over a stop it could not use, and a
    // pointer gets the game's own unavailable styling for free.
    //
    // The reason goes in the note, because the note is the only line either
    // button shares — and a player who presses nothing and is told nothing is a
    // player who thinks the game is broken (the fresh-route panel's rule).
    for (const button of block.querySelectorAll<HTMLButtonElement>('[data-couch-mode]')) {
      const id = button.dataset.couchMode;
      const off = id !== undefined && blocked.includes(id as CouchRide);
      if (button.disabled !== off) button.disabled = off;
    }
    this.writeCouchNote(block.querySelector<HTMLElement>('.euc-field__note'), reason);
  }

  /**
   * Treat Enter and Space as a seat claim rather than as a button press.
   *
   * Set while a device that holds no seat could press them — which is exactly
   * while the join panel is up and the keyboard is unclaimed. The rule and the
   * reason are on `onKeyDown`; this is only the switch.
   */
  setSuppressConfirmKeys(suppress: boolean): void {
    this.claimKeys = suppress;
  }

  // -- New route from inside a ride (M20) -------------------------------------

  /**
   * What the two `New route` buttons say, and whether they can be pressed.
   *
   * **The words belong to this screen** — M12 Phase 4's rule, applied to the
   * one control that has to speak while it works. Generating a route is not
   * instant, the button lives on a card with no status line of its own, and a
   * button that looked idle while the game built a world would be pressed
   * twice. So it narrates itself, in three states and no more:
   *
   *   - `idle` — the offer, and the sentence that tells a player who has never
   *     opened Fresh route that other courses exist at all. That sentence is
   *     the whole point of this feature.
   *   - `building` — pressed, working, and disabled so it cannot be pressed
   *     again. `app/Game.ts` refuses a second request anyway; this is so the
   *     player is not left wondering whether the first one landed.
   *   - `failed` — the generator refused every attempt. Rare (one in sixteen
   *     billion by the retry budget) and it still needs words, because the
   *     alternative is a button that does nothing and a player who concludes
   *     the game is broken. Names the fix, does not apologise — the same shape
   *     the fresh-route panel's own refusals take.
   */
  setNewRouteStage(stage: 'idle' | 'building' | 'failed'): void {
    const note = stage === 'building'
      ? 'Generating…'
      : stage === 'failed'
        ? 'That one did not build — press again for another'
        : 'Swap to a brand-new procedurally generated course';
    // Both cards carry the control, and neither knows about the other: a player
    // pauses mid-run *or* finishes one, and whichever card they are looking at
    // has to be the one that speaks.
    for (const panel of [this.pause, this.results]) {
      const button = panel.querySelector<HTMLButtonElement>('[data-menu="new-route"]');
      if (button) button.disabled = stage === 'building';
      for (const choice of panel.querySelectorAll<HTMLButtonElement>('[data-menu="switch-mode"]')) {
        choice.disabled = stage === 'building';
      }
      const modeNote = panel.querySelector<HTMLElement>('[data-menu$="-couch"] .euc-field__note');
      if (modeNote && stage !== 'idle') {
        modeNote.textContent = stage === 'building'
          ? 'Building a fresh course…'
          : 'No suitable course found. Choose the mode again to retry, or keep riding.';
      }
      const target = panel.querySelector<HTMLElement>('[data-note="new-route"]');
      if (target && target.textContent !== note) target.textContent = note;
    }
    if (stage === 'idle') this.writeCouchNotes();
  }

  // -- Fresh routes (M12 Phase 4) ---------------------------------------------

  /** Whatever is in the seed field right now, unnormalised. */
  get seed(): string {
    return this.seedField?.value ?? '';
  }

  /**
   * Put a seed in the field.
   *
   * Guarded like every other write in this file, and here the guard is what
   * stops the caret jumping to the end of the field while somebody is editing
   * the middle of a seed — assigning `value` moves the selection even when the
   * string is unchanged.
   */
  setSeed(seed: string): void {
    if (this.seedField && this.seedField.value !== seed) this.seedField.value = seed;
  }

  /**
   * Keep the mode that sent the player here visible in the controls.
   *
   * Knockabout may need Fresh route as a prerequisite, but that detour is not
   * a change of mind. Its primary route action therefore names Knockabout and
   * the unrelated Time trial choice leaves the focus order until the player
   * returns to the ordinary Fresh-route entrance.
   */
  setRoutePurpose(purpose: RoutePurpose): void {
    this.purpose = purpose;
    const stage = this.routes.querySelector<HTMLElement>('[data-menu="route-stage"]');
    if (stage) stage.dataset.purpose = purpose;

    // A mode that cannot run on any hand-built place must not be offered one —
    // `writeVenueOffer` is where that is argued.
    this.writeVenueOffer();

    const ride = this.routes.querySelector<HTMLButtonElement>('[data-menu="ride-route"]');
    if (ride) {
      ride.textContent = purpose === 'knockabout'
        ? 'Play Knockabout on this route'
        : purpose === 'chase'
          ? 'Start the chase on this route'
          : 'Ride this route';
    }

    const note = this.routes.querySelector<HTMLElement>('[data-menu="surprise"] .euc-button__note');
    if (note) {
      note.textContent = purpose === 'knockabout'
        ? 'Generate a brand-new route and start Knockabout, no typing'
        : purpose === 'chase'
          ? 'Generate a brand-new route and start the chase, no typing'
          : 'Procedurally generate a brand-new route, no typing';
    }
  }

  /**
   * Say which world is loaded, on every screen that should say it.
   *
   * Three panels carry the line and they carry the same one: the title, where
   * it says what Start ride will ride; the pause card, which is where a player
   * mid-route goes to find out what they are on; and the fresh-route panel
   * itself. The seed is the point of all three — `docs/PLANS.md` §13 q5 asks
   * for generated routes to be *seed-forward*, and a route whose seed the
   * player can only recover by remembering what they typed is not.
   *
   * The riding HUD deliberately does not carry it. A seed is something a player
   * needs when they are choosing, sharing, or comparing a time — never at
   * 15 m/s with a kerb coming.
   */
  setWorld(view: WorldView): void {
    const generated = view.world === 'generated';
    const line = generated ? `Fresh route · ${view.seed}` : WORLD_LINES[view.world];
    this.writeStarts(view);
    for (const panel of [this.pause, this.routes]) {
      const node = panel.querySelector<HTMLElement>('[data-menu="world"]');
      if (node && node.textContent !== line) node.textContent = line;
      if (node) node.dataset.generated = generated ? 'true' : 'false';
    }

    // **Both copies of the venue chooser, from one writer** — M36 Phase 5, and
    // `writeModeChooser`'s rule for the same reason: the join panel and the
    // fresh-route panel are two views of one fact, and a second writer is how
    // two views start disagreeing. This replaced *Go back to the hand-built
    // city*, which asked whether this *is* the city and could only ever offer
    // one answer; the row names every place and lights the one you are on.
    writeVenueChooser(this.routes, view.world);
    writeVenueChooser(this.couch, view.world);

    // **The contextual scoring action, from the same one writer** — M38
    // §38.6. It is a fact about the loaded place, so it is written where every
    // other fact about the loaded place is written; a second writer keyed on a
    // press would disagree the moment `Game.pickVenue` refused one.
    const trickRun = this.routes.querySelector<HTMLElement>('[data-menu="trick-run"]');
    if (trickRun) trickRun.hidden = !offersTrickRun(view.world);
    // **And both of its notes name the park the press would ride** — 1.4.0,
    // the second park. The title's button keeps a loaded park and brings
    // Switchback otherwise; the routes panel's is drawn only at a park, so it
    // names the loaded one. One rule (`trickVenueName`) answers both.
    this.trickVenue = trickVenueName(view);
    const trickNote = trickRunNote(this.trickVenue);
    for (const panel of [this.title, this.routes]) {
      const note = panel.querySelector<HTMLElement>('[data-menu="trick-run"] .euc-button__note');
      if (note && note.textContent !== trickNote) note.textContent = trickNote;
    }

    // The copy button stays generated-only: a link is only worth copying when
    // it carries a seed somebody else could not otherwise guess.
    const copy = this.routes.querySelector<HTMLElement>('[data-menu="copy-link"]');
    if (copy) copy.hidden = !generated;

    // Couch race notes still name the loaded lap venue. The title now opens
    // a chooser, whose initial focus follows the loaded track when offered.
    this.lapVenue = lapVenueName(view);
    this.lapsHere = view.lap;
    for (const button of this.tracks.querySelectorAll<HTMLElement>('[data-venue]')) {
      button.toggleAttribute('data-focus-first', button.dataset.venue === view.world);
    }
    // And the mode chooser's race clause, wherever it stands. Rewritten here
    // rather than waiting for the next `setCouchView` because the venue can
    // change *while the join panel is open* — that is the whole point of the
    // control one block up.
    this.writeCouchNotes();
  }

  /**
   * The title's first card, from the loaded world (2026-10-22; four cards
   * since 1.4.0). It names what Start ride will ride — or, while the Wharf or
   * the yard is loaded (each has its own card), offers the town instead. The
   * stage cards and the NYC card are fixed.
   */
  private writeStarts(view: WorldView): void {
    const { first, loadsTown } = startPlacesFor(view.world, view.home);
    const card = this.title.querySelector<HTMLElement>('[data-menu="start"]');
    if (card === null) return;
    const set = (note: string, text: string): void => {
      const node = card.querySelector<HTMLElement>(`[data-note="${note}"]`);
      if (node && node.textContent !== text) node.textContent = text;
    };
    set('start-place', first === 'route' ? `Fresh route · ${view.seed}` : START_NAMES[first]);
    set('start-note', START_NOTES[first]);
    const art = card.querySelector<HTMLElement>('[data-note="start-art"]');
    if (art && art.dataset.art !== first) {
      art.innerHTML = startPicture(first);
      art.dataset.art = first;
    }
    if (loadsTown) card.dataset.place = 'town';
    else delete card.dataset.place;
    card.dataset.startPlace = first;
  }

  /**
   * Which venues the fresh-route panel is offering, if any.
   *
   * **This is the "explicitly decline Chase and Knockabout at the park" clause
   * of §36 Phase 5, said where the refusal actually lands.** Both modes answer
   * a world they cannot run on by opening this panel and naming what they need
   * — a through line, or things to hit — and *no hand-built place has either*.
   * So a row of venues on that panel would be three buttons that each take the
   * player somewhere the mode will refuse again, which is the stranded card
   * M23 taught this file about. What the panel offers instead is Surprise me
   * and the seed field, which are the legal answers, and they are already the
   * emphasis the stage is carrying.
   *
   * Hidden rather than disabled, unlike a blocked mode: a disabled row would
   * be saying "these places exist and you may not have them", when the truth is
   * that the question on screen is not about places at all.
   */
  private writeVenueOffer(): void {
    const group = this.routes.querySelector<HTMLElement>('[data-menu="venue-chooser"]');
    const hidden = this.purpose !== 'ride';
    if (group && group.hidden !== hidden) group.hidden = hidden;
  }

  /** One writer for every copy of the mode chooser's note, so none goes stale. */
  private writeCouchNotes(): void {
    this.writeCouchNote(
      this.couch.querySelector<HTMLElement>('.euc-field__note'),
      this.joinBlockReason,
    );
    this.writeCouchNote(
      this.pause.querySelector<HTMLElement>('[data-menu="pause-couch"] .euc-field__note'),
      this.pauseBlockReason,
    );
    this.writeCouchNote(
      this.results.querySelector<HTMLElement>('[data-menu="results-couch"] .euc-field__note'),
      this.resultsBlockReason,
    );
  }

  private writeCouchNote(note: HTMLElement | null, reason: CouchBlockReason): void {
    if (note === null) return;
    const text = couchBlockNote(reason, this.lapVenue, this.trickVenue);
    if (note.textContent?.trim() !== text) note.textContent = text;
  }

  /**
   * The fresh-route panel's one line about the seed in the field.
   *
   * `building` is the reason this is a state rather than a message written once
   * on failure. Generating a route is up to a second and a half of blocked main
   * thread on the seeds that need every attempt — which is exactly the seeds
   * that are about to be refused — so without this the player presses a button,
   * the game stops dead, and then tells them no. Saying so first costs one
   * frame (`app/Game.ts` defers the work by one) and turns a freeze into a wait.
   */
  setRouteStatus(status: RouteStatus): void {
    const node = this.routes.querySelector<HTMLElement>('[data-menu="route-status"]');
    if (!node) return;

    const [tone, message] = routeStatusLine(status, this.lapsHere);
    if (node.textContent !== message) node.textContent = message;
    node.dataset.tone = tone;

    // The panel's emphasis moves with the state: before a route exists the one
    // useful control is the one that makes one, and the instant one exists the
    // useful control is the one that rides it. Written as a value and styled in
    // `game.css`; this file never decides what "primary" looks like.
    const stage = this.routes.querySelector<HTMLElement>('[data-menu="route-stage"]');
    if (stage) stage.dataset.stage = status.kind === 'ready' ? 'ready' : 'pick';
  }

  /**
   * The controls section's one line about the pad.
   *
   * Five states rather than a boolean, because each calls for different
   * advice — telling a player who unticked the box to press a button to wake
   * the pad would be advice the game ignores. Written at construction and on
   * every change (M10 QA, F4): the paragraph used to be filled only by a
   * connection *transition*, so a player who opened Settings with no pad ever
   * attached read an empty line. `unsupported` joined at the Linux QA pass:
   * a browser can report a pad without the standard button layout (Firefox on
   * Linux is the documented case), and that pad looked exactly like no pad —
   * the one situation where the right advice is a different browser rather
   * than a different cable. `lost` joined at M25 Phase 4, and it is the only
   * one that names a *seat*: a couch player's pad dying holds their place
   * rather than dissolving it, and the line has to say so or the game looks
   * like it forgot them. Since §52 the cure for `unsupported` is the set-up,
   * and `beside` is a taught controller that a standard one keeps from riding.
   * `connected-stranger` is both at once: the one that works, and one that waits.
   */
  setGamepadStatus(
    status: 'connected' | 'connected-stranger' | 'searching' | 'disabled' | 'unsupported' | 'lost' | 'beside',
    seat: number = 0,
  ): void {
    const node = this.settings.querySelector<HTMLElement>('[data-menu="gamepad-status"]');
    if (node) {
      node.textContent = status === 'connected' || status === 'connected-stranger'
        ? 'Gamepad connected. The keyboard keeps working at the same time.'
          + (status === 'connected' ? '' : ' Another controller is not set up yet.')
        : status === 'disabled'
          ? 'Gamepad input is switched off. Tick the box to use a pad.'
          : status === 'lost'
            ? `Player ${seat + 1}'s gamepad disconnected. Their seat is being held — `
              + `reconnect a pad and press A${this.padsTaught ? ', Start or your HOP' : ' or Start'} to take it back.`
            : status === 'unsupported'
              ? 'A controller is connected that is not set up yet. Press Set up a controller.'
              : status === 'beside'
                ? 'Two controllers are connected. Unplug the other one to ride with the one you set up.'
              : 'No gamepad detected. Connect one and press a button to wake it.';
    }
  }

  /**
   * The touch section's one line, written the same way the pad's is: from the
   * current state rather than from the last transition.
   *
   * Four states rather than three, because "Automatic, and they are on screen"
   * and "Automatic, and they are not" are the two a player is actually trying
   * to tell apart when they open this screen — usually on a laptop that has a
   * touchscreen the game has not seen used yet.
   */
  setTouchStatus(status: TouchStatus): void {
    const node = this.settings.querySelector<HTMLElement>('[data-menu="touch-status"]');
    if (!node) return;
    node.textContent = status === 'shown'
      ? 'On-screen controls are showing. A keyboard or pad keeps working alongside them.'
      : status === 'forced'
        ? 'On-screen controls are always shown, on every device.'
        : status === 'disabled'
          ? 'On-screen controls are switched off. This device needs a keyboard or a pad.'
          : 'Automatic: the controls appear on a touchscreen, or the first time you '
            + 'touch this screen.';
  }

  dispose(): void {
    this.stopSideRail();
    this.parent.removeEventListener('click', this.onClick);
    this.settings.removeEventListener('input', this.onInput);
    this.seedField?.removeEventListener('keydown', this.onSeedKeyDown);
    window.removeEventListener('keydown', this.onKeyDown, true);
    this.title.remove();
    this.tracks.remove();
    this.pause.remove();
    this.settings.remove();
    this.results.remove();
    this.routes.remove();
    this.riders.remove();
    this.couch.remove();
    this.about.remove();
    this.online.remove();
    this.padSetup.remove();
  }

  // -------------------------------------------------------------------------

  private mount(modifier: string, html: string): HTMLDivElement {
    const root = document.createElement('div');
    root.className = `euc-menu euc-ui ${modifier}`;
    root.hidden = true;
    root.innerHTML = html;
    // The page's Content-Security-Policy refuses a `style=` attribute, in
    // markup and in an `innerHTML` template alike, so a template names its
    // colour in `data-rider-swatch` and it is applied here through the CSSOM,
    // which the policy allows.
    for (const element of root.querySelectorAll<HTMLElement>('[data-rider-swatch]')) {
      element.style.setProperty('--rider-swatch', element.dataset.riderSwatch ?? '');
    }
    this.parent.appendChild(root);
    return root;
  }

  private panelFor(screen: MenuScreen): HTMLElement | null {
    if (screen === 'title') return this.title;
    if (screen === 'tracks') return this.tracks;
    if (screen === 'online') return this.online;
    if (screen === 'pause') return this.pause;
    if (screen === 'settings') return this.settings;
    if (screen === 'results') return this.results;
    if (screen === 'routes') return this.routes;
    if (screen === 'riders') return this.riders;
    if (screen === 'couch') return this.couch;
    if (screen === 'about') return this.about;
    if (screen === 'padSetup') return this.padSetup;
    return null;
  }

  /**
   * The control the gamepad's cursor is sitting on — M25 Phase 5 QA.
   *
   * **`:focus-visible` is a heuristic about *keys*, and a gamepad presses
   * none.** The ring below `game.css`'s focus rule is granted by the browser
   * only when it believes the human is navigating by keyboard, and every
   * engine re-arms that belief differently: Chrome takes any keydown at all,
   * even one this game swallows; Firefox takes only a focus-moving Tab. A pad
   * emits neither. So one mouse click on a menu button ends the ring for the
   * rest of the session and the pad walks an invisible cursor — reported from
   * Firefox on Ubuntu, and reproducible in Chromium the moment nobody happens
   * to touch a key.
   *
   * The fix is the one this file already uses for the couch cards: the script
   * writes an attribute and the stylesheet owns the consequence. Nothing here
   * asks a browser what it thinks the player is doing.
   *
   * Deliberately *not* set for every scripted focus. A panel opened with the
   * mouse must still come up ringless — that is the whole reason the rule is
   * `:focus-visible` and not `:focus` — so the marker follows `padDriving`,
   * which is a fact about who is steering rather than about how focus moved.
   */
  private padCursor: HTMLElement | null = null;
  /**
   * Whether the gamepad is the device currently walking the menus.
   *
   * True from any pad menu action (`navigate`/`confirm` are reachable from
   * nothing else — `Game.handleMenuAction` is wired only to `onMenuAction`),
   * false again the moment a real pointer or a real key arrives. A synthetic
   * click does not count, because `confirm()` produces one on the pad's behalf
   * and a pad confirming a button must not hand the cursor to the mouse.
   */
  private padDriving = false;

  /** Move the drawn cursor, or take it away. Idempotent. */
  private setPadCursor(node: HTMLElement | null): void {
    if (this.padCursor === node) return;
    if (this.padCursor !== null) delete this.padCursor.dataset.padCursor;
    this.padCursor = node;
    if (node !== null) node.dataset.padCursor = 'true';
  }

  /** The pointer or the keyboard has taken over; the pad's ring goes away. */
  private releasePadCursor(): void {
    this.padDriving = false;
    this.setPadCursor(null);
  }

  /**
   * Where a panel starts, which is **not always its first focusable node**.
   *
   * DOM order is the default and was the whole rule until the owner's
   * 2026-08-31 couch ride. The couch mode switch is drawn *above* the actions
   * on the pause card and the results card — the right place for it to read —
   * so "the first focusable node" put the cursor on **Free ride** while a race
   * was running, one confirm press away from ending everybody's race for them.
   * A player pausing on the last lap and pressing A to carry on lost the race.
   *
   * So a panel may name where focus starts, and the two that carry a control
   * which changes what the whole room is doing must. `data-focus-first` is
   * honoured only while it is on screen and focusable, so a named button that
   * is hidden or disabled falls back to the DOM order rather than swallowing
   * the focus; a panel that names nothing behaves exactly as it always has.
   */
  private focusFirst(panel: HTMLElement | null): void {
    if (panel === null) return;
    // The set-up starts on its heading, so that a stray Enter neither skips nor leaves.
    if (panel === this.padSetup) {
      this.padPanel.heading.focus();
      this.setPadCursor(null);
      return;
    }
    const shown = (node: Element): node is HTMLElement =>
      node instanceof HTMLElement && node.offsetParent !== null;
    const named = panel.querySelector('[data-focus-first]');
    const found = (named !== null && shown(named) && named.matches(focusableSelector()) ? named : null)
      ?? [...panel.querySelectorAll(focusableSelector())].find(shown)
      ?? null;
    // A panel that opens on a choice row (Settings) opens on its value.
    const first = found === null ? null : pressedInRow(found);
    first?.focus();
    // A pad that opened this panel keeps its cursor across the boundary; a
    // mouse that opened it gets the ringless panel `:focus-visible` promises.
    this.setPadCursor(this.padDriving ? first : null);
  }

  private readonly onClick = (event: MouseEvent): void => {
    if (this.loadingBusy) return;
    // **`detail > 0` is what makes this a *pointer* click.** `confirm()` calls
    // `.click()` on the pad's behalf and a keyboard Enter on a focused button
    // produces one too; both arrive here with `detail === 0`. Clearing on
    // those would mean the pad switched its own cursor off every time it
    // pressed A, which is the bug this method is helping to fix.
    if (event.detail > 0) this.releasePadCursor();

    const target = event.target;
    // **`Element`, not `HTMLElement`, and that is not pedantry.** The rider
    // cards carry an inline SVG portrait that covers most of their area, and an
    // `SVGElement` is not an `HTMLElement` — so the narrower guard returned
    // early on every click that landed on a picture, and the card silently did
    // nothing. `closest` is defined on `Element`, which is all this handler
    // needs from it.
    if (!(target instanceof Element)) return;

    // The banner is a plain link everywhere the online game can run. Where it
    // cannot, a plain press opens the notice; a new-tab press is left alone.
    if (this.onlineMissing && target.closest('.euc-online') !== null
      && !(event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)) {
      event.preventDefault();
      this.show('online');
      return;
    }

    const binding = target.closest<HTMLElement>('[data-binding-set]');
    if (binding) {
      this.startListening(binding.dataset.bindingSet as BindableAction);
      return;
    }

    const clear = target.closest<HTMLElement>('[data-binding-clear]');
    if (clear) {
      this.assign(clear.dataset.bindingClear as BindableAction, []);
      return;
    }

    const choice = target.closest<HTMLButtonElement>('[data-choice]');
    if (choice) {
      this.choose(choice);
      return;
    }

    // **The nearest `data-menu` ancestor, and the two attributes above are why
    // the chip's own label is not one.** A click lands on whatever element is
    // under the pointer — the `<strong>` inside a button, not the button — and
    // an unknown action here is a silent no-op by design. So a query hook that
    // lives *inside* a control must not be spelled `data-menu`, or the control
    // stops working with nothing to show for it. The routes panel's `world`,
    // `seed` and `route-status` hooks are safe because none of them is inside a
    // button; the rider chip's name and swatch are, and are not.
    const action = target.closest<HTMLElement>('[data-menu]')?.dataset.menu;
    if (action === undefined) return;

    if (action === 'start' || action === 'start-place') {
      // The card's own `data-place`, never a nested one: Start ride carries a
      // place only while it offers the town from a stage that has its own card.
      const place = target.closest<HTMLElement>('[data-menu]')?.dataset.place;
      if (place !== undefined) this.callbacks.onStartPlace(place);
      else if (action === 'start') this.callbacks.onStartRide();
    }
    else if (action === 'challenge') this.callbacks.onStartChallenge();
    else if (action === 'knockabout') this.callbacks.onStartKnockabout();
    else if (action === 'chase') this.callbacks.onStartChase();
    // -- M23 -----------------------------------------------------------------
    else if (action === 'track-day') this.show('tracks');
    else if (action === 'tracks-back') this.closeTracks();
    else if (action === 'online-back') this.closeOnline();
    else if (action === 'lap-venue') {
      const venue = target.closest<HTMLElement>('[data-venue]')?.dataset.venue;
      if (venue !== undefined) this.callbacks.onStartTrackDay(venue);
    }
    else if (action === 'end-session') this.callbacks.onEndSession();
    else if (action === 'trick-run') this.callbacks.onStartTrickRun();
    else if (action === 'retry-run') this.callbacks.onRetryRun();
    else if (action === 'resume') this.callbacks.onResume();
    else if (action === 'settings') this.callbacks.onOpenSettings();
    else if (action === 'back') this.callbacks.onCloseSettings();
    // -- M40 -----------------------------------------------------------------
    else if (action === 'about') this.openAbout();
    else if (action === 'about-back') this.closeAbout();
    // -- PLANS §52 -----------------------------------------------------------
    else if (action === 'pad-setup') this.callbacks.onOpenPadSetup(null);
    else if (action === 'pad-again' || action === 'pad-forget') {
      const kind = target.closest<HTMLElement>('[data-pad-kind]')?.dataset.padKind;
      if (kind === undefined) return;
      if (action === 'pad-again') this.callbacks.onOpenPadSetup(kind);
      else this.callbacks.onForgetPad(kind);
    }
    else if (action === 'pad-not-now') {
      this.answerStranger();
      this.focusFirst(this.pause);
    }
    else if (action === 'pad-back') this.closePadSetup();
    else if (action === 'pad-keep') this.callbacks.onKeepPad();
    else if (action.startsWith('pad-')) {
      const button = target.closest<HTMLElement>('[data-menu]')!;
      this.padPanel.press(action, button.dataset.padJob, button.dataset.padLatches === 'true',
        event.detail === 0 && this.keyHeld);
      this.drawPadSetup();
    }
    else if (action === 'quit') this.callbacks.onQuitToTitle();
    else if (action === 'reset') this.callbacks.onResetOptions();
    else if (action === 'retry') this.callbacks.onRetryChallenge();
    else if (action === 'results-title') this.callbacks.onResultsToTitle();
    // -- M12 Phase 4 ---------------------------------------------------------
    else if (action === 'routes') this.callbacks.onOpenRoutes();
    else if (action === 'routes-back') this.callbacks.onCloseRoutes();
    else if (action === 'ride-route') this.callbacks.onRideRoute(this.seed);
    else if (action === 'trial-route') this.callbacks.onTimeTrialRoute(this.seed);
    else if (action === 'surprise') this.callbacks.onSurpriseSeed();
    else if (action === 'copy-link') this.callbacks.onCopyLink();
    // -- M36 Phase 5 ---------------------------------------------------------
    // The venue rides on a nested hook exactly as the mode chooser's does, so
    // one `data-menu` serves a row of places and the id travels in its own
    // attribute. `closest` rather than the target, because the label is a span
    // inside the button on some of them.
    else if (action === 'venue') {
      const venue = target.closest<HTMLElement>('[data-venue]')?.dataset.venue;
      if (venue !== undefined) this.callbacks.onPickVenue(venue);
    }
    // -- M20 -----------------------------------------------------------------
    else if (action === 'new-route') this.callbacks.onNewRoute();
    // -- M14.5 ---------------------------------------------------------------
    else if (action === 'riders') this.callbacks.onOpenRiders();
    else if (action === 'riders-back') this.callbacks.onCloseRiders();
    // -- M25 Phase 5 ---------------------------------------------------------
    else if (action === 'couch') this.callbacks.onOpenCouch();
    else if (action === 'couch-back') this.callbacks.onCloseCouch();
    else if (action === 'couch-start') this.callbacks.onStartCouch();
    // -- M26 Phase 5, and its 2026-08-27 ride repairs ------------------------
    // **Two actions for two verbs, and they are dispatched apart on purpose.**
    // The join panel's chooser records what the session *will* be; the pause
    // menu's chooser changes what a running one *is*. One handler with a
    // "which screen am I on" branch would be the same code deciding a question
    // the DOM has already answered.
    else if (action === 'couch-mode' || action === 'switch-mode') {
      const ride = target.closest<HTMLElement>('[data-couch-mode]')?.dataset.couchMode;
      if (ride !== undefined) {
        if (action === 'couch-mode') this.callbacks.onSetCouchRide(ride);
        else this.callbacks.onSwitchCouchRide(ride);
      }
    }
    else if (action === 'couch-prev' || action === 'couch-next') {
      const seat = target.closest<HTMLElement>('[data-couch-step]')?.dataset.couchStep;
      if (seat !== undefined) {
        this.callbacks.onCycleCouchRider(Number(seat), action === 'couch-next' ? 1 : -1);
      }
    }
    // -- M39 -----------------------------------------------------------------
    // A door, not a value: the press is reported and nothing else. The pressed
    // look and the words come back through `sync` from what Game did with it.
    // **The disabled check is here as well as on the element**: a click on the
    // flame or a word *inside* a disabled button is a click on that child, and
    // engines have not always agreed about whether the parent's `disabled`
    // swallows it. The multiplayer refusal is Game's too; this makes it the
    // button's without relying on either. **And nothing while a switch is
    // loading** (the loading notice, 2026-09-25): every device reaches the
    // toggle through this click — a pad's A and a key's Enter or Space are
    // clicks by the time they land here — so this one check is what stops a
    // mashing player queueing toggles behind the freeze. Game refuses too.
    else if (action === 'ultra') {
      const toggle = target.closest<HTMLButtonElement>('[data-menu="ultra"]');
      if (toggle !== null && !toggle.disabled && this.qualityBusy === null) this.callbacks.onToggleUltra();
    }
    else if (action === 'pick-rider') {
      const id = target.closest<HTMLElement>('[data-rider]')?.dataset.rider;
      // Guarded rather than cast, because M18 put a rider in `CharacterId` that
      // nobody may choose. A `data-rider` attribute is a string off the DOM, so
      // a straight cast would make "the cop is not on the chooser" a fact about
      // the markup rather than about the code.
      if (id !== undefined && isPlayableCharacter(id as CharacterId)) {
        this.callbacks.onPickRider(id as PlayableCharacterId);
      }
    }
  };

  /**
   * Enter in the seed field means "ride this one".
   *
   * The same operation the primary button performs, because the field and that
   * button are one control in every way except the DOM: a player who has just
   * typed a seed is telling the game to use it, and asking them to reach for a
   * second target to say so is the difference between a search box and a form.
   */
  private readonly onSeedKeyDown = (event: KeyboardEvent): void => {
    if (event.key !== 'Enter') return;
    event.preventDefault();
    this.callbacks.onRideRoute(this.seed);
  };

  /**
   * A choice row's button was pressed — by a click, a tap, Enter or Space, or
   * a pad's A (`confirm()` clicks the focused button).
   *
   * A quality choice while a switch is loading is refused, whichever way it
   * came, and nothing is reported (the loading notice, 2026-09-25): the row
   * keeps showing the tier being loaded. Pressing the value already chosen is
   * no change, so it reports nothing either.
   */
  private choose(button: HTMLButtonElement): void {
    const option = button.dataset.choice;
    const value = button.dataset.value;
    if (option === undefined || value === undefined || button.disabled) return;
    if (option === 'quality' && this.qualityBusy !== null) return;
    if (button.getAttribute('aria-pressed') === 'true') return;
    this.callbacks.onChange({
      [option]: BOOLEAN_CHOICES.has(option) ? value === 'on' : value,
    } as Partial<GameOptions>);
  }

  /**
   * A slider moved.
   *
   * Percent sliders carry integers because a range input's value is a string
   * and "0.35" invites float drift on every round trip; the division happens
   * once, here, at the boundary. Everything else is reported verbatim and the
   * options store does the clamping — this file is not the place where a valid
   * value is decided.
   */
  private readonly onInput = (event: Event): void => {
    if (this.loadingBusy) { this.sync(this.options); return; }
    const target = event.target;
    if (!(target instanceof HTMLInputElement) || target.type !== 'range') return;
    const option = target.dataset.option;
    if (option === undefined) return;

    const numeric = Number(target.value);
    const percent = option === 'gamepadDeadZone'
      || option === 'touchScale'
      || option.startsWith('volume');
    this.callbacks.onChange({
      [option]: percent ? numeric / 100 : numeric,
    } as Partial<GameOptions>);
  };

  /**
   * The menu layer's own keyboard behaviour.
   *
   * Three jobs, in strict order, and the order is the whole of the logic:
   * capturing a rebind outranks everything; then Escape, which means "leave
   * this screen" wherever you are; then the focus trap.
   */
  private readonly onKeyDown = (event: KeyboardEvent): void => {
    if (this.loadingBusy) {
      // The same browser keys the cover leaves alone (F5, F11, Alt+Left).
      if (!event.altKey && !/^F([1-9]|1[0-2])$/.test(event.code)) event.preventDefault();
      return;
    }
    if (this.listening !== null) {
      event.preventDefault();
      event.stopPropagation();
      if (event.code === 'Escape') this.stopListening();
      else if (!RESERVED_CODES.has(event.code)) this.assign(this.listening, [event.code]);
      else this.stopListening();
      return;
    }

    if (this.screen === 'none') return;

    // A real key means a human at the keyboard, and from here the browser's
    // own `:focus-visible` draws the ring — so the pad's explicit one must go,
    // or two cursors would be lit at once the moment somebody reached over.
    this.releasePadCursor();

    // **A claim press is not also a button press** — M25 Phase 5.
    //
    // The browser turns Enter and Space on a focused `<button>` into a click,
    // and the keyboard layer turns the same keys into a seat claim. While a
    // device holds no seat those are the same physical press meaning one
    // thing, and letting both happen is how the second player's "I'm in"
    // also fires whatever button had focus — which, at the exact moment the
    // panel arms, is Start.
    //
    // `preventDefault` and **not** `stopPropagation`: the claim itself lives
    // downstream in `input/keyboard.ts`, and killing the event here would
    // suppress the very thing this is protecting. The flag is cleared the
    // moment the keyboard holds a seat, so the next Enter is an ordinary
    // confirm — see `app/Game.ts`'s `claimsFirst`.
    if (this.claimKeys && CLAIM_CODES.has(event.code)) {
      event.preventDefault();
      return;
    }

    // A held key arrives at a focused button as clicks that do not say so, and
    // in the set-up the button under it changes its meaning by itself. A held
    // Escape would go on from the row it left and lose every answer.
    this.keyHeld = event.repeat;
    if (this.screen === 'padSetup' && event.repeat && (CLAIM_CODES.has(event.code) || event.code === 'Escape')) {
      event.preventDefault();
      event.stopImmediatePropagation();
      return;
    }

    if (event.code === 'Escape') {
      // The title screen has nowhere to go back to, so Escape does nothing
      // there rather than dropping the player into a ride they did not ask
      // for. Pause and settings both leave.
      //
      // **Results is deliberately in the same group as the title**, and this
      // is a correctness argument rather than a taste one: it is not an
      // overlay on top of something the player wants back. The run is over,
      // and the two buttons are the only two things that can happen next.
      // Dismissing the dialog would leave the game showing no UI at all in a
      // state that has no ride to return to.
      // **The fresh-route panel leaves on Escape even while the seed field has
      // focus**, and that is deliberate rather than overlooked. A text box
      // conventionally eats Escape to revert itself, but this game has taught
      // the player one meaning for the key across four screens, and a field
      // that is the only control on a panel is not worth a fifth. The seed is
      // one keystroke from being retyped; the way out of a screen should not
      // depend on where the caret is.
      if (this.screen === 'tracks') this.closeTracks();
      else if (this.screen === 'online') this.closeOnline();
      // About is a Settings subpanel: Escape steps back to Settings, one
      // screen at a time, exactly as Track Day's steps back to the title.
      else if (this.screen === 'about') this.closeAbout();
      else if (this.screen === 'padSetup') this.closePadSetup();
      else if (this.screen === 'settings') this.callbacks.onCloseSettings();
      else if (this.screen === 'pause') this.callbacks.onResume();
      else if (this.screen === 'routes') this.callbacks.onCloseRoutes();
      // Same rule as the fresh-route panel: one meaning for Escape across every
      // screen that has somewhere to go back to.
      else if (this.screen === 'riders') this.callbacks.onCloseRiders();
      // The join panel goes back the way every other openable panel does. The
      // guest seats leave with it, which is `app/Game.ts`'s business.
      else if (this.screen === 'couch') this.callbacks.onCloseCouch();
      else return;

      // **The event has to die here, and this is not defensive coding.**
      //
      // Escape has two owners — this handler while a menu is up, and the
      // pause action while one is not — and they see the same event. This
      // listener is on the capture phase, so without stopping propagation the
      // resume happens first and *then* `input/keyboard.ts` latches a pause
      // from the very same keypress, which the next step consumes: the game
      // resumes and re-pauses within one frame, and Escape can never resume a
      // ride at all. Only the Resume button would have worked, and the pause
      // menu would have looked merely stubborn rather than broken.
      event.preventDefault();
      event.stopImmediatePropagation();
      return;
    }

    // **The About text scrolls by key because nothing else will promise to.**
    // A focused scroll region is scrolled by the browser's own arrow and page
    // keys only while no listener cancels them, and the keyboard rider
    // (`input/keyboard.ts`) cancels the arrows it binds. So the region's keys
    // are this panel's, explicitly, the same six on every engine.
    if (this.screen === 'about' && document.activeElement === this.aboutText()) {
      const how = ABOUT_SCROLL_KEYS[event.code];
      if (how !== undefined) {
        event.preventDefault();
        this.scrollAboutText(this.aboutText()!, how);
        return;
      }
    }

    if (event.code !== 'Tab') return;
    this.trapFocus(event);
  };

  /**
   * Keep Tab inside the open panel.
   *
   * Without this, Tab walks out of the dialog and into the page behind it —
   * which here is a canvas and a debug overlay — and the player has no way to
   * tell where focus went, because the thing that has it is not visible.
   */
  private trapFocus(event: KeyboardEvent): void {
    const focusable = this.focusableControls(document.activeElement);
    if (focusable.length === 0) return;

    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    const active = document.activeElement;
    // On the set-up's heading, which is no stop of the walk: without this
    // Shift+Tab leaves the dialog.
    const onHeading = this.screen === 'padSetup' && active === this.padPanel.heading;

    if (event.shiftKey && (active === first || onHeading)) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && (active === last || onHeading)) {
      event.preventDefault();
      first.focus();
    }
  }

  /**
   * The open panel's operable controls, in DOM order.
   *
   * One census for `navigate`, `confirm`, `trapFocus` and `focusFirst`, and
   * the filters are the M24 lesson rather than tidiness: the selector's old
   * bare `[href]` clause matched the SVG `<image>` inside Maribel's card
   * portrait — an `SVGImageElement`, which is not focusable, so the pad's
   * walk called `.focus()` on it, nothing happened, and the rider chooser
   * jammed on the card beside it with Done unreachable (§4.6). The
   * `instanceof HTMLElement` filter makes that class of element structurally
   * impossible whatever the selector says, and `offsetParent` keeps hidden
   * controls out exactly as before. `keep` lets the Tab trap retain a focused
   * control that is mid-transition.
   */
  private focusableControls(keep: Element | null = null): HTMLElement[] {
    const panel = this.panelFor(this.screen);
    if (!panel) return [];
    return [...panel.querySelectorAll(focusableSelector())]
      .filter((node): node is HTMLElement => node instanceof HTMLElement)
      .filter((node) => node.offsetParent !== null || node === keep);
  }

  /**
   * Move or adjust the real focused control from a gamepad menu direction.
   *
   * The Gamepad API does not synthesize keyboard events, so the browser cannot
   * move DOM focus on the pad's behalf. What a direction *means* is
   * geometric, not list-shaped — the M24 §4.6 report ("only left and right,
   * not up and down") came from walking the one-dimensional Tab order for
   * every direction, which reads as vertical movement only while a panel is a
   * single column, and the rider chooser is a card grid:
   *
   *   - **up/down move between the visual rows** the player sees, landing on
   *     the horizontally nearest control, wrapping at the ends
   *     (`ui/menuRows.ts` owns the arithmetic, headlessly pinned);
   *   - **left/right first adjust the focused control** (a select, slider or
   *     checkbox), then move within the row, and deliberately stop at its
   *     edge — bleeding into vertical movement is the confusion this fixes;
   *   - a panel with focus elsewhere admits the walk at its first or last
   *     control, exactly as before.
   */
  navigate(action: 'up' | 'down' | 'left' | 'right'): void {
    if (this.loadingBusy) return;
    // Reachable from the gamepad and nothing else: the keyboard walks menus by
    // native Tab, which the browser rings for us.
    this.padDriving = true;
    // An outbound link marked `data-outbound` leaves the game, so the pad's
    // walk passes it by. (The title's spin-off cards and, since 2.0.0, the
    // "Ride online" banner are pad stops on purpose: they are ways to ride,
    // not footnotes.)
    const focusable = this.focusableControls().filter((node) => !node.hasAttribute('data-outbound'));
    if (focusable.length === 0) return;

    const active = document.activeElement;
    if ((action === 'left' || action === 'right') && active instanceof HTMLElement) {
      if (this.adjustControl(active, action === 'right' ? 1 : -1)) return;
    }
    // **The About text is a stop that scrolls** (M40). While the pad stands on
    // it, up and down read the text a step at a time, and the walk moves on
    // only from the edge it is travelling towards — up off the top, down off
    // the bottom — so every line is reachable and so are the links and Back.
    if ((action === 'up' || action === 'down') && this.screen === 'about'
      && active instanceof HTMLElement && active === this.aboutText()) {
      if (this.scrollAboutText(active, action)) {
        this.setPadCursor(active);
        return;
      }
    }

    const current = focusable.indexOf(active as HTMLElement);
    const forward = action === 'down' || action === 'right';
    let next: number;
    if (current < 0) {
      next = forward ? 0 : focusable.length - 1;
    } else {
      const rects: ControlRect[] = focusable.map((node) => {
        const rect = node.getBoundingClientRect();
        return { left: rect.left, top: rect.top, width: rect.width, height: rect.height };
      });
      if (action === 'up' || action === 'down') {
        next = rowStep(rects, current, action === 'down' ? 1 : -1);
      } else {
        const beside = rowNeighbour(rects, current, action === 'right' ? 1 : -1);
        if (beside === null) return;
        next = beside;
      }
    }
    // Up or Down into a choice row lands on the value it holds, not on
    // whichever button happens to sit nearest the last column (1.2.0).
    const landing = action === 'up' || action === 'down' ? pressedInRow(focusable[next]) : focusable[next];
    landing.focus();
    this.setPadCursor(landing);
    landing.scrollIntoView({ block: 'nearest' });
  }

  /**
   * A gamepad's confirm, acting on whatever the panel has focused.
   *
   * **Moved out of `app/Game.ts` at M12 Phase 4**, where it was one line —
   * click whatever has focus — and where that line stopped being enough. The
   * seed field is the first control in this game a pad cannot operate: it takes
   * focus when the fresh-route panel opens, and clicking a text box does
   * nothing at all, so A appeared to be broken on the very first control a pad
   * player met.
   *
   * Confirm on the field now means what Enter means, which is the only reading
   * that leaves a pad a complete path: press A on an empty field and the panel
   * says a seed is needed and names the button that supplies one; press A on a
   * filled field and it rides.
   *
   * It lives here rather than in the composition root because "what does
   * confirm mean on this control" is a fact about the panel, and `Game` should
   * not be the second file that knows what the seed field is.
   */
  confirm(): void {
    if (this.loadingBusy) return;
    // Same door as `navigate`, and it matters for the panel this press opens:
    // `focusFirst` reads `padDriving` to decide whether the new panel arrives
    // with a cursor on it.
    this.padDriving = true;
    this.keyHeld = false;
    const focused = document.activeElement;
    // An outbound link is not a pad stop (§46), and focus can still reach it
    // by Tab or a mouse click: A never leaves the game from there.
    if (focused instanceof HTMLElement && focused.hasAttribute('data-outbound')) return;
    if (this.seedField !== null && focused === this.seedField) {
      this.callbacks.onRideRoute(this.seed);
      return;
    }
    // A click, which is right for buttons, cards and the settings' choice
    // rows alike: since 1.2.0 the panel has no `<select>` (which a `.click()`
    // cannot operate, M24 §4.6) and no checkbox, so A means what a tap means.
    if (focused instanceof HTMLElement) focused.click();
  }

  private adjustControl(control: HTMLElement, delta: -1 | 1): boolean {
    if (control instanceof HTMLInputElement && control.type === 'range') {
      if (delta > 0) control.stepUp();
      else control.stepDown();
      control.dispatchEvent(new Event('input', { bubbles: true }));
      return true;
    }
    return false;
  }

  private startListening(action: BindableAction): void {
    this.stopListening();
    this.listening = action;
    const row = this.settings.querySelector<HTMLElement>(`[data-binding-row="${action}"]`);
    if (row) row.dataset.listening = 'true';
    const button = this.settings.querySelector<HTMLElement>(`[data-binding-set="${action}"]`);
    if (button) button.textContent = 'Press a key';
  }

  private stopListening(): void {
    if (this.listening === null) return;
    const action = this.listening;
    this.listening = null;
    const row = this.settings.querySelector<HTMLElement>(`[data-binding-row="${action}"]`);
    if (row) row.dataset.listening = 'false';
    const button = this.settings.querySelector<HTMLElement>(`[data-binding-set="${action}"]`);
    if (button) button.textContent = 'Change';
  }

  /**
   * Give a key to an action, taking it off whoever had it.
   *
   * Done here rather than left to `resolveBindings` because a player has to
   * *see* it happen: the row that lost the key updates in front of them, and
   * they are never left wondering why brake stopped working after they bound
   * S to something else.
   */
  private assign(action: BindableAction, codes: readonly string[]): void {
    const bindings: Record<string, readonly string[]> = { ...this.options.bindings };
    bindings[action] = codes;

    // **Only actions that actually lose a key are written.** Recording every
    // action's current keys here would look equivalent and is not: it freezes
    // today's defaults into the saved record, so a player who once rebound
    // hop would never receive a later change to any *other* default. An action
    // the player has not touched stays absent, and absent means "use the
    // defaults" (`input/bindings.ts`).
    for (const spec of BINDINGS) {
      if (spec.action === action) continue;
      const current = this.options.bindings[spec.action] ?? spec.defaults;
      const kept = current.filter((code) => !codes.includes(code));
      if (kept.length !== current.length) bindings[spec.action] = kept;
    }

    this.stopListening();
    this.callbacks.onChange({ bindings });
  }

  private renderBindings(): void {
    // The tip names one key, so it is there only while that key is CHARGE.
    const shift = this.settings.querySelector<HTMLElement>('[data-menu="tricks-shift"]');
    const charge = BINDINGS.find((spec) => spec.action === 'crouch');
    if (shift && charge) shift.hidden = !boundCodes(charge, this.options.bindings).includes('ShiftLeft');
    for (const spec of BINDINGS) {
      const keys = this.settings.querySelector<HTMLElement>(`[data-binding-keys="${spec.action}"]`);
      if (!keys) continue;
      const codes = boundCodes(spec, this.options.bindings);
      keys.textContent = '';
      if (codes.length === 0) {
        const empty = document.createElement('span');
        empty.className = 'euc-key euc-key--empty';
        empty.textContent = 'Unbound';
        keys.appendChild(empty);
        continue;
      }
      for (const code of codes) {
        const key = document.createElement('span');
        key.className = 'euc-key';
        key.textContent = keyLabel(code);
        keys.appendChild(key);
      }
    }
  }

  // -- Small typed DOM writes ------------------------------------------------

  private input(name: string): HTMLInputElement | null {
    return this.settings.querySelector<HTMLInputElement>(`[data-option="${name}"]`);
  }

  private setValue(name: string, value: number): void {
    const node = this.input(name);
    if (node && node.value !== String(value)) node.value = String(value);
  }

  private setChoice(name: string, value: string): void {
    for (const button of this.settings.querySelectorAll<HTMLElement>(`[data-choice="${name}"]`)) {
      const pressed = button.dataset.value === value ? 'true' : 'false';
      if (button.getAttribute('aria-pressed') !== pressed) button.setAttribute('aria-pressed', pressed);
    }
  }

  private setText(name: string, text: string): void {
    const node = this.settings.querySelector<HTMLElement>(`[data-readout="${name}"]`);
    if (node && node.textContent !== text) node.textContent = text;
  }

  private setResultsText(name: string, text: string): void {
    const node = this.results.querySelector<HTMLElement>(`[data-menu="${name}"]`);
    if (node && node.textContent !== text) node.textContent = text;
  }

  /**
   * The Settings panel's markup.
   *
   * **The quality field carries M39's second entrance** and three facts about
   * it, none of which is a control. The Ultra option comes from
   * `QUALITY_LEVELS` (last, so the ordinary tiers step exactly as they did);
   * the warning is a plain note beside it, never focusable, so Down from
   * Quality still reaches Field of view and Speed units in the same two
   * presses; and the readout is a `data-readout` rather than a `data-option`,
   * because every `data-option` on this panel is a labelled control and the
   * M9 shape check counts them. The select is described by both notes, so a
   * screen reader hears the tradeoff and the session's reason with the value.
   *
   * **Every fixed-value setting is a choice row** (`choiceTemplate`, 1.2.0):
   * its label is a plain element the row's `role="group"` is named by, not a
   * `<label for>`, because a group is not a labelable element.
   * While a switch across Ultra runs, the readout carries the loading notice
   * (it is already the panel's polite live region) and the sweep under it
   * shows, so the pause menu's Settings — where the title toggle is not on
   * screen — says what the freeze is right beside the control that caused it.
   */
  private settingsTemplate(): string {
    const qualityChoices = QUALITY_LEVELS
      .map((level) => ({ value: level, label: `${level[0].toUpperCase()}${level.slice(1)}` }));
    const touchChoices = TOUCH_CONTROL_MODES
      .map((mode) => ({ value: mode, label: TOUCH_MODE_LABELS[mode] }));

    const bindingRows = BINDINGS.map((spec) => `
      <div class="euc-binding" data-binding-row="${spec.action}" data-listening="false">
        <span id="euc-bind-${spec.action}">${spec.label}</span>
        <span class="euc-binding__keys" data-binding-keys="${spec.action}"></span>
        <span>
          <button type="button" class="euc-button euc-binding__set"
                  data-binding-set="${spec.action}"
                  aria-describedby="euc-bind-${spec.action}">Change</button>
          <button type="button" class="euc-button euc-binding__set euc-button--quiet"
                  data-binding-clear="${spec.action}"
                  aria-label="Clear the keys bound to ${spec.label}">Clear</button>
        </span>
      </div>`).join('');

    return `
<div class="euc-menu__panel" role="dialog" aria-modal="true" aria-labelledby="euc-settings-heading">
  <h2 class="euc-menu__title" id="euc-settings-heading">Settings</h2>

  <div class="euc-settings">
    <p class="euc-settings__status" data-menu="persistence" hidden>
      This browser will not let the game save settings, so these changes last
      until you close the tab.
    </p>

    <fieldset class="euc-settings__group">
      <legend class="euc-settings__legend">Display</legend>

      <div class="euc-field">
        <span class="euc-field__label" id="euc-opt-quality">Quality</span>
        ${choiceTemplate('quality', 'euc-opt-quality', qualityChoices,
          ' aria-describedby="euc-quality-warning euc-quality-state"')}
        <p class="euc-field__note">
          Lower settings reduce resolution and shadow detail, and in the
          generated towns fewer people and vans. The wheel handles the same at
          every setting. A change made during a timed run, race or chase
          reaches the crowd when it ends.
        </p>
        <p class="euc-field__note euc-quality-warning" id="euc-quality-warning">
          <span class="euc-quality-warning__tag">Ultra</span> ${QUALITY_ULTRA_WARNING}
        </p>
        <span class="euc-field__note euc-quality-state" id="euc-quality-state"
              data-readout="quality-state" aria-live="polite" hidden></span>
        <span class="euc-busy-sweep euc-quality-sweep" data-quality-sweep aria-hidden="true" hidden><span
              class="euc-busy-sweep__bar"></span></span>
      </div>

      <div class="euc-field">
        <label class="euc-field__label" for="euc-opt-fov">Field of view</label>
        <input id="euc-opt-fov" type="range" min="${FOV_TRIM_MIN}" max="${FOV_TRIM_MAX}" step="1"
               data-option="fieldOfViewTrim" />
        <span class="euc-field__value" data-readout="fieldOfViewTrim-value">0°</span>
      </div>

      <div class="euc-field">
        <span class="euc-field__label" id="euc-opt-units">Main speed unit</span>
        ${choiceTemplate('speedUnit', 'euc-opt-units', SPEED_UNIT_CHOICES)}
        <p class="euc-field__note">Both show while you ride. This one is the big number.</p>
      </div>

      <div class="euc-field">
        <span class="euc-field__label" id="euc-opt-fps">Frame rate counter</span>
        ${choiceTemplate('showFps', 'euc-opt-fps', ON_OFF_CHOICES)}
        <p class="euc-field__note">A small frames-per-second readout next to the speed readout. Off by default.</p>
      </div>

      <div class="euc-field">
        <span class="euc-field__label" id="euc-opt-frame-limit">Frame rate limit</span>
        ${choiceTemplate('frameRateLimit', 'euc-opt-frame-limit', FRAME_RATE_CHOICES,
          ' aria-describedby="euc-frame-limit-note"')}
        <p class="euc-field__note" id="euc-frame-limit-note">
          Draws no more frames a second than the number you pick. A steady
          lower rate can feel smoother than an uneven high one, and keeps a
          phone cooler. The ride is the same at every setting. Auto draws
          every frame your screen shows; limits faster than your screen are
          not listed.
        </p>
      </div>

      <div class="euc-field">
        <span class="euc-field__label" id="euc-opt-camera">Default camera</span>
        ${choiceTemplate('defaultCamera', 'euc-opt-camera', CAMERA_CHOICES,
          ' aria-describedby="euc-camera-note"')}
        <p class="euc-field__note" id="euc-camera-note">
          The view every new ride starts in. C, Y or VIEW still changes it
          while you ride.
        </p>
      </div>
    </fieldset>

    <fieldset class="euc-settings__group">
      <legend class="euc-settings__legend">Audio</legend>

      <div class="euc-field">
        <label class="euc-field__label" for="euc-opt-master">Master</label>
        <input id="euc-opt-master" type="range" min="0" max="100" step="5"
               data-option="volumeMaster" />
        <span class="euc-field__value" data-readout="volumeMaster-value">100%</span>
      </div>

      <div class="euc-field">
        <label class="euc-field__label" for="euc-opt-sfx">Ride and effects</label>
        <input id="euc-opt-sfx" type="range" min="0" max="100" step="5" data-option="volumeSfx" />
        <span class="euc-field__value" data-readout="volumeSfx-value">100%</span>
      </div>

      <div class="euc-field">
        <label class="euc-field__label" for="euc-opt-ui">Warnings</label>
        <input id="euc-opt-ui" type="range" min="0" max="100" step="5" data-option="volumeUi" />
        <span class="euc-field__value" data-readout="volumeUi-value">100%</span>
        <p class="euc-field__note">
          Kept separate from the ride so the wheel can still tell you it is
          about to give up with everything else turned down.
        </p>
      </div>

      <div class="euc-field">
        <span class="euc-field__label" id="euc-opt-muted">Mute everything</span>
        ${choiceTemplate('muted', 'euc-opt-muted', ON_OFF_CHOICES)}
        <span class="euc-field__value">M</span>
      </div>
    </fieldset>

    <fieldset class="euc-settings__group" data-menu="tricks-help">
      <legend class="euc-settings__legend">Tricks</legend>
      <dl class="euc-tricks">
        <dt>Hop</dt><dd>HOP</dd>
        <dt>Bigger hop</dt><dd>Hold CHARGE, then HOP</dd>
        <dt>180</dt><dd>HOP again in the air</dd>
        <dt>360</dt><dd>HOP twice in the air</dd>
        <dt>One foot</dt><dd>Hold HOP in the air, and on after you land</dd>
        <dt>Tuck</dt><dd>Press and hold CHARGE in the air; in a long flight, a grab</dd>
        <dt>No feet</dt><dd>Hold HOP, then press and hold CHARGE in the air; in a long flight, a full stretch</dd>
        <dt>Sit down</dt><dd>Keep CHARGE held while riding</dd>
      </dl>
      <p class="euc-controls-note">
        Ramps and launch pads give you more air. Land with the wheel straight,
        or you fall. Your keys for HOP and CHARGE are
        below<span data-menu="tricks-shift">; with a keyboard, sit with the
        left Shift</span>.
      </p>
    </fieldset>

    <fieldset class="euc-settings__group">
      <legend class="euc-settings__legend">Controls</legend>
      <div class="euc-field">
        <span class="euc-field__label" id="euc-opt-steering">Steering</span>
        ${choiceTemplate('steering', 'euc-opt-steering', STEERING_CHOICES,
          ' aria-describedby="euc-steering-note"')}
        <p class="euc-field__note" id="euc-steering-note">
          Natural: point where you want to go and the rider leans there.
          Straight down brakes, then rides backward. Classic: left and right
          turn the wheel, as before. Each keeps its own bests. A change made
          during a run, race or chase starts with the next one.
        </p>
      </div>
      <div class="euc-bindings">${bindingRows}</div>
      <p class="euc-controls-note">
        Escape always pauses and cannot be reassigned. F3 and F4 open the
        developer overlays.
      </p>

      <div class="euc-field">
        <span class="euc-field__label" id="euc-opt-pad">Gamepad</span>
        ${choiceTemplate('gamepadEnabled', 'euc-opt-pad', ON_OFF_CHOICES)}
        <p class="euc-controls-note" data-menu="gamepad-status"></p>
      </div>

      <div class="euc-field">
        <label class="euc-field__label" for="euc-opt-deadzone">Stick dead zone</label>
        <input id="euc-opt-deadzone" type="range" min="0" max="50" step="1"
               data-option="gamepadDeadZone" />
        <span class="euc-field__value" data-readout="gamepadDeadZone-value">18%</span>
      </div>

      <div class="euc-field">
        <span class="euc-field__label" id="euc-opt-pads">Other controllers</span>
        <button type="button" class="euc-button euc-pads__open" data-menu="pad-setup"
                aria-describedby="euc-pads-note">Set up a controller</button>
        <p class="euc-field__note" id="euc-pads-note" data-note="pad-setup"></p>
        <ul class="euc-pads" data-note="pads" aria-labelledby="euc-opt-pads" hidden></ul>
      </div>
    </fieldset>

    <fieldset class="euc-settings__group">
      <legend class="euc-settings__legend">Touch controls</legend>

      <div class="euc-field">
        <span class="euc-field__label" id="euc-opt-touch">On-screen controls</span>
        ${choiceTemplate('touchControls', 'euc-opt-touch', touchChoices)}
        <p class="euc-controls-note" data-menu="touch-status"></p>
      </div>

      <div class="euc-field">
        <span class="euc-field__label" id="euc-opt-touch-side">Left-handed layout</span>
        ${choiceTemplate('touchSwapSides', 'euc-opt-touch-side', ON_OFF_CHOICES)}
        <p class="euc-field__note">
          Puts the ride stick under your right thumb and CHARGE / HOP under your left.
        </p>
      </div>

      <div class="euc-field">
        <label class="euc-field__label" for="euc-opt-touch-size">Control size</label>
        <input id="euc-opt-touch-size" type="range" min="${Math.round(TOUCH_SCALE_MIN * 100)}"
               max="${Math.round(TOUCH_SCALE_MAX * 100)}" step="5" data-option="touchScale" />
        <span class="euc-field__value" data-readout="touchScale-value">100%</span>
        <p class="euc-field__note">
          Sizes the controls and both stick axes together, so a bigger stick
          is a gentler one rather than a twitchier one.
        </p>
      </div>
    </fieldset>

    <div class="euc-menu__actions">
      <button type="button" class="euc-button euc-button--primary" data-menu="back">Back</button>
      <button type="button" class="euc-button euc-button--quiet" data-menu="reset">
        Reset everything to defaults
      </button>
    </div>

    <div class="euc-settings__about">
      <button type="button" class="euc-button euc-button--quiet" data-menu="about"
              aria-describedby="euc-settings-about-note">About and licences</button>
      <p class="euc-field__note" id="euc-settings-about-note">
        Version, links, and the licence and notices that travel with the game.
      </p>
    </div>
  </div>
</div>
`;
  }
}

/**
 * The fresh-route status line's tone and words — M12 Phase 4.
 *
 * A free function so it can be read as a table. The refusal wording is the part
 * that matters and it is written to the owner's instruction: it says the seed
 * did not make a route and it asks for another. It does not apologise, does not
 * mention attempts or validators, and above all does not offer to ride
 * something else — the whole point of the decision is that the game never
 * quietly substitutes a world.
 */
/**
 * What an empty seat is waiting for, named as buttons a person can press.
 *
 * **It names only what is actually left.** Seats are not assigned — whoever
 * presses first sits first — so the first empty seat offers both devices; the
 * second offers whatever the first did not take. The `none` line is the one
 * that matters most and is the easiest to leave out: on a machine with one
 * keyboard and no pad the panel can never arm, and a screen that goes on
 * saying "press Enter" beside a seat the keyboard is already holding is a
 * screen the player concludes is broken.
 */
/**
 * One piece of a seat's status line: prose, or a button to press.
 *
 * **A key is a different thing from a sentence about a key** — the owner's
 * 2026-08-27 ride: *"the press A or start or Enter thing… its just so plaintext
 * like…. not everyone is a hardcore gamer that knows how games function without
 * looking at the screen."* A player scanning this panel has to find the thing
 * to press, and the thing to press was the same weight as the words around it.
 *
 * Segments rather than markup so the line stays one composed value with one
 * author (M12 Phase 4's rule): the panel decides that `A` is drawn as a cap and
 * a screen reader still hears the sentence, because `renderSeatLine` writes the
 * same words either way. That equality is what lets `setCouchView` keep
 * comparing plain text before it redraws.
 */
type SeatLineSegment = string | { readonly key: string };

const COUCH_SPARE_LINES: Readonly<Record<CouchSpare, readonly SeatLineSegment[]>> = Object.freeze({
  both: Object.freeze<SeatLineSegment[]>([
    'Empty — press ', { key: 'A' }, ' or ', { key: 'Start' },
    ' on a gamepad, or ', { key: 'Enter' }, ' on the keyboard.',
  ]),
  pad: Object.freeze<SeatLineSegment[]>([
    'Empty — press ', { key: 'A' }, ' or ', { key: 'Start' }, ' on a gamepad.',
  ]),
  keyboard: Object.freeze<SeatLineSegment[]>([
    'Empty — press ', { key: 'Enter' }, ' on the keyboard.',
  ]),
  none: Object.freeze<SeatLineSegment[]>([
    'Empty — plug in a gamepad, then press ', { key: 'A' }, ' or ', { key: 'Start' }, ' on it.',
  ]),
});

/**
 * What one seat's status line says — M25 Phase 5.
 *
 * Four states since M27 Phase 1: a chair that is not out, waiting for a device
 * that went away, empty, or held by something that is named.
 */
export function couchSeatLine(seat: CouchSeatView, spare: CouchSpare, taught = false): readonly SeatLineSegment[] {
  // **Before the empty line, because it is a different sentence.** A card for
  // a chair the room cannot fill must not print "press A to sit down": there
  // is no spare device, that is precisely why the chair is not out, and the
  // instruction would be a promise the panel cannot keep. It says what would
  // change the answer instead.
  if (!seat.seated) {
    return ['Free for a third or fourth player — plug in another gamepad.'];
  }
  if (seat.awaiting) {
    return [
      'Controller lost — press ', { key: 'A' }, ...(taught ? [' or your ', { key: 'HOP' }] : []),
      ' on a pad, or ', { key: 'Enter' }, ', to take this seat back.',
    ];
  }
  // A controller the player set up has no A and no Start: there it is their HOP.
  if (seat.device === null) {
    return taught ? COUCH_SPARE_LINES[spare].map((part) => (part === ' or ' ? ', ' : part)).flatMap((part) =>
      (typeof part !== 'string' && part.key === 'Start' ? [part, ' or your ', { key: 'HOP' }] : [part]))
      : COUCH_SPARE_LINES[spare];
  }
  if (seat.device === 'keyboard') return ['Keyboard. Ready.'];
  return [`${seat.padNumber === null ? 'Gamepad' : `Gamepad ${seat.padNumber}`}. Ready.`];
}

/** Under the button that opens the controller set-up. */
const PAD_SETUP_NOTE = 'For one the game does not know: a radio remote, an old pad on an adapter, a flight stick, a wheel.';

/** The same line as plain prose — what a screen reader hears, and what a redraw compares. */
export function seatLineText(line: readonly SeatLineSegment[]): string {
  return line.map((part) => (typeof part === 'string' ? part : part.key)).join('');
}

/**
 * Draw one status line into its paragraph, keys as caps.
 *
 * Built as nodes rather than assigned as markup: the strings here are this
 * file's own constants today, and a status line is exactly the kind of place a
 * later edit interpolates a device name into. `textContent` is what a caller
 * compares first, so this only ever runs on a line that really changed.
 */
function renderSeatLine(into: HTMLElement, line: readonly SeatLineSegment[]): void {
  into.replaceChildren(...line.map((part) => {
    if (typeof part === 'string') return document.createTextNode(part);
    const cap = document.createElement('kbd');
    cap.className = 'euc-key';
    cap.textContent = part.key;
    return cap;
  }));
}

/**
 * The tone and the words for one status, and the only place either is decided.
 *
 * Exported for `menus.test.ts`, which pins the sentences headlessly — the rest
 * of this class needs a document and these strings do not. Nothing outside
 * this file calls it: `setRouteStatus` is still the one writer, and the second
 * argument is a fact the panel was told rather than one a caller composes.
 *
 * `laps` is `WorldView.lap` as `setWorld` last delivered it — whether the
 * loaded world closes a ring. Only the venue line reads it, and reads it for
 * the Track Day note's own reason: a line that offered every place a lap would
 * be offering the city one it would have to take at BelVar.
 */
export function routeStatusLine(status: RouteStatus, laps: boolean): [string, string] {
  if (status.kind === 'building') return ['busy', `Building ${status.seed}…`];
  if (status.kind === 'ready') return ['ready', `${status.seed} is built and ready to ride.`];
  // Device-neutral on purpose: a pad player who cannot type reaches this line
  // first, and "tap" would name the one thing they cannot do.
  if (status.kind === 'blank') return ['refused', 'Type a route name, or choose Surprise me.'];
  if (status.kind === 'no-route') {
    // **It names the fix.** The refusal still does not apologise, does not
    // mention attempts or validators, and above all does not offer to ride
    // something else — the game never quietly substitutes a world. Pointing at
    // the control that picks a *different* route is not that substitution; it
    // is the owner's own q6 answer, which says choosing another seed is not the
    // repair master §6.4 forbids. Without it a casual player reads "try another
    // seed" as "you typed it wrong".
    return [
      'refused',
      `${status.seed} doesn’t make a route. Try another name, or choose Surprise me.`,
    ];
  }
  if (status.kind === 'needs-targets') {
    return [
      'refused',
      'Knockabout needs a route with things to hit. Generate a fresh one below.',
    ];
  }
  if (status.kind === 'needs-room') {
    return [
      'refused',
      `This route hasn’t room to start ${status.count} riders a paddle apart. `
      + 'Generate a fresh one below.',
    ];
  }
  if (status.kind === 'needs-route') {
    return [
      'refused',
      'The chase needs a generated route to run on. Generate a fresh one below.',
    ];
  }
  if (status.kind === 'venue-ready') {
    // **It names the next control rather than this panel's own.** The place is
    // loaded the instant it is pressed, so nothing here is pending and nothing
    // here is refused — what is true is that the ride is one press of `Back`
    // away, and that `Ride this route` is still about a route nobody has asked
    // for. Saying so is the whole repair: the line used to go idle on a press
    // that had succeeded, and the seed refusal was what the player heard next.
    const place = VENUE_LABELS[status.venue];
    // **And which next action this place has just made available** — M38
    // §38.6. The scoring action appears on this panel when the selected venue
    // hosts a run and withdraws when it does not, so the line that says the
    // press landed is also the line that says what it earned.
    const ride = laps
      ? 'Back to the title to ride it or lap it.'
      : 'Back to the title to ride it.';
    return [
      'ready',
      offersTrickRun(status.venue)
        ? `${place} is ready. Trick Run scores your tricks here, or ${ride}`
        : `${place} is ready. ${ride}`,
    ];
  }
  if (status.kind === 'copied') return ['ready', 'Link copied. Anyone who opens it rides this route.'];
  if (status.kind === 'copy-failed') {
    return ['refused', `This browser wouldn’t let the game copy it. The link is ${status.link}`];
  }
  return ['idle', ''];
}

/** The keys that scroll the About text while it has focus (M40). */
/**
 * LICENSE is hard-wrapped at about 78 columns, which on a phone-width panel
 * wraps again and strands single words ("copy") on lines of their own (M40).
 * For display only, each paragraph's line breaks become spaces; blank lines
 * stay paragraph breaks and every word stays in order. The page's own
 * `#euc-licence-text` block keeps the file byte for byte. NOTICE is not
 * reflowed: it is Markdown with tables and lists, and its paragraphs are
 * already one line each.
 */
export function reflowParagraphs(text: string): string {
  return text.replace(/\r\n/g, '\n').split(/\n{2,}/)
    .map((paragraph) => paragraph.split('\n').map((line) => line.trim()).join(' ').trim())
    .join('\n\n').trimEnd() + '\n';
}

/**
 * NOTICE.md is Markdown, and shown raw its tables are rows of pipes and dashes
 * that break apart at phone width (M40 visual critic, P2). For display only it
 * becomes plain text: a table row of two cells reads "Label: value", separator
 * and empty rows go, heading marks, emphasis, quote marks and code ticks go,
 * `[text](url)` reads "text (url)" and `<url>` reads "url", list bullets read
 * "•", and the document's own leading `# title` is left to the panel's label. Every letter-and-digit word survives in order (menus.test.ts), and the
 * page's `#euc-notice-text` block keeps the file byte for byte.
 */
export function plainNotice(markdown: string): string {
  const inline = (text: string): string => text
    .replace(/\[([^\]]*)\]\(([^)\s]+)\)/g, (_, label: string, url: string) => (label === url ? url : `${label} (${url})`))
    .replace(/<(https?:[^>\s]+)>/g, '$1')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/(^|[^\w*])\*([^*\s][^*]*?)\*(?=[^\w*]|$)/g, '$1$2')
    .replace(/`([^`]*)`/g, '$1');
  const lines: string[] = [];
  // The document's own `# title` repeats the panel's "Notices and credits"
  // label directly above it (M40 visual critic re-review), so the display
  // starts at its first section; the raw block keeps it.
  const source = markdown.replace(/\r\n/g, '\n').replace(/^\s*#\s[^\n]*\n/, '');
  for (const raw of source.split('\n')) {
    let line = raw.trimEnd();
    if (/^\s*\|?(\s*:?-{2,}:?\s*\|)+\s*:?-*:?\s*\|?\s*$/.test(line)) continue;
    if (/^\s*\|.*\|\s*$/.test(line)) {
      const cells = line.trim().slice(1, -1).split('|').map((cell) => inline(cell.trim())).filter((cell) => cell !== '');
      if (cells.length === 0) continue;
      lines.push(cells.length === 2 ? `${cells[0]}: ${cells[1]}` : cells.join(' · '));
      continue;
    }
    const heading = /^\s*#{1,6}\s+(.*)$/.exec(line);
    if (heading) { lines.push(inline(heading[1]).toUpperCase()); continue; }
    line = line.replace(/^(\s*)>\s?/, '$1').replace(/^(\s*)[-*]\s+/, '$1• ');
    lines.push(inline(line));
  }
  return lines.join('\n').replace(/\n{3,}/g, '\n\n').trim() + '\n';
}

export const ABOUT_SCROLL_KEYS: Readonly<Record<string, 'up' | 'down' | 'pageUp' | 'pageDown' | 'home' | 'end'>> =
  Object.freeze({
    ArrowUp: 'up',
    ArrowDown: 'down',
    PageUp: 'pageUp',
    PageDown: 'pageDown',
    Home: 'home',
    End: 'end',
  });

/**
 * One arrow or d-pad step through the About text, in CSS pixels: about three
 * lines of its small type, and never more than a third of the box, so a held
 * d-pad (0.14 s repeats) reads rather than skims and no step can jump a line
 * out of sight unread.
 */
export function aboutScrollStep(clientHeight: number): number {
  return Math.max(24, Math.min(56, Math.round(clientHeight / 3)));
}

/**
 * The pressed, enabled, visible button of the choice row `node` is in, or
 * `node` itself when it is not in one or the row's value cannot take focus.
 */
function pressedInRow(node: HTMLElement): HTMLElement {
  const row = node.closest('.euc-choice');
  if (row === null) return node;
  const pressed = row.querySelector<HTMLButtonElement>('[aria-pressed="true"]');
  return pressed !== null && !pressed.disabled && pressed.offsetParent !== null ? pressed : node;
}

function focusableSelector(): string {
  // `a[href]`, never bare `[href]`: an SVG `<image href>` — Maribel's card
  // mark — matched the bare clause and jammed the pad's walk on the rider
  // chooser (M24 §4.6). `focusableControls` filters non-HTML elements out
  // structurally as well; the selector stays honest so the two never argue.
  return 'button:not([disabled]), input:not([disabled]), select:not([disabled]), '
    + 'a[href], [tabindex]:not([tabindex="-1"])';
}
