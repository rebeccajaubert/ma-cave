import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const FORBIDDEN = [
  ['(?<=', 'regex lookbehind (iOS 16.4+)'],
  ['(?<!', 'regex lookbehind (iOS 16.4+)'],
  ['Object.hasOwn(', 'Object.hasOwn (iOS 15.4+) : utiliser Object.prototype.hasOwnProperty.call'],
  ['structuredClone(', 'structuredClone (iOS 15.4+)'],
  ['.at(', 'Array.prototype.at (iOS 15.4+)'],
  ['.findLast(', 'findLast (iOS 15.4+)'],
  ['.findLastIndex(', 'findLastIndex (iOS 15.4+)'],
  ['.toSorted(', 'toSorted (iOS 16+)'],
  ['.toReversed(', 'toReversed (iOS 16+)'],
  ['Array.prototype.group', 'Array.prototype.group (non standard)'],
];

test('le code de l\'app démarre sur un ancien iPhone : ni lookbehind, ni API récentes', () => {
  const files = [...readdirSync(new URL('../js', import.meta.url)).filter((f) => f.endsWith('.js')).map((f) => `js/${f}`), 'sw.js', 'version.js'];
  const found = [];
  for (const file of files) {
    const lines = readFileSync(new URL(`../${file}`, import.meta.url), 'utf8').split('\n');
    lines.forEach((line, i) => { for (const [text, why] of FORBIDDEN) if (line.includes(text)) found.push(`${file}:${i + 1} : ${why}`); });
  }
  assert.deepEqual(found, [], `Syntaxe ou API trop récente pour iOS 15 :\n${found.join('\n')}`);
});
