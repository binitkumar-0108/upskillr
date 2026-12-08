import api from './axiosInstance';

export const assessmentService = {
  getForVideo: (videoId) => api.get(`/videos/${videoId}/assessment`).then((response) => response.data),
  submitAttempt: (videoId, answers) => api.post(`/videos/${videoId}/assessment/attempts`, { answers }).then((response) => response.data),
  getMyAttempts: (videoId) => api.get(`/videos/${videoId}/assessment/attempts`).then((response) => response.data),

  // Instructor authoring
  getManaged: (videoId) => api.get(`/videos/${videoId}/assessment/manage`).then((response) => response.data),
  saveManaged: (videoId, data) => api.put(`/videos/${videoId}/assessment`, data).then((response) => response.data),
  removeManaged: (videoId) => api.delete(`/videos/${videoId}/assessment`).then((response) => response.data),
};
