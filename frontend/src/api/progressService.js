import api from './axiosInstance';

export const progressService = {
  getMine: () => api.get('/progress/mine').then((response) => response.data),
  getMyAssessments: () => api.get('/progress/assessments/mine').then((response) => response.data),
  getMyCourses: () => api.get('/progress/courses').then((response) => response.data),
  completeLesson: (courseId, videoId) => api.post(`/progress/${courseId}/${videoId}/complete`).then((response) => response.data),
};
