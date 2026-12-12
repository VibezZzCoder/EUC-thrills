/*! EUC Thrills — (c) 2026 VibezZzCoder — MIT — https://github.com/VibezZzCoder/EUC-thrills */
import { createHash, randomUUID } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { defineConfig, transformWithEsbuild, type Plugin } from 'vite';
import { PROVENANCE, provenanceBanner, provenanceHtmlComment } from './src/data/provenance.ts';
import { insertPolicy } from './src/data/contentSecurityPolicy.ts';

/**
 * Stamp the page with where it came from.
 *
 * Injected at build time from `src/data/provenance.ts` rather than typed into
 * `index.html`, because the packager refuses a release whose page is missing
 * these strings — and a hand-maintained copy of a checked value is a release
 * that fails on the day somebody edits one of the two. The dev server runs the
 * same transform, so what is inspected locally is what ships.
 */
/**
 * The licence and the notices, as raw text the page carries (M40).
 *
 * Read from the project-root `LICENSE` and `NOTICE.md` on every transform, so
 * the dev server shows the current files and a build carries the bytes it was
 * built from. Each goes into a `<script type="text/plain">` block: a browser
 * neither runs nor renders one, Settings → About and licences reads it through
 * `textContent`, and it lives outside the JS bundle on purpose — the one-file
 * Release's packager checks these blocks byte for byte against the payload's
 * own `LICENSE` and `NOTICE.md`, which only works if nothing escaped, trimmed
 * or re-encoded them on the way in.
 *
 * Raw text has exactly two ways to end early. `</script` closes the element
 * wherever it appears, and `<!--` switches the parser into the escaped
 * script-data state, where a later `<script` would swallow the rest of the
 * page. Either in one of these files is a build error rather than a page that
 * silently stops at the licence.
 */
function rawTextFile(name: 'LICENSE' | 'NOTICE.md'): string {
  const text = readFileSync(new URL(`./${name}`, import.meta.url), 'utf8');
  for (const marker of ['</script', '<!--']) {
    if (text.toLowerCase().includes(marker)) {
      throw new Error(`${name} contains "${marker}", which would end its raw-text block in index.html early. `
        + 'Reword that line: the page carries the file verbatim and cannot escape it.');
    }
  }
  return text;
}

function provenancePlugin() {
  return {
    name: 'euc-thrills-provenance',
    transformIndexHtml(html: string) {
      return {
        html: html.replace('<head>', `<head>\n    ${provenanceHtmlComment()}`),
        tags: [
          { tag: 'meta', attrs: { name: 'author', content: PROVENANCE.author }, injectTo: 'head' as const },
          { tag: 'link', attrs: { rel: 'author', href: PROVENANCE.authorUrl }, injectTo: 'head' as const },
          // The canonical location of *this* build. A fork served elsewhere
          // either points here, or has removed the line on purpose.
          { tag: 'link', attrs: { rel: 'canonical', href: PROVENANCE.homepageUrl }, injectTo: 'head' as const },
          { tag: 'link', attrs: { rel: 'code-repository', href: PROVENANCE.repositoryUrl }, injectTo: 'head' as const },
          {
            tag: 'meta',
            attrs: {
              name: 'license',
              content: `${PROVENANCE.licence} (code), ${PROVENANCE.assetLicence} (original assets)`,
            },
            injectTo: 'head' as const,
          },
          { tag: 'meta', attrs: { property: 'og:title', content: PROVENANCE.title }, injectTo: 'head' as const },
          { tag: 'meta', attrs: { property: 'og:url', content: PROVENANCE.homepageUrl }, injectTo: 'head' as const },
          // Body end, after everything the page runs: inert text, read only
          // when the About panel opens. Vite writes a string child verbatim.
          {
            tag: 'script',
            attrs: { type: 'text/plain', id: 'euc-licence-text' },
            children: rawTextFile('LICENSE'),
            injectTo: 'body' as const,
          },
          {
            tag: 'script',
            attrs: { type: 'text/plain', id: 'euc-notice-text' },
            children: rawTextFile('NOTICE.md'),
            injectTo: 'body' as const,
          },
        ],
      };
    },
  };
}

// Each release uses the exact compiled code as the cache revision, including
// same-version rebuilds. A dev server starts fresh and invalidates on edits.
function bootRevision(): Plugin {
  const project = createHash('sha256').update(PROVENANCE.repositoryUrl).digest('hex').slice(0, 16);
  let revision: string = randomUUID();
  return {
    name: 'euc-thrills-boot-revision',
    handleHotUpdate({ file }) { if (file.includes('/src/')) revision = randomUUID(); },
    transformIndexHtml(_html, { bundle }) {
      if (bundle) {
        const hash = createHash('sha256');
        for (const item of Object.values(bundle)) if (item.type === 'chunk') hash.update(item.code);
        revision = hash.digest('hex');
      }
      return [{ tag: 'meta', attrs: { name: 'euc-city-build', content: project + '.' + revision }, injectTo: 'head' }];
    },
  };
}

/**
 * Minify the stylesheet the page links for itself.
 *
 * `index.html` links `src/ui/game.css` with `media="print"` and swaps it in
 * when it has loaded, so the stylesheet never blocks the static loading shell
 * (`docs/LOADING.md`, 2026-10-03). Vite bundles a linked stylesheet only when
 * the tag has no `media` attribute; with one, it copies the file as a plain
 * asset, comments and all. That shipped the 213 KB source in place of its
 * 52 KB minified form and put the Pages package over its 8 MB transfer budget
 * (`tools/package-github-pages.mjs`). This minifies such assets with the same
 * esbuild CSS minifier Vite applies to every stylesheet it bundles: same file,
 * same link, same attributes, same loading — fewer bytes.
 */
function minifyLinkedCssPlugin(): Plugin {
  return {
    name: 'euc-thrills-minify-linked-css',
    apply: 'build',
    async generateBundle(_options, bundle) {
      for (const file of Object.values(bundle)) {
        if (file.type !== 'asset' || !file.fileName.endsWith('.css')) continue;
        const source = typeof file.source === 'string' ? file.source : new TextDecoder().decode(file.source);
        file.source = (await transformWithEsbuild(source, file.fileName, { minify: true })).code;
      }
    },
  };
}

/**
 * Write the Content-Security-Policy into the built page.
 *
 * Production builds only. The dev server's client injects inline scripts and
 * styles of its own, which the policy would refuse, so `npm run dev` serves
 * the page without one — which also means **the dev server cannot show a
 * policy violation**; `tools/csp-smoke.mjs` drives the built page for that.
 *
 * It runs in `writeBundle`, on the file Vite has finished writing, because the
 * policy names each inline script and the inline style by the hash of its
 * final bytes. Vite rewrites `index.html` after every `transformIndexHtml`
 * hook has returned (asset URLs, inline CSS), so a hash taken inside a
 * transform is a hash of a page that is not the one served.
 * `src/data/contentSecurityPolicy.ts` holds the policy and the reasons.
 */
function contentSecurityPolicyPlugin(): Plugin {
  return {
    name: 'euc-thrills-content-security-policy',
    apply: 'build',
    enforce: 'post',
    writeBundle(options) {
      if (!options.dir) throw new Error('content-security-policy: the build has no output directory.');
      const path = join(options.dir, 'index.html');
      writeFileSync(path, insertPolicy(readFileSync(path, 'utf8')));
    },
  };
}

export default defineConfig(({ mode }) => {
  const githubPages = mode === 'github-pages';

  return {
    plugins: [provenancePlugin(), bootRevision(), minifyLinkedCssPlugin(), contentSecurityPolicyPlugin()],
    // GitHub Pages serves project sites below /<repository>/. Relative asset
    // URLs keep the generated package independent of the eventual repo name,
    // and of whether it is served from a subpath at all. A default production
    // build emits absolute /assets/... URLs that break under a subpath, so
    // public packaging is an explicit mode rather than the default.
    base: githubPages ? './' : '/',
    server: {
      // `PORT` is how the editor's preview launcher hands over a free port
      // when more than one session wants a dev server at once, and Vite does
      // not read that variable on its own. Falls back to Vite's usual 5173,
      // which is the port AGENTS.md documents and the one
      // `playwright.config.ts` waits on — that run sets no `PORT`, so the
      // suite is unaffected.
      port: Number(process.env.PORT) || 5173,
      strictPort: false,
    },
    // Keep the origin banner through minification. esbuild's default for a
    // production build is to drop legal comments entirely, which would remove
    // the one marker a copied bundle carries — `/*!` only means "preserve this"
    // to a minifier that has been told to preserve them.
    esbuild: {
      legalComments: 'inline',
    },
    build: {
      target: 'es2022',
      // Keep maps in local production builds for debugging, but do not ship
      // the private source tree inside the player-facing snapshot.
      sourcemap: !githubPages,
      rollupOptions: {
        output: {
          // The bundle says where it came from, in the artifact itself rather
          // than only in the repository around it. `src/data/provenance.ts`
          // explains what this is and is not for; the short version is that a
          // fork re-posted by an automated uploader carries it, and removing it
          // has to be a deliberate act rather than an accident of tooling.
          banner: provenanceBanner(),
        },
      },
    },
  };
});
