// Messages of the start page that depend on the situation. Pure texts.
import { serializeSettings, parseSettings } from './settings.js';

export function startError(error) {
  if (error.name === 'NotAllowedError') return 'Die Brille hat den Zugriff nicht bekommen. Tippe nochmals auf «Starten» und erlaube ihn.';
  if (error.name === 'NotSupportedError') return 'Dieser Browser kann die Ansicht für die Brille nicht zeigen. Öffne die Seite im Browser der Meta Quest 3 oder wähle «Am Laptop, Tablet oder Smartphone».';
  if (/webgl/i.test(error.message)) return 'Dieses Gerät kann das 3D-Bild gerade nicht zeigen. Schliesse andere Programme und lade die Seite neu, oder nimm ein anderes Gerät.';
  return 'Das hat nicht geklappt. Lade die Seite neu und tippe nochmals auf «Starten».';
}

// As short as possible, because it has to be typed in the headset: only what
// differs from the defaults there (the headset picks the view 'person' itself).
export function headsetAddress({ host, pathname }, settings) {
  const usual = { ...parseSettings(''), view: 'person' };
  const q = new URLSearchParams(serializeSettings(settings));
  for (const [key, value] of Object.entries(usual)) if (q.get(key) === value) q.delete(key);
  return `${host}${pathname}${q.size ? `?${q}` : ''}`;
}
