import api from './axiosInstance';

export const instructorService = {
  listVerification: (params = {}) => api.get('/instructors/verification', { params }).then((response) => response.data),
  updateVerification: (instructorId, data) => api.patch(`/instructors/verification/${instructorId}`, data).then((response) => response.data),
  getMyVerification: () => api.get('/instructors/verification/mine').then((response) => response.data),
};
