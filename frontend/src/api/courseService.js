import api from './axiosInstance';

export const courseService = {
  // GET /api/courses — all published courses
  getAll: () => api.get('/courses').then((r) => r.data),

  // GET /api/courses/:id
  getById: (id) => api.get(`/courses/${id}`).then((r) => r.data),

  // POST /api/courses — { title, description, category }
  create: (data) => api.post('/courses', data).then((r) => r.data),

  // DELETE /api/courses/:id
  remove: (id) => api.delete(`/courses/${id}`).then((r) => r.data),
  update: (id, data) => api.put(`/courses/${id}`, data).then((r) => r.data),
  setPublished: (id, isPublished) => api.patch(`/courses/${id}/publish`, { isPublished }).then((r) => r.data),
  getPlatformSummary: () => api.get('/dashboard/summary').then((r) => r.data),
  getEnrollmentsByPeriod: ({ start, end }) => api.get('/dashboard/enrollments', { params: { start, end } }).then((r) => r.data),
  getMyEnrollments: () => api.get('/enrollments/mine').then((r) => r.data),
  enroll: (courseId) => api.post(`/enrollments/${courseId}`).then((r) => r.data),
};
