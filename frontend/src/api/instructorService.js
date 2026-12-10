import api from './axiosInstance';

export const instructorService = {
  getOverview: () => api.get('/instructors/overview').then((response) => response.data),
  getCourseStudents: (courseId) => api.get(`/instructors/courses/${courseId}/students`).then((response) => response.data),
  getProgressByPeriod: ({ start, end }) => api.get('/instructors/progress', { params: { start, end } }).then((response) => response.data),
  listVerification: (params = {}) => api.get('/instructors/verification', { params }).then((response) => response.data),
  updateVerification: (instructorId, data) => api.patch(`/instructors/verification/${instructorId}`, data).then((response) => response.data),
  getMyVerification: () => api.get('/instructors/verification/mine').then((response) => response.data),
};
