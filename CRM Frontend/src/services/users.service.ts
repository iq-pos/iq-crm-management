import { api } from './api.ts';
import type { ApiEnvelope } from '../types/auth.ts';
import type {
  CreateUserInput,
  PermissionCatalogModule,
  RoleTemplate,
  UpdateUserInput,
  UserDetail,
  UsersListResponse,
} from '../types/rbac.ts';

export async function fetchRoles(): Promise<RoleTemplate[]> {
  const res = await api.get<ApiEnvelope<RoleTemplate[]>>('/roles');
  return res.data.data;
}

export async function fetchPermissionCatalog(): Promise<PermissionCatalogModule[]> {
  const res = await api.get<ApiEnvelope<PermissionCatalogModule[]>>(
    '/permissions/catalog',
  );
  return res.data.data;
}

export async function fetchUsers(params: {
  search?: string;
  roleId?: number;
  isActive?: 'true' | 'false';
  page?: number;
  limit?: number;
}): Promise<UsersListResponse> {
  const res = await api.get<ApiEnvelope<UsersListResponse>>('/users', {
    params,
  });
  return res.data.data;
}

export async function fetchUserDetail(userId: number): Promise<UserDetail> {
  const res = await api.get<ApiEnvelope<UserDetail>>(`/users/${userId}`);
  return res.data.data;
}

export async function createUser(input: CreateUserInput): Promise<UserDetail> {
  const res = await api.post<ApiEnvelope<UserDetail>>('/users', input);
  return res.data.data;
}

export async function updateUser(
  userId: number,
  input: UpdateUserInput,
): Promise<UserDetail> {
  const res = await api.put<ApiEnvelope<UserDetail>>(`/users/${userId}`, input);
  return res.data.data;
}

export async function updateUserPermissions(
  userId: number,
  permissions: string[],
): Promise<UserDetail> {
  const res = await api.put<ApiEnvelope<UserDetail>>(
    `/users/${userId}/permissions`,
    { permissions },
  );
  return res.data.data;
}

export async function resetUserPermissions(
  userId: number,
): Promise<UserDetail> {
  const res = await api.post<ApiEnvelope<UserDetail>>(
    `/users/${userId}/reset-permissions`,
  );
  return res.data.data;
}

export async function toggleUserStatus(
  userId: number,
  isActive: boolean,
): Promise<UserDetail> {
  const res = await api.patch<ApiEnvelope<UserDetail>>(
    `/users/${userId}/status`,
    { isActive },
  );
  return res.data.data;
}

export async function resetUserPassword(
  userId: number,
  newPassword: string,
): Promise<void> {
  await api.post(`/users/${userId}/reset-password`, { newPassword });
}
