// Copies the body detection (MediaPipe Tasks Vision, Apache 2.0) into the app:
//   node tools/vendor-mediapipe.mjs <unpacked npm package> <pose_landmarker_lite.task>
// The original reports usage figures to Google every minute. This app promises
// to send nothing, so that part is removed here. If a new version looks
// different, this script stops instead of copying it unchanged.
import { mkdirSync, readFileSync, writeFileSync, copyFileSync } from 'node:fs';
import { join } from 'node:path';

const [source, model] = process.argv.slice(2);
const target = new URL('../vendor/mediapipe/', import.meta.url).pathname;
const { version } = JSON.parse(readFileSync(join(source, 'package.json'), 'utf8'));
let code = readFileSync(join(source, 'vision_bundle.mjs'), 'utf8');

function replaceOnce(pattern, by, what) {
  if ((code.match(new RegExp(pattern, 'g')) ?? []).length !== 1) throw new Error(`MediaPipe ${version}: ${what} not found exactly once, check by hand`);
  code = code.replace(new RegExp(pattern), by);
}
// The queue of reports is emptied and never sent, its timer never starts.
replaceOnce(String.raw`flush\(t,e\)\{if\(this\.error\)[\s\S]*?https://odml\.pa\.googleapis\.com/v1/log[\s\S]*?e\?\.\("net-send-failed",t\)\}\)\}\}`, 'flush(t){this.j=[],t?.()}', 'sending of reports');
replaceOnce(String.raw`this\.h=setInterval\(\(\)=>\{this\.flush\(\)\},6e4\)`, 'this.h=void 0', 'timer of reports');
// Without a folder the original would load its program from Google.
replaceOnce(String.raw`https://www\.gstatic\.com/mediapipe/tasks-\{task\}/[\d.]+`, 'vendor/mediapipe', 'address of the program');
code = code.replace(/\n\/\/# sourceMappingURL=.*\s*$/, '\n');
// "type.googleapis.com/…" is only the name of a data type, nothing is loaded from there.
if (/(?<!type\.)googleapis|gstatic/.test(code)) throw new Error('There is still a Google address in the program');

mkdirSync(target, { recursive: true });
writeFileSync(join(target, 'vision_bundle.mjs'), `// MediaPipe Tasks Vision ${version}, Apache License 2.0, see LICENSE and NOTICE.\n// Changed for this app: usage reports to Google removed (tools/vendor-mediapipe.mjs).\n${code}`);
for (const f of ['LICENSE', 'NOTICE', 'wasm/vision_wasm_internal.js', 'wasm/vision_wasm_internal.wasm']) copyFileSync(join(source, f), join(target, f.replace('wasm/', '')));
copyFileSync(model, join(target, 'pose_landmarker_lite.task'));
console.log(`MediaPipe ${version} copied without usage reports`);
