// Blueprint Lens: relationship connection details (protocol, port, mode, auth,
// encryption, data classification) and component security metadata
// (exposure, data classification) that drive the Security overlay.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  collectConnections,
  collectExplanations,
  normalizeConnectionDetails,
  normalizeComponentDetails,
} from '../blueprint-lens/renderers/shared/diagram-semantics.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const skillRoot = path.resolve(__dirname, '..', 'blueprint-lens');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'blueprint-lens-connection-'));
test.after(() => fs.rmSync(tmp, { recursive: true, force: true }));

const CASES = {
  architecture: ['web-app.architecture.json', 'connections'],
  workflow: ['agent-tool-call.workflow.json', 'edges'],
  sequence: ['cache-miss-request.sequence.json', 'messages'],
  dataflow: ['product-analytics.dataflow.json', 'flows'],
  lifecycle: ['agent-run.lifecycle.json', 'transitions'],
};

const SENTINEL = 'Wombat-granite sentinel that must stay out of the SVG';
const CONNECTION = {
  protocol: 'gRPC',
  port: 8443,
  mode: 'sync',
  auth: 'mTLS client certificate',
  encryption: 'mtls',
  dataClassification: 'restricted',
  description: `${SENTINEL}: card tokens only.`,
};

function withConnection(mode, connection = CONNECTION, { keepId = true } = {}) {
  const diagram = JSON.parse(fs.readFileSync(path.join(skillRoot, 'examples', CASES[mode][0]), 'utf8'));
  const relationship = diagram[CASES[mode][1]][0];
  if (keepId) relationship.id = relationship.id || 'first-relationship';
  else delete relationship.id;
  relationship.connection = connection;
  return { diagram, id: relationship.id };
}

function write(mode, diagram, name) {
  const input = path.join(tmp, `${mode}-${name}.json`);
  fs.writeFileSync(input, JSON.stringify(diagram));
  return input;
}

function validate(mode, input) {
  const result = spawnSync(process.execPath, [path.join(skillRoot, 'bin/blueprint-lens.mjs'), 'validate', mode, input, '--json'], { encoding: 'utf8' });
  return { status: result.status, receipt: JSON.parse(result.stdout || '{}') };
}

function render(mode, input) {
  const output = path.join(tmp, `${path.basename(input, '.json')}.html`);
  execFileSync(process.execPath, [path.join(skillRoot, `renderers/${mode}/render-${mode}.mjs`), input, output]);
  return fs.readFileSync(output, 'utf8');
}

function connectionsBlock(html) {
  const block = html.match(/<script id="blueprint-lens-connections-data" type="application\/json">([\s\S]*?)<\/script>/);
  return block ? JSON.parse(block[1]) : null;
}

test('every relationship collection accepts connection details and rejects malformed values', () => {
  const invalid = {
    'empty object': {},
    'unknown field': { protocol: 'HTTP', latency: 5 },
    'unknown encryption': { encryption: 'ssl' },
    'unknown mode': { mode: 'stream' },
    'unknown classification': { dataClassification: 'secret' },
    'port out of range': { port: 70000 },
    'fractional port': { port: 80.5 },
    'overlong protocol': { protocol: 'x'.repeat(41) },
  };
  for (const mode of Object.keys(CASES)) {
    const ok = validate(mode, write(mode, withConnection(mode).diagram, 'ok'));
    assert.equal(ok.status, 0, `${mode}: ${JSON.stringify(ok.receipt).slice(0, 400)}`);
    for (const [name, connection] of Object.entries(invalid)) {
      const bad = validate(mode, write(mode, withConnection(mode, connection).diagram, name.replace(/\s+/g, '-')));
      assert.notEqual(bad.status, 0, `${mode}: ${name} must be rejected`);
    }
  }
});

test('a connection requires a relationship id so the Viewer can resolve it', () => {
  for (const mode of Object.keys(CASES)) {
    const result = validate(mode, write(mode, withConnection(mode, CONNECTION, { keepId: false }).diagram, 'no-id'));
    assert.notEqual(result.status, 0, mode);
    assert.match(JSON.stringify(result.receipt), /connection\/missing-id|requires .*\/id/, mode);
  }
});

test('connection details ride in their own reader-only block and never enter the SVG', () => {
  for (const mode of Object.keys(CASES)) {
    const { diagram, id } = withConnection(mode);
    const html = render(mode, write(mode, diagram, 'render'));
    assert.deepEqual(connectionsBlock(html), { [id]: CONNECTION }, mode);
    const svg = html.match(/<svg\b[\s\S]*?<\/svg>/)?.[0] || '';
    assert.ok(svg.length > 0, mode);
    assert.doesNotMatch(svg, new RegExp(SENTINEL), `${mode}: connection details stay out of the canonical SVG`);
  }
});

test('documents without connection details emit no connections block', () => {
  const diagram = JSON.parse(fs.readFileSync(path.join(skillRoot, 'examples', CASES.architecture[0]), 'utf8'));
  assert.equal(connectionsBlock(render('architecture', write('architecture', diagram, 'plain'))), null);
});

test('normalizeConnectionDetails keeps only known, trimmed, in-range fields', () => {
  assert.deepEqual(normalizeConnectionDetails({
    protocol: '  HTTPS ', port: 443, mode: 'async', auth: '', encryption: 'ssl', dataClassification: 'internal', extra: 1,
  }), { protocol: 'HTTPS', port: 443, mode: 'async', dataClassification: 'internal' });
  assert.deepEqual(normalizeConnectionDetails({ port: 0, encryption: 'none' }), { encryption: 'none' });
  for (const value of [null, undefined, 'text', [], {}, { port: 99999 }]) assert.equal(normalizeConnectionDetails(value), null);
  assert.deepEqual(collectConnections('architecture', { connections: [
    { id: 'a', from: 'x', to: 'y', connection: { encryption: 'tls' } },
    { from: 'x', to: 'y', connection: { encryption: 'none' } },
    { id: 'c', from: 'x', to: 'y' },
  ] }), { a: { encryption: 'tls' } });
  assert.equal(collectConnections('erd', { relationships: [] }), null);
});

test('component details carry exposure and data classification for the Security overlay', () => {
  assert.deepEqual(normalizeComponentDetails({ exposure: 'internet', dataClassification: 'restricted' }),
    { exposure: 'internet', dataClassification: 'restricted' });
  assert.equal(normalizeComponentDetails({ exposure: 'public', dataClassification: 'secret' }), null);
  assert.deepEqual(collectExplanations('architecture', { components: [{ id: 'db', details: { dataClassification: 'confidential' } }] }),
    { db: { details: { dataClassification: 'confidential' } } });
  const diagram = JSON.parse(fs.readFileSync(path.join(skillRoot, 'examples', CASES.architecture[0]), 'utf8'));
  diagram.components[0].details = { exposure: 'everywhere' };
  assert.notEqual(validate('architecture', write('architecture', diagram, 'bad-exposure')).status, 0);
});

test('the bundled security example validates and declares encryption on every connection', () => {
  const file = path.join(skillRoot, 'examples', 'secure-web-app.architecture.json');
  assert.equal(validate('architecture', file).status, 0);
  const diagram = JSON.parse(fs.readFileSync(file, 'utf8'));
  assert.ok(diagram.connections.every((connection) => connection.connection?.encryption), 'every connection declares encryption');
  assert.ok(diagram.connections.some((connection) => connection.connection.encryption === 'none'), 'the example demonstrates a plaintext finding');
  assert.ok(diagram.components.every((component) => component.details?.exposure && component.details?.dataClassification));
});

test('SKILL.md documents connection details and the Security overlay', () => {
  const skill = fs.readFileSync(path.join(skillRoot, 'SKILL.md'), 'utf8');
  assert.match(skill, /`connection`/);
  assert.match(skill, /Security overlay/);
  assert.match(skill, /`exposure`/);
});
