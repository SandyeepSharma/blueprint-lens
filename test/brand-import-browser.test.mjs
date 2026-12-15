import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { findChrome } from '../blueprint-lens/bin/visual-check.mjs';

const cli = fileURLToPath(new URL('../blueprint-lens/bin/blueprint-lens.mjs', import.meta.url));
const chrome = process.env.BLUEPRINT_LENS_CHROME ? findChrome() : null;

test('brands import draws an official SVG icon once in Chrome and embeds the PNG', {
  skip: chrome ? false : 'Set BLUEPRINT_LENS_CHROME to draw an SVG icon in a real browser.',
  timeout: 60000,
}, (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'blueprint-lens-brand-import-svg-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const file = path.join(dir, 'icon.svg');
  // A script inside the SVG must not run: the icon is drawn as an <img>.
  fs.writeFileSync(file, '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><rect width="10" height="10" fill="#0078d4"/><script>document.title="ran"</script></svg>');
  const run = (...args) => spawnSync(process.execPath, [cli, 'brands', 'import', file, '--title', 'Azure Storage', '--source', 'Azure architecture icons', '--json', ...args], { encoding: 'utf8' });
  const result = run('--size', '32');
  assert.equal(result.status, 0, result.stderr);
  const receipt = JSON.parse(result.stdout);
  assert.deepEqual({ input: receipt.evidence.input, drawnAtPx: receipt.evidence.drawnAtPx }, { input: 'svg', drawnAtPx: 32 });
  const png = Buffer.from(receipt.brand.image.split(',')[1], 'base64');
  assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [32, 32]);
  assert.equal(receipt.brand.source, 'Azure architecture icons');
  assert.match(run('--size', '9').stderr, /--size must be a whole number of pixels from 16 to 256/);
});
