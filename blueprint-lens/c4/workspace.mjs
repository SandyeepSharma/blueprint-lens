// Blueprint Lens: C4 workspace. One page with a tab for each C4 zoom level
// (L1 context, L2 containers, L3 components, L4 code) and for the supporting
// views (overview, deployment, dynamic, landscape). Every view is an ordinary native
// diagram that passes the complete finalize gates on its own; the workspace
// only bundles the verified artifacts and adds navigation between them.

import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { createHash } from 'node:crypto';
import { execFile } from 'node:child_process';
import { renderWorkspaceShell } from './workspace-shell.mjs';

export const C4_SLOTS = Object.freeze([
  {
    id: 'context', level: 'L1', label: 'System context', types: ['architecture'], single: true,
    summary: 'The system as one box, surrounded by the people and external systems it works with.',
    audience: 'Executives, product managers and 30-second overviews.',
    prompt: (system, workspace) => `Create the L1 system context view of ${system}: show ${system} as one box with its users and the external systems it talks to, and add it to the C4 workspace ${workspace}.`,
  },
  {
    id: 'containers', level: 'L2', label: 'Containers', types: ['architecture'], single: true,
    summary: 'The separately deployable units (web apps, APIs, databases, queues) and how they talk.',
    audience: 'Design reviews and onboarding.',
    prompt: (system, workspace) => `Create the L2 container view of ${system}: show its deployable units (apps, APIs, databases, queues) and how they communicate, and add it to the C4 workspace ${workspace}.`,
  },
  {
    id: 'components', level: 'L3', label: 'Components', types: ['architecture'],
    summary: 'The internal modules, services and interfaces inside one container.',
    audience: 'Engineers working inside that codebase.',
    prompt: (system, workspace) => `Create an L3 component view for the most important container of ${system}, show its internal modules and interfaces, link it from that container in the L2 view, and add it to the C4 workspace ${workspace}.`,
  },
  {
    id: 'code', level: 'L4', label: 'Code', types: ['class', 'erd', 'tree'],
    summary: 'Classes, schemas or modules inside one component, pinned to a commit because code changes fast.',
    audience: 'Engineers changing that component.',
    prompt: (system, workspace) => `Create an L4 code view (class diagram or ERD) for one component of ${system}, pin it to the current commit, link it from that component in the L3 view, and add it to the C4 workspace ${workspace}.`,
  },
  {
    id: 'overview', level: null, label: 'Overview', types: ['architecture'],
    summary: 'One detailed map across all levels: repositories, services, identity and infrastructure together, with nothing abstracted away.',
    audience: 'Onboarding, walkthroughs and anyone who wants the whole picture on one page.',
    prompt: (system, workspace) => `Create a detailed overview map of ${system} that shows its repositories, services, identity and infrastructure together on one page with component details (or reuse an existing detailed architecture diagram of ${system} unchanged), and add it to the C4 workspace ${workspace}.`,
  },
  {
    id: 'deployment', level: null, label: 'Deployment', types: ['architecture'],
    summary: 'How the containers map onto servers, clusters, regions and environments.',
    audience: 'Operations and security reviews.',
    prompt: (system, workspace) => `Create the deployment view of ${system}: map its containers onto hosts, clusters, regions or environments, and add it to the C4 workspace ${workspace}.`,
  },
  {
    id: 'dynamic', level: null, label: 'Dynamic', types: ['sequence', 'dataflow', 'workflow', 'lifecycle'],
    summary: 'Request paths, message order and how data moves, rather than static boxes.',
    audience: 'Anyone tracing one important flow end to end.',
    prompt: (system, workspace) => `Create a dynamic view of the most important request flow in ${system} as a sequence diagram, and add it to the C4 workspace ${workspace}.`,
  },
  {
    id: 'landscape', level: null, label: 'Landscape', types: ['architecture'], single: true,
    summary: 'Above one system: the portfolio of systems and how they integrate.',
    audience: 'Enterprise architects and portfolio planning.',
    prompt: (system, workspace) => `Create the landscape view around ${system}: show the neighbouring systems in the portfolio and how they integrate, and add it to the C4 workspace ${workspace}.`,
  },
]);

const SLOT_BY_ID = new Map(C4_SLOTS.map((slot) => [slot.id, slot]));
const ID_PATTERN = /^[a-zA-Z][a-zA-Z0-9_-]*$/;
const MAX_VIEWS = 24;
const VIEW_OUTPUT_SUFFIXES = ['.html', '.delivery.json', '.finalize.json', '.finalize-summary.json', '.browser-check.json'];

function diagnostic(code, message, subject, supportedFixes) {
  return { code, severity: 'error', message, subject, supportedFixes };
}

function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function checkKeys(value, allowed, where, errors) {
  for (const key of Object.keys(value)) {
    if (!allowed.includes(key)) {
      errors.push(diagnostic('c4/unknown-field', `${where} has an unknown field "${key}".`, { path: `${where}/${key}` },
        [`remove "${key}" or use one of: ${allowed.join(', ')}`]));
    }
  }
}

// Validate the workspace manifest. Candidate files are checked for existence
// and type; their own content is validated by the per-view finalize run.
export function validateWorkspace(manifest, { manifestDir = process.cwd() } = {}) {
  const errors = [];
  const add = (...args) => errors.push(diagnostic(...args));
  if (!isPlainObject(manifest)) {
    add('c4/invalid-manifest', 'The workspace must be a JSON object.', { path: '/' }, ['start from examples/c4-checkout/workspace.json']);
    return errors;
  }
  checkKeys(manifest, ['schema_version', 'diagram_type', 'meta', 'system', 'views', 'pending'], '', errors);
  if (manifest.schema_version !== 1) add('c4/schema-version', 'schema_version must be 1.', { path: '/schema_version' }, ['set "schema_version": 1']);
  if (manifest.diagram_type !== 'c4-workspace') add('c4/diagram-type', 'diagram_type must be "c4-workspace".', { path: '/diagram_type' }, ['set "diagram_type": "c4-workspace"']);
  const meta = manifest.meta;
  if (!isPlainObject(meta)) {
    add('c4/meta', 'meta must be an object with title and output.', { path: '/meta' }, ['add "meta": {"title": "...", "output": "workspace.html"}']);
  } else {
    checkKeys(meta, ['title', 'subtitle', 'output'], '/meta', errors);
    if (typeof meta.title !== 'string' || !meta.title.trim() || meta.title.length > 120) add('c4/meta-title', 'meta.title must be 1-120 characters.', { path: '/meta/title' }, ['give the workspace a short title']);
    if (meta.subtitle !== undefined && (typeof meta.subtitle !== 'string' || meta.subtitle.length > 200)) add('c4/meta-subtitle', 'meta.subtitle must be a string of at most 200 characters.', { path: '/meta/subtitle' }, ['shorten or remove meta.subtitle']);
    if (typeof meta.output !== 'string' || !/^[^/\\]+(?:\/[^/\\]+)*\.html$/i.test(meta.output) || meta.output.split('/').some((part) => part === '..' || part === '.')) {
      add('c4/meta-output', 'meta.output must be a portable relative .html path.', { path: '/meta/output' }, ['use a path such as "c4/checkout.html"']);
    }
  }
  if (typeof manifest.system !== 'string' || !manifest.system.trim() || manifest.system.length > 80) {
    add('c4/system', 'system must name the software system in 1-80 characters.', { path: '/system' }, ['set "system" to the product or service name']);
  }
  const views = manifest.views;
  if (!Array.isArray(views) || views.length === 0 || views.length > MAX_VIEWS) {
    add('c4/views', `views must list 1-${MAX_VIEWS} diagrams.`, { path: '/views' }, ['add at least the L1 context or L2 container view']);
    return errors;
  }
  const ids = new Set();
  const perSlot = new Map();
  views.forEach((view, index) => {
    const where = `/views/${index}`;
    if (!isPlainObject(view)) { add('c4/view', `${where} must be an object.`, { path: where }, ['describe the view with id, slot, type and candidate']); return; }
    checkKeys(view, ['id', 'slot', 'type', 'candidate', 'label', 'zoom'], where, errors);
    if (typeof view.id !== 'string' || !ID_PATTERN.test(view.id)) add('c4/view-id', `${where}/id must start with a letter and use letters, digits, - or _.`, { path: `${where}/id` }, ['use an id such as "containers" or "payments-components"']);
    else if (ids.has(view.id)) add('c4/duplicate-view', `View id "${view.id}" is used twice.`, { path: `${where}/id`, view: view.id }, ['give every view a unique id']);
    else ids.add(view.id);
    const slot = SLOT_BY_ID.get(view.slot);
    if (!slot) {
      add('c4/view-slot', `${where}/slot must be one of ${C4_SLOTS.map((s) => s.id).join(', ')}.`, { path: `${where}/slot`, view: view.id }, ['choose the tab this view belongs to']);
    } else {
      perSlot.set(slot.id, (perSlot.get(slot.id) || 0) + 1);
      if (!slot.types.includes(view.type)) {
        add('c4/view-type', `The ${slot.label} tab accepts ${slot.types.join(', ')} diagrams, not "${view.type}".`, { path: `${where}/type`, view: view.id, slot: slot.id },
          [`use a ${slot.types.join(' or ')} diagram, or move the view to another tab`]);
      }
    }
    if (view.label !== undefined && (typeof view.label !== 'string' || !view.label.trim() || view.label.length > 48)) {
      add('c4/view-label', `${where}/label must be 1-48 characters.`, { path: `${where}/label`, view: view.id }, ['shorten the label']);
    }
    if (typeof view.candidate !== 'string' || !view.candidate.toLowerCase().endsWith('.json') || path.isAbsolute(view.candidate)) {
      add('c4/view-candidate', `${where}/candidate must be a relative path to the view's .json candidate.`, { path: `${where}/candidate`, view: view.id }, ['point candidate at the diagram JSON, relative to the workspace file']);
    } else {
      const file = path.resolve(manifestDir, view.candidate);
      if (!fs.existsSync(file)) {
        add('c4/candidate-missing', `Candidate ${view.candidate} does not exist.`, { path: `${where}/candidate`, view: view.id }, ['write the candidate first or fix the path']);
      } else {
        try {
          const candidate = JSON.parse(fs.readFileSync(file, 'utf8').replace(/^﻿/, ''));
          if (candidate.diagram_type !== view.type) {
            add('c4/candidate-type', `Candidate ${view.candidate} is a "${candidate.diagram_type}" diagram, but the view says "${view.type}".`, { path: `${where}/type`, view: view.id }, ['make the view type match the candidate diagram_type']);
          }
        } catch (error) {
          add('c4/candidate-json', `Candidate ${view.candidate} is not valid JSON: ${error.message}`, { path: `${where}/candidate`, view: view.id }, ['fix the candidate JSON']);
        }
      }
    }
    if (view.zoom !== undefined) {
      if (!Array.isArray(view.zoom) || view.zoom.length > 32) {
        add('c4/zoom', `${where}/zoom must be a list of {"node", "view"} links.`, { path: `${where}/zoom`, view: view.id }, ['list the boxes that open a more detailed view']);
      } else {
        view.zoom.forEach((link, linkIndex) => {
          const at = `${where}/zoom/${linkIndex}`;
          if (!isPlainObject(link) || typeof link.node !== 'string' || !link.node || typeof link.view !== 'string') {
            add('c4/zoom-link', `${at} needs "node" (a box id in this view) and "view" (the view it opens).`, { path: at, view: view.id }, ['write {"node": "payments", "view": "payments-components"}']);
          } else {
            checkKeys(link, ['node', 'view'], at, errors);
          }
        });
      }
    }
  });
  for (const [slotId, count] of perSlot) {
    const slot = SLOT_BY_ID.get(slotId);
    if (slot.single && count > 1) {
      add('c4/single-view-slot', `The ${slot.label} tab holds one view; ${count} were given.`, { path: '/views', slot: slotId }, ['keep one view in this tab and move the others']);
    }
  }
  views.forEach((view, index) => {
    for (const [linkIndex, link] of (Array.isArray(view?.zoom) ? view.zoom : []).entries()) {
      if (!isPlainObject(link) || typeof link.view !== 'string') continue;
      if (!ids.has(link.view)) {
        add('c4/zoom-target', `Zoom link from "${view.id}" opens unknown view "${link.view}".`, { path: `/views/${index}/zoom/${linkIndex}/view`, view: view.id }, ['point the link at an existing view id']);
      } else if (link.view === view.id) {
        add('c4/zoom-self', `Zoom link from "${view.id}" opens itself.`, { path: `/views/${index}/zoom/${linkIndex}/view`, view: view.id }, ['link to a more detailed view']);
      }
    }
  });
  if (manifest.pending !== undefined) {
    if (!Array.isArray(manifest.pending) || manifest.pending.length > 24) {
      add('c4/pending', 'pending must be a list of suggested views.', { path: '/pending' }, ['remove pending or list {"slot", "label", "prompt"} entries']);
    } else {
      manifest.pending.forEach((item, index) => {
        const at = `/pending/${index}`;
        if (!isPlainObject(item) || !SLOT_BY_ID.has(item.slot) || typeof item.label !== 'string' || !item.label.trim() || item.label.length > 48
          || typeof item.prompt !== 'string' || !item.prompt.trim() || item.prompt.length > 600) {
          add('c4/pending-item', `${at} needs a valid slot, a label (1-48 characters) and a prompt (1-600 characters).`, { path: at }, ['write {"slot": "components", "label": "Payments API", "prompt": "..."}']);
        } else {
          checkKeys(item, ['slot', 'label', 'prompt'], at, errors);
        }
      });
    }
  }
  return errors;
}

export function nodeIdsInArtifact(html) {
  const ids = new Set();
  for (const match of html.matchAll(/\sdata-node-id="([^"]+)"/g)) ids.add(match[1]);
  return ids;
}

function sha256(value) {
  return createHash('sha256').update(value).digest('hex');
}

function writeAtomic(file, content) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const temporary = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(temporary, content);
  fs.renameSync(temporary, file);
}

function runFinalizeCli(cliPath, args, cwd) {
  return new Promise((resolve) => {
    execFile(process.execPath, [cliPath, ...args], { cwd, env: process.env, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }, (error, stdout, stderr) => {
      resolve({ status: error ? (typeof error.code === 'number' ? error.code : 1) : 0, stdout, stderr });
    });
  });
}

function viewTitle(candidatePath) {
  try {
    const candidate = JSON.parse(fs.readFileSync(candidatePath, 'utf8').replace(/^﻿/, ''));
    return { title: typeof candidate.meta?.title === 'string' ? candidate.meta.title : '', quality: candidate.meta?.quality_profile };
  } catch {
    return { title: '', quality: undefined };
  }
}

function pathForPrompt(manifestPath, cwd) {
  const relative = path.relative(cwd, manifestPath);
  return (relative && !relative.startsWith('..') && !path.isAbsolute(relative) ? relative : manifestPath).split(path.sep).join('/');
}

// Finalize every view, check zoom links against the rendered boxes, then write
// the tabbed workspace page and its receipt. `finalizeView` is injectable for tests.
export async function buildWorkspace({
  manifestPath, outputPath, quality, repoRoot, cliPath, cwd = process.cwd(), finalizeView,
}) {
  const started = Date.now();
  const resolvedManifest = path.resolve(cwd, manifestPath);
  const manifestDir = path.dirname(resolvedManifest);
  let manifest;
  try {
    manifest = JSON.parse(fs.readFileSync(resolvedManifest, 'utf8').replace(/^﻿/, ''));
  } catch (error) {
    return failure({ stage: 'validate', diagnostics: [diagnostic('c4/manifest-read', `Cannot read the workspace: ${error.message}`, { path: manifestPath }, ['check the workspace path and JSON'])] });
  }
  const errors = validateWorkspace(manifest, { manifestDir });
  if (errors.length) return failure({ stage: 'validate', diagnostics: errors });

  const resolvedOutput = path.resolve(cwd, outputPath || manifest.meta.output);
  const stem = resolvedOutput.replace(/\.html$/i, '');
  const viewsDir = `${stem}.views`;
  fs.mkdirSync(viewsDir, { recursive: true });
  const run = finalizeView || (async ({ type, candidate, output, viewQuality }) => {
    const args = ['finalize', type, candidate, output, '--quality', viewQuality, '--json', ...(repoRoot ? ['--repo-root', repoRoot] : [])];
    const result = await runFinalizeCli(cliPath, args, cwd);
    let receipt = null;
    try { receipt = JSON.parse(result.stdout); } catch {}
    return { status: result.status, receipt, stderr: result.stderr };
  });

  const built = [];
  for (const view of manifest.views) {
    const candidate = path.resolve(manifestDir, view.candidate);
    const output = path.join(viewsDir, `${view.id}.html`);
    const { title, quality: authoredQuality } = viewTitle(candidate);
    const viewQuality = authoredQuality || quality || 'showcase';
    // The views folder belongs to this workspace. A rebuild replaces the view's
    // previous output, whose browser evidence would otherwise block the new run.
    for (const suffix of VIEW_OUTPUT_SUFFIXES) fs.rmSync(path.join(viewsDir, `${view.id}${suffix}`), { force: true });
    const result = await run({ type: view.type, candidate, output, viewQuality, view });
    const ok = result.status === 0 && result.receipt?.ok === true;
    if (!ok) {
      return failure({
        stage: 'view',
        view: view.id,
        diagnostics: [diagnostic('c4/view-failed', `View "${view.id}" (${view.type}) did not pass finalize${result.receipt?.failedStage ? ` at ${result.receipt.failedStage}` : ''}.`,
          { view: view.id, candidate: view.candidate },
          ['repair that view\'s candidate using its finalize diagnostics, then rerun finalize c4'])],
        viewReceipt: result.receipt,
        stderr: result.stderr?.slice(-2000),
      });
    }
    const html = fs.readFileSync(output, 'utf8');
    built.push({ view, html, output, title, receipt: result.receipt, nodes: nodeIdsInArtifact(html) });
  }

  const zoomErrors = [];
  for (const entry of built) {
    for (const [index, link] of (entry.view.zoom || []).entries()) {
      if (!entry.nodes.has(link.node)) {
        zoomErrors.push(diagnostic('c4/zoom-node', `Zoom link ${index + 1} of view "${entry.view.id}" names box "${link.node}", which is not in that diagram.`,
          { view: entry.view.id, node: link.node, path: `/views/${manifest.views.indexOf(entry.view)}/zoom/${index}/node` },
          [`use one of the view's box ids: ${[...entry.nodes].slice(0, 12).join(', ')}`]));
      }
    }
  }
  if (zoomErrors.length) return failure({ stage: 'consistency', diagnostics: zoomErrors });

  const workspacePath = pathForPrompt(resolvedManifest, cwd);
  const viewEntries = built.map(({ view, html, title }) => ({
    id: view.id,
    slot: view.slot,
    type: view.type,
    label: view.label || title || view.id,
    title: title || view.label || view.id,
    zoom: (view.zoom || []).map((link) => ({ node: link.node, view: link.view })),
    sha256: sha256(html),
    htmlGzip: zlib.gzipSync(Buffer.from(html, 'utf8'), { level: 9 }).toString('base64'),
  }));
  const slots = C4_SLOTS.map((slot) => ({
    id: slot.id,
    level: slot.level,
    label: slot.label,
    types: slot.types,
    summary: slot.summary,
    audience: slot.audience,
    prompt: slot.prompt(manifest.system, workspacePath),
  }));
  const pending = (manifest.pending || []).map((item) => ({ slot: item.slot, label: item.label, prompt: item.prompt }));
  const page = renderWorkspaceShell({
    title: manifest.meta.title,
    subtitle: manifest.meta.subtitle || '',
    system: manifest.system,
    workspacePath,
    slots,
    views: viewEntries,
    pending,
  });
  writeAtomic(resolvedOutput, page);
  const receipt = {
    schemaVersion: 1,
    ok: true,
    command: 'finalize',
    type: 'c4',
    status: 'pass',
    workspace: resolvedManifest,
    artifact: { path: resolvedOutput, sha256: sha256(page), bytes: Buffer.byteLength(page) },
    views: built.map(({ view, html, output, receipt: viewReceipt }) => ({
      id: view.id,
      slot: view.slot,
      type: view.type,
      candidate: path.resolve(manifestDir, view.candidate),
      artifact: output,
      sha256: sha256(html),
      gates: viewReceipt?.gates,
      ...(viewReceipt?.repositoryReferences ? { repositoryReferences: viewReceipt.repositoryReferences } : {}),
      finalizeReceipt: viewReceipt?.evidence?.summaryReceipt,
    })),
    filledTabs: [...new Set(built.map(({ view }) => view.slot))],
    emptyTabs: C4_SLOTS.map((slot) => slot.id).filter((id) => !built.some(({ view }) => view.slot === id)),
    durationMs: Date.now() - started,
  };
  writeAtomic(`${stem}.c4-receipt.json`, `${JSON.stringify(receipt, null, 2)}\n`);
  return receipt;
}

function failure({ stage, view, diagnostics, viewReceipt, stderr }) {
  return {
    schemaVersion: 1,
    ok: false,
    command: 'finalize',
    type: 'c4',
    status: 'fail',
    failedStage: stage,
    ...(view ? { failedView: view } : {}),
    diagnostics,
    ...(viewReceipt ? { viewReceipt: compactViewReceipt(viewReceipt) } : {}),
    ...(stderr ? { stderr } : {}),
  };
}

function compactViewReceipt(receipt) {
  return {
    gates: receipt.gates,
    failedStage: receipt.failedStage,
    diagnostics: receipt.diagnostics,
    evidence: receipt.evidence,
    nextAction: receipt.nextAction,
  };
}

const USAGE = 'finalize c4 <workspace.json> [output.html] [--json] [--quality standard|showcase] [--repo-root path]';

export async function commandFinalizeC4(args, cliPath) {
  const positional = [];
  let quality;
  let repoRoot;
  let json = false;
  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];
    if (arg === '--json') json = true;
    else if (arg === '--quality') quality = args[++index];
    else if (arg === '--repo-root') repoRoot = args[++index];
    else if (arg === '--help' || arg === '-h') { console.log(`Usage: blueprint-lens ${USAGE}`); return; }
    else if (arg.startsWith('--')) { console.error(`Unknown finalize c4 option "${arg}".\nUsage: blueprint-lens ${USAGE}`); process.exitCode = 1; return; }
    else positional.push(arg);
  }
  if (positional.length < 1 || positional.length > 2 || (quality !== undefined && !['standard', 'showcase'].includes(quality))) {
    console.error(`Usage: blueprint-lens ${USAGE}`);
    process.exitCode = 1;
    return;
  }
  const receipt = await buildWorkspace({ manifestPath: positional[0], outputPath: positional[1], quality, repoRoot, cliPath });
  if (json) {
    console.log(JSON.stringify(receipt));
  } else if (receipt.ok) {
    console.log(`Blueprint Lens C4 workspace: ${receipt.artifact.path}\n  ${receipt.views.length} view(s) passed finalize; tabs filled: ${receipt.filledTabs.join(', ')}${receipt.emptyTabs.length ? `; empty tabs offer a copyable prompt: ${receipt.emptyTabs.join(', ')}` : ''}.`);
  } else {
    console.error(`Blueprint Lens C4 workspace failed at ${receipt.failedStage}${receipt.failedView ? ` (view "${receipt.failedView}")` : ''}:`);
    for (const item of receipt.diagnostics) console.error(`  - ${item.message}`);
  }
  process.exitCode = receipt.ok ? 0 : 1;
}
