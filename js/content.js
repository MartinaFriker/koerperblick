// Access to a theme file (content/*.json): parts, texts and spoken lines.

export function partsFor(theme, level) {
  return theme.parts.filter(p => p.levels[level]).map(p => ({
    id: p.id, name: p.name, meshes: p.levels[level].meshes, connected: p.levels[level].connected, hollow: p.hollow,
  }));
}

export const partText = (theme, id, level) => theme.parts.find(p => p.id === id).levels[level].text;

// Where the recording of a line is.
export const voiceFile = (voice, key) => `assets/voice/${voice}/${key}.m4a`;

// Every sentence the app can speak; the key is also the file name.
export function voiceLines(theme) {
  return [
    ...theme.parts.flatMap(p => Object.entries(p.levels).map(([level, { text }]) => ({ key: `teil-${p.id}-${level}`, text }))),
    ...theme.steps.flatMap(s => Object.entries(s.text).map(([level, text]) => ({ key: `schritt-${s.id}-${level}`, text }))),
    ...Object.entries(theme.ui).map(([key, text]) => ({ key: `ui-${key}`, text })),
  ];
}
