import { readFile } from 'node:fs/promises';

/** A project's JSON file, or fail(code, detail). */
export async function readJsonFile(file, fail) {
  const text = await readFile(file, 'utf8').catch((e) => (e.code === 'ENOENT' ? fail('FILE_MISSING', `no file at ${file}`)
    : fail('FILE_UNREADABLE', `${file}: ${e.code === 'EISDIR' ? 'it is a folder, not a file' : `cannot be read (${e.code})`}`)));
  try { return parseJson(text); } catch (e) { return fail('BAD_JSON', `${file}: ${e.message}`); }
}

// Reads JSON a person wrote. The error gives the place and never quotes the file, which can hold a password.
export function parseJson(given) {
  const text = given.replace(/^\uFEFF/, ''); // some editors save a byte order mark, which JSON.parse refuses
  try { return JSON.parse(text); } catch (e) { throw new Error(`not valid JSON ${place(text, e.message)}`); }
}

function place(text, message) {
  const lines = text.split('\n');
  const at = /position (\d+)/.exec(message);
  if (at) {
    const before = text.slice(0, Number(at[1])).split('\n');
    return `at line ${before.length}, column ${before.at(-1).length + 1}. Look for a missing or extra comma or quote`;
  }
  // V8 gives no position for a wrong token: it is on the first line that makes the text up to there wrong, not just short.
  const wrong = (n) => { try { JSON.parse(lines.slice(0, n).join('\n')); return false; } catch (e) { return /^Unexpected (?!end)/.test(e.message); } };
  const n = lines.findIndex((_, i) => wrong(i + 1));
  return n < 0 ? 'at its end: something is not closed' : `at line ${n + 1}. Look for a missing or extra comma or quote`;
}
