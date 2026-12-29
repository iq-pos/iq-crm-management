import { api } from './api.ts';
import type { ApiEnvelope } from '../types/auth.ts';

export interface NotificationItem {
  id: number;
  userId: number;
  type: string;
  title: string;
  message: string;
  entityType: string | null;
  entityId: number | null;
  isRead: boolean;
  createdAt: string;
}

export interface NotificationsPageResponse {
  items: NotificationItem[];
  unreadCount: number;
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
    hasMore: boolean;
  };
}

export async function fetchNotifications(
  page = 1,
  limit = 10,
): Promise<NotificationsPageResponse> {
  const res = await api.get<ApiEnvelope<NotificationsPageResponse>>(
    '/notifications',
    { params: { page, limit } },
  );
  return res.data.data;
}

export async function markNotificationRead(id: number): Promise<void> {
  await api.patch(`/notifications/${id}/read`);
}

export async function markAllNotificationsRead(): Promise<void> {
  await api.patch('/notifications/read-all');
}
