import api from './axiosInstance';

export const MAX_DOCUMENT_SIZE = 50 * 1024 * 1024; // 50 MB

export function triggerBlobDownload(blob, fileName) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = fileName || 'document';
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const documentService = {
  fetchBlob: async (documentId, mode = 'download') => {
    const endpoint = mode === 'view' ? `/documents/${documentId}/view` : `/documents/${documentId}/download`;
    try {
      const response = await api.get(endpoint, { responseType: 'blob' });
      return {
        blob: response.data,
        contentType: response.headers['content-type'] || 'application/octet-stream',
      };
    } catch (error) {
      // Axios also returns the API's JSON error as a Blob on file requests.
      const body = error.response?.data;
      if (body instanceof Blob && body.type.includes('json')) {
        error.response.data = await body.text().then(JSON.parse).catch(() => null);
      }
      throw error;
    }
  },
};

export function formatFileSize(bytes) {
  if (!bytes || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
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
