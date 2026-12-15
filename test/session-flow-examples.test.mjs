// Blueprint Lens: session flow examples (OIDC login, refresh and logout as a
// sequence, and the session state machine as a lifecycle).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..');
const skillRoot = path.join(repoRoot, 'blueprint-lens');
const cli = path.join(skillRoot, 'bin', 'blueprint-lens.mjs');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'blueprint-lens-session-'));
test.after(() => fs.rmSync(tmp, { recursive: true, force: true }));

const EXAMPLES = [
  ['sequence', 'oidc-session.sequence.json'],
  ['lifecycle', 'session-states.lifecycle.json'],
];

for (const [type, file] of EXAMPLES) {
  test(`${file} validates and renders`, () => {
    const input = path.join(skillRoot, 'examples', file);
    const validate = spawnSync(process.execPath, [cli, 'validate', type, input, '--json'], { encoding: 'utf8' });
    assert.equal(validate.status, 0, validate.stdout + validate.stderr);
    assert.equal(JSON.parse(validate.stdout).ok, true);
    const output = path.join(tmp, file.replace(/\.json$/, '.html'));
    const render = spawnSync(process.execPath, [cli, 'render', type, input, output, '--quality', 'showcase'], { encoding: 'utf8' });
    assert.equal(render.status, 0, render.stderr);
    assert.match(fs.readFileSync(output, 'utf8'), /<svg/);
  });
}

test('the OIDC example covers every session phase', () => {
  const diagram = JSON.parse(fs.readFileSync(path.join(skillRoot, 'examples', 'oidc-session.sequence.json'), 'utf8'));
  const labels = diagram.segments.map((segment) => segment.label.toLowerCase());
  for (const phase of ['login', 'authenticated', 'refresh', 'logout']) {
    assert.ok(labels.some((label) => label.includes(phase)), `missing ${phase} phase`);
  }
  assert.ok(diagram.messages.some((message) => message.variant === 'security'));
});

test('the session lifecycle has explicit terminal states', () => {
  const diagram = JSON.parse(fs.readFileSync(path.join(skillRoot, 'examples', 'session-states.lifecycle.json'), 'utf8'));
  const ids = new Set(diagram.states.map((state) => state.id));
  for (const id of ['anonymous', 'active', 'refreshing', 'logged_out', 'expired', 'revoked']) assert.ok(ids.has(id), id);
});

test('SKILL.md routes session flows to the examples', () => {
  const skill = fs.readFileSync(path.join(skillRoot, 'SKILL.md'), 'utf8');
  assert.match(skill, /examples\/oidc-session\.sequence\.json/);
  assert.match(skill, /examples\/session-states\.lifecycle\.json/);
});
