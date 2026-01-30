import axios from 'axios';

const API_BASE = `${process.env.REACT_APP_BACKEND_URL}/api`;

const api = axios.create({
  baseURL: API_BASE,
});

// Add token to requests
api.interceptors.request.use((config) => {
  const token = localStorage.getItem('token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// Auth APIs
export const authAPI = {
  signup: (data) => api.post('/auth/signup', data),
  login: (data) => api.post('/auth/login', data),
  logout: () => api.post('/auth/logout'),
  sendOTP: (data) => api.post('/auth/otp/send', data),
  verifyOTP: (data) => api.post('/auth/otp/verify', data),
};

// User APIs
export const userAPI = {
  getProfile: () => api.get('/users/me'),
  updateProfile: (data) => api.put('/users/me', data),
  searchUsers: (query) => api.get(`/users/search?query=${query}`),
};

// Conversation APIs
export const conversationAPI = {
  getAll: () => api.get('/conversations'),
  create: (data) => api.post('/conversations', data),
  getMessages: (conversationId, params = {}) => {
    const query = new URLSearchParams(params).toString();
    return api.get(`/conversations/${conversationId}/messages?${query}`);
  },
};

export default api;
