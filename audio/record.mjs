// product-demo voice: records voice.json's lines, one file for each scene, into the project's voice/ folder. With ElevenLabs
// it sends the lines, the voice and the model to api.elevenlabs.io, the only thing Product Demo sends out. The key is never
// printed or written. With the computer's built-in voice nothing is sent.
import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { lstat, mkdir, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { clockOf, tidy } from './soundtrack.mjs';
import { placeLines } from './voice.mjs';

const MODEL = 'eleven_v4', MAX = 1000; // characters in a line: far more than a scene holds

function scriptProblem(s, scenes, builtIn) {
  if (!s || typeof s !== 'object' || Array.isArray(s)) return 'not an object';
  const extra = Object.keys(s).find((k) => !['voice', 'model', 'lines'].includes(k));
  if (extra) return `unknown key "${extra}" (takes: voice, model, lines)`;
  if (!(builtIn && s.voice === undefined) && (typeof s.voice !== 'string' || !/^[A-Za-z0-9]{8,64}$/.test(s.voice))) return 'voice: the ID of a voice in your ElevenLabs account';
  if (s.model !== undefined && !(typeof s.model === 'string' && /^\w{1,64}$/.test(s.model))) return 'model: the ID of an ElevenLabs model';
  if (!Array.isArray(s.lines) || !s.lines.every((l) => typeof l === 'string' && l.trim() && l.length <= MAX)) return `lines: a list of texts, 1 to ${MAX} characters each`;
  if (s.lines.length !== scenes.length) return `lines: ${s.lines.length}, and the film has ${scenes.length} scenes (${scenes.map((x) => x.id).join(', ')}): one line for each, in order`;
  return null;
}

async function speak({ voice, model, text }, key, send) {
  const res = await send(`https://api.elevenlabs.io/v1/text-to-speech/${voice}?output_format=mp3_44100_128`, { method: 'POST', redirect: 'error', signal: AbortSignal.timeout(120000),
    headers: { 'xi-api-key': key, 'content-type': 'application/json' }, body: JSON.stringify({ text, model_id: model }) });
  if (res.ok) return Buffer.from(await res.arrayBuffer());
  const body = await res.text().catch(() => ''), told = (() => { try { const { detail: d } = JSON.parse(body); return typeof d === 'string' ? d : d?.message ?? body; } catch { return body; } })();
  throw new Error(`ElevenLabs answered ${res.status}: ${String(told).slice(0, 300).replaceAll(key, '[key]')}`);
}

/** A line in the computer's own voice, as an mp3 at `out`. The text goes in on stdin, so a line cannot be an option. */
async function speakHere(text, out) {
  const raw = `${out}.${process.platform === 'darwin' ? 'aiff' : 'wav'}`, run = promisify(execFile);
  const [bin, args] = process.platform === 'darwin' ? ['say', ['-o', raw, '-f', '-']] : ['espeak-ng', ['--stdin', '-w', raw]];
  try {
    const talk = run(bin, args, { timeout: 60000 });
    talk.child.stdin.on('error', () => {});
    talk.child.stdin.end(text);
    await talk;
    await run(process.env.FFMPEG || 'ffmpeg', ['-v', 'error', '-nostdin', '-y', '-i', raw, '-ar', '44100', '-b:a', '128k', out]);
  } finally { await rm(raw, { force: true }); }
}

/** Records the lines that changed. builtIn: with the computer's voice, not ElevenLabs. key: the API key, or a function that asks for it. read: reads a JSON file, or null. fail(code, detail) throws. */
export async function record(dir, film, { key, builtIn = false, read, fail, log, send = fetch, here = speakHere }) {
  const { scenes, T } = clockOf(film), script = await read(join(dir, 'voice.json')) ?? fail('VOICE_SCRIPT', `no voice.json in ${dir}: write { "voice": "<ID>", "lines": [...] }, one line for each scene (${scenes.map((s) => s.id).join(', ')})`);
  const bad = scriptProblem(script, scenes, builtIn);
  if (bad) fail('VOICE_SCRIPT', `voice.json: ${bad}`);
  const folder = join(dir, 'voice'), list = join(folder, 'takes.json');
  for (const f of [folder, list]) if ((await lstat(f).catch(() => null))?.isSymbolicLink()) fail('OUT_LINK', `${f} is a link: remove it, so the voice is recorded inside the project`);

  const { voice, model = MODEL } = script, had = await read(list) ?? {}, takes = {}, todo = [];
  for (const [i, line] of script.lines.entries()) {
    const text = line.trim(), name = `${String(i + 1).padStart(2, '0')}-${scenes[i].id}.mp3`, sum = createHash('sha256').update(JSON.stringify(builtIn ? ['built-in', text] : [voice, model, text])).digest('hex');
    const there = await lstat(join(folder, name)).catch(() => null);
    if (there && !Object.hasOwn(had, name)) fail('VOICE_SCRIPT', `${join(folder, name)} was not recorded by this command: move it away first`);
    if (there && had[name] === sum) takes[name] = sum; else todo.push({ name, sum, voice, model, text });
  }
  if (todo.length && !builtIn && typeof key === 'function') key = await key();
  if (todo.length && !builtIn && !key) fail('VOICE_NO_KEY', 'set ELEVENLABS_API_KEY to the API key of your ElevenLabs account, or run this in your own terminal, where it asks for the key. With no key, --built-in uses this computer\'s voice, but the result may not be as good');
  if (todo.length && builtIn) log("using this computer's built-in voice: the result may not be as good as ElevenLabs");
  else if (todo.length) log(`sending ${todo.length} line${todo.length === 1 ? '' : 's'} (${todo.reduce((n, t) => n + t.text.length, 0)} characters) to ElevenLabs, on your account`);
  await mkdir(folder, { recursive: true });
  // A line that is paid for is kept, even when a later one fails.
  const old = Object.fromEntries(Object.entries(had).filter(([n]) => !todo.some((t) => t.name === n)));
  for (const t of todo) {
    if (builtIn) {
      await here(t.text, join(folder, t.name)).catch((e) => fail('VOICE_BUILT_IN', e.code === 'ENOENT' ? `cannot run ${e.path}: the built-in voice needs macOS, or espeak-ng on Linux, and ffmpeg` : e.message.trim().split('\n').at(-1)));
    } else {
      const sound = await speak(t, key, send).catch((e) => fail('VOICE_API', e.cause?.message ? `${e.message} (${e.cause.message})` : e.message));
      await writeFile(join(folder, t.name), sound);
    }
    takes[t.name] = t.sum;
    await writeFile(list, `${tidy({ ...old, ...takes })}\n`);
    log(`recorded ${t.name}`);
  }
  for (const n of Object.keys(old)) if (!Object.hasOwn(takes, n) && /^\d+-[\w-]+\.mp3$/.test(n)) await rm(join(folder, n), { force: true });
  const files = Object.keys(takes).sort((a, b) => parseInt(a, 10) - parseInt(b, 10));
  await writeFile(list, `${tidy(Object.fromEntries(files.map((n) => [n, takes[n]])))}\n`);
  if (!todo.length) log('every line is already recorded: delete a file in voice/ for another take of it');
  const { problems } = await placeLines(files.map((n) => join(folder, n)), scenes, T);
  if (problems.length) fail('VOICE_LINES', `${problems.join('; ')}. Change voice.json and run product-demo voice again: only the changed lines are recorded`);
  return folder;
}
