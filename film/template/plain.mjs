// Characters no line of text may hold: control codes, extra line ends, and the marks that turn text round (they can
// make one word read as another).
export const HIDDEN = /[\p{Cc}\u2028\u2029\u202a-\u202e\u2066-\u2069]/u;

/** What a reader counts as one character: an emoji of several parts and a letter with its accent stay whole. */
export const characters = (text) => Array.from(new Intl.Segmenter('en').segment(text), (x) => x.segment);

/** Text from a project file, safe to print in a terminal. */
export function printable(text, max = 1200) {
  const s = String(text).replace(/[\u2028\u2029\u202a-\u202e\u2066-\u2069]|(?!\n)\p{Cc}/gu, '?');
  return s.length > max ? `${s.slice(0, max)}...` : s;
}
