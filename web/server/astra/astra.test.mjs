import test from 'node:test';
import assert from 'node:assert/strict';
import { copyFile, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { pathToFileURL } from 'node:url';
import { askAstra, reviewFilm, MODEL } from './index.mjs';

const sheet = name => readFile(new URL(name + '.jpg', import.meta.url));
const refs = await Promise.all(['film-01', 'film-06'].map(sheet));
const data = bytes => 'data:image/jpeg;base64,' + bytes.toString('base64');
const input = {
  apiKey: 'fixture', prompt: 'Make an edit',
  schema: { type: 'object', properties: { action: { type: 'string' } }, required: ['action'], additionalProperties: false },
};
const study = {
  first: { digits: '300', from: 6, to: 7, observation: 'The selected budget becomes a manager card.' },
  second: { digits: '4', from: 11, to: 15, observation: 'A single bar separates and reforms as columns.' },
};
const edit = { action: 'Connect the two parts.' };
const review = {
  pass: true, summary: 'The result is clear.', scores: { concept: 9, lighting: 8, story: 8, craft: 9, motion: 9, readability: 8 }, issues: [],
};
const film = { apiKey: 'fixture', images: [refs[0]], duration: 20 };
function response(answer) {
  return Response.json({
    status: 'completed', output: [
      { type: 'reasoning' },
      { type: 'message', content: [{ type: 'output_text', text: JSON.stringify(answer) }] },
    ],
  });
}

test('every call sends the two pinned films before project images and collects fresh observations', async t => {
  const requests = [];
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    requests.push({ url, options });
    return response({ ...study, result: requests.length === 1 ? edit : review });
  });
  const notes = [];
  const onStudy = observations => notes.push(observations);
  assert.deepEqual(await askAstra({ ...input, images: [data(refs[1])], onStudy }), edit);
  assert.deepEqual(await reviewFilm({ ...film, onStudy }), review);
  assert.equal(notes.length, 2);
  assert.deepEqual(notes[0], [
    'film-01 · 12.9–15.1 s · ' + study.first.observation,
    'film-06 · 19.8–24.1 s · ' + study.second.observation,
  ]);
  assert.equal(requests.length, 2);
  for (const [i, { url, options }] of requests.entries()) {
    assert.equal(url, 'https://api.openai.com/v1/responses');
    assert.equal(options.redirect, 'error');
    const body = JSON.parse(options.body);
    assert.equal(MODEL, 'gpt-6.3-astra');
    assert.equal(body.model, MODEL);
    assert.equal(body.store, false);
    assert.equal(body.text.format.strict, true);
    assert.equal(body.previous_response_id, undefined);
    assert.deepEqual(body.tools, []);
    const content = body.input[0].content;
    assert.deepEqual(content.slice(0, 3).map(x => x.image_url), [...refs, refs[1 - i]].map(data));
    assert.match(content[3].text, i === 0 ? /Make an edit/ : /independent senior film editor/);
  }
});

test('an unreadable or missing reference blocks a request before sending project data', async t => {
  const directory = await mkdtemp(join(tmpdir(), 'film-study-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  for (const file of ['index.mjs', 'transport.mjs', 'film-01.jpg']) {
    await copyFile(new URL(file, import.meta.url), join(directory, file));
  }
  const api = await import(pathToFileURL(join(directory, 'index.mjs')));
  const fetch = t.mock.method(globalThis, 'fetch', assert.fail);
  await assert.rejects(api.askAstra(input), { code: 'ASTRA_REFERENCES' });
  await writeFile(join(directory, 'film-06.jpg'), refs[0]);
  await assert.rejects(api.askAstra(input), { code: 'ASTRA_REFERENCES' });
  assert.equal(fetch.mock.callCount(), 0);
});

test('reject missing studies, wrong visual checks, reversed frames and invalid edits', async t => {
  const answers = [
    { result: edit },
    { ...study, first: { ...study.first, digits: '0' }, result: edit },
    { ...study, second: { ...study.second, to: 9 }, result: edit },
    { ...study, result: { action: true } },
    { ...study, result: { ...edit, extra: 'no' } },
  ];
  t.mock.method(globalThis, 'fetch', async () => response(answers.shift()));
  while (answers.length) await assert.rejects(askAstra(input), { code: 'ASTRA_OUTPUT' });
});

test('a reviewer cannot pass a weak cut or submit unusable timestamps', async t => {
  const issue = { time: 4.5, problem: 'The button is cropped.', fix: 'Pull back before the press.' };
  const answers = [
    { ...review, issues: [issue] },
    { ...review, scores: { ...review.scores, craft: 7 } },
    { ...review, issues: [{ ...issue, time: 21 }] },
    { ...review, issues: [{ ...issue, fix: '' }] },
    { ...review, scores: { ...review.scores, craft: 99 } },
  ];
  t.mock.method(globalThis, 'fetch', async () => response({ ...study, result: answers.shift() }));
  assert.equal((await reviewFilm(film)).pass, false);
  while (answers.length) await assert.rejects(reviewFilm(film), { code: 'ASTRA_OUTPUT' });
});

test('a clear story cannot compensate for weak lighting or a generic visual idea', async t => {
  const issue = { time: 6, problem: 'The subject disappears into the background.', fix: 'Separate the subject with a darker ground.' };
  const answer = { ...review, scores: { ...review.scores }, issues: [] };
  t.mock.method(globalThis, 'fetch', async () => response({ ...study, result: answer }));
  for (const key of ['lighting', 'concept']) {
    answer.scores[key] = 7;
    await assert.rejects(reviewFilm(film), { code: 'ASTRA_OUTPUT' });
    answer.issues = [issue];
    assert.equal((await reviewFilm(film)).pass, false);
    answer.scores[key] = 8;
    answer.issues = [];
    assert.equal((await reviewFilm(film)).pass, true);
  }
});

test('reject remote image sources, empty reviews, excessive bytes and web calls without a key', async t => {
  const fetch = t.mock.method(globalThis, 'fetch', assert.fail);
  await assert.rejects(askAstra({ ...input, apiKey: '', local: false }), { code: 'ASTRA_CONFIG' });
  await assert.rejects(reviewFilm({ ...film, images: [] }), { code: 'ASTRA_INPUT' });
  for (const images of [['https://example.com/film.png'], ['file:///sample.jpg'], [Buffer.alloc(5_000_000)], Array(13).fill(refs[0])]) {
    await assert.rejects(askAstra({ ...input, images }), { code: 'ASTRA_INPUT' });
  }
  await assert.rejects(askAstra({ ...input, signal: AbortSignal.abort() }), { code: 'ASTRA_TIMEOUT' });
  assert.equal(fetch.mock.callCount(), 0);
});

test('authentication, quota and provider errors never expose response contents or fall back to local tools', async t => {
  const statuses = [401, 429, 500];
  t.mock.method(globalThis, 'fetch', async () => new Response('secret details', { status: statuses.shift() }));
  for (const code of ['ASTRA_AUTH', 'ASTRA_LIMIT', 'ASTRA_UNAVAILABLE']) {
    await assert.rejects(askAstra({ ...input, local: true }), error => error.code === code && !/secret|fixture/.test(error.message));
  }
});

test('local mode isolates Codex and discards its private working directory', { skip: process.platform === 'win32' }, async t => {
  const bin = await mkdtemp(join(tmpdir(), 'film-command-'));
  const original = process.env;
  t.after(() => {
    process.env = original;
    return rm(bin, { recursive: true, force: true });
  });
  process.env = { ...original, PATH: bin + ':' + original.PATH, FILM_TEST_PRIVATE: 'hidden' };
  await writeFile(join(bin, 'codex'), `#!/usr/bin/env node
const fs = require('node:fs');
const assert = require('node:assert/strict');
const args = process.argv.slice(2);
const prompt = fs.readFileSync(0, 'utf8');
assert.equal(args[args.indexOf('--model') + 1], 'gpt-6.3-astra');
assert.equal(process.env.FILM_TEST_PRIVATE, undefined);
assert.deepEqual(fs.readdirSync('.').sort(), ['0.jpg', '1.jpg', '2.jpg', 'study.json']);
assert.equal(args.includes('--ignore-user-config'), true);
assert.equal(args.includes('shell_tool'), true);
assert.equal(args.includes('permissions.study.filesystem={":root"="deny"}'), true);
assert.ok(prompt.includes('Make an edit'));
const message = { ...${JSON.stringify(study)}, result: { action: process.cwd() } };
const item = { type: prompt.includes('illegal tool') ? 'command_execution' : 'agent_message', text: JSON.stringify(message) };
console.log(JSON.stringify({type:'item.completed', item}));
console.log(JSON.stringify({type:'turn.completed'}));
`, { mode: 0o700 });
  const local = { ...input, local: true, apiKey: '', images: [refs[0]] };
  const result = await askAstra(local);
  await assert.rejects(readFile(join(result.action, '2.jpg')), { code: 'ENOENT' });
  await assert.rejects(askAstra({ ...local, prompt: 'Make an edit with an illegal tool' }), { code: 'ASTRA_OUTPUT' });
});
