// Builds content/verdauung.json from docs/texte-verdauung.md. Martina edits the
// texts in that document; run "npm run content" afterwards.
import { readFileSync, writeFileSync } from 'node:fs';

const LEVELS = ['einfach', 'mittel', 'genau'];
const root = new URL('../', import.meta.url);
const rows = readFileSync(new URL('docs/texte-verdauung.md', root), 'utf8').split('\n')
  .filter(l => l.startsWith('| ')).map(l => l.split('|').slice(1, -1).map(c => c.trim().replaceAll('**', '')));
const row = title => {
  const r = rows.filter(c => c[0] === title);
  if (r.length !== 1) throw new Error(`"${title}" found ${r.length} times in the text document`);
  return r[0].slice(1);
};
const all = v => ({ einfach: v, mittel: v, genau: v });

// id: [title in the document, meshes per level, connected parts per level]
const PARTS = {
  mund: ['Mund', all(['zaehne', 'zahnfleisch', 'zunge']), all(['speiseroehre'])],
  zaehne: ['Zähne', all(['zaehne', 'zahnfleisch']), all(['zunge'])],
  zunge: ['Zunge', all(['zunge']), all(['zaehne', 'speiseroehre'])],
  speicheldruesen: ['Speicheldrüsen', all(['speicheldruesen']), all(['zunge'])],
  speiseroehre: ['Speiseröhre', all(['speiseroehre']), { einfach: ['mund', 'magen'], mittel: ['mund', 'magen'], genau: ['zunge', 'magen'] }],
  magen: ['Magen', all(['magen']), { einfach: ['speiseroehre', 'duenndarm'], mittel: ['speiseroehre', 'duenndarm'], genau: ['speiseroehre', 'zwoelffingerdarm'] }],
  magenschleimhaut: ['Magenschleimhaut', all([]), all(['magen'])],
  leber: ['Leber', all(['leber']), all(['gallenblase'])],
  gallenblase: ['Gallenblase', all(['gallenblase']), all(['leber'])],
  bauchspeicheldruese: ['Bauchspeicheldrüse', all(['bauchspeicheldruese']), { einfach: [], mittel: ['duenndarm'], genau: ['zwoelffingerdarm'] }],
  zwoelffingerdarm: ['Zwölffingerdarm', all(['zwoelffingerdarm']), all(['magen', 'duenndarm'])],
  duenndarm: ['Dünndarm', { ...all(['duenndarm', 'zwoelffingerdarm']), genau: ['duenndarm'] },
    { einfach: ['magen', 'dickdarm'], mittel: ['magen', 'dickdarm'], genau: ['zwoelffingerdarm', 'blinddarm'] }],
  dickdarm: ['Dickdarm', { ...all(['dickdarm', 'blinddarm']), genau: ['dickdarm'] },
    { einfach: ['duenndarm', 'enddarm'], mittel: ['duenndarm', 'enddarm'], genau: ['blinddarm', 'enddarm'] }],
  blinddarm: ['Blinddarm', all(['blinddarm']), all(['duenndarm', 'dickdarm'])],
  enddarm: ['Enddarm', all(['enddarm']), { einfach: ['dickdarm'], mittel: ['dickdarm', 'after'], genau: ['dickdarm', 'after'] }],
  after: ['After', all([]), all(['enddarm'])],
};

// Parts that can be opened to look inside.
const HOLLOW = ['speiseroehre', 'magen', 'zwoelffingerdarm', 'duenndarm', 'dickdarm', 'blinddarm', 'enddarm'];
const FOODS = { apfel: 'Apfel', brot: 'Brot', banane: 'Banane' };

// id: [title, highlighted part per level, path mark where the food starts, where it ends]
const STEPS = {
  kauen: ['Kauen', { ...all('mund'), genau: 'zaehne' }, 'mund', 'mund'],
  schlucken: ['Schlucken', all('speiseroehre'), 'mund', 'magen'],
  magen: ['Im Magen', all('magen'), 'magen', 'duenndarm'],
  duenndarm: ['Im Dünndarm', all('duenndarm'), 'duenndarm', 'dickdarm'],
  dickdarm: ['Im Dickdarm', all('dickdarm'), 'dickdarm', 'enddarm'],
  ausscheiden: ['Ausscheiden', all('enddarm'), 'enddarm', 'ende'],
};

const UI = {
  start: 'Start', boden: 'Boden', kopf: 'Kopf', schulter1: 'Erste Schulter', schulter2: 'Zweite Schulter',
  fein: 'Feinanpassung', verrutscht: 'Ansicht verrutscht',
  'punkt-hoch': 'Punkt zu hoch', 'punkt-tief': 'Punkt zu tief', 'punkt-daneben': 'Punkt daneben', 'punkt-nah': 'Punkt zu nah',
  'punkt-weit': 'Punkt zu weit weg', 'punkt-boden': 'Nicht am Boden', 'punkt-gleich': 'Gleiche Schulter',
  'bereit-brille': 'Bereit (Brille)', 'bereit-bildschirm': 'Bereit (Bildschirm)',
  'essen-brille': 'Essen anbieten (Brille)', 'essen-bildschirm': 'Essen anbieten (Bildschirm)',
  'zum-mund': 'Essen in der Hand', ende: 'Ende der Reise',
};
// Shown only, never spoken.
const TIPS = { maus: 'Hinweis Maus', finger: 'Hinweis Finger', taste: 'Hinweis Taste', hand: 'Hinweis Hand', anpassen: 'Hinweis Anpassen', zoom: 'Hinweis Vergrössern', drehen: 'Hinweis Drehen' };
const lines = titles => Object.fromEntries(Object.entries(titles).map(([key, title]) => [key, row(title)[0]]));

const theme = {
  title: 'Verdauung',
  parts: Object.entries(PARTS).map(([id, [name, meshes, connected]]) => {
    const texts = row(name);
    const levels = {};
    LEVELS.forEach((level, i) => {
      if (texts[i] !== '–') levels[level] = { text: texts[i], meshes: meshes[level], connected: connected[level] };
    });
    return { id, name, hollow: HOLLOW.includes(id), levels };
  }),
  steps: Object.entries(STEPS).map(([id, [title, part, from, to]]) => {
    const texts = row(title);
    return { id, title, part, from, to, text: Object.fromEntries(LEVELS.map((l, i) => [l, texts[i]])) };
  }),
  foods: Object.entries(FOODS).map(([id, name]) => ({ id, name })),
  ui: lines(UI),
  tips: lines(TIPS),
};
writeFileSync(new URL('content/verdauung.json', root), JSON.stringify(theme, null, 2) + '\n');
console.log(`${theme.parts.length} parts, ${theme.steps.length} steps`);
