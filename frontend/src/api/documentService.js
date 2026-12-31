import api from './axiosInstance';

export const MAX_DOCUMENT_SIZE = 50 * 1024 * 1024; // 50 MB

export const DOCUMENT_CATEGORIES = [
  { value: 'course_material', label: 'Course Material' },
  { value: 'brochure', label: 'Course Brochure' },
  { value: 'guide', label: 'PDF Guide' },
  { value: 'information', label: 'Information Document' },
  { value: 'other', label: 'Other' },
];

export const documentService = {
  getByCourse: (courseId) =>
    api.get(`/courses/${courseId}/documents`).then((res) => res.data),

  list: (params = {}) =>
    api.get('/documents', { params }).then((res) => res.data),

  uploadToCourse: (courseId, formData, onProgress) =>
    api
      .post(`/courses/${courseId}/documents`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
        onUploadProgress: (event) => {
          if (onProgress && event.total) {
            onProgress(Math.round((event.loaded * 100) / event.total));
          }
        },
      })
      .then((res) => res.data),

  uploadPlatform: (formData, onProgress) =>
    api
      .post('/documents', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
        onUploadProgress: (event) => {
          if (onProgress && event.total) {
            onProgress(Math.round((event.loaded * 100) / event.total));
          }
        },
      })
      .then((res) => res.data),

  update: (documentId, formData, onProgress) =>
    api
      .put(`/documents/${documentId}`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
        onUploadProgress: (event) => {
          if (onProgress && event.total) {
            onProgress(Math.round((event.loaded * 100) / event.total));
          }
        },
      })
      .then((res) => res.data),

  remove: (documentId) =>
    api.delete(`/documents/${documentId}`).then((res) => res.data),

  fetchBlob: async (documentId, mode = 'download') => {
    const endpoint = mode === 'view' ? `/documents/${documentId}/view` : `/documents/${documentId}/download`;
    const response = await api.get(endpoint, { responseType: 'blob' });
    return {
      blob: response.data,
      contentType: response.headers['content-type'] || 'application/octet-stream',
    };
  },
};

export function formatFileSize(bytes) {
  if (!bytes || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function getCategoryLabel(value) {
  return DOCUMENT_CATEGORIES.find((item) => item.value === value)?.label || 'Document';
}

export function validateDocumentFile(file) {
  if (!file) return 'Please select a PDF or DOCX file';
  const name = file.name || '';
  const ext = name.toLowerCase().slice(name.lastIndexOf('.'));
  if (!['.pdf', '.docx'].includes(ext)) {
    return 'Only PDF (.pdf) and DOCX (.docx) files are allowed';
  }
  const allowedMimes = [
    'application/pdf',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/octet-stream',
    '',
  ];
  if (!allowedMimes.includes((file.type || '').toLowerCase())) {
    return 'Invalid file type. Please choose a valid PDF or DOCX file.';
  }
  if (file.size > MAX_DOCUMENT_SIZE) {
    return 'File size must not exceed 50 MB.';
  }
  if (file.size === 0) {
    return 'The selected file is empty';
  }
  return null;
}
