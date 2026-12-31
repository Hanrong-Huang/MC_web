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
import ui from '../../src/i18n/zh/ui';
import things from '../../src/i18n/zh/things';
import play from '../../src/i18n/zh/play';
import net from '../../src/i18n/zh/net';
import rifts from '../../src/i18n/zh/rifts';
import pets from '../../src/i18n/zh/pets';
import { FIGHTS, LINES, SKILLS, WAYS } from '../../src/engine/pets/data';
import nether from '../../src/i18n/zh/nether';
import { GIDDY, TALES } from '../../src/ui/cards/tales';
import cards from '../../src/i18n/zh/cards';
import bench from '../../src/i18n/zh/bench';
import home from '../../src/i18n/zh/home';
import giant from '../../src/i18n/zh/giant';
import clock from '../../src/i18n/zh/clock';
import ink from '../../src/i18n/zh/ink';
import almanac from '../../src/i18n/zh/almanac';
import echoes from '../../src/i18n/zh/echoes';
import { NEWS } from '../../src/echoes/gifts';
import folk from '../../src/i18n/zh/folk';
import { allDefs } from '../../src/engine/Blocks';
import { CATEGORIES, CHOICES, COMMANDS, argsOf, helpOf } from '../../src/net/commands';

const ts = createRequire(path.resolve('package.json'))('typescript') as typeof TS;

const OWN = new Set(['t', 'm', 'tn', 'put', 'putAttr']);
/** every kind of creature there is (a kind without a name shows its id) */
const mobs = [...new Set([...Object.keys(MOB_LABELS), ...CAPTURABLE, ...Object.keys(MOB_STATS)])];
/** Functions that take an English source text, and at which argument. */
const SOURCES: Record<string, number[]> = {
  t: [0], m: [0], tn: [2], put: [1], putAttr: [2],
  key: [1], relabel: [1], toggle: [0, 1], slider: [0, 1], choice: [0, 1], toast: [0],
  txt: [3], field: [0, 2], mk: [1, 2], tip: [1], rich: [1], group: [0], row: [0, 1], action: [0, 1, 2],
  showProblem: [1, 2], showConfirm: [0], sectionLabel: [1], hbtn: [1], say: [1],
  onToast: [0], damage: [2], explode: [4],
};
/** In the menus, these fields of an object are read by the player too. */
const FIELDS = new Set(['label', 'title', 'text', 'yes', 'no', 'detail']);
// what a server says, and the parts of the game that talk to one
const MORE: Record<string, number[]> = {
  txt: [3], tip: [1], say: [0, 1], tell: [0, 1], system: [0], refuse: [2], turnAway: [1], closeAll: [1], shut: [1], oops: [1], answer: [1], statusLine: [1], field: [1], secret: [1, 3], busy: [1], open: [0], empty: [1],
};
for (const k in MORE) SOURCES[k] = [...new Set([...(SOURCES[k] ?? []), ...MORE[k]])];
/** Tables whose texts are translated where they are shown: [name of the text, the text]. */
const tables: [string, string][] = [
  ...ACTIONS.flatMap((a): [string, string][] => [[`key ${a.id}`, a.label], [`key group ${a.id}`, a.group]]),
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
tables.push(
  ...LINES.flatMap((s) => s.forms.flatMap((f): [string, string][] => [[`pet ${s.id}`, f.name], [`pet ${s.id}`, f.does]])),
  ...[...Object.values(SKILLS), ...Object.values(WAYS), FIGHTS].map((s): [string, string] => ['pet skill', s]),
  ...Object.entries(TALES).flatMap(([k, x]) => Object.values(x).map((s): [string, string] => [`card of the ${k}`, s])), ['giddy card', GIDDY],
  ...CATEGORIES.map((c): [string, string] => ['command category', c]),
  ...Object.values(NEWS).map((s): [string, string] => ['first change after a rift', s]),
  ...Object.entries(CHOICES).map(([w, s]): [string, string] => [`command word ${w}`, s]),
  ...COMMANDS.flatMap((c): [string, string][] => [true, false].flatMap((sp): [string, string][] => [
    [`help of /${c.name}`, helpOf(c, sp)], ...argsOf(c, sp).filter((a) => typeof a.kind === 'string' && a.name.length > 1).map((a): [string, string] => [`argument of /${c.name}`, a.name]),
  ])),
);

const files = (d: string): string[] => fs.readdirSync(d, { withFileTypes: true })
  .flatMap((f) => f.isDirectory() ? files(`${d}/${f.name}`) : f.name.endsWith('.ts') ? [`${d}/${f.name}`] : []);

const used = new Map<string, string>(); // text -> where
const raw: string[] = [];
const wordy = (s: string): boolean => /[a-z]{2}/i.test(s.replace(/\{\w+\}/g, ''));

for (const file of [...files('src'), ...files('server'), 'worker/index.ts']) {
  if (file.startsWith('src/i18n/')) continue;
  const text = fs.readFileSync(file, 'utf8');
  const src = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true);
  const ours = /from '[^']*i18n(\/msg)?'/.test(text);
  const at = (n: TS.Node): string => `${file}:${src.getLineAndCharacterOfPosition(n.getStart()).line + 1}`;
  /** the plain strings an expression can come out as */
  const strings = (n: TS.Expression, found: (s: string, n: TS.Node) => void, mixed: (n: TS.Node) => void): void => {
    if (ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n)) found(n.text, n);
    else if (ts.isConditionalExpression(n)) { strings(n.whenTrue, found, mixed); strings(n.whenFalse, found, mixed); }
    else if (ts.isParenthesizedExpression(n) || ts.isAsExpression(n)) strings(n.expression, found, mixed);
    else if (ts.isBinaryExpression(n) && (n.operatorToken.kind === ts.SyntaxKind.BarBarToken || n.operatorToken.kind === ts.SyntaxKind.QuestionQuestionToken)) { strings(n.left, found, mixed); strings(n.right, found, mixed); }
    else if (ts.isTemplateExpression(n)) { if (wordy(n.head.text) || n.templateSpans.some((x) => wordy(x.literal.text))) mixed(n); }
    else if (ts.isBinaryExpression(n) && n.operatorToken.kind === ts.SyntaxKind.PlusToken) strings(n.left, () => mixed(n), mixed);
  };
  const visit = (n: TS.Node): void => {
    if (ts.isCallExpression(n)) {
      const on = ts.isPropertyAccessExpression(n.expression) ? n.expression : null;
      const fn = ts.isIdentifier(n.expression) ? n.expression.text : on && !/\bclassList$|\bcl$/.test(on.expression.getText()) ? on.name.text : '';
      for (const i of Object.hasOwn(SOURCES, fn) && (ours || !OWN.has(fn)) ? SOURCES[fn] : []) {
        if (n.arguments[i]) strings(n.arguments[i], (s, w) => { if (wordy(s) && (OWN.has(fn) || !/^[a-z][a-z-]*$/.test(s))) used.set(s, at(w)); }, (w) => raw.push(`${at(w)} put together in code: use {values}`));
      }
      // choice(row, 'Shadows', [[0, 'Off'], [1, 'Low']], ...): the names of the options
      if (fn === 'choice' && n.arguments[2]) {
        let list: TS.Expression = n.arguments[2];
        while (ts.isAsExpression(list)) list = list.expression;
        if (ts.isArrayLiteralExpression(list)) for (const o of list.elements) {
          if (ts.isArrayLiteralExpression(o) && o.elements[1]) strings(o.elements[1], (s, w) => { if (wordy(s)) used.set(s, at(w)); }, () => { /* made in code */ });
        }
      }
      // el('div', 'x', parent, 'English')
      if (fn === 'el' && n.arguments[3]) strings(n.arguments[3], (s, w) => { if (wordy(s)) raw.push(`${at(w)} "${s}"`); }, (w) => raw.push(`${at(w)} ${w.getText().slice(0, 70)}`));
    }
    if (ts.isPropertyAssignment(n) && ts.isIdentifier(n.name) && FIELDS.has(n.name.text) && /^src\/(ui\/|app)/.test(file)) {
      strings(n.initializer, (s, w) => { if (wordy(s)) used.set(s, at(w)); }, (w) => raw.push(`${at(w)} put together in code: use {values}`));
    }
    // { error: 'full', msg: 'English' }, and a line of the game's in the chat
    if (ts.isPropertyAssignment(n) && ts.isIdentifier(n.name) && n.name.text === 'msg') strings(n.initializer, (s, w) => { if (wordy(s)) used.set(s, at(w)); }, (w) => raw.push(`${at(w)} put together in code: use {values}`));
    if (ts.isCallExpression(n) && ts.isPropertyAccessExpression(n.expression) && n.expression.name.text === 'add' && n.arguments[0]?.kind === ts.SyntaxKind.NullKeyword && n.arguments[1]) {
      strings(n.arguments[1], (s, w) => { if (wordy(s)) used.set(s, at(w)); }, (w) => raw.push(`${at(w)} put together in code: use {values}`));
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

// two files with the same text must agree: the later one would win
const parts = Object.entries({ ui, things, play, net, rifts, pets, nether, bench, home, giant, clock, ink, folk, cards, echoes, almanac });
const differ = parts.flatMap(([f, a], i) => parts.slice(i + 1).flatMap(([g, b]) => Object.keys(a).filter((k) => Object.hasOwn(b, k) && a[k] !== b[k]).map((k) => `${f}/${g}  ${k}: ${a[k]} / ${b[k]}`)));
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
list('no Chinese', missing); list('not through i18n', raw); list('different {values}', unlike); list("two translations", differ); list('no longer used', unused);
assert.equal(missing.length + raw.length + unlike.length + differ.length + twice.length, 0, 'see the lists above');
console.log(`i18n: ${used.size} texts, all translated`);
