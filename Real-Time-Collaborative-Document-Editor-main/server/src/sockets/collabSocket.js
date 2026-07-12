const { verifyToken } = require('../utils/jwt');
const User = require('../models/User');
const Document = require('../models/Document');
const {
  applyClientUpdate,
  getStateUpdate,
  registerConnection,
  unregisterConnection,
  snapshotDocument,
} = require('./yjsRegistry');

// docId -> Map<socketId, { userId, name, avatarColor }>
const presence = new Map();

function roomName(docId) {
  return `doc:${docId}`;
}

function getPresenceList(docId) {
  const map = presence.get(roomName(docId));
  if (!map) return [];
  return Array.from(map.values());
}

function initCollabSocket(io) {
  // Authenticate every socket connection via JWT passed in the handshake.
  io.use(async (socket, next) => {
    try {
      const token = socket.handshake.auth?.token;
      if (!token) return next(new Error('Authentication required'));

      const decoded = verifyToken(token);
      const user = await User.findById(decoded.id);
      if (!user) return next(new Error('User no longer exists'));

      socket.user = { id: String(user._id), name: user.name, avatarColor: user.avatarColor };
      next();
    } catch (err) {
      next(new Error('Invalid or expired token'));
    }
  });

  io.on('connection', (socket) => {
    let currentDocId = null;

    socket.on('doc:join', async ({ docId }, ack) => {
      try {
        const doc = await Document.findById(docId);
        if (!doc) return ack?.({ ok: false, error: 'Document not found' });

        const role = doc.roleFor(socket.user.id);
        if (!role) return ack?.({ ok: false, error: 'Access denied' });

        currentDocId = docId;
        socket.docRole = role;
        socket.join(roomName(docId));
        registerConnection(docId, socket.id);

        const rn = roomName(docId);
        if (!presence.has(rn)) presence.set(rn, new Map());
        presence.get(rn).set(socket.id, { ...socket.user, role });

        // Send the current CRDT state so the client can initialize its Y.Doc.
        const stateUpdate = await getStateUpdate(docId);

        io.to(rn).emit('doc:presence', getPresenceList(docId));

        ack?.({
          ok: true,
          role,
          state: Array.from(stateUpdate), // send as plain array over JSON-safe socket.io payload
        });
      } catch (err) {
        ack?.({ ok: false, error: err.message });
      }
    });

    // Client sends a Yjs update (array of bytes) whenever the local doc changes.
    socket.on('doc:update', async ({ docId, update }) => {
      try {
        if (socket.docRole === 'viewer') return; // silently ignore — viewers are read-only
        const bytes = new Uint8Array(update);
        await applyClientUpdate(docId, bytes, socket.user.id);
        // Relay the raw update to every other client in the room; each
        // client applies it locally via Y.applyUpdate for near-instant sync.
        socket.to(roomName(docId)).emit('doc:update', { update });
      } catch (err) {
        socket.emit('doc:error', { message: err.message });
      }
    });

    // Cursor / selection awareness (ephemeral, not persisted).
    socket.on('awareness:update', ({ docId, state }) => {
      socket.to(roomName(docId)).emit('awareness:update', {
        socketId: socket.id,
        user: socket.user,
        state,
      });
    });

    socket.on('doc:snapshot', async ({ docId, label }) => {
      if (socket.docRole === 'viewer') return;
      try {
        await snapshotDocument(docId, { editedBy: socket.user.id, label, isAutoSnapshot: false });
      } catch (err) {
        socket.emit('doc:error', { message: err.message });
      }
    });

    function leaveCurrentDoc() {
      if (!currentDocId) return;
      const rn = roomName(currentDocId);
      unregisterConnection(currentDocId, socket.id);
      presence.get(rn)?.delete(socket.id);
      io.to(rn).emit('doc:presence', getPresenceList(currentDocId));
      io.to(rn).emit('awareness:leave', { socketId: socket.id });
      currentDocId = null;
    }

    socket.on('doc:leave', leaveCurrentDoc);
    socket.on('disconnect', leaveCurrentDoc);
  });
}

module.exports = { initCollabSocket };
