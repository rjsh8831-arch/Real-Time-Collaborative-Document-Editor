const Y = require('yjs');
const Document = require('../models/Document');
const DocumentVersion = require('../models/DocumentVersion');

// docId -> { ydoc, saveTimer, autoSnapshotTimer, connections: Set<socketId> }
const registry = new Map();

const PERSIST_DEBOUNCE_MS = 2000; // write to Mongo 2s after the last edit
const AUTO_SNAPSHOT_INTERVAL_MS = 5 * 60 * 1000; // version snapshot every 5 min of activity

function b64FromUpdate(update) {
  return Buffer.from(update).toString('base64');
}
function updateFromB64(b64) {
  return new Uint8Array(Buffer.from(b64, 'base64'));
}

// The Yjs doc stores the markdown text in a shared Y.Text field called "content".
function getSharedText(ydoc) {
  return ydoc.getText('content');
}

// Load (or create) the in-memory Y.Doc entry for a document, hydrating it
// from the persisted base64 state in Mongo if this is the first time it's
// been touched since server start.
async function getEntry(docId) {
  const key = String(docId);
  if (registry.has(key)) return registry.get(key);

  const doc = await Document.findById(docId).select('yjsState content');
  if (!doc) throw new Error('Document not found');

  const ydoc = new Y.Doc();
  if (doc.yjsState) {
    Y.applyUpdate(ydoc, updateFromB64(doc.yjsState));
  } else if (doc.content) {
    // Legacy/empty doc with plain content but no CRDT state yet - seed it.
    getSharedText(ydoc).insert(0, doc.content);
  }

  const entry = { ydoc, saveTimer: null, autoSnapshotTimer: null, connections: new Set() };
  registry.set(key, entry);
  return entry;
}

async function persistNow(docId) {
  const key = String(docId);
  const entry = registry.get(key);
  if (!entry) return;

  const update = Y.encodeStateAsUpdate(entry.ydoc);
  const content = getSharedText(entry.ydoc).toString();

  const doc = await Document.findByIdAndUpdate(
    docId,
    { yjsState: b64FromUpdate(update), content },
    { new: true }
  );
  return doc;
}

function schedulePersist(docId, editedBy) {
  const key = String(docId);
  const entry = registry.get(key);
  if (!entry) return;

  clearTimeout(entry.saveTimer);
  entry.saveTimer = setTimeout(() => {
    persistNow(docId).catch((err) => console.error('[yjs] persist error', err));
    if (editedBy) {
      Document.findByIdAndUpdate(docId, { lastEditedBy: editedBy }).catch(() => {});
    }
  }, PERSIST_DEBOUNCE_MS);

  // Kick off periodic auto-snapshots the first time this doc becomes active.
  if (!entry.autoSnapshotTimer) {
    entry.autoSnapshotTimer = setInterval(() => {
      snapshotDocument(docId, { editedBy, label: '', isAutoSnapshot: true }).catch((err) =>
        console.error('[yjs] auto-snapshot error', err)
      );
    }, AUTO_SNAPSHOT_INTERVAL_MS);
  }
}

// Apply a binary Yjs update (from a client) to the shared doc and schedule
// a debounced persist. Returns the update so the caller can broadcast it.
async function applyClientUpdate(docId, updateUint8Array, editedBy) {
  const entry = await getEntry(docId);
  Y.applyUpdate(entry.ydoc, updateUint8Array);
  schedulePersist(docId, editedBy);
  return entry.ydoc;
}

// Full current state, used to sync a newly-joined client.
async function getStateUpdate(docId) {
  const entry = await getEntry(docId);
  return Y.encodeStateAsUpdate(entry.ydoc);
}

async function getPlainText(docId) {
  const entry = await getEntry(docId);
  return getSharedText(entry.ydoc).toString();
}

function registerConnection(docId, socketId) {
  const key = String(docId);
  const entry = registry.get(key);
  if (entry) entry.connections.add(socketId);
}

// Cleans up memory + timers once nobody is editing a document anymore.
function unregisterConnection(docId, socketId) {
  const key = String(docId);
  const entry = registry.get(key);
  if (!entry) return;
  entry.connections.delete(socketId);

  if (entry.connections.size === 0) {
    persistNow(docId).catch((err) => console.error('[yjs] final persist error', err));
    clearInterval(entry.autoSnapshotTimer);
    clearTimeout(entry.saveTimer);
    registry.delete(key);
  }
}

// Save a version-history snapshot of the current state.
async function snapshotDocument(docId, { editedBy, label = '', isAutoSnapshot = true }) {
  const entry = await getEntry(docId);
  const update = Y.encodeStateAsUpdate(entry.ydoc);
  const content = getSharedText(entry.ydoc).toString();

  // Skip pointless auto-snapshots of unchanged/empty docs.
  if (isAutoSnapshot && !content.trim()) return null;

  const version = await DocumentVersion.create({
    document: docId,
    content,
    yjsState: b64FromUpdate(update),
    editedBy,
    label,
    isAutoSnapshot,
  });
  return version;
}

// Restore a document to a prior version's CRDT state. This replaces the
// in-memory Y.Doc entirely (simplest correct approach — avoids trying to
// "diff" CRDT history) and persists + returns the updated Document.
async function restoreYjsState(docId, yjsStateB64, content, editedBy) {
  const key = String(docId);
  const newYdoc = new Y.Doc();
  if (yjsStateB64) {
    Y.applyUpdate(newYdoc, updateFromB64(yjsStateB64));
  } else if (content) {
    getSharedText(newYdoc).insert(0, content);
  }

  const existing = registry.get(key);
  const connections = existing ? existing.connections : new Set();
  if (existing) {
    clearTimeout(existing.saveTimer);
  }
  registry.set(key, { ydoc: newYdoc, saveTimer: null, autoSnapshotTimer: existing?.autoSnapshotTimer || null, connections });

  const doc = await persistNow(docId);
  await Document.findByIdAndUpdate(docId, { lastEditedBy: editedBy });
  return doc;
}

module.exports = {
  getEntry,
  applyClientUpdate,
  getStateUpdate,
  getPlainText,
  registerConnection,
  unregisterConnection,
  snapshotDocument,
  restoreYjsState,
  persistNow,
};
