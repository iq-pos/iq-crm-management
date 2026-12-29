import { api, performSingleFlightRefresh } from './api.ts';
import type {
  ApiEnvelope,
  AuthResponsePayload,
  SessionPayload,
} from '../types/auth.ts';

export async function loginRequest(credentials: {
  email: string;
  password: string;
}): Promise<AuthResponsePayload> {
  const res = await api.post<ApiEnvelope<AuthResponsePayload>>(
    '/auth/login',
    credentials,
  );
  return res.data.data;
}

export async function refreshRequest(): Promise<string> {
  return performSingleFlightRefresh();
}

export async function logoutRequest(): Promise<void> {
  await api.post('/auth/logout');
}

export async function fetchMeRequest(): Promise<SessionPayload> {
  const res = await api.get<ApiEnvelope<SessionPayload>>('/auth/me');
  return res.data.data;
}

export async function changePasswordRequest(body: {
  currentPassword: string;
  newPassword: string;
}): Promise<{ accessToken: string }> {
  const res = await api.post<ApiEnvelope<{ accessToken: string }>>(
    '/auth/change-password',
    body,
  );
  return res.data.data;
}
