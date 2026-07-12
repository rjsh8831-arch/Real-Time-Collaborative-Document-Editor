import { useEffect, useState } from 'react';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';

function formatTime(iso) {
  const d = new Date(iso);
  return d.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export default function VersionHistoryPanel({ docId, role, onClose, onRestored }) {
  const { token } = useAuth();
  const [versions, setVersions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [label, setLabel] = useState('');
  const [busyId, setBusyId] = useState(null);
  const [error, setError] = useState('');

  const canEdit = role === 'owner' || role === 'editor';

  async function refresh() {
    setLoading(true);
    try {
      const data = await api.listVersions(token, docId);
      setVersions(data.versions);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [docId]);

  async function handleSnapshot(e) {
    e.preventDefault();
    try {
      await api.createSnapshot(token, docId, label);
      setLabel('');
      refresh();
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleRollback(versionId) {
    if (!window.confirm('Roll back to this version? Your current state will be saved as a snapshot first.')) {
      return;
    }
    setBusyId(versionId);
    try {
      await api.rollback(token, docId, versionId);
      onRestored?.();
      refresh();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyId(null);
    }
  }

  return (
    <aside className="version-panel">
      <div className="version-panel-header">
        <h3>Version history</h3>
        <button className="icon-button" onClick={onClose} aria-label="Close version history">
          ✕
        </button>
      </div>

      {canEdit && (
        <form className="snapshot-form" onSubmit={handleSnapshot}>
          <input
            type="text"
            placeholder="Label this snapshot (optional)"
            value={label}
            onChange={(e) => setLabel(e.target.value)}
          />
          <button type="submit" className="btn btn-secondary">
            Save snapshot
          </button>
        </form>
      )}

      {error && <p className="form-error">{error}</p>}

      {loading ? (
        <p className="muted">Loading history…</p>
      ) : versions.length === 0 ? (
        <p className="muted">No snapshots yet. They're taken automatically as you edit.</p>
      ) : (
        <ul className="version-list">
          {versions.map((v) => (
            <li key={v.id} className="version-item">
              <div className="version-meta">
                <span className="version-label">
                  {v.label || (v.isAutoSnapshot ? 'Auto-snapshot' : 'Snapshot')}
                </span>
                <span className="version-time">{formatTime(v.createdAt)}</span>
              </div>
              <div className="version-editor">by {v.editedBy?.name || 'Unknown'}</div>
              <p className="version-preview">{v.preview || '(empty)'}</p>
              {canEdit && (
                <button
                  className="btn btn-ghost btn-small"
                  disabled={busyId === v.id}
                  onClick={() => handleRollback(v.id)}
                >
                  {busyId === v.id ? 'Restoring…' : 'Restore this version'}
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </aside>
  );
}
