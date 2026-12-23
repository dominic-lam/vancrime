/**
 * Measures the production builds in Chrome and prints the numbers in docs/performance.md.
 *
 *   npm run bench        about a minute; opens a Chrome window with its own empty profile,
 *                        and that window takes the keyboard, so don't type meanwhile
 *   node bench/measure.mjs worker     only the real page, about 25 seconds
 *
 * Filter: from the browser's timestamp on the click or key press, to the first moment after the
 * frame in which the map, the trend and the table all show the new answer. Real input events,
 * real screen, all records loaded.
 *
 * Scroll: the longest main-thread task in each run, read from a Chrome trace.
 */
import { spawn } from 'node:child_process';
import { cpus, loadavg, release, totalmem } from 'node:os';
import { chromium } from 'playwright-core';

const RUNS = 12;
const median = (xs) => {
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};
const ms = (n) => `${n.toFixed(1)} ms`;
const summary = (xs) => `median ${ms(median(xs))}, worst ${ms(Math.max(...xs))}, ${xs.length} runs`;

async function serve(mode, port) {
  const child = spawn('npx', ['vite', 'preview', '--mode', mode, '--port', String(port), '--strictPort', '--bypass-lock'], { stdio: 'ignore', detached: true });
  const url = `http://localhost:${port}/vancrime/`;
  for (let i = 0; i < 50; i++) {
    if (await fetch(url).then((r) => r.ok, () => false)) return { url, stop: () => process.kill(-child.pid) };
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error(`No server on ${port}`);
}

/** Runs in the page. Resolves when everything on screen shows the answer to the next input. */
function watchNextAnswer() {
  const parts = ['.map-panel', '.trend-panel', '.grid'];
  const answers = () => parts.map((p) => document.querySelector(p)?.dataset.answer);
  const [before] = answers();
  for (const row of document.querySelectorAll('.ag-row')) row.dataset.old = '';
  window.answered = new Promise((resolve) => {
    let start = 0;
    const begin = (event) => (start ||= event.timeStamp);
    for (const type of ['click', 'change', 'input']) addEventListener(type, begin, { capture: true, once: true });
    const look = () => {
      const now = answers();
      const first = document.querySelector('.ag-row[row-index="0"]');
      const empty = document.querySelector('.grid .nothing');
      const tableIsNew = empty || (first && !('old' in first.dataset) && first.innerText.length > 10);
      if (start && now[0] !== before && now.every((a) => a === now[0]) && tableIsNew) {
        const painted = new MessageChannel(); // its message runs after this frame is drawn
        painted.port1.onmessage = () => resolve(performance.now() - start);
        painted.port2.postMessage(null);
      } else requestAnimationFrame(look);
    };
    requestAnimationFrame(look);
  });
}

const steps = [
  ['one type', (p) => p.click('.ranklist button:has-text("Theft from Vehicle")')],
  ['type and neighbourhood', (p) => p.selectOption('[name=neighbourhood]', { label: 'Kitsilano' })],
  ['type, neighbourhood and dates', (p) => p.selectOption('[name=from]', { label: '2015-01' })],
  ['everything again', (p) => p.click('.reset')],
  ['street text', (p) => p.fill('[name=block]', 'granville')],
  ['everything again', (p) => p.click('.reset')],
];

async function measureFilters(page, runs) {
  const times = {};
  for (let i = 0; i < runs; i++) {
    for (const [name, act] of steps) {
      await page.evaluate(watchNextAnswer);
      await act(page);
      const time = await page.evaluate(() => window.answered);
      (times[name] ??= []).push(time);
      await page.waitForTimeout(20);
    }
  }
  return times;
}

/** From the click on a column heading to the first moment after the re-sorted rows are drawn. */
async function measureSort(page, runs) {
  const times = [];
  for (let i = 0; i < runs; i++) {
    const time = page.evaluate(() => {
      for (const row of document.querySelectorAll('.ag-row')) row.dataset.old = '';
      return new Promise((resolve) => {
        let start = 0;
        addEventListener('click', (e) => (start = e.timeStamp), { capture: true, once: true });
        const look = () => {
          const first = document.querySelector('.ag-row[row-index="0"]');
          if (start && first && !('old' in first.dataset) && first.innerText.length > 10) {
            const painted = new MessageChannel();
            painted.port1.onmessage = () => resolve(performance.now() - start);
            painted.port2.postMessage(null);
          } else requestAnimationFrame(look);
        };
        requestAnimationFrame(look);
      });
    });
    await page.locator('.ag-header-cell', { hasText: 'Street block' }).click();
    times.push(await time);
  }
  return times;
}

async function measureScroll(browser, page, runs) {
  const box = await page.locator('.grid').boundingBox();
  await page.mouse.move(box.x + 300, box.y + 150);
  const kinds = {
    'wheel, about 60 rows': async () => {
      for (let i = 0; i < 24; i++) {
        await page.mouse.wheel(0, 80);
        await page.waitForTimeout(12);
      }
    },
    'scrollbar, 10 jumps across the whole table': () =>
      page.evaluate(async () => {
        const scroller = [...document.querySelectorAll('.grid *')].find(
          (e) => e.scrollHeight > 1e6 && ['auto', 'scroll'].includes(getComputedStyle(e).overflowY),
        );
        for (let i = 0; i < 10; i++) {
          scroller.scrollTop = Math.random() * scroller.scrollHeight;
          await new Promise((r) => setTimeout(r, 50));
        }
      }),
  };

  await browser.startTracing(page, {
    categories: ['devtools.timeline', 'disabled-by-default-devtools.timeline', 'blink.user_timing', 'toplevel'],
  });
  for (const [kind, act] of Object.entries(kinds)) {
    for (let i = 0; i < runs; i++) {
      await page.evaluate((n) => performance.mark(n), `start ${kind} ${i}`);
      const before = await page.locator('.position').innerText();
      await act();
      await page.waitForTimeout(80);
      if ((await page.locator('.position').innerText()) === before) throw new Error('The table did not scroll.');
      await page.evaluate((n) => performance.mark(n), `end ${kind} ${i}`);
    }
  }
  const { traceEvents } = JSON.parse((await browser.stopTracing()).toString());
  const marks = new Map(traceEvents.filter((e) => e.cat?.includes('blink.user_timing')).map((e) => [e.name, e]));
  const results = {};
  for (const kind of Object.keys(kinds)) {
    results[kind] = Array.from({ length: runs }, (_, i) => {
      const start = marks.get(`start ${kind} ${i}`);
      const end = marks.get(`end ${kind} ${i}`);
      const tasks = traceEvents.filter(
        (e) => e.ph === 'X' && /RunTask$/.test(e.name) && e.pid === start.pid && e.tid === start.tid && e.ts >= start.ts && e.ts <= end.ts,
      );
      if (tasks.length < 10) throw new Error(`Only ${tasks.length} tasks traced for ${kind}`);
      return Math.max(...tasks.map((t) => t.dur / 1000));
    });
  }
  return results;
}

async function measure(browser, name, url, runs) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 860 } });
  await page.addInitScript(() => {
    window.longTasks = [];
    new PerformanceObserver((l) => window.longTasks.push(...l.getEntries().map((e) => e.duration))).observe({ type: 'longtask', buffered: true });
  });
  await page.goto(url);
  await page.waitForSelector('.ag-row[row-index="0"]');
  const ready = await page.evaluate(() => performance.now());
  const records = await page.locator('.position').innerText();
  await page.waitForTimeout(1500); // tiles and first paint out of the way
  const loadTasks = await page.evaluate(() => window.longTasks.splice(0));
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('HeapProfiler.collectGarbage');
  const { usedSize } = await cdp.send('Runtime.getHeapUsage');

  console.log(`\n## ${name}: ${records}`);
  console.log(`records on screen after ${ms(ready)} (local files, no network)`);
  console.log(`longest main-thread task while loading: ${loadTasks.length ? ms(Math.max(...loadTasks)) : 'none over 50 ms'}`);
  console.log(`JavaScript memory held by the page itself: ${(usedSize / 1e6).toFixed(0)} MB`);
  const filters = await measureFilters(page, runs);
  const blocks = await page.evaluate(() => window.longTasks.splice(0));
  console.log(`filter to screen, all: ${summary(Object.values(filters).flat())}`);
  for (const [step, times] of Object.entries(filters)) console.log(`  ${step}: ${summary(times)}`);
  console.log(`  main-thread tasks over 50 ms while filtering: ${blocks.length}${blocks.length ? `, longest ${ms(Math.max(...blocks))}` : ''}`);
  console.log(`sort all records by street, click to screen: ${summary(await measureSort(page, runs))}`);
  for (const [kind, longest] of Object.entries(await measureScroll(browser, page, runs))) {
    console.log(`scroll, longest task per run, ${kind}: ${summary(longest)}`);
  }
  await page.close();
}

const servers = await Promise.all([serve('production', 4180), serve('naive', 4181)]);
const browser = await chromium.launch({
  channel: 'chrome',
  headless: false,
  args: ['--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding', '--window-size=1480,1000'],
});
try {
  const memory = (totalmem() / 2 ** 30).toFixed(0);
  console.log(`${cpus()[0].model}, ${memory} GB, Darwin ${release()}, Chrome ${browser.version()}, load ${loadavg()[0].toFixed(1)}`);
  await measure(browser, 'Worker and typed arrays', servers[0].url, RUNS);
  if (process.argv[2] !== 'worker') await measure(browser, 'Plain objects on the main thread', servers[1].url, 10);
} finally {
  await browser.close();
  servers.forEach((s) => s.stop());
}
