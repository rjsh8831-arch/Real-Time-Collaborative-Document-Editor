const Document = require('../models/Document');

const ROLE_RANK = { viewer: 1, editor: 2, owner: 3 };

// Loads the document onto req.doc and checks the requester has at least
// `minRole` access. Use as: requireDocRole('editor')
function requireDocRole(minRole) {
  return async function docAccessMiddleware(req, res, next) {
    try {
      const doc = await Document.findById(req.params.id);
      if (!doc) return res.status(404).json({ message: 'Document not found' });

      const role = doc.roleFor(req.user.id);
      if (!role || ROLE_RANK[role] < ROLE_RANK[minRole]) {
        return res.status(403).json({ message: 'You do not have permission to do that' });
      }

      req.doc = doc;
      req.docRole = role;
      next();
    } catch (err) {
      return res.status(400).json({ message: 'Invalid document id' });
    }
  };
}

module.exports = { requireDocRole, ROLE_RANK };
