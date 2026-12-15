import { NODE_COLLECTIONS } from './node-collections.mjs';
import { throwDiagnosticProblems } from './diagnostics.mjs';

// Authored `explanation` prose is passport-only reader context. It never
// enters the SVG, so it is collected here by stable node id and handed to the
// template as one JSON block; documents without explanations emit nothing.
//
// Modified by Blueprint Lens: a node may also author structured `details`
// (what, why, owner, stack, criticality, links). A node with only an
// explanation keeps the original string value, so existing artifacts are
// unchanged; a node with details emits { explanation?, details }.
export function collectExplanations(diagramType, diagram) {
  const collection = NODE_COLLECTIONS[diagramType];
  const nodes = collection && Array.isArray(diagram?.[collection]) ? diagram[collection] : [];
  const explanations = {};
  nodes.forEach((node) => {
    const text = typeof node?.explanation === 'string' && node.explanation.trim() !== '' ? node.explanation.trim() : null;
    const details = normalizeComponentDetails(node?.details);
    if (details) explanations[node.id] = text ? { explanation: text, details } : { details };
    else if (text) explanations[node.id] = text;
  });
  return Object.keys(explanations).length ? explanations : null;
}

export const CRITICALITY_LEVELS = Object.freeze(['low', 'medium', 'high', 'critical']);
export const EXPOSURE_LEVELS = Object.freeze(['internet', 'internal', 'private']);
export const DATA_CLASSIFICATIONS = Object.freeze(['public', 'internal', 'confidential', 'restricted']);
export const ENCRYPTION_LEVELS = Object.freeze(['none', 'tls', 'mtls']);

// Defensive copy of authored details: schema validation runs first, but the
// reader payload only ever carries known fields, trimmed text, and http(s) links.
export function normalizeComponentDetails(details) {
  if (!details || typeof details !== 'object' || Array.isArray(details)) return null;
  const text = (value) => (typeof value === 'string' && value.trim() ? value.trim() : null);
  const out = {};
  for (const key of ['what', 'why', 'owner']) {
    const value = text(details[key]);
    if (value) out[key] = value;
  }
  if (Array.isArray(details.stack)) {
    const stack = details.stack.map(text).filter(Boolean);
    if (stack.length) out.stack = stack;
  }
  if (CRITICALITY_LEVELS.includes(details.criticality)) out.criticality = details.criticality;
  if (EXPOSURE_LEVELS.includes(details.exposure)) out.exposure = details.exposure;
  if (DATA_CLASSIFICATIONS.includes(details.dataClassification)) out.dataClassification = details.dataClassification;
  if (Array.isArray(details.links)) {
    const links = details.links
      .map((link) => ({ label: text(link?.label), href: text(link?.href) }))
      .filter((link) => link.label && link.href && /^https?:\/\/\S+$/i.test(link.href));
    if (links.length) out.links = links;
  }
  return Object.keys(out).length ? out : null;
}

const RELATIONSHIP_COLLECTIONS = {
  architecture: 'connections',
  workflow: 'edges',
  sequence: 'messages',
  dataflow: 'flows',
  lifecycle: 'transitions',
  erd: 'relationships',
  class: 'relationships',
};

// Relationship IDs are optional for backwards compatibility, but once an
// author supplies one it becomes the durable identity used by viewer links.
// Keep uniqueness enforcement in the shared zero-install path so every typed
// renderer fails the same way even when development dependencies are absent.
export function validateRelationshipIds(diagramType, diagram) {
  const collection = RELATIONSHIP_COLLECTIONS[diagramType];
  const relationships = collection && Array.isArray(diagram[collection]) ? diagram[collection] : [];
  const firstIndexById = new Map();
  const details = [];

  relationships.forEach(({ id }, index) => {
    if (id === undefined || id === null || id === '') return;
    if (firstIndexById.has(id)) {
      const path = `/${collection}/${index}/id`;
      details.push({
        code: 'relationship/duplicate-id',
        severity: 'error',
        message: `${path} duplicates relationship id ${JSON.stringify(id)}`,
        subject: { diagramType, collection, index, path },
        evidence: { id, firstPath: `/${collection}/${firstIndexById.get(id)}/id`, duplicatePath: path },
        supportedFixes: [`Set ${path} to a unique relationship id.`],
      });
    } else {
      firstIndexById.set(id, index);
    }
  });

  if (details.length) {
    throwDiagnosticProblems('Relationship identity validation failed', details.map(({ message }) => message), {
      diagnostics: details,
    });
  }
}

// Share relationship-ID semantic checks between the loader
// and workflow compiler without performing filesystem operations (see #429).
export function validateCrossCollectionContracts(diagramType, diagram) {
  validateRelationshipIds(diagramType, diagram);
  validatePayloadIdentity(diagramType, diagram);
  validateConnectionIdentity(diagramType, diagram);
}

const PAYLOAD_COLLECTIONS = { sequence: 'messages', dataflow: 'flows' };

// The Viewer resolves a payload through the relationship's `data-edge-id`, so
// a payload-bearing message or flow must carry an authored id; positional keys
// would silently drift when authors insert or reorder relationships.
export function validatePayloadIdentity(diagramType, diagram) {
  const collection = PAYLOAD_COLLECTIONS[diagramType];
  const relationships = collection && Array.isArray(diagram[collection]) ? diagram[collection] : [];
  const problems = [];
  const details = [];
  relationships.forEach((relationship, index) => {
    if (relationship?.payload === undefined) return;
    if (relationship.id === undefined || relationship.id === null || String(relationship.id).trim() === '') {
      const message = `/${collection}/${index}/payload requires /${collection}/${index}/id so the Viewer can resolve it`;
      problems.push(message);
      details.push({
        code: 'payload/missing-id',
        severity: 'error',
        message,
        subject: { diagramType, collection, index, path: `/${collection}/${index}/payload` },
        evidence: { from: relationship.from, to: relationship.to },
        supportedFixes: [`set /${collection}/${index}/id to a stable, unique relationship id`],
      });
    }
  });
  if (problems.length) {
    throwDiagnosticProblems('Payload identity validation failed', problems, {
      code: 'payload/missing-id',
      subject: { diagramType, collection },
      diagnostics: details,
    });
  }
}

// Payloads are reader-only review context. They never enter the SVG; the
// template receives them keyed by relationship id so canonical exports stay
// clean and documents without payloads emit no block at all.
export function collectPayloads(diagramType, diagram) {
  const collection = PAYLOAD_COLLECTIONS[diagramType];
  const relationships = collection && Array.isArray(diagram?.[collection]) ? diagram[collection] : [];
  const payloads = {};
  relationships.forEach((relationship) => {
    if (!relationship?.payload || typeof relationship.payload !== 'object') return;
    const role = diagramType === 'dataflow' ? 'flow' : relationship.variant === 'return' ? 'response' : 'request';
    payloads[relationship.id] = { role, ...relationship.payload };
  });
  return Object.keys(payloads).length ? payloads : null;
}

// Blueprint Lens: relationship `connection` details (protocol, port, mode,
// auth, encryption, data classification, description). Like payloads, the
// Viewer resolves them through the relationship's data-edge-id, so an authored
// connection requires an authored relationship id.
export function validateConnectionIdentity(diagramType, diagram) {
  const collection = RELATIONSHIP_COLLECTIONS[diagramType];
  const relationships = collection && Array.isArray(diagram?.[collection]) ? diagram[collection] : [];
  const details = [];
  relationships.forEach((relationship, index) => {
    if (relationship?.connection === undefined) return;
    if (relationship.id === undefined || relationship.id === null || String(relationship.id).trim() === '') {
      const message = `/${collection}/${index}/connection requires /${collection}/${index}/id so the Viewer can resolve it`;
      details.push({
        code: 'connection/missing-id',
        severity: 'error',
        message,
        subject: { diagramType, collection, index, path: `/${collection}/${index}/connection` },
        evidence: { from: relationship.from, to: relationship.to },
        supportedFixes: [`set /${collection}/${index}/id to a stable, unique relationship id`],
      });
    }
  });
  if (details.length) {
    throwDiagnosticProblems('Connection identity validation failed', details.map(({ message }) => message), {
      code: 'connection/missing-id',
      subject: { diagramType, collection },
      diagnostics: details,
    });
  }
}

// Defensive copy: only known fields, trimmed text and in-range values reach
// the reader-only JSON block.
export function normalizeConnectionDetails(connection) {
  if (!connection || typeof connection !== 'object' || Array.isArray(connection)) return null;
  const text = (value) => (typeof value === 'string' && value.trim() ? value.trim() : null);
  const out = {};
  for (const key of ['protocol', 'auth', 'description']) {
    const value = text(connection[key]);
    if (value) out[key] = value;
  }
  if (Number.isInteger(connection.port) && connection.port >= 1 && connection.port <= 65535) out.port = connection.port;
  if (connection.mode === 'sync' || connection.mode === 'async') out.mode = connection.mode;
  if (ENCRYPTION_LEVELS.includes(connection.encryption)) out.encryption = connection.encryption;
  if (DATA_CLASSIFICATIONS.includes(connection.dataClassification)) out.dataClassification = connection.dataClassification;
  return Object.keys(out).length ? out : null;
}

// Connection details never enter the SVG; the template receives them keyed by
// relationship id, and documents without any emit no block at all.
export function collectConnections(diagramType, diagram) {
  const collection = RELATIONSHIP_COLLECTIONS[diagramType];
  const relationships = collection && Array.isArray(diagram?.[collection]) ? diagram[collection] : [];
  const connections = {};
  relationships.forEach((relationship) => {
    if (!relationship?.id) return;
    const connection = normalizeConnectionDetails(relationship.connection);
    if (connection) connections[relationship.id] = connection;
  });
  return Object.keys(connections).length ? connections : null;
}
