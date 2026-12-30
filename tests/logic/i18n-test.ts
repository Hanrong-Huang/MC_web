// Every text the player can read has a Chinese version, with the same {values}
// in it; and no English is put on the page without going through i18n.

import assert from 'node:assert/strict';
import { CAPTURABLE, ENCHANTS, mobLabel } from '../../src/engine/Blocks';
import { INTERACTIONS, MOB_LABELS } from '../../src/engine/mobs/kinds';
import { ADVANCEMENTS } from '../../src/engine/Advancements';
import { ACTIONS } from '../../src/engine/Keybinds';
import { BIOME_LABELS } from '../../src/engine/WorldGenerator';
import { NETHER_LABELS } from '../../src/engine/NetherGen';
import { placeName } from '../../src/engine/Places';
import { GROUP_TIPS, TIPS } from '../../src/engine/ItemText';
import { EFFECT_LABELS } from '../../src/engine/Player';
import { MOB_STATS } from '../../src/engine/EntityManager';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import type TS from 'typescript';
import zh from '../../src/i18n/zh';
import { allDefs } from '../../src/engine/Blocks';

const ts = createRequire(path.resolve('package.json'))('typescript') as typeof TS;

const OWN = new Set(['t', 'm', 'tn', 'put', 'putAttr']);
/** every kind of creature there is (a kind without a name shows its id) */
const mobs = [...new Set([...Object.keys(MOB_LABELS), ...CAPTURABLE, ...Object.keys(MOB_STATS)])];
/** Functions that take an English source text, and at which argument. */
const SOURCES: Record<string, number[]> = {
  t: [0], m: [0], tn: [2], put: [1], putAttr: [2],
  key: [1], relabel: [1], toggle: [1], slider: [1], toast: [0],
  onToast: [0], damage: [2], explode: [4], add: [1],
};
/** Tables whose texts are translated where they are shown: [name of the text, the text]. */
const tables: [string, string][] = [
  ...allDefs().map((d): [string, string] => [`item ${d.name}`, d.label]),
  ...Object.entries({ ...TIPS, ...GROUP_TIPS }).map(([id, tip]): [string, string] => [`tip ${id}`, tip]),
  ...ENCHANTS.map((e): [string, string] => [`enchantment ${e.id}`, e.label]),
  ...Object.entries(EFFECT_LABELS).map(([id, s]): [string, string] => [`effect ${id}`, s]),
  ...mobs.map((k): [string, string] => [`creature ${k}`, mobLabel(k)]),
  ...INTERACTIONS.map((s): [string, string] => ['creature button', s]),
  ...[...BIOME_LABELS, ...NETHER_LABELS].map((l): [string, string] => [`biome ${l}`, placeName(l)]),
  ...ADVANCEMENTS.flatMap((a): [string, string][] => [[`advancement ${a.id}`, a.label], [`advancement ${a.id}`, a.desc]]),
  ...ACTIONS.flatMap((a): [string, string][] => [[`key ${a.id}`, a.label], [`key ${a.id}`, a.group]]),
];

const files = (d: string): string[] => fs.readdirSync(d, { withFileTypes: true })
  .flatMap((f) => f.isDirectory() ? files(`${d}/${f.name}`) : f.name.endsWith('.ts') ? [`${d}/${f.name}`] : []);

const used = new Map<string, string>(); // text -> where
const raw: string[] = [];
const wordy = (s: string): boolean => /[a-z]{2}/i.test(s.replace(/\{\w+\}/g, ''));

for (const file of [...files('src'), ...files('server'), 'worker/index.ts']) {
  if (file.startsWith('src/i18n/')) continue;
  const text = fs.readFileSync(file, 'utf8');
  const src = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true);
  const ours = /from '[./]+i18n(\/msg)?'/.test(text); // elsewhere a put() is something else
  const at = (n: TS.Node): string => `${file}:${src.getLineAndCharacterOfPosition(n.getStart()).line + 1}`;
  /** the plain strings an expression can come out as */
  const strings = (n: TS.Expression, found: (s: string, n: TS.Node) => void, mixed: (n: TS.Node) => void): void => {
    if (ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n)) found(n.text, n);
    else if (ts.isConditionalExpression(n)) { strings(n.whenTrue, found, mixed); strings(n.whenFalse, found, mixed); }
    else if (ts.isParenthesizedExpression(n)) strings(n.expression, found, mixed);
    else if (ts.isBinaryExpression(n) && (n.operatorToken.kind === ts.SyntaxKind.BarBarToken || n.operatorToken.kind === ts.SyntaxKind.QuestionQuestionToken)) { strings(n.left, found, mixed); strings(n.right, found, mixed); }
    else if (ts.isTemplateExpression(n)) { if (wordy(n.head.text) || n.templateSpans.some((x) => wordy(x.literal.text))) mixed(n); }
    else if (ts.isBinaryExpression(n) && n.operatorToken.kind === ts.SyntaxKind.PlusToken) strings(n.left, () => mixed(n), mixed);
  };
  const visit = (n: TS.Node): void => {
    if (ts.isCallExpression(n)) {
      const fn = ts.isIdentifier(n.expression) ? n.expression.text : ts.isPropertyAccessExpression(n.expression) ? n.expression.name.text : '';
      for (const i of Object.hasOwn(SOURCES, fn) && (ours || !OWN.has(fn)) ? SOURCES[fn] : []) {
        if (n.arguments[i]) strings(n.arguments[i], (s, w) => { if (wordy(s)) used.set(s, at(w)); }, (w) => raw.push(`${at(w)} put together in code: use {values}`));
      }
      // el('div', 'x', parent, 'English')
      if (fn === 'el' && n.arguments[3]) strings(n.arguments[3], (s, w) => { if (wordy(s)) raw.push(`${at(w)} "${s}"`); }, (w) => raw.push(`${at(w)} ${w.getText().slice(0, 70)}`));
    }
    if (ts.isBinaryExpression(n) && n.operatorToken.kind === ts.SyntaxKind.EqualsToken && ts.isPropertyAccessExpression(n.left)
      && ['textContent', 'innerText', 'title', 'placeholder'].includes(n.left.name.text)) {
      strings(n.right, (s, w) => { if (wordy(s)) raw.push(`${at(w)} "${s}"`); }, (w) => raw.push(`${at(w)} ${w.getText().slice(0, 70)}`));
    }
    ts.forEachChild(n, visit);
  };
  visit(src);
}
for (const [where, s] of tables) used.set(s, where);

const twice: string[] = [];
const holes = (s: string): string => [...s.matchAll(/\{\w+\}/g)].map((x) => x[0]).sort().join();
const missing = [...used].filter(([s]) => !Object.hasOwn(zh, s)).map(([s, w]) => `${w}  ${JSON.stringify(s)}`);
const unlike = Object.entries(zh).filter(([a, b]) => new Set(holes(a).split(',')).size !== new Set(holes(b).split(',')).size || [...b.matchAll(/\{\w+\}/g)].some((x) => !a.includes(x[0]))).map(([a]) => a);
const unused = Object.keys(zh).filter((s) => !used.has(s));
const list = (what: string, l: string[]): void => { if (l.length) console.log(`${what} (${l.length}):\n  ${l.slice(0, Number(process.env.SHOW ?? 40)).join('\n  ')}`); };
// one name, one thing: two different items or creatures must not read the same in Chinese
for (const [what, texts] of [['items', allDefs().map((d) => d.label)], ['creatures', mobs.map(mobLabel)], ['biomes', [...BIOME_LABELS, ...NETHER_LABELS].map(placeName)], ['enchantments', ENCHANTS.map((e) => e.label)], ['advancements', ADVANCEMENTS.map((a) => a.label)]] as [string, string[]][]) {
  const by = new Map<string, string>();
  for (const s of texts) { const z = zh[s]; if (!z) continue; if (by.has(z) && by.get(z) !== s) twice.push(`${what}: ${z} = ${by.get(z)} and ${s}`); by.set(z, s); }
}
list('two things with one name', twice);
list('no Chinese', missing); list('not through i18n', raw); list('different {values}', unlike); list('no longer used', unused);
assert.equal(missing.length + raw.length + unlike.length + twice.length, 0, 'see the lists above');
console.log(`i18n: ${used.size} texts, all translated`);
