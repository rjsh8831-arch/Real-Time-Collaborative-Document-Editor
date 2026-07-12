const mongoose = require('mongoose');

const collaboratorSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    role: { type: String, enum: ['editor', 'viewer'], default: 'editor' },
  },
  { _id: false }
);

const documentSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true, default: 'Untitled Document' },

    // Markdown plain-text snapshot — kept in sync from the Yjs doc on each
    // persisted update so the doc is readable/searchable outside the CRDT.
    content: { type: String, default: '' },

    // Serialized Yjs document state (binary CRDT state vector), stored as
    // base64. This is the source of truth for real-time merge/reconstruction.
    yjsState: { type: String, default: '' },

    owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    collaborators: [collaboratorSchema],

    isPublic: { type: Boolean, default: false }, // if true, any authenticated user can view

    lastEditedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

documentSchema.index({ owner: 1 });
documentSchema.index({ 'collaborators.user': 1 });

// Determine effective role for a given user id: 'owner' | 'editor' | 'viewer' | null
documentSchema.methods.roleFor = function roleFor(userId) {
  const uid = String(userId);
  if (String(this.owner) === uid) return 'owner';
  const collab = this.collaborators.find((c) => String(c.user) === uid);
  if (collab) return collab.role;
  if (this.isPublic) return 'viewer';
  return null;
};

module.exports = mongoose.model('Document', documentSchema);
