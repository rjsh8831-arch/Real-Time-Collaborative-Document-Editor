import { useEffect, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';

export default function MarkdownPreview({ ydoc }) {
  const [text, setText] = useState('');

  useEffect(() => {
    const yText = ydoc.getText('content');
    setText(yText.toString());

    const observer = () => setText(yText.toString());
    yText.observe(observer);
    return () => yText.unobserve(observer);
  }, [ydoc]);

  return (
    <div className="preview-surface">
      {text.trim() ? (
        <ReactMarkdown remarkPlugins={[remarkGfm]}>{text}</ReactMarkdown>
      ) : (
        <p className="preview-empty">Preview will appear here as you type…</p>
      )}
    </div>
  );
}
