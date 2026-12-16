import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { ChromeVisualBrowser, findChrome } from '../blueprint-lens/bin/visual-check.mjs';

const skillRoot = fileURLToPath(new URL('../blueprint-lens/', import.meta.url));
const chrome = process.env.BLUEPRINT_LENS_CHROME ? findChrome() : null;

test('the C4 workspace opens verified views in tabs, zooms between levels and offers prompts for empty tabs', {
  skip: chrome ? false : 'Set BLUEPRINT_LENS_CHROME to build and open a real C4 workspace.',
  timeout: 240000,
}, async (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'blueprint-lens-c4-browser-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const output = path.join(root, 'workspace.html');
  const receipt = JSON.parse(execFileSync(process.execPath, [
    path.join(skillRoot, 'bin', 'blueprint-lens.mjs'), 'finalize', 'c4',
    path.join(skillRoot, 'examples', 'c4-checkout', 'workspace.json'), output, '--json',
  ], { encoding: 'utf8', cwd: root }));
  assert.equal(receipt.ok, true);
  for (const view of receipt.views) assert.deepEqual(view.gates, { validate: 'pass', deliver: 'pass', check: 'pass', 'browser-check': 'pass' }, view.id);

  const browser = new ChromeVisualBrowser(chrome);
  t.after(() => browser.close());
  const session = await browser.sessionPromise;
  const send = (method, params = {}) => browser.cdp.send(method, params, session);
  await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 900, deviceScaleFactor: 1, mobile: false });
  await send('Runtime.enable');
  const errors = [];
  browser.cdp.on?.('Runtime.exceptionThrown', (event) => errors.push(event.exceptionDetails?.text));
  const run = async (expression) => {
    const result = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    assert.equal(result.exceptionDetails, undefined, result.exceptionDetails?.exception?.description);
    return result.result?.value;
  };
  const until = async (expression, label) => {
    for (let attempt = 0; attempt < 150; attempt += 1) {
      if (await run(expression)) return;
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    assert.fail(`timed out waiting for ${label}`);
  };
  const loaded = browser.cdp.waitFor('Page.loadEventFired', session);
  await send('Page.navigate', { url: pathToFileURL(output).href });
  await loaded;

  await until('document.documentElement.dataset.ready === "true"', 'workspace script');
  assert.equal(await run('document.querySelector("[role=tab][aria-selected=true]").dataset.slot'), 'containers');
  assert.deepEqual(await run('[...document.querySelectorAll("[role=tab]")].map(tab => tab.dataset.slot + ":" + tab.dataset.empty)'), [
    'context:false', 'containers:false', 'components:false', 'code:true', 'overview:false', 'deployment:true', 'dynamic:false', 'landscape:true',
  ]);
  await until('document.querySelector("iframe[data-view=containers]")?.dataset.ready === "true"', 'containers view');
  assert.equal(await run('document.querySelector("iframe[data-view=containers]").getAttribute("sandbox").includes("allow-same-origin")'), false);

  await run('document.querySelector("[data-zoom-view=checkout-api]").click()');
  await until('document.querySelector("iframe[data-view=checkout-api]")?.dataset.ready === "true"', 'components view');
  assert.equal(await run('location.hash'), '#view=checkout-api');
  assert.equal(await run('document.querySelector("[role=tab][aria-selected=true]").dataset.slot'), 'components');
  assert.match(await run('document.querySelector(".ws-trail").textContent'), /L2 · Checkout Platform.*L3 · Checkout API/);
  assert.equal(await run('document.querySelector("iframe[data-view=containers]").hidden'), true);

  await run('document.querySelector(".ws-crumb").click()');
  assert.equal(await run('location.hash'), '#view=containers');

  await run('document.getElementById("tab-overview").click()');
  await until('document.querySelector("iframe[data-view=overview]")?.dataset.ready === "true"', 'overview view');
  assert.equal(await run('document.querySelector("[role=tab][aria-selected=true]").dataset.slot'), 'overview');
  await run('document.querySelector("[data-zoom-view=checkout-api]").click()');
  await until('document.querySelector("iframe[data-view=checkout-api]")?.dataset.ready === "true"', 'components view from overview');
  assert.equal(await run('location.hash'), '#view=checkout-api');

  await run('document.getElementById("tab-landscape").click()');
  assert.equal(await run('document.getElementById("ws-empty-title").textContent'), 'Landscape');
  assert.match(await run('document.querySelector(".ws-prompt-text").textContent'), /landscape view around Checkout Platform.*workspace\.json/);
  assert.equal(await run('[...document.querySelectorAll("iframe")].every(frame => frame.hidden)'), true);

  await run('document.getElementById("tab-code").click()');
  assert.match(await run('document.querySelector(".ws-prompt-label").textContent'), /Order service/);

  await run('document.getElementById("ws-theme").click()');
  const theme = await run('document.documentElement.dataset.theme');
  assert.ok(['light', 'dark'].includes(theme));
  assert.deepEqual(errors.filter(Boolean), []);
});
