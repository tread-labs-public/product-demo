import { test } from 'node:test';
import assert from 'node:assert/strict';
import { contrast, luminance, onAccent, validateBrand, withDefaults } from './brand.mjs';

const BRAND = { name: 'Tasklorn', logo: 'logo.svg', accent: '#ff7a1a', url: 'tasklorn.example', button: 'Try it', fine: false };

test('a brand with every key, or without the optional ones, is valid', () => {
  assert.deepEqual(validateBrand(BRAND), []);
  const { logo, fine, ...short } = BRAND;
  assert.deepEqual(validateBrand(short), []);
  assert.deepEqual(withDefaults(short), { ...short, logo: null, fine: false });
  assert.deepEqual(validateBrand({ ...BRAND, logo: 'art/mark 2.PNG', name: 'A <b> & "C" 日本', fine: 'Beta.' }), []);
});

test('each bad value is one error that names its key', () => {
  const bad = {
    name: ['', ' x', 'a\nb', 'x'.repeat(41), 7, null],
    logo: ['', '/etc/logo.svg', '../logo.svg', 'a/../../logo.svg', '..\\logo.svg', 'C:\\logo.png', 'https://example.com/logo.svg', 'file:logo.svg', 'logo.gif', 'logo.svg?x', '%2e%2e/logo.svg', 'logo.svg#a'],
    accent: ['orange', '#fff', '#ff7a1a80', 'red;}', 'url(x)', null],
    url: ['', 'a b', 'x'.repeat(51)],
    button: ['', 'x'.repeat(25), '\u0007'],
    fine: [true, null, '', 'x'.repeat(101)],
  };
  for (const [key, values] of Object.entries(bad)) {
    for (const v of values) {
      const errors = validateBrand({ ...BRAND, [key]: v });
      assert.equal(errors.length, 1, `${key} ${JSON.stringify(v)}`);
      assert.equal(errors[0].code, 'BRAND_SCHEMA');
      assert.ok(errors[0].detail.startsWith(`brand.json ${key}: `), errors[0].detail);
    }
  }
});

test('a missing or unknown key, or no object at all, is an error', () => {
  assert.deepEqual(validateBrand({}).map((e) => e.detail.split(':')[0]), ['brand.json name', 'brand.json accent', 'brand.json url', 'brand.json button']);
  assert.match(validateBrand({ ...BRAND, colour: '#fff' })[0].detail, /^brand\.json colour: unknown key \(takes: name, logo, accent/);
  for (const v of [null, [], 'x']) assert.match(validateBrand(v)[0].detail, /is not an object/);
});

test('the words on the accent are the darker or lighter ink, whichever reads', () => {
  assert.equal(onAccent('#ffffff'), 'rgb(1, 1, 1)');
  assert.equal(onAccent('#ff7a1a'), 'rgb(1, 1, 1)');
  assert.equal(onAccent('#1a1a8c'), '#FFF4EA');
  assert.ok(Math.abs(contrast(luminance('#ffffff'), luminance('#000000')) - 21) < 1e-9);
});
