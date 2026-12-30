import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { appendFile, cp, mkdir, mkdtemp, readFile, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { autoReview, directProject, qc, sampleVideo } from './direction.mjs';
import { buildIndex } from './film/template/spec.mjs';

const read = async file => JSON.parse(await readFile(file, 'utf8'));
const study = ['Carry the first object through the cut.', 'Show where both jobs land.'];
const ffmpeg = (...args) => execFileSync(process.env.FFMPEG || 'ffmpeg', ['-loglevel', 'error', '-nostdin', ...args]);

async function project(t, style = 'pro-max') {
  const root = await mkdtemp(join(tmpdir(), 'direction-'));
  const before = process.env.XDG_CONFIG_HOME;
  process.env.XDG_CONFIG_HOME = join(root, 'preferences');
  t.after(async () => {
    if (before === undefined) delete process.env.XDG_CONFIG_HOME;
    else process.env.XDG_CONFIG_HOME = before;
    await rm(root, { recursive: true, force: true });
  });
  const dir = join(root, 'film');
  await cp(join(import.meta.dirname, 'test/fixtures', style), dir, { recursive: true });
  const lifts = join(dir, 'lifts');
  const manifest = await read(join(lifts, 'lift-report.json'));
  const parts = {};
  const shot = join(lifts, Object.keys(manifest.lifts)[0], 'ref@2x.png');
  ffmpeg('-y', '-f', 'lavfi', '-i', 'color=blue:s=160x90', '-frames:v', '1', shot);
  for (const name of Object.keys(manifest.lifts)) {
    const path = join(lifts, name, 'ref@2x.png');
    if (path !== shot) await cp(shot, path);
    parts[name] = await read(join(lifts, name, 'parts.json'));
  }
  const index = buildIndex(manifest, parts);
  const original = await read(join(dir, 'film.json'));
  const candidate = { concept: 'Follow both jobs into the day.', film: JSON.stringify({ ...original, title: ['One day,', 'two jobs.'] }) };
  return { dir, original, candidate, shot, options: { readLifts: async () => index } };
}

test('direct checks each proposal against the capture, backs up the edit and enables review only here', async t => {
  const { dir, options, original, candidate } = await project(t);
  assert.equal(await autoReview(dir), false);
  const calls = [];
  await directProject(dir, { ...options, brief: 'omit@example.org' }, async request => {
    calls.push(request);
    request.onStudy(study);
    if (calls.length === 1) {
      const broken = structuredClone(original);
      broken.steps[0].part = 'missing';
      return { ...candidate, film: JSON.stringify(broken) };
    }
    return candidate;
  });
  assert.equal(calls.length, 2);
  assert.match(calls[1].prompt, /Repair the previous candidate/);
  assert.doesNotMatch(calls[0].prompt, /omit@example.org|tasklorn\.example/);
  assert.equal(calls[0].images.length, 1);
  assert.equal(calls[0].images[0].readUInt16BE(), 0xffd8);
  assert.deepEqual(await read(join(dir, 'film.json')), JSON.parse(candidate.film));
  assert.deepEqual(await read(join(dir, 'out/film.before-direct.json')), original);
  assert.deepEqual((await read(join(dir, 'out/direction.json'))).study, study);
  assert.equal(await autoReview(dir), true);
  await cp(dir, dir + '-copy', { recursive: true });
  assert.equal(await autoReview(dir + '-copy'), false);
});

test('unusable edits and linked captures leave the project alone', async t => {
  const { dir, options, original, shot } = await project(t);
  let attempts = 0;
  await assert.rejects(directProject(dir, options, async () => {
    attempts++;
    return { film: '{"style":"pro-max","lifts":"../outside"}' };
  }), { code: 'ASTRA_OUTPUT' });
  assert.equal(attempts, 3);
  assert.deepEqual(await read(join(dir, 'film.json')), original);
  assert.equal(await autoReview(dir), false);
  await rm(shot);
  await symlink(join(dir, 'film.json'), shot);
  await assert.rejects(directProject(dir, options, assert.fail), { code: 'ASTRA_INPUT' });
});

test('review samples the actual file and a revision rejects feedback from another cut', async t => {
  const { dir, options, candidate } = await project(t);
  await directProject(dir, options, async () => candidate);
  const file = join(dir, 'out/draft.mp4');
  ffmpeg('-f', 'lavfi', '-i', 'testsrc2=s=320x180:d=2:rate=30', '-an', '-c:v', 'libx264', file);
  const issues = [{ time: 1.25, problem: 'The action is unclear.', fix: 'Hold the completed board longer.' }];
  const pass = await qc(dir, 'draft', async ({ images, duration, onStudy }) => {
    assert.equal(duration, 2);
    assert.equal(images.length, 3);
    assert.ok(images.every(sheet => sheet.readUInt16BE() === 0xffd8));
    assert.equal(new Set(images.map(sheet => sheet.toString('base64'))).size, 3);
    onStudy(study);
    return { pass: false, issues, summary: 'Fix the board.' };
  });
  assert.equal(pass, false);
  const report = await read(join(dir, 'out/draft.qc.json'));
  assert.deepEqual(report.issues, issues);
  assert.deepEqual(report.study, study);
  assert.match(report.sha256, /^[0-9a-f]{64}$/);
  const revision = { ...options, revise: true, draft: true };
  await directProject(dir, revision, async ({ prompt }) => {
    assert.ok(prompt.includes(issues[0].fix));
    return candidate;
  });
  await appendFile(file, 'different cut');
  await assert.rejects(directProject(dir, revision, assert.fail), { code: 'ASTRA_INPUT' });
});

test('film duration is independent of the video stream’s side data', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'video-side-data-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const source = join(dir, 'original.mp4'), rotated = join(dir, 'rotation.mp4');
  ffmpeg('-f', 'lavfi', '-i', 'testsrc2=s=320x180:d=2:rate=30', '-an', '-c:v', 'libx264', source);
  const supportsRotation = execFileSync(process.env.FFMPEG || 'ffmpeg', ['-hide_banner', '-h', 'full'], {
    encoding: 'utf8', maxBuffer: 8 * 1024 ** 2,
  }).includes('-display_rotation');
  if (supportsRotation) ffmpeg('-display_rotation', '180', '-i', source, '-c', 'copy', rotated);
  else ffmpeg('-i', source, '-c', 'copy', '-metadata:s:v:0', 'rotate=180', rotated);
  const { duration, images } = await sampleVideo(rotated);
  assert.equal(duration, 2);
  assert.equal(images.length, 3);
});

test('Launch directs new graphics from the same captures, retries only the drawing and keeps the decision', async t => {
  const { dir, original, options } = await project(t, 'launch');
  const edit = structuredClone(original);
  edit.bookends.title.style = 'assemble';
  const graphic = [['ellipse', '#00bbff', 1, 0, '100+t*40', 200, 80, 32]];
  const art = {
    titleY: 270, alternatives: ['One option here', 'Two options here', 'Three options here'], choice: 'The tasks separate.', light: 'Raised paper in sunlight.',
    opening: JSON.stringify(graphic), echoShot: 'hero', echo: JSON.stringify(graphic),
  };
  const calls = [];
  await directProject(dir, options, async request => {
    calls.push(request);
    request.onStudy(study);
    if (calls.length === 1) return { concept: 'Follow a task.', film: JSON.stringify(edit) };
    assert.ok(request.images.length > 0);
    assert.equal(request.images, calls[0].images);
    assert.match(request.prompt, /three distinct visual treatments/);
    assert.match(request.prompt, /"handoff":\{"shot":"setup","time":0.7,"parts":/);
    assert.match(request.prompt, /"proof":\{"shot":"hero","time":2,"parts":/);
    if (calls.length === 2) return { ...art, opening: JSON.stringify([['rect', '#000000', 1, 0, 100, 200, 40, 50]]) };
    assert.match(request.prompt, /Fix the illustration/);
    assert.match(request.prompt, /Animate the opening geometry/);
    return art;
  });
  assert.equal(calls.length, 3);
  const approved = await read(join(dir, 'film.json'));
  assert.deepEqual(approved.bookends.title.graphic, graphic);
  assert.deepEqual(approved.shots.hero.graphic, graphic);
  assert.equal(approved.bookends.title.y, 270);
  const notes = await read(join(dir, 'out/direction.json'));
  assert.deepEqual(notes.art.study, study);
  assert.deepEqual(notes.art.alternatives, art.alternatives);
  assert.deepEqual(await read(join(dir, 'out/film.before-direct.json')), original);
});

async function rehearsal(t, scores, extra = {}) {
  const { polish } = await import('./polish.mjs');
  const { dir, original, options } = await project(t);
  const requests = [], reviews = [];
  let rendered = 0;
  const names = extra.names ?? ['draft'];
  const run = async overrides => polish(dir, {
    ...options, names, explicit: true, brief: 'Follow both jobs.', voice: true,
    async render(cut, path) {
      rendered++;
      assert.equal(cut.split('/')[1], String(rendered));
      assert.deepEqual(await read(join(dir, 'film.json')), original);
      await mkdir(join(path, 'out'));
      const clip = join(path, 'out', names[0] + '.mp4');
      ffmpeg('-f', 'lavfi', '-i', 'color=c=' + ['red', 'blue', 'orange'][rendered - 1] + ':s=160x90:d=2:rate=30', '-c:v', 'libx264', clip);
      if (names.length > 1) await cp(clip, join(path, 'out', names[1] + '.mp4'));
      if (names[0] === 'film') await writeFile(join(path, 'out/poster.png'), String(rendered));
    },
    async review(request) {
      const n = scores[reviews.length];
      reviews.push(request);
      assert.equal(request.images.length, 3);
      assert.equal(request.context.times.length, 48);
      assert.equal(request.context.brief, 'Follow both jobs.');
      assert.equal(request.context.narration, undefined);
      assert.equal(request.context.notes, undefined);
      return {
        scores: { story: 9, lighting: 9, concept: n, craft: 8, motion: 9, readability: 9 },
        pass: n >= 8, summary: 'Two jobs fit in one day.',
        issues: n < 8 ? [{ time: 1.6, problem: 'The count is cropped.', fix: 'Frame both jobs on cut ' + rendered }] : [],
      };
    },
    async ask(request) {
      requests.push(request);
      return { concept: 'Watch the tasks move into place.', film: JSON.stringify({ ...original, title: ['Two jobs,', 'take ' + (rendered + 1)] }) };
    },
    ...extra, ...overrides,
  });
  return { run, requests, reviews, dir, original };
}

test('a rejected cut returns to direction with its actual images and notes, then stops on approval', async t => {
  const { run, dir, requests, reviews, original } = await rehearsal(t, [6, 8]);
  const { pass, folder, selected } = await run();
  assert.ok(pass);
  assert.equal(selected, 2);
  assert.equal(requests.length, 1);
  assert.equal(reviews.length, 2);
  assert.deepEqual(requests[0].images.slice(-3), reviews[0].images);
  assert.match(requests[0].prompt, /Frame both jobs on cut 1/);
  assert.match(requests[0].prompt, /Voice recordings are fixed/);
  assert.equal((await read(join(dir, 'film.json'))).title[1], 'take 2');
  assert.deepEqual(await read(join(folder, 'before/film.json')), original);
  assert.equal((await read(join(folder, 'history.json'))).status, 'pass');
  for (const file of ['draft.mp4', 'draft.qc.json']) {
    assert.deepEqual(await readFile(join(dir, 'out', file)), await readFile(join(folder, '2/out', file)));
  }
  assert.equal(await autoReview(dir), false);
});

test('three unsuccessful cuts keep the strongest edit and fail review, even after a regression', async t => {
  const { run, dir, requests, reviews } = await rehearsal(t, [6, 7, 5]);
  const result = await run();
  assert.equal(result.selected, 2);
  assert.equal(result.pass, false);
  assert.equal(requests.length, 2);
  assert.equal(reviews.length, 3);
  assert.deepEqual(requests[1].images.slice(-3), reviews[1].images);
  assert.equal((await read(join(dir, 'out/draft.qc.json'))).scores.concept, 7);
  assert.equal((await read(join(dir, 'film.json'))).title[1], 'take 2');
  assert.equal((await read(join(result.folder, 'history.json'))).status, 'revise');
});

test('film and master must both pass for the same edit, including when master alone fails', async t => {
  const { run, dir, requests, reviews } = await rehearsal(t, [9, 7, 9, 9], { names: ['film', 'film-master'] });
  const result = await run();
  assert.ok(result.pass);
  assert.equal(result.selected, 2);
  assert.equal(reviews.length, 4);
  assert.match(requests[0].prompt, /film-master.mp4/);
  assert.deepEqual(requests[0].images.slice(-3), reviews[1].images);
  assert.equal(await readFile(join(dir, 'out/poster.png'), 'utf8'), '2');
  for (const name of ['film', 'film-master']) assert.ok((await read(join(dir, 'out', name + '.qc.json'))).pass);
});

test('a repeated proposal is not reviewed twice and a changed project cannot opt into uploads', async t => {
  const { run, reviews, original } = await rehearsal(t, [6]);
  assert.equal(await run({ explicit: false, saved: { edit: 'old', inputs: 'old' } }), undefined);
  assert.equal(reviews.length, 0);
  const result = await run({ ask: async () => ({ concept: 'Same shots.', film: JSON.stringify(original) }) });
  assert.equal(result.pass, false);
  assert.equal(reviews.length, 1);
});

test('failed direction and concurrent edits leave the project and previous output untouched', async t => {
  const { run, dir, original } = await rehearsal(t, [5]);
  await mkdir(join(dir, 'out'));
  await writeFile(join(dir, 'out/draft.mp4'), 'previous film');
  await assert.rejects(run({ ask: async () => { throw Error('lost connection'); } }), /lost connection/);
  assert.deepEqual(await read(join(dir, 'film.json')), original);
  assert.equal(await readFile(join(dir, 'out/draft.mp4'), 'utf8'), 'previous film');
  const concurrent = await rehearsal(t, [9]);
  await assert.rejects(concurrent.run({ render: async () => writeFile(join(concurrent.dir, 'film.json'), 'my changes') }), { code: 'ASTRA_INPUT' });
  assert.equal(await readFile(join(concurrent.dir, 'film.json'), 'utf8'), 'my changes');
});

test('invalid corrections keep the reviewed draft and fail closed after the repair limit', async t => {
  const { run, dir, original } = await rehearsal(t, [6]);
  let calls = 0;
  const result = await run({ ask: async () => { calls++; return { film: '{}' }; } });
  assert.equal(calls, 3);
  assert.equal(result.pass, false);
  assert.equal(result.selected, 1);
  assert.deepEqual(await read(join(dir, 'film.json')), original);
  assert.equal((await read(join(dir, 'out/draft.qc.json'))).pass, false);
  assert.match((await read(join(result.folder, 'history.json'))).stopped, /No usable correction/);
});
