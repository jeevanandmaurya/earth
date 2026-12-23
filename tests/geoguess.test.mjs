import test from 'node:test'; import assert from 'node:assert/strict'; import { execFileSync } from 'node:child_process'; import { mkdtempSync, writeFileSync, readFileSync, rmSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { join } from 'node:path'; import { fileURLToPath } from 'node:url';
test('guesses are scored by distance and country; a missing guess scores nothing', () => {
  const d = mkdtempSync(join(tmpdir(), 'geo-test-')); try {
    writeFileSync(join(d, 'answers.json'), JSON.stringify({ seed: 0, answers: { '01': { lat: 48.85, lon: 2.35, country: 'france' }, '02': { lat: 0.5, lon: 179.9, country: 'x' }, '03': { lat: 10, lon: 10, country: 'nigeria' } } }));
    writeFileSync(join(d, 'g.json'), JSON.stringify({ '01': { lat: 48.85, lon: 2.35 }, '02': { lat: 0.5, lon: -179.9 } }));
    execFileSync(process.execPath, [fileURLToPath(new URL('../tools/geoguess.mjs', import.meta.url)), 'score', d, join(d, 'g.json')]); const s = JSON.parse(readFileSync(join(d, 'score.json')));
    assert.equal(s.rows[0].points, 5000); assert.equal(s.rows[0].guess, 'france'); assert.ok(s.rows[1].km < 25, 'distance crosses the date line'); assert.equal(s.rows[2].points, 0); assert.equal(s.right_country, 1);
  } finally { rmSync(d, { recursive: true, force: true }); }
});
