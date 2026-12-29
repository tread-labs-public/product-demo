import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { checkFile, filesOf, parseWords, scan } from './check-private.mjs';

// Each planted value is joined here from pieces, so this file passes the check itself.
const j = (...parts) => parts.join('');
const PLANTED = {
  'home path': [j('/Us', 'ers/sam/work'), j('/ho', 'me/sam/work'), j('C:\\Us', 'ers\\sam')],
  'temp path': [j('/private', '/tmp/x1')],
  'AWS ARN': [j('arn:', 'aws:s3:::bucket/key')],
  'AWS access key': [j('AK', 'IA', 'ABCDEFGHIJKLMNOP')],
  'AWS account id': [j('account 1234', '56789012 here')],
  'wallet address': [j('0', 'x', 'ab12'.repeat(10)), '9aBcD'.repeat(8)],
  'email address': [j('sam', '@', 'corp.io')],
  'private key': [j('-----BEGIN RSA PRIV', 'ATE KEY-----')],
  token: [j('gh', 'p_', 'a1B2'.repeat(9)), j('s', 'k-', 'a1B2'.repeat(9)), j('xo', 'xb-', '1234567890-abc')],
  'JSON web token': [j('ey', 'JhbGciOiJIUzI1', '.', 'eyJzdWIiOiIxMjM0', '.', 'c2lnbmF0dXJl')],
  'secret value': [j('pass', 'word: "', 'correct-horse-battery"')],
  'saved login state': [j('"http', 'Only": true')],
};

test('every planted case is found on its line and never printed whole', () => {
  for (const [rule, cases] of Object.entries(PLANTED)) {
    for (const value of cases) {
      const hit = scan(`first line\n${value}\n`).find((h) => h.rule === rule);
      assert.ok(hit, `${rule} missed`);
      assert.equal(hit.line, 2);
      assert.ok(!hit.shown.includes(value), `${rule} printed in full`);
    }
  }
});

test('ordinary text passes', () => {
  const text = ['you@example.com', 'ref@2x.png', 'git@github.com', 'const token = next();', '#0b1220', 'M12.5 3.25L640 480',
    `"integrity": "sha512-${'aB3d'.repeat(8)}+${'xY9z'.repeat(8)}/${'Qw7e'.repeat(6)}=="`, 'actions/checkout@v4'].join('\n');
  assert.deepEqual(scan(text), []);
});

test('extra words match whole words in any case, and patterns as written', () => {
  const words = parseWords('# a comment\nAcme Corp\nzed\n/#\\d{4}\\b/\n');
  const lines = (t) => scan(t, { words }).map((h) => h.line);
  assert.deepEqual(lines(j('ACME  corp\nzed_mode\nzeds\nsee #', '1234')), [1, 2, 4]);
  assert.equal(scan('zed', { words, binary: true }).length, 0);
});

test('a pattern with an unsupported flag stops the check', () => {
  assert.throws(() => parseWords('/acme/g'), /flag i/);
});

test('only the exact licence line is allowed', () => {
  const words = parseWords(j('/tre', 'ad/i'));
  const line = 'Copyright (c) 2026 Tread Labs';
  assert.equal(scan(line, { words }).length, 0);
  assert.equal(scan(`${line} and ${j('Tre', 'ad')} again`, { words }).length, 1);
  assert.equal(scan(line.replace('2026', '2025'), { words }).length, 1);
});

test('the file list covers untracked files and ignored files the package would ship', () => {
  const root = mkdtempSync(join(tmpdir(), 'product-demo-check-'));
  try {
    execFileSync('git', ['init', '-q'], { cwd: root });
    writeFileSync(join(root, 'package.json'), JSON.stringify({ name: 'planted', version: '1.0.0', files: ['shipped.txt'] }));
    writeFileSync(join(root, '.gitignore'), 'shipped.txt\nlocal.txt\n');
    writeFileSync(join(root, 'shipped.txt'), `ok\n${PLANTED['home path'][0]}\n`);
    writeFileSync(join(root, 'local.txt'), 'ignored');
    writeFileSync(join(root, 'untracked.txt'), 'seen');
    writeFileSync(join(root, '.env'), 'A=1');
    const { files, packed } = filesOf(root);
    assert.deepEqual(files, ['.env', '.gitignore', 'package.json', 'shipped.txt', 'untracked.txt']);
    assert.ok(packed.has('shipped.txt'));
    assert.equal(checkFile(root, 'shipped.txt', []).hits[0].line, 2);
    assert.equal(checkFile(root, '.env', []).hits.length, 1);
    writeFileSync(join(root, 'wide.txt'), `\ufeff${PLANTED['home path'][0]}`, 'utf16le');
    assert.equal(checkFile(root, 'wide.txt', []).hits.length, 1);
  } finally { rmSync(root, { recursive: true, force: true }); }
});
