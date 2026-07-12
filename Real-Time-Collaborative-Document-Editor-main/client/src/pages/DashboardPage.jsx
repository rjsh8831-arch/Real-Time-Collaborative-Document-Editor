import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { api } from '../api/client';

function formatTime(iso) {
  return new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

export default function DashboardPage() {
  const { token, user, logout } = useAuth();
  const navigate = useNavigate();
  const [docs, setDocs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState('');

  async function refresh() {
    setLoading(true);
    try {
      const data = await api.listDocuments(token);
      setDocs(data.documents);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function handleCreate() {
    setCreating(true);
    try {
      const data = await api.createDocument(token, 'Untitled Document');
      navigate(`/documents/${data.document._id}`);
    } catch (err) {
      setError(err.message);
    } finally {
      setCreating(false);
    }
  }

  async function handleDelete(id, e) {
    e.stopPropagation();
    if (!window.confirm('Delete this document? This cannot be undone.')) return;
    try {
      await api.deleteDocument(token, id);
      setDocs((prev) => prev.filter((d) => d._id !== id));
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <div className="dashboard">
      <header className="dashboard-header">
        <div className="brand-mark">Inkwell</div>
        <div className="dashboard-header-right">
          <span className="muted">{user?.name}</span>
          <button className="btn btn-ghost" onClick={logout}>
            Log out
          </button>
        </div>
      </header>

      <main className="dashboard-main">
        <div className="dashboard-toolbar">
          <h1>Your documents</h1>
          <button className="btn btn-primary" onClick={handleCreate} disabled={creating}>
            {creating ? 'Creating…' : '+ New document'}
          </button>
        </div>

        {error && <p className="form-error">{error}</p>}

        {loading ? (
          <p className="muted">Loading…</p>
        ) : docs.length === 0 ? (
          <div className="empty-state">
            <p>You don't have any documents yet.</p>
            <button className="btn btn-primary" onClick={handleCreate}>
              Create your first document
            </button>
          </div>
        ) : (
          <ul className="doc-grid">
            {docs.map((doc) => {
              const isOwner = doc.owner?._id === user?.id || doc.owner === user?.id;
              return (
                <li key={doc._id} className="doc-card" onClick={() => navigate(`/documents/${doc._id}`)}>
                  <div className="doc-card-title">{doc.title}</div>
                  <div className="doc-card-meta">
                    <span>{isOwner ? 'Owned by you' : `Shared by ${doc.owner?.name || 'someone'}`}</span>
                    <span>Updated {formatTime(doc.updatedAt)}</span>
                  </div>
                  {isOwner && (
                    <button className="doc-card-delete" onClick={(e) => handleDelete(doc._id, e)}>
                      Delete
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </main>
    </div>
  );
}
