const Document = require('../models/Document');
const User = require('../models/User');

async function createDocument(req, res) {
  const { title } = req.body;
  const doc = await Document.create({
    title: title || 'Untitled Document',
    owner: req.user.id,
    content: '',
  });
  return res.status(201).json({ document: doc });
}

// List documents the user owns or collaborates on
async function listDocuments(req, res) {
  const docs = await Document.find({
    $or: [{ owner: req.user.id }, { 'collaborators.user': req.user.id }],
  })
    .select('title owner collaborators updatedAt createdAt')
    .populate('owner', 'name email avatarColor')
    .sort({ updatedAt: -1 });

  return res.json({ documents: docs });
}

async function getDocument(req, res) {
  const doc = await req.doc.populate([
    { path: 'owner', select: 'name email avatarColor' },
    { path: 'collaborators.user', select: 'name email avatarColor' },
  ]);
  return res.json({ document: doc, role: req.docRole });
}

async function updateTitle(req, res) {
  if (req.docRole === 'viewer') {
    return res.status(403).json({ message: 'Viewers cannot rename the document' });
  }
  const { title } = req.body;
  if (!title || !title.trim()) {
    return res.status(400).json({ message: 'title is required' });
  }
  req.doc.title = title.trim();
  await req.doc.save();
  return res.json({ document: req.doc });
}

async function deleteDocument(req, res) {
  if (req.docRole !== 'owner') {
    return res.status(403).json({ message: 'Only the owner can delete this document' });
  }
  await req.doc.deleteOne();
  return res.json({ message: 'Document deleted' });
}

// Add or update a collaborator's role by email. Owner only.
async function shareDocument(req, res) {
  if (req.docRole !== 'owner') {
    return res.status(403).json({ message: 'Only the owner can manage sharing' });
  }
  const { email, role } = req.body;
  if (!email || !['editor', 'viewer'].includes(role)) {
    return res.status(400).json({ message: 'email and a valid role (editor|viewer) are required' });
  }

  const targetUser = await User.findOne({ email: email.toLowerCase() });
  if (!targetUser) {
    return res.status(404).json({ message: 'No user found with that email' });
  }
  if (String(targetUser._id) === String(req.doc.owner)) {
    return res.status(400).json({ message: 'Owner already has full access' });
  }

  const existing = req.doc.collaborators.find((c) => String(c.user) === String(targetUser._id));
  if (existing) {
    existing.role = role;
  } else {
    req.doc.collaborators.push({ user: targetUser._id, role });
  }

  await req.doc.save();
  return res.json({ document: req.doc });
}

async function removeCollaborator(req, res) {
  if (req.docRole !== 'owner') {
    return res.status(403).json({ message: 'Only the owner can manage sharing' });
  }
  const { userId } = req.params;
  req.doc.collaborators = req.doc.collaborators.filter((c) => String(c.user) !== String(userId));
  await req.doc.save();
  return res.json({ document: req.doc });
}

module.exports = {
  createDocument,
  listDocuments,
  getDocument,
  updateTitle,
  deleteDocument,
  shareDocument,
  removeCollaborator,
};
