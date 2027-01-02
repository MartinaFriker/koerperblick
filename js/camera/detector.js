// Camera and body detection. The picture stays in this page: it is neither
// stored nor sent, and the detection runs on the device.
import { PoseLandmarker } from '../../vendor/mediapipe/vision_bundle.mjs';
import { bestDelegate, smallSize, loadFiles, PROGRAM, MODEL } from './loading.js';

const FOLDER = new URL('../../vendor/mediapipe/', import.meta.url).href.replace(/\/$/, '');

// Gives { detect(video, time), used }. Without a usable graphics chip it runs on the processor.
export async function createDetector({ delegate = bestDelegate(navigator.userAgent), onProgress = () => {} } = {}) {
  const [program, model] = await loadFiles([PROGRAM, MODEL].map(f => ({ url: `${FOLDER}/${f.name}`, size: f.size })), onProgress);
  const files = { wasmLoaderPath: `${FOLDER}/vision_wasm_internal.js`, wasmBinaryPath: URL.createObjectURL(new Blob([program], { type: 'application/wasm' })) };
  const create = use => PoseLandmarker.createFromOptions(files, {
    baseOptions: { modelAssetBuffer: model.slice(), delegate: use }, // a copy, because a second try needs it too
    runningMode: 'VIDEO', numPoses: 1,
  });
  let used = delegate, landmarker;
  // The first detection takes seconds: do it while loading, with an empty picture.
  const empty = document.createElement('canvas');
  empty.width = empty.height = 256;
  empty.getContext('2d').fillRect(0, 0, 256, 256);
  try {
    landmarker = await create(used);
    landmarker.detectForVideo(empty, performance.now());
  } catch (e) {
    if (used === 'CPU') throw e;
    console.warn('Detection without graphics chip:', e);
    landmarker = await create(used = 'CPU');
    landmarker.detectForVideo(empty, performance.now());
  } finally {
    URL.revokeObjectURL(files.wasmBinaryPath);
  }
  const small = document.createElement('canvas'), pen = small.getContext('2d', { willReadFrequently: true });
  const shrink = video => {
    const [w, h] = smallSize(video.videoWidth, video.videoHeight);
    if (small.width !== w || small.height !== h) { small.width = w; small.height = h; }
    pen.drawImage(video, 0, 0, w, h);
    return small;
  };
  return {
    used,
    detect(video, time) {
      const r = landmarker.detectForVideo(used === 'CPU' ? shrink(video) : video, time);
      return { landmarks: r.landmarks[0], world: r.worldLandmarks[0] };
    },
    close: () => landmarker.close(),
  };
}

// facing: 'environment' is the camera at the back, 'user' the one at the front.
export async function openCamera(video, facing) {
  closeCamera(video); // phones can only run one camera at a time
  if (!navigator.mediaDevices?.getUserMedia) throw new DOMException('no camera access', 'NotSupportedError');
  // Held upright, the wider picture 3:4 leaves room for text and buttons below.
  const upright = matchMedia('(max-width: 700px) and (orientation: portrait)').matches;
  const stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: facing }, width: { ideal: 1280 }, height: { ideal: upright ? 960 : 720 } } });
  video.srcObject = stream;
  await video.play();
  // A laptop has only the front camera, whatever was asked for.
  return stream.getVideoTracks()[0].getSettings().facingMode ?? (facing === 'environment' && matchMedia('(pointer: coarse)').matches ? 'environment' : 'user');
}
export function closeCamera(video) {
  video.srcObject?.getTracks().forEach(t => t.stop());
  video.srcObject = null;
}
