import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { launchChrome } from './lift.mjs';

const origin = 'http://lift.localhost';

// Recover older clicks from the saved screen only. No login, navigation to the app or interaction is needed.
export async function recoverClicks(dir, folder, manifest, regular) {
  const plan = await regular(dir, 'capture.json').catch(() => null);
  if (!plan) return;
  const steps = await readFile(plan, 'utf8').then(JSON.parse).then(c => c.steps).catch(() => null);
  if (!Array.isArray(steps)) return;
  const pending = Object.entries(manifest.lifts).filter(([name, { click, step, size }]) =>
    !click && size?.w > 0 && size.h > 0 && Number.isInteger(step) && steps[step - 1]?.lift === name &&
    typeof steps[step]?.click?.role === 'string' && typeof steps[step].click.name === 'string');
  if (!pending.length) return;
  const browser = await launchChrome();
  try {
    for (const [name, entry] of pending) {
      const part = join(folder, name);
      const { role, name: label } = steps[entry.step].click;
      const page = await browser.newPage({ viewport: { width: 1920, height: 1080 }, serviceWorkers: 'block' });
      try {
        await page.route('**/*', async route => {
          const url = route.request().url();
          if (url === origin + '/') return route.fulfill({ contentType: 'text/html', body: '<!doctype html><div id="host"></div>',
            headers: { 'content-security-policy': "default-src 'none'; script-src " + origin + "/mount.mjs; style-src 'self' 'unsafe-inline'; img-src data:; font-src data:; connect-src 'self'" } });
          if (url === origin + '/mount.mjs') return route.fulfill({ contentType: 'text/javascript', body: await readFile(new URL('../film/template/mount.mjs', import.meta.url)) });
          for (const file of ['parts.json', 'markup.xhtml', 'styles.css', 'fonts.css']) {
            if (url !== origin + '/screen/' + file) continue;
            const path = await regular(dir, join(part, file)).catch(() => null);
            if (path) return route.fulfill({ path });
          }
          return route.abort();
        });
        await page.goto(origin + '/');
        const mounted = await page.evaluate(async () => {
          const { loadPart } = await import('/mount.mjs');
          await loadPart(document.getElementById('host'), '/screen');
          return true;
        }).catch(() => false);
        if (!mounted) continue;
        const root = page.locator('[data-lift-root]');
        const target = root.getByRole(role, { name: label });
        if (await target.count().catch(() => 0) !== 1) continue;
        const [a, b] = await Promise.all([root.boundingBox(), target.boundingBox()]);
        if (!a || !b || Math.abs(a.width - entry.size.w) > 1 || Math.abs(a.height - entry.size.h) > 1) continue;
        const x = b.x - a.x, y = b.y - a.y;
        if (x >= 0 && y >= 0 && x + b.width <= a.width && y + b.height <= a.height) {
          entry.click = { x: x + b.width / 2, y: y + b.height / 2, box: [x, y, b.width, b.height] };
        }
      } finally { await page.close(); }
    }
  } finally { await browser.close(); }
}
