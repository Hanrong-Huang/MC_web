// The worker deploys when one of the files listed under `paths:` in
// .github/workflows/deploy-worker.yml changes. This bundles the worker and
// fails if it is built from a file that list doesn't cover.
import { build } from 'esbuild';
import fs from 'node:fs';

const yml = fs.readFileSync('.github/workflows/deploy-worker.yml', 'utf8');
const block = yml.slice(yml.indexOf('paths:'), yml.indexOf('workflow_dispatch:'));
const paths = [...block.matchAll(/^\s+- (\S+)\s*$/gm)].map((m) => m[1]);
const covered = (f) => paths.some((p) => p === f || (p.endsWith('/**') && f.startsWith(p.slice(0, -2))));

const { metafile } = await build({
  entryPoints: ['worker/index.ts'], bundle: true, write: false, metafile: true, format: 'esm', external: ['cloudflare:workers'], logLevel: 'error',
});
const missing = Object.keys(metafile.inputs).filter((f) => !f.includes('node_modules/') && !covered(f));
const gone = paths.filter((p) => !p.includes('*') && !fs.existsSync(p));
if (missing.length || gone.length) {
  if (missing.length) console.error(`deploy-worker.yml does not list: ${missing.join(', ')}`);
  if (gone.length) console.error(`deploy-worker.yml lists files that don't exist: ${gone.join(', ')}`);
  process.exit(1);
}
console.log(`deploy-worker.yml covers all ${Object.keys(metafile.inputs).length} files the worker is built from`);
