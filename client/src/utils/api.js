import axios from 'axios';

const DEFAULT_PROD_API = 'https://website-analyser-1.onrender.com';
const API_BASE_URL = (
  process.env.REACT_APP_API_URL ||
  (process.env.NODE_ENV === 'production' ? DEFAULT_PROD_API : '')
).replace(/\/$/, '');

const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 30000,
  headers: {
    'Content-Type': 'application/json'
  }
});

// Automatically attach JWT token from localStorage
api.interceptors.request.use((config) => {
  try {
    const raw = localStorage.getItem('userInfo');
    if (raw) {
      const user = JSON.parse(raw);
      if (user?.token) {
        config.headers.Authorization = `Bearer ${user.token}`;
      }
    }
  } catch {
    // ignore malformed storage
  }
  return config;
});

export const getErrorMessage = (error, fallback = 'Something went wrong. Please try again.') => {
  if (error?.response?.data?.message) return error.response.data.message;
  if (error?.code === 'ECONNABORTED') return 'Request timed out. The website may be slow to respond.';
  if (error?.message === 'Network Error') return 'Could not reach the server. Please check your connection.';
  return fallback;
};

export default api;
