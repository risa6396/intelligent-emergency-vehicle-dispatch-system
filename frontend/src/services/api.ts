import axios, { AxiosError } from 'axios';
import { useAuthStore } from '../store/authStore';

export const api = axios.create({ baseURL: import.meta.env.VITE_API_URL ?? '/api' });

api.interceptors.request.use((config) => {
  const token = useAuthStore.getState().token;
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

api.interceptors.response.use(
  (r) => r,
  (err: AxiosError<{ error?: { code: string } }>) => {
    const code = err.response?.data?.error?.code;
    if (err.response?.status === 401 && code !== undefined && !err.config?.url?.includes('/auth/login')) useAuthStore.getState().logout();
    return Promise.reject(err);
  },
);

export const get = async <T,>(url: string, params?: object) => (await api.get<{ data: T }>(url, { params })).data.data;
export const post = async <T,>(url: string, body?: object) => (await api.post<{ data: T }>(url, body)).data.data;
export const patch = async <T,>(url: string, body?: object) => (await api.patch<{ data: T }>(url, body)).data.data;
export const put = async <T,>(url: string, body?: object) => (await api.put<{ data: T }>(url, body)).data.data;
export const del = async <T,>(url: string) => (await api.delete<{ data: T }>(url)).data.data;

/** Turns any API failure into one readable sentence for the UI. */
export function errorMessage(e: unknown): string {
  const err = e as AxiosError<{ error?: { message?: string; details?: { path: string; message: string }[] } }>;
  const data = err.response?.data?.error;
  if (data?.details?.length) return data.details.map((d) => `${d.path}: ${d.message}`).join('; ');
  if (data?.message) return data.message;
  if (err.code === 'ERR_NETWORK') return 'Cannot reach the server. Check that the backend is running.';
  return (e as Error).message ?? 'Something went wrong';
}
