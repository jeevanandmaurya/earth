import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync, readdirSync, existsSync } from 'node:fs'; import { fileURLToPath } from 'node:url'; import { join } from 'node:path';
const W = fileURLToPath(new URL('../web/', import.meta.url)), code = ['src', 'src/shaders', 'src/things', 'src/rules'].flatMap(d => readdirSync(join(W, d)).filter(f => /\.(js|css)$/.test(f)).map(f => join(W, d, f)));
test('the app never asks another site for anything', () => {
  for (const f of [...code, join(W, 'index.html'), join(W, '../build/earth.json')]) assert.doesNotMatch(readFileSync(f, 'utf8'), /(https?|wss?):\/\/(?!www\.w3\.org)/, f);
});
test('the update list names every program file, and each exists', () => {
  const { files } = JSON.parse(readFileSync(join(W, 'version.json'))); for (const [f, mark, kb] of files) assert.ok(existsSync(join(W, f)) && /^[0-9a-f]{8}$/.test(mark) && kb > 0, f);
  for (const f of code) assert.ok(files.some(([q]) => join(W, q) === f), f + ' is not in version.json: run npm run data');
});
