// The questions product-demo asks a person at a terminal about the voiceover. An agent has no terminal to answer in: it
// gets NEEDED, and asks the user itself.
import { createInterface } from 'node:readline';
import { Writable } from 'node:stream';

const WORSE = 'the result may not be as good as ElevenLabs';
export const NEEDED = `the film has no voiceover. Ask the user which they want: (1) ElevenLabs, the best sound, with their own API key; (2) no key: the AI's own voice or this computer's built-in one, but ${WORSE}; (3) their own recording; (4) no voiceover`;
const MENU = `
This film has no voiceover yet. A voiceover makes it much easier to follow.

  1  ElevenLabs (recommended): the best sound. You need your own API key.
  2  This computer's built-in voice: no key needed, but ${WORSE}.
  3  My own recording
  4  No voiceover

`;

export const canAsk = () => Boolean(process.stdin.isTTY && process.stdout.isTTY && !process.env.CI);

/** One typed answer, or null when the person leaves with Ctrl-C or Ctrl-D. hidden: what is typed is not shown. */
export function ask(question, { hidden = false } = {}) {
  if (hidden) process.stdout.write(question);
  const quiet = new Writable({ write: (chunk, enc, done) => done() });
  const rl = createInterface({ input: process.stdin, output: hidden ? quiet : process.stdout, terminal: true, historySize: 0 });
  if (!hidden) { rl.setPrompt(question); rl.prompt(); }
  return new Promise((ok) => {
    let answer = null;
    rl.once('line', (l) => { answer = l.trim(); rl.close(); });
    rl.once('SIGINT', () => rl.close());
    rl.once('close', () => { if (hidden || answer === null) process.stdout.write('\n'); ok(answer); });
  });
}

/** Asks until the answer passes. stop() ends the command when the person leaves. */
async function until(question, passes, stop, how, options) {
  for (;;) {
    const a = await how(question, options);
    if (a === null) stop();
    if (passes(a)) return a;
  }
}

/** 'elevenlabs', 'built-in', 'none' or { file }. */
export async function chooseVoice(stop, how = ask) {
  process.stdout.write(MENU);
  const pick = await until('Choose 1, 2, 3 or 4: ', (a) => /^[1-4]$/.test(a), stop, how);
  if (pick === '3') return { file: await until('Path of the recording, or of a folder with one for each scene: ', Boolean, stop, how) };
  return { 1: 'elevenlabs', 2: 'built-in', 4: 'none' }[pick];
}

/** The parts of voice.json that are missing: a line for each scene and, for ElevenLabs, a voice. */
export async function completeScript(script, scenes, { builtIn }, stop, how = ask) {
  const next = { ...script };
  if (!next.lines) {
    process.stdout.write('\nWrite one short line for each scene. Two to seven words fit most scenes.\n');
    next.lines = [];
    for (const { id, at } of scenes) next.lines.push(await until(`  ${id} (${at.toFixed(1)} s): `, Boolean, stop, how));
  }
  if (!builtIn && !next.voice) next.voice = await until('Voice ID (in ElevenLabs, open Voices and copy the ID of one): ', (a) => /^[A-Za-z0-9]{8,64}$/.test(a), stop, how);
  return next;
}

export const askKey = (stop, how = ask) => until('Your ElevenLabs API key (not shown, not saved): ', Boolean, stop, how, { hidden: true });
