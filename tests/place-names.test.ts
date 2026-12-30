/** Nothing that the player sees or hears has a real name of Newport on it. See `data/map/names.json`. */
import { globSync, readFileSync } from 'node:fs';
import path from 'node:path';
import ts from 'typescript';
import { expect, test } from 'vitest';
import names from '../data/map/names.json' with { type: 'json' };
import roads from '../data/map/roads.json' with { type: 'json' };
import { city } from '../src/ui/map/city.ts';

const ROOT = path.resolve(import.meta.dirname, '..');

/** In English and in Welsh. Gwent, the Usk and Pill are real and stay. */
const OLD = [
  'Newport', 'Casnewydd', 'Old Green', 'Westgate', 'Riverfront', 'Woolos', 'Gwynllyw', 'Royal Gwent', 'Brenhinol Gwent', 'Belle Vue', 'Stow Hill', 'Bryniau Stow',
  'Maindee', 'Maendy', 'Spytty', 'Llanwern', 'Llan-?wern', 'Brynglas', 'Caerleon', 'Caerllion', 'Celtic Manor', 'Tredegar', 'Rodney Parade', 'Friars Walk',
  "Rhodfa['’]r Brodyr", 'Alexandra Dock', 'Doc(?:iau)? Alexandra', 'Murenger',
  // What Old Roundabout was called for a while.
  'Old Greed',
];
/** As written, or in capitals. In small letters it is an id, a folder or a file, and nobody sees those. */
const SHOWN = new RegExp(`(?:${[...OLD, ...OLD.map((name) => name.toUpperCase().replaceAll('(?:IAU)?', '(?:IAU)?'))].join('|')})`);

const read = (file: string): string => readFileSync(path.join(ROOT, file), 'utf8');
const files = (pattern: string): string[] => globSync(pattern, { cwd: ROOT }).map((file) => file.replaceAll('\\', '/')).sort();
const lineOf = (text: string, index: number): number => text.slice(0, index).split('\n').length;

/** Text in a TypeScript file that could reach the player: no comments, imports, or real names that are looked up. */
function literals(file: string): { where: string; text: string }[] {
  const source = ts.createSourceFile(file, read(file), ts.ScriptTarget.Latest, true);
  const found: { where: string; text: string }[] = [];
  const visit = (node: ts.Node): void => {
    if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) return;
    if (ts.isCallExpression(node) && node.expression.getText() === 'placeName') return;
    if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node) || ts.isTemplateHead(node) || ts.isTemplateMiddle(node) || ts.isTemplateTail(node)) {
      found.push({ where: `${file}:${String(lineOf(source.text, node.getStart()))}`, text: node.text });
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return found;
}

/** Every text in a JSON file, and where it is. */
function values(json: unknown, where: string): { where: string; text: string }[] {
  if (typeof json === 'string') return [{ where, text: json }];
  if (typeof json !== 'object' || json === null) return [];
  return Object.entries(json).flatMap(([key, value]) => values(value, `${where} ${key}`));
}

const old = (texts: readonly { where: string; text: string }[]): string[] =>
  texts.filter(({ text }) => SHOWN.test(text)).map(({ where, text }) => `${where}: ${text.trim().slice(0, 120)}`);

test('knows an old name when it sees one', () => {
  const texts = ['MARCHNAD CASNEWYDD', 'Maindee', 'LLAN-WERN', 'newport-bridge', 'Gwent Mutual', 'Rodney Road', 'Port City Bridge'];
  expect(old(texts.map((text) => ({ where: 'x', text })))).toEqual(['x: MARCHNAD CASNEWYDD', 'x: Maindee', 'x: LLAN-WERN']);
});

test('the maps have no old names', () => {
  const shown = [...city.streets, ...city.landmarks, ...city.areas].flatMap(({ english, welsh = '' }) => [english, welsh]);
  expect(old([...shown.map((text) => ({ where: 'map', text })), ...values(names, 'data/map/names.json')])).toEqual([]);
});

test('the page, menus, messages and speech have no old names', () => {
  // The world finds some of its streets by their real names.
  const streets = new Set(roads.roads.map(({ name }) => name.replace(/^[MAB]\d+ /, '')));
  const code = files('src/**/*.ts')
    .filter((file) => !file.startsWith('src/dev/'))
    .flatMap((file) => literals(file).filter(({ text }) => !(file.startsWith('src/world/') && streets.has(text))));
  const data = [...files('data/barks/*.json'), ...files('data/handling/*.json'), ...files('data/activities/*.json'), 'data/weapons.json'].flatMap((file) => values(JSON.parse(read(file)), file));
  expect(old([{ where: 'index.html', text: read('index.html') }, ...code, ...data])).toEqual([]);
});

test('road signs, posters, shop signs, clothes and vehicles have no old names', () => {
  const drawn = ['tools/props/signs.ts', 'tools/materials/decal-art.ts', 'tools/landmarks/mural.ts', 'tools/blender/buildings/sign-art.ts', 'tools/blender/characters/art.ts'];
  expect(old(drawn.flatMap(literals))).toEqual([]);
});

test('models have no old names on them', () => {
  const scripts = files('tools/blender/**/*.py').flatMap((file) => {
    // Notes and comments go, but their line breaks stay. The game's own name may stand in the credits of its files.
    const code = read(file).replaceAll(/"""[\s\S]*?"""/g, (note) => note.replaceAll(/[^\n]/g, '')).replaceAll(/(^|\s)# .*$/gm, '$1');
    return [...code.matchAll(/"([^"\n]*)"|'([^'\n]*)'/g)].map(({ 0: whole, 1: double, 2: single, index }) => {
      const text = double ?? single ?? '';
      // What is written on a model shows in small letters too.
      const written = /(?:\.text|write)\([^\n]*$/.test(code.slice(0, index)) && !whole.includes('#');
      return { where: `${file}:${String(lineOf(code, index))}`, text: (written ? text.toUpperCase() : text).replace('GTA Newport', '') };
    });
  });
  const parameters = [...files('assets/landmarks/*/manifest.json'), 'assets/manifest.json'].flatMap((file) => {
    const { assets } = JSON.parse(read(file)) as { assets: { id: string; source: { params?: unknown } }[] };
    return assets.flatMap(({ id, source }) => values(source.params, `${file} ${id}`));
  });
  expect(old([...scripts, ...parameters])).toEqual([]);
});
