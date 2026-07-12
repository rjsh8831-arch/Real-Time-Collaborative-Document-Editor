const FALLBACK_COLOR = '#6366f1';

function initials(name = '?') {
  return name
    .split(' ')
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();
}

export default function PresenceBar({ presenceList, status }) {
  return (
    <div className="presence-bar">
      <span className={`status-dot status-${status}`} title={status} />
      <div className="presence-avatars">
        {presenceList.map((p) => (
          <div
            key={p.id + p.role}
            className="presence-avatar"
            style={{ background: p.avatarColor || FALLBACK_COLOR }}
            title={`${p.name} · ${p.role}`}
          >
            {initials(p.name)}
          </div>
        ))}
      </div>
      <span className="presence-count">
        {presenceList.length} {presenceList.length === 1 ? 'person' : 'people'} here
      </span>
    </div>
  );
}
