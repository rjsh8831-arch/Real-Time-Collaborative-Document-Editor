import { useEffect, useRef } from 'react';
import { EditorState } from '@codemirror/state';
import { EditorView, keymap, placeholder as placeholderExt } from '@codemirror/view';
import { defaultKeymap, history, historyKeymap } from '@codemirror/commands';
import { markdown } from '@codemirror/lang-markdown';
import { yCollab } from 'y-codemirror.next';

// Renders a CodeMirror editor whose content is the shared Y.Text ("content")
// field, kept in sync in real time via yCollab. Read-only when role is
// 'viewer'. Remote cursors/selections render automatically via yCollab using
// each collaborator's awareness state (name + color).
export default function CollabEditor({ ydoc, awareness, role, user }) {
  const containerRef = useRef(null);
  const viewRef = useRef(null);

  useEffect(() => {
    if (!containerRef.current) return undefined;

    awareness.setLocalStateField('user', {
      name: user?.name || 'Anonymous',
      color: user?.avatarColor || '#6366f1',
    });

    const yText = ydoc.getText('content');
    const readOnly = role === 'viewer';

    const state = EditorState.create({
      doc: yText.toString(),
      extensions: [
        history(),
        keymap.of([...defaultKeymap, ...historyKeymap]),
        markdown(),
        placeholderExt('Start writing in Markdown…'),
        EditorView.lineWrapping,
        yCollab(yText, awareness),
        EditorView.editable.of(!readOnly),
        EditorView.theme({
          '&': { height: '100%', fontSize: '14.5px' },
          '.cm-scroller': { fontFamily: "'JetBrains Mono', 'Fira Code', monospace", overflow: 'auto' },
          '.cm-content': { padding: '20px 24px' },
          '.cm-gutters': { display: 'none' },
        }),
      ],
    });

    const view = new EditorView({ state, parent: containerRef.current });
    viewRef.current = view;

    return () => view.destroy();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ydoc, awareness, role]);

  return <div ref={containerRef} className="editor-surface" />;
}
