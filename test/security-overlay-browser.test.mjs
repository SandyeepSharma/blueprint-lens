// Blueprint Lens: the Security overlay and relationship connection details in
// a real browser, including clean canonical SVG exports while the overlay is on.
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

test('the Security overlay flags plaintext sensitive traffic and exports stay clean', {
  skip: chrome ? false : 'Set BLUEPRINT_LENS_CHROME to run real-browser Security overlay checks.',
}, async (t) => {
  const scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'blueprint-lens-security-browser-'));
  t.after(() => fs.rmSync(scratch, { recursive: true, force: true }));
  const secure = path.join(scratch, 'secure.html');
  const plain = path.join(scratch, 'plain.html');
  execFileSync(process.execPath, [path.join(skillRoot, 'renderers/architecture/render-architecture.mjs'),
    path.join(skillRoot, 'examples/secure-web-app.architecture.json'), secure]);
  execFileSync(process.execPath, [path.join(skillRoot, 'renderers/architecture/render-architecture.mjs'),
    path.join(skillRoot, 'examples/web-app.architecture.json'), plain]);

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
  async function load(file) {
    const loaded = browser.cdp.waitFor('Page.loadEventFired', session);
    await send('Page.navigate', { url: pathToFileURL(file).href + '?theme=dark' });
    await loaded;
    await run('document.fonts.ready');
    await run('BlueprintLens.viewerChromeLayout.whenStable()');
  }

  await load(plain);
  assert.equal(await run(`document.getElementById('btn-security-overlay').hidden`), true, 'no security metadata, no toggle');

  await load(secure);
  assert.equal(await run(`document.getElementById('btn-security-overlay').hidden`), false);
  await run(`document.getElementById('btn-security-overlay').click()`);
  await settle();
  const opened = await run(`(() => ({
    panel: !document.getElementById('security-overlay').hidden,
    pressed: document.getElementById('btn-security-overlay').getAttribute('aria-pressed'),
    active: document.querySelector('.diagram-container > svg').getAttribute('data-security-active'),
    plaintext: document.querySelectorAll('.security-plaintext-edge').length,
    badges: document.querySelectorAll('.security-badge').length,
    coverage: document.getElementById('security-overlay-coverage').textContent,
    findings: [...document.querySelectorAll('.security-overlay-finding')].map(b => b.getAttribute('data-finding-kind')),
    analysis: BlueprintLens.securityOverlay.analyze(),
  }))()`);
  assert.equal(opened.panel, true);
  assert.equal(opened.pressed, 'true');
  assert.equal(opened.active, 'true');
  assert.equal(opened.plaintext, 1, 'the one plaintext relationship is redrawn red and dashed');
  assert.ok(opened.badges >= 4, `badges: ${opened.badges}`);
  assert.equal(opened.coverage, '9 of 9 connections declare encryption');
  assert.deepEqual(opened.findings.sort(), ['internetSensitive', 'plaintext']);
  assert.deepEqual(opened.analysis.plaintext, ['lb-to-api']);

  const exported = await run(`(async()=>{
    const original=URL.createObjectURL;let blob;URL.createObjectURL=function(v){if(v.type.startsWith('image/svg+xml'))blob=v;return original.call(URL,v);};
    try {await BlueprintLens.exportMenu.run('svg');}finally{URL.createObjectURL=original;}
    const root=new DOMParser().parseFromString(await blob.text(),'image/svg+xml').documentElement;
    return !root.hasAttribute('data-security-active') && !root.querySelector('[data-security-overlay],[data-security-flag],[data-security-edge]');
  })()`);
  assert.equal(exported, true, 'overlay state never reaches the exported SVG');

  await run(`document.querySelector('.security-overlay-finding[data-finding-kind="plaintext"]').click()`);
  await settle();
  const connection = await run(`(() => {
    const section = document.getElementById('focus-connection');
    return {
      hidden: section.hidden,
      terms: [...section.querySelectorAll('dt')].map(e => e.textContent),
      encryption: section.querySelector('dd[data-encryption]').getAttribute('data-encryption'),
      description: document.getElementById('focus-connection-description').textContent,
      relation: BlueprintLens.focus.relationship() && BlueprintLens.focus.relationship().id,
    };
  })()`);
  assert.equal(connection.relation, 'lb-to-api', 'a finding opens its relationship');
  assert.equal(connection.hidden, false);
  assert.deepEqual(connection.terms, ['Protocol', 'Port', 'Mode', 'Encryption', 'Data']);
  assert.equal(connection.encryption, 'none');
  assert.match(connection.description, /TLS terminates at the load balancer/);

  await run(`document.getElementById('security-overlay-close').click()`);
  await settle();
  const closed = await run(`({
    hidden: document.getElementById('security-overlay').hidden,
    leftovers: document.querySelectorAll('[data-security-overlay],[data-security-flag],[data-security-edge]').length,
    active: document.querySelector('.diagram-container > svg').hasAttribute('data-security-active'),
    errors: pageErrors,
  })`);
  assert.deepEqual(closed, { hidden: true, leftovers: 0, active: false, errors: [] });
});
