import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { brandMarkFor, importedBrandFromPng, prepareDiagramBrandMarks, renderBrandMark } from '../blueprint-lens/renderers/shared/brand-marks.mjs';
import { validateSchema } from '../blueprint-lens/renderers/shared/validator.mjs';

const skillRoot = fileURLToPath(new URL('../blueprint-lens/', import.meta.url));
const cli = path.join(skillRoot, 'bin', 'blueprint-lens.mjs');

function crc32(buffer) {
  let crc = ~0;
  for (const byte of buffer) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit += 1) crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
  }
  return ~crc >>> 0;
}

function chunk(type, data) {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([length, body, crc]);
}

// A real RGBA PNG of the given size, filled with one colour.
function png(width, height, rgba = [255, 153, 0, 255]) {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header[8] = 8; header[9] = 6;
  const row = Buffer.concat([Buffer.from([0]), Buffer.from(Array.from({ length: width }, () => rgba).flat())]);
  const pixels = zlib.deflateSync(Buffer.concat(Array.from({ length: height }, () => row)));
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', header), chunk('IDAT', pixels), chunk('IEND', Buffer.alloc(0))]);
}

function diagram(brand) {
  return {
    schema_version: 1,
    diagram_type: 'architecture',
    meta: { title: 'Imported icon', output: 'imported.html' },
    layout: { mode: 'auto' },
    components: [
      { id: 'web', type: 'frontend', label: 'Web' },
      { id: 'bucket', type: 'database', label: 'Uploads', brand },
    ],
    connections: [{ from: 'web', to: 'bucket', label: 'files' }],
  };
}

test('an imported official icon is pinned by digest, validates and renders unchanged', async () => {
  const bytes = png(48, 48);
  const brand = importedBrandFromPng(bytes, { title: 'Amazon S3', source: 'AWS Architecture Icons' });
  assert.equal(brand.image, `data:image/png;base64,${bytes.toString('base64')}`);
  assert.match(brand.sha256, /^[a-f0-9]{64}$/);
  const spec = diagram(brand);
  assert.doesNotThrow(() => validateSchema('architecture', spec));
  await prepareDiagramBrandMarks('architecture', spec);
  const mark = brandMarkFor(spec.components[1]);
  assert.equal(mark.status, 'imported');
  assert.equal(mark.title, 'Amazon S3');
  const svg = renderBrandMark(spec.components[1], { x: 0, y: 0 });
  assert.match(svg, /data-brand-status="imported"/);
  assert.ok(svg.includes(`href="${brand.image}"`), 'the PNG is embedded byte for byte');
});

test('a changed, oversized or non-PNG imported icon fails closed', async () => {
  const brand = importedBrandFromPng(png(32, 32), { title: 'Icon', source: 'Package' });
  const changed = diagram({ ...brand, image: `data:image/png;base64,${png(32, 32, [0, 0, 0, 255]).toString('base64')}` });
  await assert.rejects(prepareDiagramBrandMarks('architecture', changed), (error) => {
    assert.equal(error.blueprintLensDiagnostics[0].code, 'brand/imported-invalid');
    assert.match(error.message, /digest changed/);
    assert.match(error.blueprintLensDiagnostics[0].supportedFixes[0], /brands import/);
    return true;
  });
  assert.throws(() => importedBrandFromPng(png(600, 8), { title: 'Icon', source: 'Package' }), /600x8 px; the limit is 512/);
  assert.throws(() => importedBrandFromPng(Buffer.from('<svg/>'), { title: 'Icon', source: 'Package' }), /not a complete PNG/);
  const svgData = diagram({ ...brand, image: 'data:image/svg+xml;base64,PHN2Zy8+' });
  assert.throws(() => validateSchema('architecture', svgData), /components\/1\/brand/, 'only PNG data is accepted');
  const missingSource = diagram({ image: brand.image, sha256: brand.sha256, title: 'Icon' });
  assert.throws(() => validateSchema('architecture', missingSource), /components\/1\/brand/, 'the icon package must be named');
});

test('brands import embeds a PNG unchanged and explains its options', (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'blueprint-lens-brand-import-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const file = path.join(dir, 'icon.png');
  fs.writeFileSync(file, png(64, 64));
  const run = (...args) => spawnSync(process.execPath, [cli, 'brands', 'import', ...args], { encoding: 'utf8' });
  const ok = run(file, '--title', 'Amazon S3', '--source', 'AWS Architecture Icons', '--json');
  assert.equal(ok.status, 0, ok.stderr);
  const receipt = JSON.parse(ok.stdout);
  assert.equal(receipt.command, 'brands import');
  assert.equal(receipt.brand.image, `data:image/png;base64,${fs.readFileSync(file).toString('base64')}`);
  assert.deepEqual({ input: receipt.evidence.input, bytes: receipt.evidence.bytes }, { input: 'png', bytes: fs.statSync(file).size });
  assert.match(run(file, '--title', 'S3').stderr, /needs --title .* and --source/);
  assert.match(run(file, '--title', 'S3', '--source', 'AWS', '--size', '64').stderr, /--size applies only to SVG/);
  assert.match(run(file, '--colour', 'red').stderr, /Unknown brands import option "--colour"/);
  assert.match(run(path.join(dir, 'icon.gif'), '--title', 'S3', '--source', 'AWS').stderr, /accepts one \.png or \.svg file/);
});
