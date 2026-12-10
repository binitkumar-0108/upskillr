import api from './axiosInstance';

export const noteService = {
  getByCourse: (courseId) => api.get(`/courses/${courseId}/notes`).then((response) => response.data),
  add: (courseId, data) => api.post(`/courses/${courseId}/notes`, data).then((response) => response.data),
  update: (noteId, data) => api.put(`/notes/${noteId}`, data).then((response) => response.data),
  remove: (noteId) => api.delete(`/notes/${noteId}`).then((response) => response.data),
};
