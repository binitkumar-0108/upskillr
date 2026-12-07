import api from './axiosInstance';

export const ratingService = {
  getByCourse: (courseId) => api.get(`/ratings/course/${courseId}`).then((response) => response.data),
  submit: (courseId, data) => api.post(`/ratings/course/${courseId}`, data).then((response) => response.data),
};
