import { test } from 'node:test';
import assert from 'node:assert/strict';
import { REFERENCE, rgb, tint } from './tint.mjs';
import { luminance } from './brand.mjs';

test('the reference accent changes no shade by more than rounding', () => {
  for (const c of ['#ff8537', '#ffb573', '#f7431a', '#33251d', '#ffffff', '#000000']) {
    rgb(tint(REFERENCE)(c)).forEach((v, i) => assert.ok(Math.abs(v - rgb(c)[i]) <= 1, `${c} -> ${tint(REFERENCE)(c)}`));
  }
});

test('any accent keeps the order from dark to light, and a grey accent stays grey', () => {
  for (const accent of ['#86cf4c', '#4fc3f7', '#c04cff', '#fafafa', '#222222']) {
    const t = tint(accent), shades = ['#33251d', '#ad4928', REFERENCE, '#ffb573', '#ffddbc'].map((c) => luminance(t(c)));
    assert.equal(t(REFERENCE), accent);
    assert.deepEqual([...shades].sort((a, b) => a - b), shades, accent);
  }
  const [r, g, b] = rgb(tint('#808080')('#ffb573'));
  assert.ok(r === g && g === b);
});
