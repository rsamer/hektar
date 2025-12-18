import axios, { AxiosInstance } from 'axios';

const API_BASE_URL = '/api';

let token: string | null = null;

export const setToken = (newToken: string | null) => {
  token = newToken;
};

const apiClient: AxiosInstance = axios.create({
  baseURL: API_BASE_URL,
});

apiClient.interceptors.request.use((config) => {
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

export default apiClient;

// Auth API
export const authAPI = {
  register: (email: string, password: string) =>
    apiClient.post('/auth/register', { email, password }),
  login: (email: string, password: string) =>
    apiClient.post<{ access_token: string; token_type: string }>('/auth/login', {
      email,
      password,
    }),
};

// Collections API
export const collectionsAPI = {
  list: () => apiClient.get('/collections'),
  get: (id: number) => apiClient.get(`/collections/${id}`),
  create: (data: { name: string; description?: string }) =>
    apiClient.post('/collections', data),
  update: (id: number, data: { name?: string; description?: string }) =>
    apiClient.put(`/collections/${id}`, data),
  delete: (id: number) => apiClient.delete(`/collections/${id}`),
};

// Zones API
export const zonesAPI = {
  get: (id: number) => apiClient.get(`/zones/${id}`),
  create: (data: any) => apiClient.post('/zones', data),
  update: (id: number, data: any) => apiClient.put(`/zones/${id}`, data),
  delete: (id: number) => apiClient.delete(`/zones/${id}`),
  listCoordinates: (zoneId: number) =>
    apiClient.get(`/zones/${zoneId}/coordinates`),
  addCoordinate: (zoneId: number, data: any) =>
    apiClient.post(`/zones/${zoneId}/coordinates`, data),
  updateCoordinate: (id: number, data: any) =>
    apiClient.put(`/coordinates/${id}`, data),
  deleteCoordinate: (id: number) =>
    apiClient.delete(`/coordinates/${id}`),
};
