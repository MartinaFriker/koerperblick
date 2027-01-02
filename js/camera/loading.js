// What to load for the body detection, and how to run it.
export const PROGRAM = { name: 'vision_wasm_internal.wasm', size: 13793926 };
export const MODEL = { name: 'pose_landmarker_lite.task', size: 5777746 };

// Safari (and with it every browser on iPhone and iPad) needs more than ten
// seconds for the first detection on the graphics chip, but only a moment on
// the processor, and is nearly as fast there afterwards.
export const bestDelegate = userAgent => (/AppleWebKit/.test(userAgent) && !/Chrom(e|ium)|Android/.test(userAgent) ? 'CPU' : 'GPU');

// Loads files [{ url, size }] at the same time. onProgress gets the share from
// 0 to 1. The sizes are given, because the server only tells the packed ones.
export async function loadFiles(files, onProgress, fetcher = url => fetch(url)) {
  const total = files.reduce((sum, f) => sum + f.size, 0);
  let done = 0;
  const load = async ({ url }) => {
    const answer = await fetcher(url);
    if (!answer.ok) throw new Error(`${url}: ${answer.status}`);
    const parts = [], reader = answer.body.getReader();
    for (let r = await reader.read(); !r.done; r = await reader.read()) {
      parts.push(r.value);
      done += r.value.length;
      onProgress(Math.min(1, done / total));
    }
    return new Uint8Array(await new Blob(parts).arrayBuffer());
  };
  return Promise.all(files.map(load));
}

// The detection looks at about 250 × 250 points. A smaller picture halves the
// time on the processor, because less has to be copied.
export function smallSize(w, h, long = 480) {
  const k = Math.min(1, long / Math.max(w, h));
  return [Math.round(w * k), Math.round(h * k)];
}
