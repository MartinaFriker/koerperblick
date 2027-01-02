// The texts use Swiss spelling (ss). The voices would read "Füssen" with a short
// ü, so they get the German spelling. New words with ss belong in one of the lists.
const LONG = /(beiss|fliess|gross|gröss|schliess|weiss|füss)/gi;
const SHORT = /essen|lass|lässt|wasser|dass|muss|müss|schloss|passt|passe|saft|ausscheid/i;

export function spoken(text) {
  return text.replace(/[«»]/g, '').replace(/[a-zäöü]*ss[a-zäöü]*/gi, word => {
    const long = word.replace(LONG, w => w.replace('ss', 'ß'));
    if (/ss/.test(long) && !SHORT.test(long)) throw new Error(`"${word}": long or short vowel? Add it to tools/spoken.mjs`);
    return long;
  });
}
