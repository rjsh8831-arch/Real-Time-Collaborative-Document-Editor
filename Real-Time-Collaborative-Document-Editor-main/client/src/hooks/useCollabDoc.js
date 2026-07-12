import { useEffect, useRef, useState } from 'react';
import { io } from 'socket.io-client';
import * as Y from 'yjs';
import { Awareness } from 'y-protocols/awareness';
import { BASE_URL } from '../api/client';

const SOCKET_URL = BASE_URL.replace(/\/api\/?$/, '');

// Wires up a Y.Doc + Awareness instance to a Socket.IO room for a single
// document. Returns everything the editor needs: the shared ydoc/awareness
// (for binding to CodeMirror via y-codemirror.next), connection status,
// the caller's role, and the live presence list.
export function useCollabDoc(docId, token) {
  const [status, setStatus] = useState('connecting'); // connecting | synced | error
  const [role, setRole] = useState(null);
  const [presenceList, setPresenceList] = useState([]);
  const [errorMessage, setErrorMessage] = useState(null);

  const ydocRef = useRef(null);
  const awarenessRef = useRef(null);
  const socketRef = useRef(null);

  if (!ydocRef.current) ydocRef.current = new Y.Doc();
  if (!awarenessRef.current) awarenessRef.current = new Awareness(ydocRef.current);

  useEffect(() => {
    if (!docId || !token) return undefined;

    const ydoc = ydocRef.current;
    const awareness = awarenessRef.current;
    const socket = io(SOCKET_URL, { auth: { token }, transports: ['websocket', 'polling'] });
    socketRef.current = socket;

    function onLocalUpdate(update, origin) {
      if (origin === 'remote') return; // don't echo back updates that came from the server
      socket.emit('doc:update', { docId, update: Array.from(update) });
    }
    ydoc.on('update', onLocalUpdate);

    function onAwarenessUpdate() {
      const state = awareness.getLocalState();
      socket.emit('awareness:update', { docId, state });
    }
    awareness.on('update', onAwarenessUpdate);

    socket.on('connect', () => {
      socket.emit('doc:join', { docId }, (res) => {
        if (!res?.ok) {
          setStatus('error');
          setErrorMessage(res?.error || 'Could not join document');
          return;
        }
        Y.applyUpdate(ydoc, new Uint8Array(res.state), 'remote');
        setRole(res.role);
        setStatus('synced');
      });
    });

    socket.on('doc:update', ({ update }) => {
      Y.applyUpdate(ydoc, new Uint8Array(update), 'remote');
    });

    socket.on('doc:presence', (list) => setPresenceList(list));

    socket.on('awareness:update', ({ socketId, user, state }) => {
      // Namespace remote client ids to avoid collisions with our own clientID.
      const remoteClientId = hashSocketId(socketId);
      if (state) {
        awareness.states.set(remoteClientId, { ...state, user });
      } else {
        awareness.states.delete(remoteClientId);
      }
      awareness.emit('change', [{ added: [], updated: [remoteClientId], removed: [] }, 'remote']);
    });

    socket.on('awareness:leave', ({ socketId }) => {
      const remoteClientId = hashSocketId(socketId);
      awareness.states.delete(remoteClientId);
      awareness.emit('change', [{ added: [], updated: [], removed: [remoteClientId] }, 'remote']);
    });

    socket.on('connect_error', (err) => {
      setStatus('error');
      setErrorMessage(err.message);
    });

    socket.on('doc:error', ({ message }) => setErrorMessage(message));

    return () => {
      socket.emit('doc:leave');
      socket.disconnect();
      ydoc.off('update', onLocalUpdate);
      awareness.off('update', onAwarenessUpdate);
    };
  }, [docId, token]);

  return {
    ydoc: ydocRef.current,
    awareness: awarenessRef.current,
    status,
    role,
    presenceList,
    errorMessage,
    socket: socketRef,
  };
}

// Deterministically map a Socket.IO id string to a numeric Yjs client id.
function hashSocketId(socketId) {
  let hash = 0;
  for (let i = 0; i < socketId.length; i++) {
    hash = (hash * 31 + socketId.charCodeAt(i)) | 0;
  }
  return Math.abs(hash) + 1;
}
