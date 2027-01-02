// Creates the recordings with the free voices Kerstin and Thorsten (both CC0) and Piper.
// Only new and changed lines are recorded; "npm run voice -- --all" does all of them.
// Needs macOS (afconvert), uv, and the voices in tools/source/voices/, see README.
import { execFile, spawn } from 'node:child_process';
import { promisify } from 'node:util';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { voiceLines, voiceFile } from '../js/content.js';
import { VOICES } from '../js/settings.js';
import { spoken } from './spoken.mjs';

const MODELS = { kerstin: 'de_DE-kerstin-low', thorsten: 'de_DE-thorsten-high' };
const root = new URL('../', import.meta.url), path = f => fileURLToPath(new URL(f, root));
const lines = voiceLines(JSON.parse(readFileSync(path('content/verdauung.json'), 'utf8')));
const list = path('assets/voice/texte.json');
const said = process.argv.includes('--all') || !existsSync(list) ? {} : JSON.parse(readFileSync(list, 'utf8'));
let count = 0;
const run = promisify(execFile);

await Promise.all(VOICES.map(async voice => {
  const folder = path(`assets/voice/${voice}/`);
  mkdirSync(folder, { recursive: true });
  for (const f of readdirSync(folder)) if (!lines.some(l => f === `${l.key}.m4a`)) rmSync(folder + f); // removed lines
  const queue = lines.filter(l => said[l.key] !== l.text || !existsSync(path(voiceFile(voice, l.key))));
  if (!queue.length) return;
  count += queue.length;
  const input = JSON.stringify(queue.map(({ key, text }) => ({ key, text: spoken(text) })));
  const wav = mkdtempSync(`${tmpdir()}/voice-`);
  await new Promise((done, fail) => {
    const p = spawn('uv', ['run', '-q', '--no-project', '--python', '3.12', '--with', 'piper-tts==1.9.3', path('tools/speak.py'), path(`tools/source/voices/${MODELS[voice]}.onnx`), wav], { stdio: ['pipe', 'inherit', 'inherit'] });
    p.on('error', fail).on('exit', code => (code ? fail(new Error(`${voice}: speak.py stopped with ${code}`)) : done()));
    p.stdin.end(input);
  });
  await Promise.all(Array.from({ length: 4 }, async () => {
    for (let l = queue.shift(); l; l = queue.shift()) await run('afconvert', ['-f', 'm4af', '-d', 'aac@22050', '-b', '48000', `${wav}/${l.key}.wav`, path(voiceFile(voice, l.key))]);
  }));
  rmSync(wav, { recursive: true });
}));
writeFileSync(list, `${JSON.stringify(Object.fromEntries(lines.map(l => [l.key, l.text])), null, 1)}\n`);
console.log(`${count} recordings made, ${lines.length} lines for each of ${VOICES.join(' and ')}`);
