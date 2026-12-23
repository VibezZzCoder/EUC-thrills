/*! EUC Thrills — (c) 2026 VibezZzCoder — MIT — https://github.com/VibezZzCoder/EUC-thrills */
/**
 * Where this game came from, as data.
 *
 * **What this is for.** The project is MIT and forking it is welcome and
 * expected. What is not welcome is a fork stripped of its origin and re-posted
 * as somebody's own invention, which is a thing automated re-uploaders do
 * without a human ever deciding to. So the origin travels *inside* the
 * artifact rather than only beside it: this object is compiled into the
 * bundle, written into the page's metadata, printed once at boot, and checked
 * by `tools/package-github-pages.mjs` before a release is allowed to be
 * written. A copy of the built game carries all four whether or not the copier
 * kept `README.md`.
 *
 * **What it is not.** It is not a protection mechanism, and nothing here is
 * obfuscated or hidden. Anyone determined can delete every line of it in a
 * minute. It is *evidence*: a marker whose removal has to be deliberate, dated,
 * and demonstrable, which is the difference between "they also made a wheel
 * game" and "they took this one". A licence is enforced by a person with a
 * record, not by a string in a bundle — this is the record.
 *
 * **One source of truth.** Every other place these strings appear derives them
 * from here or is checked against here. A URL that is right in three files and
 * stale in the fourth is worse than one that is absent, because the stale one
 * is the one somebody quotes.
 *
 * Plain data, no imports, no behaviour — the same contract as everything else
 * in `src/data/`.
 */

/** One spin-off city: its own game, its own repository, one github.io address. */
export interface SpinOff {
  readonly id: 'nyc' | 'sf' | 'sj';
  readonly url: string;
  /** The name its card and About link print. */
  readonly title: string;
  /** The card's second line. */
  readonly note: string;
}

/** The online multiplayer game: a separate game on another host (2.0.0). */
export interface OnlineGame {
  readonly url: string;
  /** The name its banner and About link print. */
  readonly title: string;
  /** The banner's second line. Short windows drop it. */
  readonly line: string;
  /** Says that pressing the banner leaves this game. Always shown. */
  readonly note: string;
}

export interface Provenance {
  /** The game's name, as it is published. */
  readonly title: string;
  /** The author, as they publish. A handle is an identity; a URL is proof. */
  readonly author: string;
  /** The author's profile. The one link the owner asked to be carried. */
  readonly authorUrl: string;
  /** The canonical repository. A fork's `origin` is not this; that is the point. */
  readonly repositoryUrl: string;
  /** Where the official build is served. */
  readonly homepageUrl: string;
  /** Copyright year, as a string so it reads the same in every rendering. */
  readonly year: string;
  /** SPDX identifier for the source. Assets are separate; see `NOTICE.md`. */
  readonly licence: string;
  /** SPDX identifier for the original game assets. */
  readonly assetLicence: string;
  /**
   * The release number, as players and bug reports name it (M40). The single
   * source the title stamp, the About screen, the one-file Release's name and
   * header, and its README read; `package.json`'s required `version` field is
   * the checked copy (`provenance.test.ts` fails when they differ).
   */
  readonly version: string;
  /**
   * Where the owner publishes the devlogs (M40, his decision 2026-10-18).
   * Everything that names the channel reads this URL or `devlogHandle()`.
   */
  readonly devlogUrl: string;
  /**
   * The owner's spin-off games, each a separate repository (§46, his decision
   * 2026-10-25 for EUC NYC; EUC SF joined at 1.4.1, EUC San Juan at 1.5.0).
   * The title's "Other cities" row and Settings → About read this list, in
   * this order. Only these
   * github.io addresses: never another domain for a spin-off, and never the
   * owner's landing page, which the export's token scan refuses.
   */
  readonly spinOffs: readonly SpinOff[];
  /**
   * EUC Thrills Online, the owner's multiplayer game on Spawn (2.0.0, PLANS
   * §46.4). Not a spin-off city: it has its own banner on the title and its
   * own link in Settings → About, and both read this. It is the only
   * address outside github.io the title may leave for.
   */
  readonly online: OnlineGame;
}

export const PROVENANCE: Provenance = Object.freeze({
  title: 'EUC Thrills',
  author: 'VibezZzCoder',
  authorUrl: 'https://github.com/VibezZzCoder',
  repositoryUrl: 'https://github.com/VibezZzCoder/EUC-thrills',
  // GitHub Pages hostnames are lower-cased by GitHub regardless of how the
  // account name is capitalised; the *path* keeps the repository's own case.
  // Both halves of that sentence have bitten this project once already
  // (`AGENTS.md`, "Casing cannot be verified by serving the build locally").
  homepageUrl: 'https://vibezzzcoder.github.io/EUC-thrills/',
  year: '2026',
  licence: 'MIT',
  assetLicence: 'CC-BY-4.0',
  version: '2.0.1',
  devlogUrl: 'https://www.youtube.com/@EdwinRodMen',
  spinOffs: Object.freeze([
    Object.freeze({
      id: 'nyc', url: 'https://vibezzzcoder.github.io/euc-nyc/', title: 'EUC NYC',
      note: 'Leave for Manhattan in the other game',
    }),
    Object.freeze({
      id: 'sf', url: 'https://vibezzzcoder.github.io/euc-sanfrancisco/', title: 'EUC SF',
      note: 'Leave for San Francisco in the other game',
    }),
    // El Viejo San Juan (1.5.0): the owner's own city, built from scratch.
    Object.freeze({
      id: 'sj', url: 'https://vibezzzcoder.github.io/euc-sanjuan/', title: 'EUC San Juan',
      note: 'Leave for Old San Juan in the other game',
    }),
  ]),
  online: Object.freeze({
    url: 'https://www.spawn.co/@erodmen/euc-thrills-online',
    title: 'EUC Thrills Online',
    line: 'With friends, as your own rider and wheel',
    note: 'opens the online game',
  }),
});

/** The devlog channel's handle, as its link names it. */
export function devlogHandle(): string {
  return PROVENANCE.devlogUrl.slice(PROVENANCE.devlogUrl.lastIndexOf('/') + 1);
}

/** The build stamp a player reads and a bug report quotes: `v1.4.0`. */
export function versionStamp(): string {
  return `v${PROVENANCE.version}`;
}

/**
 * The one-line origin marker, in the form every embedding uses.
 *
 * Written once so the bundle banner, the page metadata, the boot log, and the
 * packager's own refusal are all looking for the same bytes. A check that
 * builds its expected string differently from the code under test is a check
 * that passes while the artifact is wrong.
 */
export function provenanceLine(): string {
  return `${PROVENANCE.title} — original work by ${PROVENANCE.author} `
    + `(${PROVENANCE.authorUrl}). Source: ${PROVENANCE.repositoryUrl}`;
}

/**
 * The banner the built bundle carries, as a preserved legal comment.
 *
 * `/*!` rather than `/*` on purpose: minifiers strip ordinary comments and keep
 * this form, which is the whole reason the convention exists. If this ever
 * stops surviving the build, the packager refuses the release rather than
 * shipping an unmarked bundle.
 */
export function provenanceHtmlComment(): string {
  // An HTML comment ends at the first `--`, so anything containing one would
  // truncate the document rather than annotate it. Nothing above contains one
  // today; this is here so that editing a string in this file can never be the
  // reason a page stops parsing.
  const body = [
    `${PROVENANCE.title}`,
    provenanceLine(),
    `Play: ${PROVENANCE.homepageUrl}`,
    `Copyright (c) ${PROVENANCE.year} ${PROVENANCE.author}.`,
    `Code ${PROVENANCE.licence}; original game assets ${PROVENANCE.assetLicence}.`,
    '',
    'This page is the published build of that repository. A copy served from',
    'anywhere else is a fork — which the licence allows, and which is expected',
    'to say so rather than to present the work as its own.',
  ].map((line) => `      ${line}`.trimEnd()).join('\n');
  return `<!--\n${body.replaceAll('--', '––')}\n    -->`;
}

export function provenanceBanner(): string {
  return [
    '/*!',
    ` * ${PROVENANCE.title}`,
    ` * ${provenanceLine()}`,
    ` * Play: ${PROVENANCE.homepageUrl}`,
    ` * Copyright (c) ${PROVENANCE.year} ${PROVENANCE.author}.`,
    ` * Code ${PROVENANCE.licence}; original game assets ${PROVENANCE.assetLicence}. See LICENSE and NOTICE.md.`,
    ' *',
    ' * Forks are welcome and the licence allows them. Keep this notice: it is',
    ' * the condition the MIT licence attaches to every copy, and it is how the',
    ' * work stays traceable to the person who did it.',
    ' */',
  ].join('\n');
}
