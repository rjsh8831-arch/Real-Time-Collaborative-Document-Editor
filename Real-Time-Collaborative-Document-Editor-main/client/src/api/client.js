const BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:4000/api';

async function request(path, { method = 'GET', body, token } = {}) {
  const res = await fetch(`${BASE_URL}${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.message || `Request failed (${res.status})`);
  }
  return data;
}

export const api = {
  register: (payload) => request('/auth/register', { method: 'POST', body: payload }),
  login: (payload) => request('/auth/login', { method: 'POST', body: payload }),
  me: (token) => request('/auth/me', { token }),

  listDocuments: (token) => request('/documents', { token }),
  createDocument: (token, title) => request('/documents', { method: 'POST', body: { title }, token }),
  getDocument: (token, id) => request(`/documents/${id}`, { token }),
  updateTitle: (token, id, title) => request(`/documents/${id}/title`, { method: 'PATCH', body: { title }, token }),
  deleteDocument: (token, id) => request(`/documents/${id}`, { method: 'DELETE', token }),
  shareDocument: (token, id, email, role) =>
    request(`/documents/${id}/share`, { method: 'POST', body: { email, role }, token }),
  removeCollaborator: (token, id, userId) =>
    request(`/documents/${id}/share/${userId}`, { method: 'DELETE', token }),

  listVersions: (token, id) => request(`/documents/${id}/versions`, { token }),
  getVersion: (token, id, versionId) => request(`/documents/${id}/versions/${versionId}`, { token }),
  createSnapshot: (token, id, label) =>
    request(`/documents/${id}/versions`, { method: 'POST', body: { label }, token }),
  rollback: (token, id, versionId) =>
    request(`/documents/${id}/versions/${versionId}/rollback`, { method: 'POST', token }),
};

export { BASE_URL };
