import type { ApiEnvelope, DataScope } from '../types/auth.ts';
import type {
  Project,
  ProjectFormPayload,
  ProjectMember,
  ProjectMemberOption,
} from '../types/project.ts';
import { api } from './api.ts';

export async function listProjectsRequest(params?: {
  search?: string;
  status?: string;
  category?: string;
}) {
  const res = await api.get<ApiEnvelope<Project[]>>('/projects', { params });
  return res.data.data;
}

export async function createProjectRequest(payload: ProjectFormPayload) {
  const res = await api.post<ApiEnvelope<Project>>('/projects', payload);
  return res.data.data;
}

export async function updateProjectRequest(
  id: number,
  payload: Partial<ProjectFormPayload>,
) {
  const res = await api.put<ApiEnvelope<Project>>(`/projects/${id}`, payload);
  return res.data.data;
}

export async function archiveProjectRequest(id: number) {
  await api.delete(`/projects/${id}`);
}

export async function listProjectMembersRequest(projectId: number) {
  const res = await api.get<ApiEnvelope<ProjectMember[]>>(
    `/projects/${projectId}/members`,
  );
  return res.data.data;
}

export async function listProjectOptionsRequest(projectId: number) {
  const res = await api.get<ApiEnvelope<ProjectMemberOption[]>>(
    `/projects/${projectId}/options`,
  );
  return res.data.data;
}

export async function assignProjectMemberRequest(
  projectId: number,
  payload: {
    userId: number;
    projectRoleId: number;
    projectDataScope: DataScope;
    isActive?: boolean;
    permissions?: string[];
  },
) {
  const res = await api.post<ApiEnvelope<ProjectMember[]>>(
    `/projects/${projectId}/members`,
    payload,
  );
  return res.data.data;
}

export async function updateProjectMemberRequest(
  projectId: number,
  userId: number,
  payload: {
    projectRoleId?: number;
    projectDataScope?: DataScope;
    isActive?: boolean;
    permissions?: string[];
  },
) {
  const res = await api.put<ApiEnvelope<ProjectMember[]>>(
    `/projects/${projectId}/members/${userId}`,
    payload,
  );
  return res.data.data;
}

export async function resetProjectMemberPermissionsRequest(
  projectId: number,
  userId: number,
) {
  const res = await api.post<ApiEnvelope<ProjectMember[]>>(
    `/projects/${projectId}/members/${userId}/reset-permissions`,
  );
  return res.data.data;
}

export async function removeProjectMemberRequest(
  projectId: number,
  userId: number,
) {
  await api.delete(`/projects/${projectId}/members/${userId}`);
}
