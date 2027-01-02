// The two things the build adds around the bundle:
//   1. the game's name (src/brand.ts) in index.html and the manifest, where
//      they say {{GAME}} / {{GAME_UPPER}};
//   2. offline play: sw.js, compiled from src/offline/sw.ts with the finished
//      list of files, and a <meta name="build"> tag that says which build a
//      page belongs to.
// In dev only the names are filled in; there is no service worker.

import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { transformWithEsbuild, type Plugin, type ResolvedConfig } from 'vite';
import { GAME } from '../src/brand';

const MANIFEST = 'manifest.webmanifest';
/** public files players don't need offline (the old world looks after its own, once it is opened) */
const LEAVE_OUT = [/^screenshot\./, /^old\//, /\.map$/, /^sw\.js$/, /^\./];
const named = (s: string): string => s.replaceAll('{{GAME_UPPER}}', GAME.toUpperCase()).replaceAll('{{GAME}}', GAME);

function files(dir: string, rel = ''): string[] {
  return fs.readdirSync(path.join(dir, rel), { withFileTypes: true }).flatMap((e) => {
    const f = rel ? `${rel}/${e.name}` : e.name;
    return e.isDirectory() ? files(dir, f) : [f];
  }).sort();
}

/** Seconds of the commit being built: the same for every build of it. */
function commitTime(root: string): number {
  try { return Number(execFileSync('git', ['log', '-1', '--format=%ct'], { cwd: root, stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim()) || 0; } catch { return 0; }
}

export function platform(): Plugin {
  let cfg: ResolvedConfig;
  return {
    name: 'game-platform',
    configResolved(c) { cfg = c; },
    transformIndexHtml: { order: 'pre', handler: named },
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        if (!req.url?.split('?')[0].endsWith(`/${MANIFEST}`)) { next(); return; }
        res.setHeader('content-type', 'application/manifest+json');
        res.end(named(fs.readFileSync(path.join(cfg.publicDir, MANIFEST), 'utf8')));
      });
    },
    // the bundle and the public files are all on disk by now
    async writeBundle() {
      const out = path.resolve(cfg.root, cfg.build.outDir);
      const at = (f: string): string => path.join(out, f);
      if (!fs.existsSync(at('index.html'))) return;
      if (fs.existsSync(at(MANIFEST))) fs.writeFileSync(at(MANIFEST), named(fs.readFileSync(at(MANIFEST), 'utf8')));

      const swSource = fs.readFileSync(path.join(cfg.root, 'src/offline/sw.ts'), 'utf8');
      const all = files(out).filter((f) => !LEAVE_OUT.some((r) => r.test(f)));
      const digest = (list: string[], extra = ''): string => {
        const h = createHash('sha256').update(extra);
        for (const f of list) h.update(f).update(fs.readFileSync(at(f)));
        return h.digest('hex').slice(0, 12);
      };
      const audio = all.filter((f) => f.startsWith('audio/'));
      const shell = all.filter((f) => !f.startsWith('audio/') && f !== 'index.html');
      const build = digest([...shell, 'index.html'], swSource);
      const time = commitTime(cfg.root);
      const html = fs.readFileSync(at('index.html'), 'utf8');
      fs.writeFileSync(at('index.html'), html.replace('<head>', `<head>\n    <meta name="build" content="${build}@${time}" />`));

      const config = { build, time, shell: ['./', ...shell], audio, audioSet: digest(audio) };
      const sw = await transformWithEsbuild(swSource, 'sw.ts', {
        format: 'iife', target: 'es2020', minify: true, sourcemap: false, define: { __SW__: JSON.stringify(config) },
      });
      fs.writeFileSync(at('sw.js'), sw.code);
      const kb = (list: string[]): string => `${Math.round(list.reduce((n, f) => n + fs.statSync(at(f)).size, 0) / 1024)} kB`;
      cfg.logger.info(`offline: build ${build}, ${shell.length + 1} files (${kb([...shell, 'index.html'])}) + ${audio.length} samples (${kb(audio)})`);
    },
  };
}
