// Modified by Blueprint Lens: upstream README assertions read GUIDE.md (README.md is the fork README).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { resolvePackageArchive } from '../scripts/package-archive.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const skillRoot = path.resolve(__dirname, '..', 'blueprint-lens');
const repoRoot = path.resolve(skillRoot, '..');
const cursorCommand = 'npx -y skills@latest add SandyeepSharma/blueprint-lens --skill blueprint-lens --skill blueprint-lens-pr --agent cursor --global --copy --yes';


test('the zero-dependency archive works from the canonical Cursor-visible agent path', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'blueprint-lens-cursor-package-'));
  const agentSkills = path.join(tmp, '.agents', 'skills');
  try {
    fs.mkdirSync(agentSkills, { recursive: true });
    const archive = resolvePackageArchive(repoRoot);
    if (process.platform === 'win32') execFileSync('tar', ['-xf', archive, '-C', agentSkills]);
    else execFileSync('unzip', ['-q', archive, '-d', agentSkills]);
    const installed = path.join(agentSkills, 'blueprint-lens');
    const cli = path.join(installed, 'bin', 'blueprint-lens.mjs');
    const doctor = execFileSync(process.execPath, [cli, 'doctor'], { encoding: 'utf8' });
    assert.match(doctor, /Blueprint Lens is ready\./);

    const fixtures = {
      architecture: 'web-app.architecture.json',
      workflow: 'agent-tool-call.workflow.json',
      sequence: 'cache-miss-request.sequence.json',
      dataflow: 'product-analytics.dataflow.json',
      lifecycle: 'agent-run.lifecycle.json',
    };
    for (const [type, fixture] of Object.entries(fixtures)) {
      const output = execFileSync(process.execPath, [
        cli,
        'validate',
        type,
        path.join(installed, 'examples', fixture),
        '--json',
      ], { encoding: 'utf8' });
      const receipt = JSON.parse(output);
      assert.equal(receipt.ok, true, `${type}: installed package validation failed`);
      assert.equal(receipt.type, type);
    }
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
