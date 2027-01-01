import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { partsFor, partText, voiceLines } from '../js/content.js';
import { LEVELS } from '../js/settings.js';

const load = f => JSON.parse(readFileSync(new URL(f, import.meta.url), 'utf8'));
const theme = load('../content/verdauung.json');
const { marks } = load('../assets/verdauung-path.json');
const glb = readFileSync(new URL('../assets/verdauung.glb', import.meta.url));
const meshes = JSON.parse(glb.toString('utf8', 20, 20 + glb.readUInt32LE(12))).nodes.map(n => n.name);

const EXPECTED = {
  einfach: ['mund', 'speiseroehre', 'magen', 'duenndarm', 'dickdarm', 'enddarm'],
  mittel: ['mund', 'speiseroehre', 'magen', 'leber', 'gallenblase', 'bauchspeicheldruese', 'duenndarm', 'dickdarm', 'enddarm', 'after'],
  genau: ['zaehne', 'zunge', 'speicheldruesen', 'speiseroehre', 'magen', 'magenschleimhaut', 'leber', 'gallenblase',
    'bauchspeicheldruese', 'zwoelffingerdarm', 'duenndarm', 'dickdarm', 'blinddarm', 'enddarm', 'after'],
};

test('each level shows exactly its parts, each with a name and a text', () => {
  for (const level of LEVELS) {
    const parts = partsFor(theme, level);
    assert.deepEqual(parts.map(p => p.id).sort(), [...EXPECTED[level]].sort());
    for (const p of parts) {
      assert.ok(p.name);
      assert.ok(partText(theme, p.id, level).length > 10);
    }
  }
});

test('on every level every mesh belongs to exactly one part', () => {
  for (const level of LEVELS) {
    const used = partsFor(theme, level).flatMap(p => p.meshes);
    assert.equal(new Set(used).size, used.length, level);
    for (const m of used) assert.ok(meshes.includes(m), m);
    const extra = meshes.filter(m => !used.includes(m));
    assert.deepEqual(extra.sort(), level === 'einfach' ? ['bauchspeicheldruese', 'gallenblase', 'leber', 'speicheldruesen']
      : level === 'mittel' ? ['speicheldruesen'] : []);
  }
});

test('neighbours exist on the same level', () => {
  for (const level of LEVELS) {
    const ids = partsFor(theme, level).map(p => p.id);
    for (const p of partsFor(theme, level)) for (const c of p.connected) assert.ok(ids.includes(c), `${level} ${p.id} -> ${c}`);
  }
});

test('steps follow the path and have a text on every level', () => {
  assert.deepEqual(theme.steps.map(s => s.id), ['kauen', 'schlucken', 'magen', 'duenndarm', 'dickdarm', 'ausscheiden']);
  for (const s of theme.steps) {
    assert.ok(s.from in marks && s.to in marks && marks[s.from] <= marks[s.to], s.id);
    for (const level of LEVELS) {
      assert.ok(s.text[level]);
      assert.ok(partsFor(theme, level).some(p => p.id === s.part[level]), `${s.id} ${level}`);
    }
  }
});

test('the texts are the ones Martina corrected', () => {
  const md = readFileSync(new URL('../docs/texte-verdauung.md', import.meta.url), 'utf8');
  for (const { key, text } of voiceLines(theme)) assert.ok(md.includes(text), `${key}: ${text}`);
});

test('wording: no banned words, no ß, short sentences on the simple level', () => {
  const all = JSON.stringify(theme);
  for (const w of ['Duodenum', 'Aorta', 'Femur', 'Bizeps', 'Ösophagus', 'Jejunum', 'Ileum', 'Kolon', 'Pankreas', 'Rektum', 'Mukosa', 'ß']) assert.ok(!all.includes(w), w);
  for (const { key, text } of voiceLines(theme)) {
    if (key.endsWith('-einfach')) for (const s of text.split(/(?<=[.?!])\s+/)) assert.ok(s.split(' ').length <= 10, s);
  }
});

test('voice keys are unique and usable as file names', () => {
  const keys = voiceLines(theme).map(l => l.key);
  assert.equal(new Set(keys).size, keys.length);
  for (const k of keys) assert.match(k, /^[a-z0-9-]+$/);
});

test('hollow parts can be opened, solid ones cannot', () => {
  const hollow = level => partsFor(theme, level).filter(p => p.hollow).map(p => p.id);
  assert.deepEqual(hollow('einfach'), ['speiseroehre', 'magen', 'duenndarm', 'dickdarm', 'enddarm']);
  assert.deepEqual(hollow('genau'), ['speiseroehre', 'magen', 'zwoelffingerdarm', 'duenndarm', 'dickdarm', 'blinddarm', 'enddarm']);
});
test('there is food to give, with the two spoken lines', () => {
  assert.deepEqual(theme.foods.map(f => f.name), ['Apfel', 'Brot', 'Banane']);
  assert.equal(theme.ui['essen-bildschirm'], 'Zieh das Essen zum Mund oder tippe darauf.');
  assert.equal(theme.ui['zum-mund'], 'Führe das Essen zum Mund.');
});
test('names are only shown: no spoken line for them, nor for the small tips', () => {
  const keys = voiceLines(theme).map(l => l.key);
  assert.ok(!keys.some(k => k.startsWith('name-')));
  assert.ok(Object.keys(theme.tips).length === 4 && !keys.some(k => k.includes('tip')));
  assert.ok(!JSON.stringify(theme).includes('Infoknopf'));
});
