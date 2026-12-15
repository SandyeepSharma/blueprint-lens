#!/usr/bin/env node

import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const START_INSTALL_URL = 'https://sandyeepsharma.github.io/blueprint-lens/start#install';
const PROJECT_INSTALL_COMMAND = 'npx -y skills@latest add https://sandyeepsharma.github.io/blueprint-lens --skill blueprint-lens --copy';
const GLOBAL_INSTALL_COMMAND = 'npx -y skills@latest add https://sandyeepsharma.github.io/blueprint-lens --skill blueprint-lens --global --copy';
const args = process.argv.slice(2);
const wantsJson = args.includes('--json');
const here = path.dirname(fileURLToPath(import.meta.url));
const skillRoot = path.resolve(here, '..');
const home = process.env.HOME || process.env.USERPROFILE || os.homedir();

function isFile(candidate) {
  try {
    return fs.statSync(candidate).isFile();
  } catch {
    return false;
  }
}

function siblingCandidates() {
  return [path.resolve(skillRoot, '..', 'blueprint-lens', 'bin', 'blueprint-lens.mjs')];
}

function globalCandidates() {
  return [
    path.join(home, '.agents', 'skills', 'blueprint-lens', 'bin', 'blueprint-lens.mjs'),
    path.join(home, '.codex', 'skills', 'blueprint-lens', 'bin', 'blueprint-lens.mjs'),
    path.join(home, '.claude', 'skills', 'blueprint-lens', 'bin', 'blueprint-lens.mjs'),
    path.join(home, '.cursor', 'skills', 'blueprint-lens', 'bin', 'blueprint-lens.mjs'),
    path.join(home, '.config', 'devin', 'skills', 'blueprint-lens', 'bin', 'blueprint-lens.mjs'),
    path.join(home, '.gemini', 'config', 'skills', 'blueprint-lens', 'bin', 'blueprint-lens.mjs'),
    path.join(home, '.gemini', 'antigravity', 'skills', 'blueprint-lens', 'bin', 'blueprint-lens.mjs'),
  ];
}

function resolveCore() {
  const explicit = process.env.BLUEPRINT_LENS_BIN;
  if (explicit && explicit.trim()) {
    const resolved = path.resolve(explicit);
    if (!isFile(resolved)) {
      return {
        error: `BLUEPRINT_LENS_BIN points to a missing blueprint-lens CLI: ${resolved}`,
        searched: [resolved],
      };
    }
    return { core: resolved, searched: [resolved] };
  }
  const searched = [...siblingCandidates(), ...globalCandidates()];
  const core = searched.find(isFile);
  return core ? { core, searched } : { error: null, searched };
}

function missingCore({ error, searched }) {
  const message = error
    ? `${error}. Install the blueprint-lens core Skill or point BLUEPRINT_LENS_BIN at its bin/blueprint-lens.mjs.`
    : 'The blueprint-lens core Skill was not found. Install it or point BLUEPRINT_LENS_BIN at its bin/blueprint-lens.mjs.';
  const supportedFixes = [
    `choose your explicit --agent flag and scope at ${START_INSTALL_URL} (use --skill blueprint-lens to add the core Skill); inside agent sessions Skills CLI may skip prompts, so pass --global explicitly for global installs`,
    `project-scoped core install (run in the target repository; required for Devin on native Windows): ${PROJECT_INSTALL_COMMAND}`,
    `global core install (omit --global on native Windows for Devin): ${GLOBAL_INSTALL_COMMAND}`,
    'set BLUEPRINT_LENS_BIN to the absolute path of blueprint-lens/bin/blueprint-lens.mjs, then rerun',
  ];
  if (wantsJson) {
    console.log(JSON.stringify({
      schemaVersion: 1,
      ok: false,
      command: 'blueprint-lens-pr',
      diagnostics: [{
        code: 'blueprint-lens-pr/core-skill-missing',
        severity: 'error',
        message,
        evidence: { searched },
        supportedFixes,
      }],
    }, null, 2));
  } else {
    console.error([
      `blueprint-lens-pr: ${message}`,
      '',
      `Choose your exact --agent flag and scope at ${START_INSTALL_URL} (with --skill blueprint-lens).`,
      'Inside agent sessions Skills CLI may skip prompts, so pass the matching scope explicitly:',
      '  Project install (run in the target repository; required for Devin on native Windows):',
      `    ${PROJECT_INSTALL_COMMAND}`,
      '  Global install (omit --global on native Windows for Devin):',
      `    ${GLOBAL_INSTALL_COMMAND}`,
      '',
      'Or point at an existing checkout or installation:',
      '  BLUEPRINT_LENS_BIN=/absolute/path/to/blueprint-lens/bin/blueprint-lens.mjs blueprint-lens-pr <command>',
    ].join('\n'));
  }
  process.exitCode = 1;
}

const resolved = resolveCore();
if (!resolved.core) {
  missingCore(resolved);
} else {
  const result = spawnSync(process.execPath, [resolved.core, ...args], { stdio: 'inherit' });
  if (result.error) {
    console.error(`blueprint-lens-pr: could not start ${resolved.core}: ${result.error.message}`);
    process.exitCode = 1;
  } else {
    process.exitCode = result.status ?? 1;
  }
}
