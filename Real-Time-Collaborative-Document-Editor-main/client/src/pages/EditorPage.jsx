import { useEffect, useState, useCallback } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useCollabDoc } from '../hooks/useCollabDoc';
import { api } from '../api/client';
import CollabEditor from '../components/CollabEditor';
import MarkdownPreview from '../components/MarkdownPreview';
import PresenceBar from '../components/PresenceBar';
import VersionHistoryPanel from '../components/VersionHistoryPanel';
import ShareModal from '../components/ShareModal';

export default function EditorPage() {
  const { id } = useParams();
  const { token, user } = useAuth();
  const navigate = useNavigate();

  const [doc, setDoc] = useState(null);
  const [title, setTitle] = useState('');
  const [loadError, setLoadError] = useState('');
  const [showHistory, setShowHistory] = useState(false);
  const [showShare, setShowShare] = useState(false);
  const [view, setView] = useState('split'); // 'split' | 'edit' | 'preview'

  const { ydoc, awareness, status, role, presenceList, errorMessage } = useCollabDoc(id, token);

  useEffect(() => {
    api
      .getDocument(token, id)
      .then((data) => {
        setDoc(data.document);
        setTitle(data.document.title);
      })
      .catch((err) => setLoadError(err.message));
  }, [id, token]);

  const handleTitleBlur = useCallback(async () => {
    if (!title.trim() || title === doc?.title) return;
    try {
      const data = await api.updateTitle(token, id, title);
      setDoc(data.document);
    } catch (err) {
      setLoadError(err.message);
    }
  }, [title, doc, token, id]);

  const handleRestored = useCallback(() => {
    // The server broadcasts the restored Yjs state to all room members via
    // the normal doc:update flow on their next reconnect; simplest correct
    // refresh here is to just reload the page so the CRDT re-syncs cleanly.
    window.location.reload();
  }, []);

  if (loadError) {
    return (
      <div className="editor-error-screen">
        <p>{loadError}</p>
        <Link to="/">Back to dashboard</Link>
      </div>
    );
  }

  if (!doc) return <div className="editor-loading">Loading document…</div>;

  const isOwner = role === 'owner';
  const readOnly = role === 'viewer';

  return (
    <div className="editor-page">
      <header className="editor-topbar">
        <button className="icon-button" onClick={() => navigate('/')} aria-label="Back">
          ←
        </button>
        <input
          className="title-input"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          onBlur={handleTitleBlur}
          disabled={readOnly}
        />
        {readOnly && <span className="viewer-badge">View only</span>}

        <div className="editor-topbar-right">
          <div className="view-toggle">
            <button className={view === 'edit' ? 'active' : ''} onClick={() => setView('edit')}>
              Edit
            </button>
            <button className={view === 'split' ? 'active' : ''} onClick={() => setView('split')}>
              Split
            </button>
            <button className={view === 'preview' ? 'active' : ''} onClick={() => setView('preview')}>
              Preview
            </button>
          </div>

          <PresenceBar presenceList={presenceList} status={status} />

          {isOwner && (
            <button className="btn btn-ghost" onClick={() => setShowShare(true)}>
              Share
            </button>
          )}
          <button className="btn btn-ghost" onClick={() => setShowHistory((s) => !s)}>
            History
          </button>
        </div>
      </header>

      {errorMessage && <div className="editor-banner-error">{errorMessage}</div>}

      <div className="editor-body">
        <div className={`editor-panes view-${view}`}>
          {(view === 'edit' || view === 'split') && (
            <CollabEditor ydoc={ydoc} awareness={awareness} role={role} user={user} />
          )}
          {(view === 'preview' || view === 'split') && <MarkdownPreview ydoc={ydoc} />}
        </div>

        {showHistory && (
          <VersionHistoryPanel
            docId={id}
            role={role}
            onClose={() => setShowHistory(false)}
            onRestored={handleRestored}
          />
        )}
      </div>

      {showShare && doc && (
        <ShareModal doc={doc} onClose={() => setShowShare(false)} onUpdated={(d) => setDoc(d)} />
      )}
    </div>
  );
}
