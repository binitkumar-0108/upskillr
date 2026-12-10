import api from './axiosInstance';

export const assessmentService = {
  // Course-level lists and authoring
  getByCourse: (courseId) => api.get(`/courses/${courseId}/assessments`).then((response) => response.data),
  create: (courseId, data) => api.post(`/courses/${courseId}/assessments`, data).then((response) => response.data),

  // Learner
  getById: (assessmentId) => api.get(`/assessments/${assessmentId}`).then((response) => response.data),
  submitAttempt: (assessmentId, answers) => api.post(`/assessments/${assessmentId}/attempts`, { answers }).then((response) => response.data),
  getMyAttempts: (assessmentId) => api.get(`/assessments/${assessmentId}/attempts`).then((response) => response.data),

  // Instructor authoring
  getManaged: (assessmentId) => api.get(`/assessments/${assessmentId}/manage`).then((response) => response.data),
  update: (assessmentId, data) => api.put(`/assessments/${assessmentId}`, data).then((response) => response.data),
  remove: (assessmentId) => api.delete(`/assessments/${assessmentId}`).then((response) => response.data),
};
