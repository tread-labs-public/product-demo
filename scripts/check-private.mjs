#!/usr/bin/env node
// Fails when a file in the working tree, or a file `npm pack` would ship, holds private text or a secret.
//   node scripts/check-private.mjs
// Extra words come from .private-words (never commit it) and from PRODUCT_DEMO_PRIVATE_WORDS, one per line: a plain
// word matches whole words in any case, /pattern/ is a regular expression, and # followed by a space is a comment.
// Matches are always masked, so a public log never shows the word list or a secret.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const WORDS_FILE = '.private-words';

// Exact text only: anything else on the same line is still checked.
const ALLOWED = ['https://product-demo.testnet.deployontread.com/', 'web/tread.json', 'web/.treadignore', 'Copyright (c) 2026 Tread Labs', 'github.com/tread-labs-public/product-demo', '@tread-labs/product-demo'];

const PREVIEW_LABELS = ['>BTC / USD</text>', '>1 BTC</text>'];

const IMAGE_SUFFIX = /\.(png|jpe?g|webp|gif|svg|avif|css|m?js|json|html|mp4)$/i;
const SAFE_EMAIL = /^git@github\.com$|@([\w-]+\.)*(example\.(com|org|net)|[\w-]+\.(test|invalid|example))$/i;
const mixed = (s) => /[a-z]/.test(s) && /[A-Z]/.test(s) && /\d/.test(s);

// binary: the pattern is specific enough to run on fonts and images without random hits.
const RULES = [
  { name: 'home path', re: /(?<![\w.])(?:\/Users\/|\/home\/|[A-Z]:\\+Users\\+)[\w.-]+/g, binary: true },
  { name: 'temp path', re: /\/(?:private\/(?:tmp|var)|var\/folders)\/[\w.-]+/g, binary: true },
  { name: 'AWS ARN', re: /\barn:aws[\w-]*:[\w:/.*-]+/g, binary: true },
  { name: 'AWS access key', re: /\b(?:AKIA|ASIA)[A-Z0-9]{16}\b/g, binary: true },
  { name: 'AWS account id', re: /(?<![\w.#-])\d{12}(?![\w-]|\.\d)/g },
  { name: 'wallet address', re: /\b0x[0-9a-f]{40}\b|\bbc1[a-z0-9]{25,62}\b/gi },
  { name: 'wallet address', re: /(?<![\w+/=-])[1-9A-HJ-NP-Za-km-z]{26,44}(?![\w+/=-])/g, when: mixed },
  { name: 'email address', re: /[\w.+-]+@(?:[\w-]+\.)+[a-z]{2,}\b/gi, when: (s) => !SAFE_EMAIL.test(s) && !IMAGE_SUFFIX.test(s) },
  { name: 'private key', re: /-----BEGIN [A-Z ]*PRIVATE KEY-----/g, binary: true },
  { name: 'token', re: /\b(?:gh[pousr]_\w{20,}|github_pat_\w{20,}|npm_\w{30,}|xox[abeoprs]-[\w-]{10,}|AIza[\w-]{30,}|glpat-[\w-]{16,}|sk[-_][\w-]{20,}|[rs]k_live_\w{16,})/g, binary: true },
  { name: 'JSON web token', re: /\beyJ[\w-]{10,}\.[\w-]{10,}\.[\w-]*/g, binary: true },
  { name: 'secret value', re: /(?:password|passwd|secret|token|api[_-]?key)["']?\s*[:=]\s*["'][^"'\s]{12,}["']/gi },
  { name: 'saved login state', re: /"httpOnly"\s*:/g },
];
const SECRET_FILE = /(^|\/)(\.env(\.(?!example$).*)?|auth\.json|\.npmrc|.*\.(pem|p12|key))$/i;

export function parseWords(text) {
  return text.split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !/^#(\s|$)/.test(l)).map((l) => {
    const m = /^\/(.+)\/(i?)$/.exec(l);
    if (!m && /^\/.+\/[a-z]+$/.test(l)) throw new Error('a private pattern may only have the flag i');
    if (m) return { name: 'private word', re: new RegExp(m[1], `g${m[2]}`), binary: true };
    const word = l.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+');
    return { name: 'private word', re: new RegExp(`(?<![A-Za-z0-9])${word}(?![A-Za-z0-9])`, 'gi'), binary: true };
  });
}

// Short words turn up by chance in compressed bytes.
const byChance = (m) => m.replace(/[^a-z]/gi, '').length < 5;
const mask = (s) => `${s.slice(0, 2)}${'*'.repeat(6)} (${s.length} characters)`;

/** One { rule, line, shown } for each match in `text`. */
export function scan(text, { words = [], binary = false } = {}) {
  const hits = [];
  const rules = [...RULES, ...words].filter((r) => !binary || r.binary);
  text.split('\n').forEach((raw, i) => {
    const line = ALLOWED.reduce((s, a) => s.replaceAll(a, ' '), raw);
    for (const { name, re, when } of rules) {
      for (const [m] of line.matchAll(re)) if ((!when || when(m)) && !(binary && byChance(m))) hits.push({ rule: name, line: i + 1, shown: mask(m) });
    }
  });
  return hits;
}

export function checkFile(root, file, words) {
  const bytes = readFileSync(join(root, file));
  const utf16 = { fffe: 'utf-16le', feff: 'utf-16be' }[bytes.subarray(0, 2).toString('hex')];
  const binary = !utf16 && bytes.subarray(0, 8000).includes(0);
  const text = utf16 ? new TextDecoder(utf16).decode(bytes) : bytes.toString(binary ? 'latin1' : 'utf8');
  const artwork = file === 'web/src/StyleArtwork.tsx' || file === 'scripts/check-private.mjs';
  const input = artwork && !binary ? PREVIEW_LABELS.reduce((s, label) => s.replaceAll(label, ' '), text) : text;
  const hits = scan(input, { words, binary });
  for (const h of scan(file, { words })) hits.push({ ...h, line: 0, rule: `${h.rule} in the file name` });
  if (SECRET_FILE.test(file)) hits.push({ rule: 'a file that usually holds secrets', line: 0, shown: 'whole file' });
  return { binary, hits };
}

export function filesOf(root) {
  const run = (cmd, args) => execFileSync(cmd, args, { cwd: root, encoding: 'utf8', maxBuffer: 1 << 28, shell: process.platform === 'win32' && cmd === 'npm' });
  const tree = run('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard']).split('\0').filter(Boolean);
  const packs = Object.values(JSON.parse(run('npm', ['pack', '--dry-run', '--json', '--ignore-scripts'])));
  const packed = packs.flatMap((p) => p.files.map((f) => f.path));
  if (!packed.length) throw new Error('npm pack listed no files');
  const files = [...new Set([...tree, ...packed])].filter((f) => existsSync(join(root, f)) && statSync(join(root, f)).isFile());
  return { files: files.sort(), packed: new Set(packed) };
}

function main() {
  const root = fileURLToPath(new URL('..', import.meta.url));
  const own = existsSync(join(root, WORDS_FILE)) ? readFileSync(join(root, WORDS_FILE), 'utf8') : '';
  const words = parseWords(`${own}\n${process.env.PRODUCT_DEMO_PRIVATE_WORDS ?? ''}`);
  const { files, packed } = filesOf(root);
  const binaries = [];
  let found = 0;
  for (const file of files) {
    const { binary, hits } = checkFile(root, file, words);
    if (binary) binaries.push(file);
    found += hits.length;
    for (const h of hits) console.log(`${file}:${h.line}: ${h.rule}: ${h.shown}${packed.has(file) ? ' [in the package]' : ''}`);
  }
  console.log(`${files.length} files checked, ${packed.size} of them in the package, ${words.length} extra words, ${found} found.`);
  if (!words.length) console.log('No extra words given: only the general patterns ran.');
  if (binaries.length) console.log(`Searched for plain text only, so look at these by eye: ${binaries.join(', ')}`);
  if (found) process.exitCode = 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
