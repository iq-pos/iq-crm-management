import { useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { clearCredentials, setSession } from '../store/authSlice.ts';
import { useAppDispatch, useAppSelector, useAppStore } from '../store/hooks.ts';
import { fetchMeRequest } from '../services/auth.service.ts';
import type { NotificationItem } from '../services/notifications.service.ts';
import { connectSocket, disconnectSocket } from '../services/socket.ts';

/**
 * Manages the authenticated Socket.IO connection and handles real-time:
 * - `notification:new` (lead assigned, deal stage changed, follow-up due)
 * - `permissions:updated` (refreshes sidebar, routes, and cached queries live)
 * - `user:deactivated` (forces immediate logout)
 */
export function useSocket(): void {
  const dispatch = useAppDispatch();
  const store = useAppStore();
  const queryClient = useQueryClient();
  const isAuthenticated = useAppSelector((state) => state.auth.isAuthenticated);
  const accessToken = useAppSelector((state) => state.auth.accessToken);

  useEffect(() => {
    if (!isAuthenticated || !accessToken) {
      disconnectSocket();
      return;
    }

    const socket = connectSocket(accessToken);

    const handleNotificationNew = (payload?: Partial<NotificationItem>) => {
      void queryClient.invalidateQueries({ queryKey: ['notifications'] });
      if (payload?.title || payload?.message) {
        toast(
          `${payload.title ? `${payload.title}: ` : ''}${payload.message ?? ''}`,
          {
            id: payload.id ? `notif-${payload.id}` : undefined,
            duration: 5000,
          },
        );
      }
      if (payload?.type === 'lead_assigned' || payload?.type === 'lead_converted') {
        void queryClient.invalidateQueries({ queryKey: ['leads'] });
      }
      if (payload?.type === 'deal_stage_changed') {
        void queryClient.invalidateQueries({ queryKey: ['deals'] });
      }
      if (payload?.type === 'follow_up_due' || payload?.type === 'follow_up_assigned') {
        void queryClient.invalidateQueries({ queryKey: ['follow-ups'] });
      }
      if (payload?.type === 'bug_assigned' || payload?.type === 'bug_status_changed') {
        void queryClient.invalidateQueries({ queryKey: ['bugs'] });
        void queryClient.invalidateQueries({ queryKey: ['dashboard-summary'] });
        void queryClient.invalidateQueries({ queryKey: ['dashboard-charts'] });
      }
    };

    const handlePermissionsUpdated = async () => {
      try {
        const session = await fetchMeRequest();
        dispatch(setSession(session));
        const latestToken = store.getState().auth.accessToken;
        if (latestToken) {
          socket.auth = { token: latestToken };
        }
        await queryClient.invalidateQueries();
        toast.success('Your access permissions have been updated.', {
          id: 'permissions-updated',
        });
      } catch {
        // Handled by Axios interceptor if session is fully invalid.
      }
    };

    const handleProjectsUpdated = async (payload?: { reason?: string }) => {
      try {
        const session = await fetchMeRequest();
        dispatch(setSession(session));
        await queryClient.invalidateQueries();
        toast.success(
          payload?.reason ?? 'Your project assignments have been updated.',
          { id: 'projects-updated' },
        );
      } catch {
        // Handled by Axios interceptor if session is invalid.
      }
    };

    const handleUserDeactivated = (payload?: { reason?: string }) => {
      disconnectSocket();
      dispatch(clearCredentials());
      queryClient.clear();
      toast.error(
        payload?.reason ?? 'Your account has been deactivated.',
        { id: 'user-deactivated' },
      );
    };

    socket.on('notification:new', handleNotificationNew);
    socket.on('permissions:updated', handlePermissionsUpdated);
    socket.on('projects:updated', handleProjectsUpdated);
    socket.on('user:deactivated', handleUserDeactivated);

    return () => {
      socket.off('notification:new', handleNotificationNew);
      socket.off('permissions:updated', handlePermissionsUpdated);
      socket.off('projects:updated', handleProjectsUpdated);
      socket.off('user:deactivated', handleUserDeactivated);
    };
  }, [isAuthenticated, accessToken, dispatch, queryClient, store]);
}
