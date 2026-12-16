import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { C4_SLOTS, buildWorkspace, nodeIdsInArtifact, validateWorkspace } from '../blueprint-lens/c4/workspace.mjs';

const skillRoot = fileURLToPath(new URL('../blueprint-lens/', import.meta.url));
const exampleDir = path.join(skillRoot, 'examples', 'c4-checkout');
const cli = path.join(skillRoot, 'bin', 'blueprint-lens.mjs');

function fixture(t, mutate) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'blueprint-lens-c4-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  for (const file of fs.readdirSync(exampleDir)) fs.copyFileSync(path.join(exampleDir, file), path.join(dir, file));
  const manifestPath = path.join(dir, 'workspace.json');
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  manifest.meta.output = 'out/workspace.html';
  mutate?.(manifest);
  fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2));
  return { dir, manifestPath, manifest };
}

// Stands in for the per-view finalize run: writes a small Viewer-like page whose
// boxes are the candidate's component or participant ids.
function stubFinalize(calls, { fail } = {}) {
  return async ({ type, candidate, output, viewQuality, view }) => {
    calls.push({ type, view: view.id, viewQuality });
    if (fail === view.id) return { status: 1, receipt: { ok: false, failedStage: 'validate', gates: { validate: 'fail' }, diagnostics: [{ code: 'x', message: 'bad' }] } };
    const spec = JSON.parse(fs.readFileSync(candidate, 'utf8'));
    const ids = (spec.components || spec.participants || []).map((item) => item.id);
    fs.writeFileSync(output, `<!DOCTYPE html><html><body><svg>${ids.map((id) => `<g data-node-id="${id}"></g>`).join('')}</svg></body></html>`);
    return { status: 0, receipt: { ok: true, gates: { validate: 'pass', deliver: 'pass', check: 'pass', 'browser-check': 'pass' } } };
  };
}

function payloadOf(html) {
  const match = html.match(/<script type="application\/json" id="blueprint-lens-c4-data">([\s\S]*?)<\/script>/);
  assert.ok(match, 'workspace payload script');
  return JSON.parse(match[1]);
}

test('the shipped example workspace validates against its own candidates', () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(exampleDir, 'workspace.json'), 'utf8'));
  assert.deepEqual(validateWorkspace(manifest, { manifestDir: exampleDir }), []);
  assert.deepEqual(C4_SLOTS.map((slot) => slot.id), ['context', 'containers', 'components', 'code', 'overview', 'deployment', 'dynamic', 'landscape']);
  assert.deepEqual(C4_SLOTS.filter((slot) => slot.level).map((slot) => slot.level), ['L1', 'L2', 'L3', 'L4']);
});

test('workspace validation names the field and the fix for each authoring mistake', (t) => {
  const { dir, manifest } = fixture(t);
  const codes = (mutate) => {
    const copy = structuredClone(manifest);
    mutate(copy);
    return validateWorkspace(copy, { manifestDir: dir }).map((item) => item.code);
  };
  assert.deepEqual(codes((m) => { m.views[0].type = 'sequence'; }), ['c4/view-type', 'c4/candidate-type']);
  assert.deepEqual(codes((m) => { m.views[1].id = 'context'; }), ['c4/duplicate-view', 'c4/zoom-target']);
  assert.deepEqual(codes((m) => { m.views[0].zoom[0].view = 'nowhere'; }), ['c4/zoom-target']);
  assert.deepEqual(codes((m) => { m.views[0].zoom[0].view = 'context'; }), ['c4/zoom-self']);
  assert.deepEqual(codes((m) => { m.views[1].slot = 'context'; m.views[1].zoom = []; }), ['c4/single-view-slot']);
  assert.deepEqual(codes((m) => { m.views[4].slot = 'overview'; }), ['c4/view-type']);
  assert.deepEqual(codes((m) => { m.views.push({ ...m.views[3], id: 'overview-2', zoom: [] }); }), []);
  assert.deepEqual(codes((m) => { m.views[2].candidate = 'missing.json'; }), ['c4/candidate-missing']);
  assert.deepEqual(codes((m) => { m.views[2].slot = 'attic'; }), ['c4/view-slot']);
  assert.deepEqual(codes((m) => { m.views[3].colour = 'red'; }), ['c4/unknown-field']);
  assert.deepEqual(codes((m) => { m.meta.output = '../escape.html'; }), ['c4/meta-output']);
  assert.deepEqual(codes((m) => { m.pending = [{ slot: 'code', label: '', prompt: 'x' }]; }), ['c4/pending-item']);
  assert.deepEqual(codes((m) => { m.diagram_type = 'architecture'; }), ['c4/diagram-type']);
  const fix = validateWorkspace({ ...structuredClone(manifest), views: [] }, { manifestDir: dir })[0];
  assert.equal(fix.code, 'c4/views');
  assert.ok(fix.supportedFixes.length > 0);
});

test('a workspace bundles every finalized view, its zoom links and prompts for empty tabs', async (t) => {
  const { dir, manifestPath } = fixture(t);
  const calls = [];
  const receipt = await buildWorkspace({ manifestPath, cwd: dir, finalizeView: stubFinalize(calls) });
  assert.equal(receipt.ok, true, JSON.stringify(receipt.diagnostics));
  assert.deepEqual(calls.map((call) => call.view), ['context', 'containers', 'checkout-api', 'overview', 'place-order']);
  assert.ok(calls.every((call) => call.viewQuality === 'showcase'));
  assert.deepEqual(receipt.filledTabs, ['context', 'containers', 'components', 'overview', 'dynamic']);
  assert.deepEqual(receipt.emptyTabs, ['code', 'deployment', 'landscape']);
  const output = path.join(dir, 'out', 'workspace.html');
  assert.equal(receipt.artifact.path, output);
  assert.ok(fs.existsSync(path.join(dir, 'out', 'workspace.c4-receipt.json')));
  const html = fs.readFileSync(output, 'utf8');
  assert.match(html, /data-blueprint-lens-artifact="c4-workspace"/);
  const payload = payloadOf(html);
  assert.equal(payload.system, 'Checkout Platform');
  assert.equal(payload.views.length, 5);
  assert.deepEqual(payload.views.find((view) => view.id === 'overview').zoom, [{ node: 'checkout', view: 'checkout-api' }]);
  assert.equal(payload.slots.find((slot) => slot.id === 'overview').level, null);
  const containers = payload.views.find((view) => view.id === 'containers');
  assert.deepEqual(containers.zoom, [{ node: 'checkout', view: 'checkout-api' }]);
  const inflated = zlib.gunzipSync(Buffer.from(containers.htmlGzip, 'base64')).toString('utf8');
  assert.equal(inflated, fs.readFileSync(path.join(dir, 'out', 'workspace.views', 'containers.html'), 'utf8'));
  assert.ok(nodeIdsInArtifact(inflated).has('checkout'));
  const code = payload.slots.find((slot) => slot.id === 'code');
  assert.match(code.prompt, /L4 code view/);
  assert.match(code.prompt, /workspace\.json/);
  assert.equal(payload.pending[0].slot, 'code');
});

test('rebuilding a workspace replaces each view and its earlier browser evidence', async (t) => {
  const { dir, manifestPath } = fixture(t);
  const stub = stubFinalize([]);
  // Like the real browser-check, refuse to run over evidence a previous run left behind.
  const strict = async (args) => {
    const evidence = args.output.replace(/\.html$/, '.browser-check.json');
    if (fs.existsSync(evidence)) return { status: 1, receipt: { ok: false, failedStage: 'browser-check' } };
    const result = await stub(args);
    fs.writeFileSync(evidence, '{}');
    return result;
  };
  const viewsDir = path.join(dir, 'out', 'workspace.views');
  fs.mkdirSync(viewsDir, { recursive: true });
  fs.writeFileSync(path.join(viewsDir, 'notes.txt'), 'kept');
  assert.equal((await buildWorkspace({ manifestPath, cwd: dir, finalizeView: strict })).ok, true);
  const again = await buildWorkspace({ manifestPath, cwd: dir, finalizeView: strict });
  assert.equal(again.ok, true, JSON.stringify(again.diagnostics));
  assert.equal(fs.readFileSync(path.join(viewsDir, 'notes.txt'), 'utf8'), 'kept');
});

test('a zoom link to a box that is not in the rendered view fails the consistency stage', async (t) => {
  const { dir, manifestPath } = fixture(t, (manifest) => { manifest.views[1].zoom = [{ node: 'ghost', view: 'checkout-api' }]; });
  const receipt = await buildWorkspace({ manifestPath, cwd: dir, finalizeView: stubFinalize([]) });
  assert.equal(receipt.ok, false);
  assert.equal(receipt.failedStage, 'consistency');
  assert.equal(receipt.diagnostics[0].code, 'c4/zoom-node');
  assert.match(receipt.diagnostics[0].supportedFixes[0], /checkout/);
  assert.equal(fs.existsSync(path.join(dir, 'out', 'workspace.html')), false);
});

test('a view that fails finalize stops the workspace and names that view', async (t) => {
  const { dir, manifestPath } = fixture(t);
  const calls = [];
  const receipt = await buildWorkspace({ manifestPath, cwd: dir, finalizeView: stubFinalize(calls, { fail: 'containers' }) });
  assert.equal(receipt.ok, false);
  assert.equal(receipt.failedStage, 'view');
  assert.equal(receipt.failedView, 'containers');
  assert.equal(receipt.viewReceipt.failedStage, 'validate');
  assert.deepEqual(calls.map((call) => call.view), ['context', 'containers']);
});

test('authored text cannot break out of the workspace page scripts', async (t) => {
  const { dir, manifestPath } = fixture(t, (manifest) => {
    manifest.meta.title = 'Shop </script><script>alert(1)</script>';
    manifest.views[0].label = '</script><img src=x onerror=alert(2)>';
  });
  const receipt = await buildWorkspace({ manifestPath, cwd: dir, finalizeView: stubFinalize([]) });
  assert.equal(receipt.ok, true);
  const html = fs.readFileSync(receipt.artifact.path, 'utf8');
  assert.equal((html.match(/<script>alert/g) || []).length, 0);
  assert.equal(payloadOf(html).views[0].label, '</script><img src=x onerror=alert(2)>');
  assert.match(html, /<title>Shop &lt;\/script&gt;/);
});

test('finalize c4 explains its usage and rejects unknown options', () => {
  const missing = spawnSync(process.execPath, [cli, 'finalize', 'c4'], { encoding: 'utf8' });
  assert.equal(missing.status, 1);
  assert.match(missing.stderr, /finalize c4 <workspace\.json>/);
  const unknown = spawnSync(process.execPath, [cli, 'finalize', 'c4', 'w.json', '--fast'], { encoding: 'utf8' });
  assert.equal(unknown.status, 1);
  assert.match(unknown.stderr, /Unknown finalize c4 option "--fast"/);
  const invalid = spawnSync(process.execPath, [cli, 'finalize', 'c4', path.join(exampleDir, 'missing.json'), '--json'], { encoding: 'utf8' });
  assert.equal(invalid.status, 1);
  assert.equal(JSON.parse(invalid.stdout).failedStage, 'validate');
});
