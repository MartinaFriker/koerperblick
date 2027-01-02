import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import { voiceLines, voiceFile } from '../js/content.js';
import { VOICES } from '../js/settings.js';
import { spoken } from '../tools/spoken.mjs';

const root = new URL('../', import.meta.url);
const json = f => JSON.parse(readFileSync(new URL(f, root), 'utf8'));
const lines = voiceLines(json('content/verdauung.json'));

test('every line is recorded with every voice, and says the current text', () => {
  const said = json('assets/voice/texte.json');
  for (const { key, text } of lines) {
    assert.equal(said[key], text, `${key}: run "npm run voice"`);
    for (const v of VOICES) assert.ok(statSync(new URL(voiceFile(v, key), root)).size > 3000, `${v} ${key}`);
  }
});
test('long vowels are spoken long although Swiss spelling has no ß', () => {
  assert.equal(spoken('Zwischen den Füssen fliesst Eiweiss.'), 'Zwischen den Füßen fließt Eiweiß.');
  assert.equal(spoken('Der geschlossene Muskel verschliesst das Essen mit Wasser.'), 'Der geschlossene Muskel verschließt das Essen mit Wasser.');
  assert.equal(spoken('Drücke auf «Passt».'), 'Drücke auf Passt.');
  assert.throws(() => spoken('Die Strasse'), /Strasse/, 'an unknown word must be decided by a person');
  for (const l of lines) spoken(l.text);
});
