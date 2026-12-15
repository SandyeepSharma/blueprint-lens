// Blueprint Lens: selecting a component with structured details opens the
// component details panel straight away, in a real browser.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { findChrome } from '../blueprint-lens/bin/visual-check.mjs';
import { desktopBrowser } from './helpers/desktop-browser.mjs';

const skillRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'blueprint-lens');
const chrome = process.env.BLUEPRINT_LENS_CHROME ? findChrome() : null;

test('clicking a component with details opens the details panel without taking keyboard focus', {
  skip: chrome ? false : 'Set BLUEPRINT_LENS_CHROME to run real-browser component details checks.',
}, async (t) => {
  const scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'blueprint-lens-details-browser-'));
  t.after(() => fs.rmSync(scratch, { recursive: true, force: true }));
  const diagram = JSON.parse(fs.readFileSync(path.join(skillRoot, 'examples/web-app.architecture.json'), 'utf8'));
  const users = diagram.components.find((c) => c.id === 'users');
  users.explanation = 'Supplementary prose shown as notes.';
  users.details = {
    what: 'Everyone who uses the web app.',
    why: 'The system exists to serve them.',
    owner: 'Product team',
    stack: ['Browser', 'Mobile'],
    criticality: 'high',
    links: [{ label: 'Personas', href: 'https://example.com/personas' }],
  };
  const input = path.join(scratch, 'details.json');
  const output = path.join(scratch, 'details.html');
  fs.writeFileSync(input, JSON.stringify(diagram));
  execFileSync(process.execPath, [path.join(skillRoot, 'renderers/architecture/render-architecture.mjs'), input, output]);

  const browser = desktopBrowser(chrome);
  t.after(() => browser.close());
  const session = await browser.sessionPromise;
  const send = (method, params = {}) => browser.cdp.send(method, params, session);
  const run = async (expression) => {
    const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    assert.equal(r.exceptionDetails, undefined, r.exceptionDetails?.exception?.description);
    return r.result?.value;
  };
  const settle = () => run('new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))');
  await send('Page.addScriptToEvaluateOnNewDocument', { source: `window.pageErrors=[];addEventListener('error',e=>pageErrors.push(e.message));` });
  await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  await send('Emulation.setFocusEmulationEnabled', { enabled: true });
  const loaded = browser.cdp.waitFor('Page.loadEventFired', session);
  await send('Page.navigate', { url: pathToFileURL(output).href + '?theme=dark' });
  await loaded;
  await run('document.fonts.ready');
  await run('BlueprintLens.viewerChromeLayout.whenStable()');

  async function clickAt(selector) {
    const point = await run(`(() => { const r = document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`);
    assert.ok(point.x > 0 && point.y > 0, JSON.stringify(point));
    await send('Input.dispatchMouseEvent', { type: 'mouseMoved', ...point });
    await send('Input.dispatchMouseEvent', { type: 'mousePressed', ...point, button: 'left', buttons: 1, clickCount: 1 });
    await send('Input.dispatchMouseEvent', { type: 'mouseReleased', ...point, button: 'left', buttons: 0, clickCount: 1 });
    await settle();
  }
  const state = () => run(`(() => {
    const face = document.getElementById('focus-explanation');
    const link = face.querySelector('.semantic-passport-details-links a');
    return {
      active: BlueprintLens.focus.active(), explaining: BlueprintLens.focus.explaining(),
      eyebrow: document.getElementById('focus-explanation-eyebrow').textContent,
      title: document.getElementById('focus-explanation-title').textContent,
      labels: [...face.querySelectorAll('.semantic-passport-details-label')].map(e => e.textContent),
      badge: (face.querySelector('.semantic-passport-details-criticality') || {}).textContent || null,
      level: (face.querySelector('.semantic-passport-details-criticality') || { getAttribute: () => null }).getAttribute('data-level'),
      stack: [...face.querySelectorAll('.semantic-passport-details-stack li')].map(e => e.textContent),
      link: link ? { text: link.textContent, href: link.href, target: link.target, rel: link.rel } : null,
      explainHidden: document.getElementById('btn-focus-explain').hidden,
      focusOnPanel: !!(document.activeElement && document.activeElement.closest && document.activeElement.closest('#focus-explanation')),
      errors: pageErrors,
    };
  })()`);

  await clickAt('[data-node-id="users"]');
  const opened = await state();
  assert.equal(opened.active, 'users');
  assert.equal(opened.explaining, true, 'selecting a component with details opens the panel');
  assert.equal(opened.eyebrow, 'Component details');
  assert.equal(opened.title, 'Users');
  assert.deepEqual(opened.labels, ['What it is', "Why it's here", 'Owner', 'Tech stack', 'Links', 'Notes']);
  assert.equal(opened.badge, 'Criticality: High');
  assert.equal(opened.level, 'high');
  assert.deepEqual(opened.stack, ['Browser', 'Mobile']);
  assert.deepEqual(opened.link, { text: 'Personas', href: 'https://example.com/personas', target: '_blank', rel: 'noopener noreferrer' });
  assert.equal(opened.explainHidden, false);
  assert.equal(opened.focusOnPanel, false, 'auto-open leaves keyboard focus on the diagram');
  if (process.env.BLUEPRINT_LENS_TEST_EVIDENCE_DIR) {
    fs.mkdirSync(process.env.BLUEPRINT_LENS_TEST_EVIDENCE_DIR, { recursive: true });
    const capture = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
    fs.writeFileSync(path.join(process.env.BLUEPRINT_LENS_TEST_EVIDENCE_DIR, 'component-details-1440x900.png'), Buffer.from(capture.data, 'base64'));
  }

  const svg = await run(`document.querySelector('.diagram-container > svg').outerHTML`);
  assert.doesNotMatch(svg, /Everyone who uses the web app/, 'details stay outside the canonical SVG');

  await clickAt('#focus-explanation-back');
  const back = await state();
  assert.equal(back.explaining, false, 'Back returns to the passport');
  assert.equal(back.active, 'users');

  await clickAt('#btn-focus-explain');
  assert.equal((await state()).explaining, true, 'Explain reopens the details panel');

  await clickAt('[data-node-id="cdn"]');
  const plain = await state();
  assert.equal(plain.active, 'cdn');
  assert.equal(plain.explaining, false, 'a component without details keeps the plain passport');
  assert.equal(plain.explainHidden, true);
  assert.deepEqual(plain.errors, []);
});
