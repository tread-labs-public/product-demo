// Starts Google Chrome, or the browser CHROME names, for capture and render.
import { setTimeout as sleep } from 'node:timers/promises';
import { chromium } from 'playwright-core';

// About one start in 150, Chrome never answers its first request, however long you wait. A new one does. The last try gets
// longer, for a computer so busy that every start is slow.
const ANSWER_MS = [10_000, 20_000, 40_000];

export async function startChrome(options, { waits = ANSWER_MS, launch = (o) => chromium.launch(o) } = {}) {
  for (const ms of waits) {
    const browser = await launch({ ...(process.env.CHROME ? { executablePath: process.env.CHROME } : { channel: 'chrome' }),
      headless: true, chromiumSandbox: process.env.PRODUCT_DEMO_NO_SANDBOX !== '1', ...options });
    const answer = browser.newContext().then((c) => c.close()).then(() => true);
    if (await Promise.race([answer, sleep(ms, false, { ref: false })])) return browser;
    answer.catch(() => {});
    browser.close().catch(() => {}); // not waited for: this can hang as well, and its process ends with ours
  }
  throw new Error('Chrome started but never answered');
}
