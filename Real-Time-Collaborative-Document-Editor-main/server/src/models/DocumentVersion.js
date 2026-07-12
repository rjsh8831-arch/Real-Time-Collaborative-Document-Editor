const mongoose = require('mongoose');

// Each snapshot captures the full markdown content + yjs state at a point in
// time, so rollback can restore both the readable text and the CRDT state
// (avoiding merge weirdness when collaborators are actively editing).
const documentVersionSchema = new mongoose.Schema(
  {
    document: { type: mongoose.Schema.Types.ObjectId, ref: 'Document', required: true, index: true },
    content: { type: String, default: '' },
    yjsState: { type: String, default: '' },
    editedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    label: { type: String, default: '' }, // optional user-given label, e.g. "Before major rewrite"
    isAutoSnapshot: { type: Boolean, default: true },
  },
  { timestamps: true }
);

documentVersionSchema.index({ document: 1, createdAt: -1 });

module.exports = mongoose.model('DocumentVersion', documentVersionSchema);
