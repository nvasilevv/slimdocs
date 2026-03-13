import axios from 'axios';

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || '/api',
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      localStorage.removeItem('token');
      window.location.href = '/login';
    }
    return Promise.reject(error);
  }
);

// Auth
export const authApi = {
  register: (data: { email: string; password: string; name: string }) =>
    api.post('/auth/register', data),
  login: (data: { email: string; password: string }) =>
    api.post('/auth/login', data),
  me: () => api.get('/auth/me'),
};

// Documents
export const documentsApi = {
  list: () => api.get('/documents'),
  create: (data?: { title?: string }) => api.post('/documents', data || {}),
  get: (id: string) => api.get(`/documents/${id}`),
  update: (id: string, data: { title?: string; content?: any }) =>
    api.put(`/documents/${id}`, data),
  delete: (id: string) => api.delete(`/documents/${id}`),
  restore: (id: string) => api.post(`/documents/${id}/restore`),
  permanentDelete: (id: string) => api.delete(`/documents/${id}/permanent`),
  listTrashed: () => api.get('/documents/trash'),
  updateShare: (id: string, data: { shareMode: string }) =>
    api.put(`/documents/${id}/share`, data),
};

// Versions
export const versionsApi = {
  list: (documentId: string) => api.get(`/documents/${documentId}/versions`),
  get: (documentId: string, versionId: string) =>
    api.get(`/documents/${documentId}/versions/${versionId}`),
  create: (documentId: string, data?: { title?: string }) =>
    api.post(`/documents/${documentId}/versions`, data || {}),
  restore: (documentId: string, versionId: string) =>
    api.post(`/documents/${documentId}/versions/${versionId}/restore`),
};

// Comments
export const commentsApi = {
  list: (documentId: string) => api.get(`/documents/${documentId}/comments`),
  create: (documentId: string, data: { text: string; from: number; to: number; parentId?: string }) =>
    api.post(`/documents/${documentId}/comments`, data),
  update: (documentId: string, commentId: string, data: { text?: string; resolved?: boolean }) =>
    api.put(`/documents/${documentId}/comments/${commentId}`, data),
  delete: (documentId: string, commentId: string) =>
    api.delete(`/documents/${documentId}/comments/${commentId}`),
};

// Export
export const exportApi = {
  pdf: (id: string) => api.get(`/export/${id}/pdf`, { responseType: 'blob' }),
  docx: (id: string) => api.get(`/export/${id}/docx`, { responseType: 'blob' }),
  html: (id: string) => api.get(`/export/${id}/html`, { responseType: 'blob' }),
};

// Upload
export const uploadApi = {
  image: (file: File) => {
    const formData = new FormData();
    formData.append('image', file);
    return api.post('/upload/image', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
  },
};

// Import
export const importApi = {
  googleDoc: (data: { url?: string; docId?: string }) =>
    api.post('/import/google-doc', data),
  googleDocPreview: (params: { url?: string; docId?: string }) =>
    api.get('/import/google-doc/preview', { params }),
};

// Merge (mail merge from Google Doc template)
export const mergeApi = {
  merge: (data: { templateId?: string; googleDocUrl?: string; replacements?: Record<string, string>; signatures?: Record<string, string>; title?: string; format?: string }) =>
    api.post('/merge', data),
  preview: (data: { templateId?: string; googleDocUrl?: string; replacements?: Record<string, string> }) =>
    api.post('/merge/preview', data),
  templates: () =>
    api.get('/merge/templates'),
};

export default api;
