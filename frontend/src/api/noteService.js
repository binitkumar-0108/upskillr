import api from './axiosInstance';

const buildConfig = (data, onProgress) => {
  if (!(data instanceof FormData)) return undefined;
  return {
    headers: { 'Content-Type': 'multipart/form-data' },
    onUploadProgress: (event) => {
      if (onProgress && event.total) {
        onProgress(Math.round((event.loaded * 100) / event.total));
      }
    },
  };
};

export const noteService = {
  getByCourse: (courseId) => api.get(`/courses/${courseId}/notes`).then((response) => response.data),
  add: (courseId, data, onProgress) =>
    api.post(`/courses/${courseId}/notes`, data, buildConfig(data, onProgress)).then((response) => response.data),
  update: (noteId, data, onProgress) =>
    api.put(`/notes/${noteId}`, data, buildConfig(data, onProgress)).then((response) => response.data),
  remove: (noteId) => api.delete(`/notes/${noteId}`).then((response) => response.data),
};
