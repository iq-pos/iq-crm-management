import axios, {
  AxiosError,
  type InternalAxiosRequestConfig,
} from 'axios';
import { clearCredentials, setCredentials } from '../store/authSlice.ts';
import { store } from '../store/store.ts';
import type { ApiEnvelope, AuthResponsePayload } from '../types/auth.ts';

const API_BASE_URL = '/api';

export const api = axios.create({
  baseURL: API_BASE_URL,
  withCredentials: true,
  headers: {
    'Content-Type': 'application/json',
  },
});

interface RetriableRequestConfig extends InternalAxiosRequestConfig {
  _retry?: boolean;
}

const AUTH_SKIP_REFRESH_PATHS = ['/auth/login', '/auth/refresh', '/auth/logout'];

let refreshPromise: Promise<string> | null = null;

export async function performSingleFlightRefresh(): Promise<string> {
  if (!refreshPromise) {
    refreshPromise = api
      .post<ApiEnvelope<AuthResponsePayload>>('/auth/refresh')
      .then((res) => {
        const payload = res.data.data;
        store.dispatch(setCredentials(payload));
        return payload.accessToken;
      })
      .finally(() => {
        refreshPromise = null;
      });
  }
  return refreshPromise;
}

api.interceptors.request.use((config) => {
  const state = store.getState();
  const token = state.auth.accessToken;
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  const activeProjectId = state.project.activeProjectId;
  if (activeProjectId !== null && activeProjectId !== undefined) {
    config.headers['X-Project-Id'] = String(activeProjectId);
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  async (error: AxiosError) => {
    const originalRequest = error.config as RetriableRequestConfig | undefined;
    const status = error.response?.status;
    const url = originalRequest?.url ?? '';

    const shouldSkip = AUTH_SKIP_REFRESH_PATHS.some((p) => url.includes(p));

    if (
      status === 401 &&
      originalRequest &&
      !originalRequest._retry &&
      !shouldSkip
    ) {
      originalRequest._retry = true;
      try {
        const nextToken = await performSingleFlightRefresh();
        originalRequest.headers.Authorization = `Bearer ${nextToken}`;
        return api(originalRequest);
      } catch (refreshError) {
        store.dispatch(clearCredentials());
        return Promise.reject(refreshError);
      }
    }

    return Promise.reject(error);
  },
);

export function getApiErrorMessage(err: unknown, fallback = 'Something went wrong'): string {
  if (axios.isAxiosError(err)) {
    const data = err.response?.data as { message?: string; details?: Array<{ message?: string }> } | undefined;
    if (data?.details && data.details.length > 0 && data.details[0]?.message) {
      return data.details[0].message;
    }
    if (data?.message) return data.message;
    if (err.message) return err.message;
  }
  if (err instanceof Error) return err.message;
  return fallback;
}
