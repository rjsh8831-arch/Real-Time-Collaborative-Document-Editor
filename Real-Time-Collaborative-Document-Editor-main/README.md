# Inkwell — Real-Time Collaborative Document Editor

A full-stack MERN application for writing Markdown documents together in real
time, with authentication, role-based access control, and version history
with rollback.

## Features

- **Real-time collaborative editing** — powered by [Yjs](https://yjs.dev)
  (CRDT) over Socket.IO. Multiple people can type in the same document
  simultaneously with automatic, conflict-free merging — no "last write
  wins" data loss.
- **Live cursors & presence** — see who else is in the document and where
  their cursor is, via Yjs Awareness.
- **Authentication & access control** — JWT-based auth; each document has an
  owner plus collaborators with `editor` or `viewer` roles enforced on both
  the REST API and the socket layer.
- **Version history & rollback** — automatic snapshots every few minutes of
  activity, manual "save snapshot" at any time, and one-click rollback that
  restores both the CRDT state and the plain-text content.
- **Markdown editor with live preview** — CodeMirror 6 editor bound directly
  to the shared Yjs text, with a GitHub-flavored-Markdown preview pane
  (split / edit-only / preview-only views).

## Tech stack

| Layer      | Tech |
|------------|------|
| Frontend   | React 19, Vite, React Router, CodeMirror 6, `y-codemirror.next`, `react-markdown` |
| Real-time  | Yjs (CRDT), Socket.IO |
| Backend    | Node.js, Express, Socket.IO |
| Database   | MongoDB (Mongoose) |
| Auth       | JWT, bcrypt |

## How the real-time sync works

Each document has a shared `Y.Doc` with one `Y.Text` field (`content`) that
holds the Markdown source.

1. **Server-side registry** (`server/src/sockets/yjsRegistry.js`) keeps one
   in-memory `Y.Doc` per *active* document, hydrated from MongoDB on first
   use (`Document.yjsState`, stored as base64-encoded Yjs binary state).
2. When a client joins a document (`doc:join`), the server sends the full
   current CRDT state as a binary update; the client applies it to its own
   local `Y.Doc`.
3. As the user types, CodeMirror's `yCollab` extension mutates the local
   `Y.Text`, which fires a Yjs `update` event containing a small binary
   delta. That delta is sent to the server (`doc:update`) and the server
   relays it to every other client in the room — each of them applies it
   locally, so everyone converges to the same state without a central
   "truth" server needing to resolve conflicts (that's what makes it a
   CRDT rather than Operational Transform).
4. The server also applies every incoming update to its own copy and
   debounce-persists the encoded state + a derived plain-text snapshot to
   MongoDB, so the document survives server restarts and can be reloaded by
   users who join later.
5. Cursor position / selection / user color is synced separately via Yjs
   **Awareness**, which is ephemeral (never persisted) and cleared when a
   user disconnects.

## Version history design

Every N minutes of active editing (and whenever a user clicks "Save
snapshot"), the server writes a `DocumentVersion` record containing both the
Markdown text and the full encoded Yjs state at that moment. Rolling back:

1. Snapshots the *current* state first (so a rollback is itself reversible).
2. Replaces the server's in-memory `Y.Doc` with one rebuilt from the chosen
   version's saved state, and persists it.
3. Clients simply reload their socket connection to resync to the restored
   state — this avoids trying to "diff" two points in CRDT history, which is
   unnecessary complexity for this use case.

## Project structure

```
collab-doc-editor/
├── server/
│   └── src/
│       ├── config/db.js              # Mongo connection
│       ├── models/                   # User, Document, DocumentVersion
│       ├── middleware/               # JWT auth, document role-based access
│       ├── controllers/              # auth, document, version-history logic
│       ├── routes/                   # REST endpoints
│       ├── sockets/
│       │   ├── yjsRegistry.js        # in-memory CRDT state + persistence
│       │   └── collabSocket.js       # Socket.IO auth, rooms, presence
│       ├── app.js                    # Express app
│       └── index.js                  # HTTP + Socket.IO entrypoint
└── client/
    └── src/
        ├── api/client.js             # REST client
        ├── context/AuthContext.jsx   # auth state
        ├── hooks/useCollabDoc.js     # Socket.IO + Yjs + Awareness wiring
        ├── components/
        │   ├── CollabEditor.jsx      # CodeMirror bound to Y.Text
        │   ├── MarkdownPreview.jsx   # live-rendered markdown
        │   ├── PresenceBar.jsx
        │   ├── VersionHistoryPanel.jsx
        │   └── ShareModal.jsx
        └── pages/
            ├── LoginPage.jsx / RegisterPage.jsx
            ├── DashboardPage.jsx
            └── EditorPage.jsx
```

## Setup

### Prerequisites
- Node.js 18+
- A MongoDB instance (local or a free [MongoDB Atlas](https://www.mongodb.com/atlas) cluster)

### 1. Backend

```bash
cd server
cp .env.example .env      # then edit MONGODB_URI and JWT_SECRET
npm install
npm run dev                # nodemon, http://localhost:4000
```

### 2. Frontend

```bash
cd client
cp .env.example .env       # defaults to http://localhost:4000/api, edit if needed
npm install
npm run dev                 # http://localhost:5173
```

Open the app in two different browser windows (or one normal + one
incognito, since auth is per-browser), sign up two accounts, share a
document between them, and edit at the same time to see the real-time sync
and presence in action.

### 3. Production build

```bash
cd client && npm run build   # outputs client/dist — serve as static files
cd server && npm start       # run behind a process manager (pm2, etc.)
```

## Possible extensions

- Rich-text (WYSIWYG) mode using Yjs's `y-prosemirror` binding alongside the
  current Markdown mode.
- Comment threads anchored to text ranges.
- Export to PDF/DOCX.
- Redis-backed Yjs persistence adapter if you need to run multiple server
  instances behind a load balancer (the current in-memory registry assumes a
  single Node process).
