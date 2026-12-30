import { isDeepStrictEqual } from 'node:util';
import { chmod, constants, copyFile, lstat, mkdir, mkdtemp, readFile, rename, rm } from 'node:fs/promises';
import { basename, join } from 'node:path';
import { boundaries, digest, hash, lastDirection, log, pretty, problem, projectOf, propose, regular, replace, reviewCut, saveSettings } from './direction.mjs';
import { scriptFor, timeline } from './quality.mjs';

function rank(reports) {
  const scores = reports.flatMap(r => Object.values(r.scores));
  return [Number(reports.every(r => r.pass)), Math.min(...scores),
    -scores.reduce((loss, n) => loss + Math.max(0, 8 - n), 0),
    -reports.flatMap(r => r.issues).length, scores.reduce((sum, n) => sum + n, 0)];
}

function better(a, b) {
  const i = a.findIndex((n, i) => n !== b[i]);
  return i !== -1 && a[i] > b[i];
}

async function unchanged(source) {
  if (source.original !== await readFile(await regular(source.dir, 'film.json'), 'utf8')) {
    problem('ASTRA_INPUT', 'film.json changed while reviewing. Your changes are intact. Run the export again.');
  }
}

async function promote(source, best, names, folder) {
  const updates = [];
  if (best.edit !== await readFile(await regular(best.path, 'film.json'), 'utf8')) {
    problem('ASTRA_INPUT', 'The reviewed edit changed. Run the export again.');
  }
  for (const report of best.reports) {
    const video = await regular(best.path, 'out/' + report.video);
    const temp = join(folder, report.video);
    await copyFile(video, temp, constants.COPYFILE_EXCL | constants.COPYFILE_FICLONE);
    await chmod(temp, 0o600);
    if (report.sha256 !== await digest(temp)) problem('ASTRA_INPUT', 'A reviewed cut changed. Run the export again.');
    updates.push([join(source.out, report.video), null, temp],
      [join(source.out, report.video.replace(/\.mp4$/, '.qc.json')), pretty(report)]);
  }
  if (names.includes('film')) updates.push([join(source.out, 'poster.png'), await readFile(await regular(best.path, 'out/poster.png'))]);
  if (best.number > 1) {
    updates.push([join(source.out, 'direction.json'), pretty(best.direction)], [source.target, best.edit]);
  }
  const backup = join(folder, 'before');
  await mkdir(backup);
  await unchanged(source);
  const written = [];
  try {
    for (const [target, data, temp] of updates) {
      if (target === source.target) await unchanged(source);
      const prior = await lstat(target).catch(e => { if (e.code !== 'ENOENT') throw e; });
      if (prior && !prior.isFile()) problem('OUT_LINK', basename(target) + ' must be a regular file.');
      const saved = prior && join(backup, basename(target));
      if (saved) await rename(target, saved);
      written.push({ target, saved });
      if (temp) await rename(temp, target);
      else await replace(target, data);
    }
  } catch (error) {
    for (const { target, saved } of written.reverse()) {
      if (saved) await rename(saved, target);
      else await rm(target, { force: true });
    }
    throw error;
  }
}

export async function polish(dir, { names, readLifts, render, saved = {}, explicit, brief, voice, shareScript,
  ask, review }) {
  const source = await projectOf(dir, readLifts);
  const matches = saved.inputs === source.inputs && saved.edit === hash(source.original);
  if (!matches && !explicit) return;
  brief ??= matches ? saved.brief : '';
  const narration = shareScript ? await scriptFor(dir, source.film, regular) : undefined;
  if (shareScript && !narration) problem('ASTRA_INPUT', 'Use --share-script with current project recordings. Check voice.json and run voice first.');
  const folder = await mkdtemp(join(source.out, 'polish-'));
  const history = [];
  const seen = [];
  let next = { film: source.film, direction: await lastDirection(source) }, best, stopped;
  const record = async status => {
    await replace(join(folder, 'history.json'), pretty({ status, selected: best?.number, stopped, attempts: history }));
  };
  log('Astra can make up to three cuts. Reviews send frames to OpenAI. Corrections also send the edit and captures.\n' + folder);
  try {
    for (let number = 1; number <= 3; number++) {
      await unchanged(source);
      const path = join(folder, String(number));
      const edit = number === 1 ? source.original : pretty(next.film);
      const cues = timeline(next.film, source.index, source.manifest);
      await mkdir(path);
      await replace(join(path, 'film.json'), edit);
      if (next.direction) await replace(join(path, 'direction.json'), pretty(next.direction));
      log('Rendering cut ' + number + ' of 3.');
      await render(basename(folder) + '/' + number, path);
      await unchanged(source);
      const cuts = [];
      for (const name of names) {
        cuts.push(await reviewCut(path, name, { review, brief, cues, narration, editHash: hash(edit) }));
      }
      const reports = cuts.map(cut => cut.report);
      const score = rank(reports);
      const candidate = { ...next, path, number, edit, reports, score, cues, cuts };
      seen.push(next.film);
      history.push({ number, from: best?.number, editHash: hash(edit),
        reviews: reports.map(({ video, sha256, scores, issues, pass }) => ({ video, sha256, scores, issues, pass })) });
      if (!best || better(score, best.score)) best = candidate;
      await record('reviewed');
      if (score[0] || number === 3) break;
      await unchanged(source);
      const failed = best.cuts.filter(c => !c.report.pass);
      const { images, report } = failed[0];
      const notes = failed.flatMap(c => c.report.issues.map(issue => ({
        ...issue, video: c.report.video, scene: best.cues.scenes.findLast(s => s.at <= issue.time)?.id,
      })));
      log('Revising cut ' + best.number + ' from the review and its decoded frames.');
      try {
        next = await propose(source, { ask, brief, film: best.film, previous: best.direction,
          narration, locked: voice ? boundaries(best.cues) : undefined, notes, images, times: report.times,
          history: history.filter(h => h.number !== best.number).map(h => h.reviews.map(r => r.issues)) });
      } catch (error) {
        if (error.code !== 'ASTRA_OUTPUT') throw error;
        stopped = 'No usable correction. ' + error.message;
        log(stopped);
        break;
      }
      if (seen.some(f => isDeepStrictEqual(f, next.film))) {
        stopped = 'The director repeated a reviewed edit. Stopping here.';
        log(stopped);
        break;
      }
    }
    await promote(source, best, names, folder);
    if (matches && best.number !== 1) await saveSettings(source, best.edit, brief);
    const pass = Boolean(best.score[0]);
    await record(pass ? 'pass' : 'revise');
    log((pass ? 'PASS' : 'REVISE') + ' · selected cut ' + best.number + ' of ' + history.length + '.\n' +
      names.map(name => join(source.out, name + '.mp4')).join('\n') + '\n' + join(folder, 'history.json'));
    return { pass, selected: best.number, folder };
  } catch (error) {
    await record('interrupted').catch(() => {});
    log('Review stopped. The attempts are in ' + folder);
    throw error;
  }
}
