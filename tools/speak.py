# Speaks lines with a Piper voice. Called by make-voice.mjs.
# Arguments: model file, output folder; stdin: [{"key", "text"}, ...]
import json, sys, wave
import numpy as np
from piper_tts import PiperVoice, SynthesisConfig

model, out = sys.argv[1:]
voice = PiperVoice.load(model)
rate = voice.config.sample_rate
GAP = np.zeros(int(rate * 0.3))  # between two sentences
LOUD = 10 ** (-17 / 20)  # the same loudness for every line and voice
for line in json.load(sys.stdin):
    parts = []
    for c in voice.synthesize(line['text'], SynthesisConfig(length_scale=1.1)):
        parts += [c.audio_float_array.astype(np.float64), GAP]
    a = np.concatenate(parts[:-1])
    a *= LOUD / np.sqrt(np.mean(a[np.abs(a) > 0.01] ** 2))
    over = np.abs(a) > 0.7  # bend the peaks softly instead of cutting them off
    a[over] = np.sign(a[over]) * (0.7 + 0.28 * np.tanh((np.abs(a[over]) - 0.7) / 0.28))
    with wave.open(f"{out}/{line['key']}.wav", 'wb') as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(rate)
        w.writeframes((a * 32767).astype('<i2').tobytes())
