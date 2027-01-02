// Creates the recordings with the free voices Kerstin and Thorsten (both CC0) and Piper.
// Needs macOS (afconvert), uv, and the voices in tools/source/voices/, see README.
import { execFile, spawn } from 'node:child_process';
import { promisify } from 'node:util';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { voiceLines, voiceFile } from '../js/content.js';
import { VOICES } from '../js/settings.js';
import { spoken } from './spoken.mjs';

const MODELS = { kerstin: 'de_DE-kerstin-low', thorsten: 'de_DE-thorsten-high' };
const root = new URL('../', import.meta.url), path = f => fileURLToPath(new URL(f, root));
const lines = voiceLines(JSON.parse(readFileSync(path('content/verdauung.json'), 'utf8')));
const input = JSON.stringify(lines.map(({ key, text }) => ({ key, text: spoken(text) })));
const run = promisify(execFile);

await Promise.all(VOICES.map(async voice => {
  const wav = mkdtempSync(`${tmpdir()}/voice-`);
  await new Promise((done, fail) => {
    const p = spawn('uv', ['run', '-q', '--no-project', '--python', '3.12', '--with', 'piper-tts==1.9.3', path('tools/speak.py'), path(`tools/source/voices/${MODELS[voice]}.onnx`), wav], { stdio: ['pipe', 'inherit', 'inherit'] });
    p.on('error', fail).on('exit', code => (code ? fail(new Error(`${voice}: speak.py stopped with ${code}`)) : done()));
    p.stdin.end(input);
  });
  const folder = path(`assets/voice/${voice}/`);
  rmSync(folder, { recursive: true, force: true }); // no leftovers of removed lines
  mkdirSync(folder, { recursive: true });
  const queue = [...lines];
  await Promise.all(Array.from({ length: 4 }, async () => {
    for (let l = queue.shift(); l; l = queue.shift()) await run('afconvert', ['-f', 'm4af', '-d', 'aac@22050', '-b', '48000', `${wav}/${l.key}.wav`, path(voiceFile(voice, l.key))]);
  }));
  rmSync(wav, { recursive: true });
}));
writeFileSync(path('assets/voice/texte.json'), `${JSON.stringify(Object.fromEntries(lines.map(l => [l.key, l.text])), null, 1)}\n`);
console.log(`${lines.length} lines spoken by ${VOICES.join(' and ')}`);
