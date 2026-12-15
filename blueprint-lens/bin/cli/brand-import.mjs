// Blueprint Lens: `brands import` turns one official icon file (for example
// from the AWS or Azure architecture icon packages, downloaded by the author
// under the owner's terms) into a digest-pinned brand value. A PNG is used
// byte for byte. An SVG is drawn once at a fixed size in headless Chrome as an
// <img>, which never runs scripts, and the resulting PNG is embedded: the
// icon's artwork is scaled, never edited.
import fs from 'node:fs';
import path from 'node:path';
import { importedBrandFromPng } from '../../renderers/shared/brand-marks.mjs';

const MAX_SVG_BYTES = 1024 * 1024;
const DEFAULT_SVG_SIZE = 64;

export async function rasterizeSvgIcon(svg, size) {
  const { ChromeVisualBrowser, findChrome } = await import('../visual-check.mjs');
  const chrome = findChrome();
  if (!chrome) throw new Error('importing an SVG needs Chrome or Chromium; set BLUEPRINT_LENS_CHROME, or import the PNG variant from the icon package');
  const browser = new ChromeVisualBrowser(chrome);
  try {
    const session = await browser.sessionPromise;
    const send = (method, params = {}) => browser.cdp.send(method, params, session);
    await send('Emulation.setDeviceMetricsOverride', { width: size, height: size, deviceScaleFactor: 1, mobile: false });
    await send('Emulation.setDefaultBackgroundColorOverride', { color: { r: 0, g: 0, b: 0, a: 0 } });
    const source = `data:image/svg+xml;base64,${svg.toString('base64')}`;
    const page = `<!DOCTYPE html><html><head><style>html,body{margin:0;background:transparent}img{display:block;width:${size}px;height:${size}px;object-fit:contain}</style></head><body><img alt="" src="${source}"></body></html>`;
    const loaded = browser.cdp.waitFor('Page.loadEventFired', session);
    await send('Page.navigate', { url: `data:text/html;base64,${Buffer.from(page).toString('base64')}` });
    await loaded;
    const ready = await send('Runtime.evaluate', {
      expression: 'new Promise(r => { const i = document.images[0]; const done = () => r(i.naturalWidth > 0); i.complete ? done() : (i.onload = done, i.onerror = () => r(false)); })',
      awaitPromise: true, returnByValue: true,
    });
    if (ready.result?.value !== true) throw new Error('Chrome could not draw this SVG');
    const shot = await send('Page.captureScreenshot', { format: 'png', clip: { x: 0, y: 0, width: size, height: size, scale: 1 } });
    return Buffer.from(shot.data, 'base64');
  } finally {
    browser.close();
  }
}

export async function importBrandIcon(file, { title, source, size } = {}) {
  if (!title || !source) throw new Error('brand import needs --title (what the icon shows) and --source (the icon package, for example "AWS Architecture Icons")');
  for (const [name, value, limit] of [['title', title, 80], ['source', source, 120]]) {
    if (/[\r\n]/.test(value) || value.length > limit) throw new Error(`--${name} must be one line of at most ${limit} characters`);
  }
  const extension = path.extname(file).toLowerCase();
  if (extension !== '.png' && extension !== '.svg') throw new Error('brand import accepts one .png or .svg file');
  const stat = fs.statSync(file);
  if (!stat.isFile()) throw new Error(`${file} is not a file`);
  if (extension === '.svg') {
    if (stat.size > MAX_SVG_BYTES) throw new Error(`the SVG is ${stat.size} bytes; the limit is ${MAX_SVG_BYTES}`);
    const pixels = size ?? DEFAULT_SVG_SIZE;
    if (!Number.isInteger(pixels) || pixels < 16 || pixels > 256) throw new Error('--size must be a whole number of pixels from 16 to 256');
    const png = await rasterizeSvgIcon(fs.readFileSync(file), pixels);
    return { brand: importedBrandFromPng(png, { title, source }), evidence: { input: 'svg', drawnAtPx: pixels } };
  }
  if (size !== undefined) throw new Error('--size applies only to SVG files; a PNG is embedded unchanged');
  return { brand: importedBrandFromPng(fs.readFileSync(file), { title, source }), evidence: { input: 'png' } };
}
