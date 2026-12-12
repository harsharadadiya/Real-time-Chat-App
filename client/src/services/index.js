// Every REST call in one place. Components call these instead of using axios directly.
import { api } from '@/lib/api';

export const authService = {
  register: (data) => api.post('/auth/register', data).then((r) => r.data),
  login: (data) => api.post('/auth/login', data).then((r) => r.data),
  me: () => api.get('/auth/me').then((r) => r.data.user),
};

export const userService = {
  search: (q) => api.get('/users', { params: { q, limit: 15 } }).then((r) => r.data.users),
  updateMe: (data) => api.patch('/users/me', data).then((r) => r.data.user),
  deleteMe: (password) => api.delete('/users/me', { data: { password } }).then((r) => r.data),
};

export const conversationService = {
  list: () => api.get('/conversations').then((r) => r.data.conversations),
  get: (id) => api.get(`/conversations/${id}`).then((r) => r.data.conversation),
  startDirect: (userId) => api.post('/conversations/direct', { userId }).then((r) => r.data.conversation),
  createGroup: (name, memberIds) => api.post('/conversations/group', { name, memberIds }).then((r) => r.data.conversation),
  rename: (id, name) => api.patch(`/conversations/${id}`, { name }).then((r) => r.data.conversation),
  addMembers: (id, memberIds) => api.post(`/conversations/${id}/members`, { memberIds }).then((r) => r.data.conversation),
  removeMember: (id, userId) => api.delete(`/conversations/${id}/members/${userId}`).then((r) => r.data),
  markRead: (id) => api.post(`/conversations/${id}/read`).then((r) => r.data),
};

export const messageService = {
  /** Newest page first; pass `before` (a message id) to load older messages */
  history: (conversationId, before) =>
    api.get(`/conversations/${conversationId}/messages`, { params: { limit: 30, ...(before && { before }) } }).then((r) => r.data),
  send: (conversationId, text, clientId) => api.post(`/conversations/${conversationId}/messages`, { text, clientId }).then((r) => r.data.message),
  sendImage: (conversationId, file, text, clientId, onProgress) => {
    const form = new FormData();
    form.append('image', file);
    if (text) form.append('text', text);
    if (clientId) form.append('clientId', clientId);
    return api
      .post(`/conversations/${conversationId}/images`, form, {
        timeout: 120_000,
        onUploadProgress: (e) => e.total && onProgress?.(Math.round((e.loaded / e.total) * 100)),
      })
      .then((r) => r.data.message);
  },
};
