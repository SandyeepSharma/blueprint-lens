#!/usr/bin/env node

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { sameEntry } from '../blueprint-lens/renderers/shared/path-semantics.mjs';

const defaultRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const viewerCssSources = [
  'css/01-theme.css',
  'css/02-shell.css',
  'css/03-diagram.css',
  'css/04-radar.css',
  'css/05-lens.css',
  'css/06-route.css',
  'css/07-focus.css',
  'css/08-guide.css',
  'css/09-finder.css',
  'css/10-reader.css',
  'css/11-print.css',
  'css/12-toolbar.css',
  'css/13-menus.css',
  'css/14-canvas.css',
  'css/15-motion.css',
  'css/16-explanation.css',
  // Modified by Blueprint Lens: connection details and Security overlay.
  'css/17-security.css',
];
// A CSS marker occupies its own line. Its indent (zero for verbatim fonts)
// applies to non-empty lines. Script markers preserve the surrounding shell.
const fragments = [
  ['/* BLUEPRINT_LENS:FONTS */', 'fonts.css', 0],
  ['/* BLUEPRINT_LENS:VIEWER_CSS */', viewerCssSources, 4],
  ['/* BLUEPRINT_LENS:ANALYSIS_ENTRY_CSS */', '../blueprint-lens/modules/code-analysis/overlay/client/entry.css', 4],
  ['/* BLUEPRINT_LENS:EXPORT */', 'export.js'],
  ['/* BLUEPRINT_LENS:READER_LAYOUT */', 'reader-layout.js'],
  ['/* BLUEPRINT_LENS:CHROME_LAYOUT */', 'viewer-chrome-layout.js'],
  ['/* BLUEPRINT_LENS:CAMERA */', 'viewer-camera.js'],
  ['/* BLUEPRINT_LENS:RADAR */', 'semantic-radar.js'],
  ['/* BLUEPRINT_LENS:MOTION_GOVERNOR */', 'motion-governor.js'],
  ['/* BLUEPRINT_LENS:NODE_FINDER */', 'node-finder.js'],
  ['/* BLUEPRINT_LENS:NODE_OUTLINE */', 'node-outline.js'],
  ['/* BLUEPRINT_LENS:TREE_BRANCHES */', 'tree-branches.js'],
  ['/* BLUEPRINT_LENS:FOCUS */', 'focus.js'],
  ['/* BLUEPRINT_LENS:INTENT_TRACE */', 'intent-trace.js'],
  ['/* BLUEPRINT_LENS:SEMANTIC_LENS */', 'semantic-lens.js'],
  ['/* BLUEPRINT_LENS:SECURITY_OVERLAY */', 'security-overlay.js'],
  ['/* BLUEPRINT_LENS:ROUTE_PROBE */', 'route-probe.js'],
  ['/* BLUEPRINT_LENS:EXPORT_CLEANUP */', 'export-cleanup.js'],
];
const childMarker = '/* BLUEPRINT_LENS:EXPORT_CLEANUP */';
const childOwner = 'export.js';

function reindent(source, spaces) {
  if (!spaces) return source;
  const pad = ' '.repeat(spaces);
  return source
    .split('\n')
    .map((line) => (line === '' || line === '\r' ? line : pad + line))
    .join('\n');
}

export function generateViewer({ root = defaultRoot, check = false } = {}) {
  const output = path.join(root, 'blueprint-lens/assets/template.html');
  let generated = fs.readFileSync(path.join(root, 'viewer/template.source.html'), 'utf8');
  for (const [marker, files, indent] of fragments) {
    const fileList = Array.isArray(files) ? files : [files];
    const contents = fileList.map((file) => {
      const content = fs.readFileSync(path.join(root, 'viewer', file), 'utf8');
      if (!content.trim()) throw new Error(`${file} source is empty.`);
      return content;
    });
    const source = contents.join('');
    const parts = generated.split(marker);
    if (parts.length !== 2) throw new Error(`Expected exactly one ${marker} marker in Viewer source (found ${parts.length - 1}).`);
    // Export owns the sole nested fragment; expand it before Cleanup.
    const expectedChild = files === childOwner ? childMarker : null;
    if (expectedChild && source.split(expectedChild).length !== 2) {
      throw new Error(`${childOwner} must contain exactly one ${childMarker} marker.`);
    }
    const unexpected = fragments.find(([slot]) => slot !== expectedChild && source.includes(slot));
    if (unexpected) {
      const [slot] = unexpected;
      const file = fileList[contents.findIndex(content => content.includes(slot))];
      throw new Error(`Unexpected ${slot} marker in ${file ?? `joined ${marker} sources`}.`);
    }
    // Strip the marker line's newline when the source already ends with one.
    let tail = parts[1];
    if (indent !== undefined && source.endsWith('\n')) tail = tail.replace(/^\r?\n/, '');
    // Preserve classic-script scope, execution position and literal source bytes,
    // including characters with String.replace semantics.
    generated = parts[0] + reindent(source, indent) + tail;
  }
  const artifacts = [
    [output, generated],
    [path.join(root, 'blueprint-lens/story/native-motion.js'), fs.readFileSync(path.join(root, 'viewer/motion-governor.js'), 'utf8')],
  ];
  for (const [target, content] of artifacts) {
    if (check) {
      if (!fs.existsSync(target) || fs.readFileSync(target, 'utf8') !== content) {
        throw new Error(`${path.relative(root, target)} is stale — run pnpm run generate:viewer from blueprint-lens/.`);
      }
    } else {
      fs.mkdirSync(path.dirname(target), { recursive: true });
      const temporary = `${target}.${process.pid}.tmp`;
      try {
        fs.writeFileSync(temporary, content);
        fs.renameSync(temporary, target);
      } finally {
        fs.rmSync(temporary, { force: true });
      }
    }
  }
}

if (process.argv[1] && sameEntry(process.argv[1], fileURLToPath(import.meta.url)).status === 'match') {
  try {
    const args = process.argv.slice(2);
    if (args.length > 1 || (args.length === 1 && args[0] !== '--check')) {
      throw new Error('Usage: node scripts/generate-viewer.mjs [--check]');
    }
    generateViewer({ check: args[0] === '--check' });
    if (args.length === 0) console.log('generated blueprint-lens/assets/template.html');
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
