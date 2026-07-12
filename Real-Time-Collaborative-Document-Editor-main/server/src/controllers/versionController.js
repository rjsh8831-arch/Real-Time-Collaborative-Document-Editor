const DocumentVersion = require('../models/DocumentVersion');
const { snapshotDocument, restoreYjsState } = require('../sockets/yjsRegistry');

async function listVersions(req, res) {
  const versions = await DocumentVersion.find({ document: req.doc._id })
    .select('label isAutoSnapshot editedBy createdAt content')
    .populate('editedBy', 'name email avatarColor')
    .sort({ createdAt: -1 })
    .limit(100);

  // Return a lightweight preview (first 120 chars) instead of full content
  // to keep the history list fast; full content fetched on demand.
  const preview = versions.map((v) => ({
    id: v._id,
    label: v.label,
    isAutoSnapshot: v.isAutoSnapshot,
    editedBy: v.editedBy,
    createdAt: v.createdAt,
    preview: (v.content || '').slice(0, 120),
  }));

  return res.json({ versions: preview });
}

async function getVersion(req, res) {
  const version = await DocumentVersion.findOne({ _id: req.params.versionId, document: req.doc._id });
  if (!version) return res.status(404).json({ message: 'Version not found' });
  return res.json({ version });
}

// Manually label the current state as a named snapshot (e.g. "Draft 1 complete")
async function createManualSnapshot(req, res) {
  if (req.docRole === 'viewer') {
    return res.status(403).json({ message: 'Viewers cannot create snapshots' });
  }
  const { label } = req.body;
  const version = await snapshotDocument(req.doc._id, {
    editedBy: req.user.id,
    label: label || '',
    isAutoSnapshot: false,
  });
  return res.status(201).json({ version });
}

// Roll the document back to a prior version. This restores both the Yjs
// CRDT state (so live collaborators' editors update instantly) and the
// stored markdown content, and it also records the rollback itself as a
// new version so the rollback can be undone.
async function rollbackToVersion(req, res) {
  if (req.docRole === 'viewer') {
    return res.status(403).json({ message: 'Viewers cannot roll back the document' });
  }

  const version = await DocumentVersion.findOne({ _id: req.params.versionId, document: req.doc._id });
  if (!version) return res.status(404).json({ message: 'Version not found' });

  // Snapshot current state first so this action is itself reversible.
  await snapshotDocument(req.doc._id, {
    editedBy: req.user.id,
    label: 'Auto-snapshot before rollback',
    isAutoSnapshot: true,
  });

  const updatedDoc = await restoreYjsState(req.doc._id, version.yjsState, version.content, req.user.id);

  return res.json({ document: updatedDoc, restoredFrom: version._id });
}

module.exports = { listVersions, getVersion, createManualSnapshot, rollbackToVersion };
