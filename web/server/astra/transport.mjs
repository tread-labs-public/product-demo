import { execFile } from 'node:child_process';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export const MODEL = 'gpt-6.3-astra';

const messages = {
  CONFIG: 'Set OPENAI_API_KEY to use Astra.',
  AUTH: 'Check the OpenAI key and access to ' + MODEL + '.',
  LIMIT: 'Astra reached its usage limit. Check the quota or try again later.',
  TIMEOUT: 'Astra did not finish in time. Try again.',
  UNAVAILABLE: 'Could not reach Astra. Try again later.',
  INPUT: 'Astra needs a valid prompt and inline JPEG or PNG images within the size limits.',
  OUTPUT: 'Astra returned an incomplete or invalid answer. Try again.',
  REFERENCES: 'Astra could not load both reference sheets. Reinstall Product Demo or restore the reference files.',
};

export function failure(code, message = messages[code]) {
  return Object.assign(new Error(message), { code: 'ASTRA_' + code });
}

async function responses({ apiKey, prompt, schema, pictures, signal }) {
  const content = pictures.map(({ bytes, mime }) => ({
    type: 'input_image', detail: 'high', image_url: 'data:' + mime + ';base64,' + bytes.toString('base64'),
  }));
  content.push({ type: 'input_text', text: prompt });
  const response = await fetch('https://api.openai.com/v1/responses', {
    method: 'POST', redirect: 'error', signal,
    headers: { Authorization: 'Bearer ' + apiKey, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: MODEL, store: false, tools: [], tool_choice: 'none', reasoning: { effort: 'medium' },
      input: [{ role: 'user', content }], max_output_tokens: 12000,
      text: { format: { type: 'json_schema', name: 'film_study', strict: true, schema } },
    }),
  });
  if (!response.ok) {
    await response.body?.cancel();
    if ([401, 403, 404].includes(response.status)) throw failure('AUTH');
    if (response.status === 429) throw failure('LIMIT');
    if ([400, 413, 422].includes(response.status)) throw failure('INPUT');
    throw failure('UNAVAILABLE');
  }
  const data = await response.json();
  if (data.status !== 'completed' || !Array.isArray(data.output)) throw failure('OUTPUT');
  const message = data.output.findLast(item => item.type === 'message');
  if (message?.content?.length !== 1 || message.content[0]?.type !== 'output_text') throw failure('OUTPUT');
  return message.content[0].text;
}

const disabled = [
  'shell_tool', 'unified_exec', 'view_image', 'image_generation', 'computer_use', 'browser_use',
  'apps', 'plugins', 'hooks', 'multi_agent_v2',
];

async function codex({ prompt, schema, pictures, signal }) {
  const cwd = await mkdtemp(join(tmpdir(), 'product-demo-'));
  try {
    // Run outside the app. Only the schema and numbered attachments enter this private directory.
    const args = [
      'exec', '--model', MODEL, '--effort', 'medium', '--skip-git-repo-check', '--ephemeral',
      '--ignore-user-config', '--no-read-memories', '--no-subagents', '--web-search', 'disabled',
      '-c', 'project_doc_max_bytes=0', '-c', 'approval_policy="never"', '-c', 'default_permissions="study"',
      '-c', 'permissions.study.filesystem={":root"="deny"}', '-c', 'permissions.study.network.enabled=false',
      ...disabled.flatMap(name => ['--disable', name]), '--strict-config', '--json', '--output-schema', 'study.json',
    ];
    await writeFile(join(cwd, 'study.json'), JSON.stringify(schema), { mode: 0o600 });
    for (const [i, { bytes, mime }] of pictures.entries()) {
      const name = i + (mime === 'image/png' ? '.png' : '.jpg');
      await writeFile(join(cwd, name), bytes, { mode: 0o600 });
      args.push('--image', name);
    }
    const env = {};
    for (const key of ['PATH', 'HOME', 'USERPROFILE', 'CODEX_HOME', 'TMPDIR', 'SystemRoot', 'LANG']) {
      if (process.env[key]) env[key] = process.env[key];
    }
    const output = await new Promise((resolve, reject) => {
      const child = execFile('codex', [...args, '-'], { cwd, env, signal, killSignal: 'SIGKILL' }, (err, stdout) => {
        if (err) reject(failure('CONFIG', 'Install the latest Codex CLI and sign in with access to ' + MODEL + ', or set OPENAI_API_KEY.'));
        else resolve(stdout);
      });
      child.stdin.on('error', () => {});
      child.stdin.end(prompt);
    });
    const events = output.trim().split('\n').map(line => JSON.parse(line));
    if (events.at(-1)?.type !== 'turn.completed') throw failure('OUTPUT');
    const items = events.filter(e => e.type === 'item.completed').map(e => e.item);
    if (items.some(item => !['reasoning', 'agent_message'].includes(item.type))) throw failure('OUTPUT');
    return items.findLast(item => item.type === 'agent_message')?.text;
  } finally {
    await rm(cwd, { recursive: true, force: true, maxRetries: 2 });
  }
}

export async function request({ apiKey = process.env.OPENAI_API_KEY, local, signal, ...request }) {
  const key = apiKey?.trim();
  if (!key && local !== true) throw failure('CONFIG');
  const timeout = AbortSignal.timeout(local ? 240_000 : 120_000);
  const stop = signal ? AbortSignal.any([signal, timeout]) : timeout;
  try {
    stop.throwIfAborted();
    const run = key ? responses : codex;
    return JSON.parse(await run({ ...request, apiKey: key, signal: stop }));
  } catch (error) {
    if (stop.aborted) throw failure('TIMEOUT');
    if (error instanceof SyntaxError) throw failure('OUTPUT');
    if (error.code?.startsWith('ASTRA_')) throw error;
    throw failure('UNAVAILABLE');
  }
}
