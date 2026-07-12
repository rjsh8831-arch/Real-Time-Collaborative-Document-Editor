import { useState } from 'react';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';

export default function ShareModal({ doc, onClose, onUpdated }) {
  const { token } = useAuth();
  const [email, setEmail] = useState('');
  const [role, setRole] = useState('editor');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function handleAdd(e) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const data = await api.shareDocument(token, doc._id, email, role);
      setEmail('');
      onUpdated(data.document);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleRemove(userId) {
    try {
      const data = await api.removeCollaborator(token, doc._id, userId);
      onUpdated(data.document);
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h3>Share "{doc.title}"</h3>
          <button className="icon-button" onClick={onClose} aria-label="Close">
            ✕
          </button>
        </div>

        <form className="share-form" onSubmit={handleAdd}>
          <input
            type="email"
            placeholder="Collaborator's email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
          <select value={role} onChange={(e) => setRole(e.target.value)}>
            <option value="editor">Can edit</option>
            <option value="viewer">Can view</option>
          </select>
          <button type="submit" className="btn btn-primary" disabled={busy}>
            {busy ? 'Adding…' : 'Add'}
          </button>
        </form>

        {error && <p className="form-error">{error}</p>}

        <ul className="collaborator-list">
          {doc.collaborators?.length === 0 && <li className="muted">No collaborators yet.</li>}
          {doc.collaborators?.map((c) => (
            <li key={c.user._id || c.user} className="collaborator-item">
              <span>{c.user.name || c.user.email || 'Unknown user'}</span>
              <span className="role-tag">{c.role}</span>
              <button className="icon-button" onClick={() => handleRemove(c.user._id || c.user)}>
                Remove
              </button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
