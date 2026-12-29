import { test } from 'node:test';
import assert from 'node:assert/strict';
import { characters, printable } from './plain.mjs';

test('printable: no control code or turned text reaches the terminal, and a long value is cut', () => {
  assert.equal(printable('a\u001b[31mb\u202ec\u0007\nd'), 'a?[31mb?c?\nd');
  assert.equal(printable('x'.repeat(5000)).length, 1203);
});

test('characters: an emoji of several parts and a letter with its accent stay whole', () => {
  assert.deepEqual(characters('a\u{1F469}\u200D\u{1F4BB}e\u0301!'), ['a', '\u{1F469}\u200D\u{1F4BB}', 'e\u0301', '!']);
});
