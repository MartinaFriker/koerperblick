// Placeholder voice for local testing: the Mac's own speech, one file per line.
// Not for publishing (git-ignored). "--check <folder>" lists missing recordings.
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { existsSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { voiceLines } from '../js/content.js';

const root = new URL('../', import.meta.url);
const lines = voiceLines(JSON.parse(readFileSync(new URL('content/verdauung.json', root), 'utf8')));
const [flag, folder = 'platzhalter'] = process.argv.slice(2);
const dir = new URL(`assets/voice/${flag === '--check' ? folder : 'platzhalter'}/`, root);
const file = key => fileURLToPath(new URL(`${key}.m4a`, dir));

if (flag === '--check') {
  const missing = lines.filter(l => !existsSync(file(l.key)));
  for (const l of missing) console.log(`${l.key}\t${l.text}`);
  console.log(`${lines.length - missing.length} of ${lines.length} recordings present`);
} else {
  mkdirSync(dir, { recursive: true });
  const run = promisify(execFile);
  const queue = [...lines];
  // A few at a time keeps this well under a minute.
  await Promise.all(Array.from({ length: 4 }, async () => {
    for (let line = queue.shift(); line; line = queue.shift()) {
      const aiff = file(line.key).replace('.m4a', '.aiff');
      await run('say', ['-v', flag ?? 'Anna', '-o', aiff, line.text]);
      await run('afconvert', ['-f', 'm4af', '-d', 'aac', '-b', '64000', aiff, file(line.key)]);
      rmSync(aiff);
    }
  }));
  console.log(`${lines.length} lines spoken`);
}
