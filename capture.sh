#!/usr/bin/env bash
set -euo pipefail
PROJECT_DIR="$(cd "$(dirname "$0")" && pwd)"
cd "$PROJECT_DIR"
: "${CAPTURE_URL:?Set CAPTURE_URL to the exact preview URL}" "${CAPTURE_DIR:?Set CAPTURE_DIR for screenshot evidence}"
/usr/bin/time -p mkdir -p "$CAPTURE_DIR"
/usr/bin/time -p node <<'NODE'
const fs = require('node:fs');
const path = require('node:path');
const { createRequire } = require('node:module');
const runtime = path.join(process.env.HOME, '.local/share/omgithub-playwright');
const runtimeRequire = createRequire(path.join(runtime, 'package.json'));
const { chromium } = runtimeRequire('playwright');
const config = JSON.parse(fs.readFileSync(path.join(runtime, process.platform === 'darwin' ? 'metal.json' : 'linux.json'), 'utf8'));
if (process.platform === 'linux') process.env.DISPLAY ||= ':' + fs.readFileSync(path.join(runtime, 'display'), 'utf8').trim();
const url = process.env.CAPTURE_URL;
const output = process.env.CAPTURE_DIR;
const timed = async (label, fn) => { const start = process.hrtime.bigint(); try { return await fn(); } finally { console.log(`${label}: ${((Number(process.hrtime.bigint() - start))/1e9).toFixed(2)}s`); } };
let browser;
let exitCode = 0;
const temporary = error => Object.assign(error instanceof Error ? error : new Error(String(error)), { exitCode: 75 });
(async () => {
  try {
    browser = await timed('browser launch', () => chromium.launch({ ...config.browser.launchOptions, timeout: 30000 }).catch(error => { throw temporary(error); }));
    for (const [name, width, height] of [['desktop', 1280, 800], ['mobile', 390, 844]]) {
      const page = await timed(`${name} page setup`, () => browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 }).catch(error => { throw temporary(error); }));
      page.setDefaultTimeout(30000);
      const defects = [];
      page.on('pageerror', error => defects.push(`JavaScript error: ${error.message}`));
      page.on('console', message => { if (message.type() === 'error' && /Uncaught|SyntaxError|ReferenceError|TypeError/.test(message.text())) defects.push(`Console error: ${message.text()}`); });
      let response;
      try {
        response = await timed(`${name} navigation`, () => page.goto(url, { waitUntil: 'load', timeout: 45000 }).catch(error => { throw temporary(error); }));
      } catch (error) {
        if (error.exitCode === 75) throw error;
        throw error;
      }
      if (!response?.ok()) {
        const status = response?.status();
        throw Object.assign(new Error(`Preview returned HTTP ${status ?? 'no response'} at ${url}`), { exitCode: !response || [408, 429, 500, 502, 503, 504].includes(status) ? 75 : 1 });
      }
      await timed(`${name} render readiness`, async () => {
        await page.locator('body').waitFor({ state: 'visible' });
        await page.waitForFunction(() => document.documentElement.dataset.gameReady === 'true' && !!document.querySelector('#scene') && document.querySelector('#scene').width > 0, { timeout: 15000 });
        const startButton = page.locator('#start');
        if (await startButton.isVisible()) await startButton.click();
        await page.waitForTimeout(1200);
        const visible = await page.evaluate(() => {
          const canvas = document.querySelector('#scene');
          const c = document.createElement('canvas'); c.width = 8; c.height = 8;
          const x = c.getContext('2d'); x.drawImage(canvas, 0, 0, 8, 8);
          const data = x.getImageData(0, 0, 8, 8).data;
          return { title: document.title, game: document.documentElement.dataset.gameReady, colors: new Set(Array.from({length: 64}, (_, i) => `${data[i*4]},${data[i*4+1]},${data[i*4+2]}`)).size, start: !!document.querySelector('#start') };
        });
        if (visible.game !== 'true' || visible.colors < 4 || !visible.start || !visible.title.includes('Turbo Circuit')) throw new Error(`Rendered content check failed: ${JSON.stringify(visible)}`);
      });
      if (defects.length) throw new Error(`${name} browser reported a rendering defect: ${defects.join('; ')}`);
      await timed(`${name} screenshot`, () => page.screenshot({ path: path.join(output, `final-${name}.png`), timeout: 30000 }).catch(error => { throw temporary(error); }));
      await timed(`${name} page close`, () => page.close().catch(error => { throw temporary(error); }));
      console.log(`Captured ${name}: ${path.join(output, `final-${name}.png`)}`);
    }
  } catch (error) {
    console.error(error);
    exitCode = error.exitCode || 1;
  } finally {
    if (browser) {
      try { await timed('browser close', () => browser.close()); }
      catch (error) { console.error(error); exitCode ||= 75; }
    }
  }
  process.exitCode = exitCode;
})();
NODE
