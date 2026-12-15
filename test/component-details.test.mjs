// Blueprint Lens: structured component details (what, why, owner, stack,
// criticality, links) for the component details panel.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { collectExplanations, normalizeComponentDetails } from '../blueprint-lens/renderers/shared/diagram-semantics.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const skillRoot = path.resolve(__dirname, '..', 'blueprint-lens');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'blueprint-lens-details-'));
test.after(() => fs.rmSync(tmp, { recursive: true, force: true }));

const CASES = {
  architecture: ['web-app.architecture.json', 'components'],
  workflow: ['agent-tool-call.workflow.json', 'nodes'],
  sequence: ['cache-miss-request.sequence.json', 'participants'],
  dataflow: ['product-analytics.dataflow.json', 'nodes'],
  lifecycle: ['agent-run.lifecycle.json', 'states'],
};

const SENTINEL = 'Quokka-basalt sentinel that must stay out of the SVG';
const DETAILS = {
  what: `${SENTINEL}: the edge gateway.`,
  why: 'One entry point for authentication and rate limits.',
  owner: 'Platform team',
  stack: ['Kong', 'Lua'],
  criticality: 'critical',
  links: [{ label: 'Runbook', href: 'https://runbooks.example.com/gateway' }],
};

function withDetails(mode, details = DETAILS, explanation) {
  const diagram = JSON.parse(fs.readFileSync(path.join(skillRoot, 'examples', CASES[mode][0]), 'utf8'));
  const node = diagram[CASES[mode][1]][0];
  node.details = details;
  if (explanation !== undefined) node.explanation = explanation;
  return { diagram, id: node.id };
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

function readerBlock(html) {
  const block = html.match(/<script id="blueprint-lens-explanations-data" type="application\/json">([\s\S]*?)<\/script>/);
  return block ? JSON.parse(block[1]) : null;
}

test('every semantic node collection accepts structured details and rejects unsafe or malformed values', () => {
  const invalid = {
    'empty object': {},
    'unknown field': { what: 'x', cost: 10 },
    'unknown criticality': { criticality: 'urgent' },
    'javascript link': { links: [{ label: 'Bad', href: 'javascript:alert(1)' }] },
    'relative link': { links: [{ label: 'Bad', href: 'runbook.html' }] },
    'link without label': { links: [{ href: 'https://example.com' }] },
    'overlong why': { why: 'x'.repeat(601) },
    'duplicate stack': { stack: ['Go', 'Go'] },
  };
  for (const mode of Object.keys(CASES)) {
    const ok = validate(mode, write(mode, withDetails(mode).diagram, 'ok'));
    assert.equal(ok.status, 0, `${mode}: ${JSON.stringify(ok.receipt).slice(0, 300)}`);
    for (const [name, details] of Object.entries(invalid)) {
      const bad = validate(mode, write(mode, withDetails(mode, details).diagram, name.replace(/\s+/g, '-')));
      assert.notEqual(bad.status, 0, `${mode}: ${name} must be rejected`);
    }
  }
});

test('details ride in the reader-only JSON block and never enter the SVG', () => {
  for (const mode of Object.keys(CASES)) {
    const { diagram, id } = withDetails(mode);
    const html = render(mode, write(mode, diagram, 'render'));
    assert.deepEqual(readerBlock(html), { [id]: { details: DETAILS } }, mode);
    const svg = html.match(/<svg\b[\s\S]*?<\/svg>/)?.[0] || '';
    assert.ok(svg.length > 0, mode);
    assert.doesNotMatch(svg, new RegExp(SENTINEL), `${mode}: details stay out of the canonical SVG`);
  }
});

test('explanation-only nodes keep the original string payload so existing artifacts are unchanged', () => {
  const nodes = [
    { id: 'a', explanation: '  Prose only.  ' },
    { id: 'b', explanation: 'Both.', details: { why: 'Because.' } },
    { id: 'c', details: { owner: 'Team C' } },
    { id: 'd' },
  ];
  assert.deepEqual(collectExplanations('architecture', { components: nodes }), {
    a: 'Prose only.',
    b: { explanation: 'Both.', details: { why: 'Because.' } },
    c: { details: { owner: 'Team C' } },
  });
  assert.equal(collectExplanations('architecture', { components: [{ id: 'd' }] }), null);
});

test('normalizeComponentDetails keeps only known, trimmed fields and http(s) links', () => {
  assert.deepEqual(normalizeComponentDetails({
    what: '  Gateway  ', why: '', owner: 7, stack: [' Go ', '', 3], criticality: 'urgent', extra: 'x',
    links: [{ label: 'Ok', href: 'https://example.com/a' }, { label: 'Js', href: 'javascript:alert(1)' }, { label: '', href: 'https://example.com' }],
  }), { what: 'Gateway', stack: ['Go'], links: [{ label: 'Ok', href: 'https://example.com/a' }] });
  for (const value of [null, undefined, 'text', [], {}, { why: '   ' }]) assert.equal(normalizeComponentDetails(value), null);
});

test('a diagram without details or explanations emits no reader block', () => {
  const diagram = JSON.parse(fs.readFileSync(path.join(skillRoot, 'examples', CASES.architecture[0]), 'utf8'));
  for (const node of diagram.components) { delete node.details; delete node.explanation; }
  assert.equal(readerBlock(render('architecture', write('architecture', diagram, 'plain'))), null);
});
