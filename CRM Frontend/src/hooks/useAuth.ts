import { useCallback } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  clearCredentials,
  setCredentials,
  setSession,
} from '../store/authSlice.ts';
import { useAppDispatch, useAppSelector } from '../store/hooks.ts';
import {
  fetchMeRequest,
  loginRequest,
  logoutRequest,
} from '../services/auth.service.ts';
import { disconnectSocket } from '../services/socket.ts';

export function useAuth() {
  const dispatch = useAppDispatch();
  const queryClient = useQueryClient();
  const auth = useAppSelector((state) => state.auth);

  const login = useCallback(
    async (credentials: { email: string; password: string }) => {
      const payload = await loginRequest(credentials);
      dispatch(setCredentials(payload));
      queryClient.clear();
      return payload;
    },
    [dispatch, queryClient],
  );

  const logout = useCallback(async () => {
    try {
      await logoutRequest();
    } catch {
      // Clear local session even if server cookie already expired.
    } finally {
      disconnectSocket();
      dispatch(clearCredentials());
      queryClient.clear();
    }
  }, [dispatch, queryClient]);

  const refreshMe = useCallback(async () => {
    const session = await fetchMeRequest();
    dispatch(setSession(session));
    return session;
  }, [dispatch]);

  return {
    user: auth.user,
    accessToken: auth.accessToken,
    dataScope: auth.dataScope,
    isSuperAdmin: auth.isSuperAdmin,
    permissions: auth.permissions,
    sidebarModules: auth.sidebarModules,
    isAuthenticated: auth.isAuthenticated,
    isInitialized: auth.isInitialized,
    login,
    logout,
    refreshMe,
  };
}
