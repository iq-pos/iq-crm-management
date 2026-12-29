import { createSlice, type PayloadAction } from '@reduxjs/toolkit';
import type { AssignedProject } from '../types/auth.ts';
import {
  clearCredentials,
  setCredentials,
  setSession,
} from './authSlice.ts';

const STORAGE_KEY = 'crm_active_project_id';

export type ActiveProjectId = number | 'all' | null;

interface ProjectState {
  assignedProjects: AssignedProject[];
  activeProjectId: ActiveProjectId;
}

function readStoredProjectId(): ActiveProjectId {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    if (raw === 'all') return 'all';
    const num = Number(raw);
    return Number.isInteger(num) && num > 0 ? num : null;
  } catch {
    return null;
  }
}

function writeStoredProjectId(id: ActiveProjectId): void {
  try {
    if (id === null) localStorage.removeItem(STORAGE_KEY);
    else localStorage.setItem(STORAGE_KEY, String(id));
  } catch {
    // Ignore storage quota / privacy errors
  }
}

function resolveActiveProject(
  current: ActiveProjectId,
  projects: AssignedProject[],
  isSuperAdmin: boolean,
): ActiveProjectId {
  if (isSuperAdmin) {
    if (current === 'all') return 'all';
    if (typeof current === 'number' && projects.some((p) => p.id === current)) {
      return current;
    }
    return 'all';
  }

  if (typeof current === 'number' && projects.some((p) => p.id === current)) {
    return current;
  }
  return projects[0]?.id ?? null;
}

const initialState: ProjectState = {
  assignedProjects: [],
  activeProjectId: readStoredProjectId(),
};

const projectSlice = createSlice({
  name: 'project',
  initialState,
  reducers: {
    setActiveProjectId(state, action: PayloadAction<ActiveProjectId>) {
      state.activeProjectId = action.payload;
      writeStoredProjectId(action.payload);
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(setCredentials, (state, action) => {
        const projects = action.payload.assignedProjects ?? [];
        state.assignedProjects = projects;
        const stored = state.activeProjectId ?? readStoredProjectId();
        const next = resolveActiveProject(
          stored,
          projects,
          action.payload.isSuperAdmin,
        );
        state.activeProjectId = next;
        writeStoredProjectId(next);
      })
      .addCase(setSession, (state, action) => {
        const projects = action.payload.assignedProjects ?? [];
        state.assignedProjects = projects;
        const next = resolveActiveProject(
          state.activeProjectId,
          projects,
          action.payload.isSuperAdmin,
        );
        state.activeProjectId = next;
        writeStoredProjectId(next);
      })
      .addCase(clearCredentials, (state) => {
        state.assignedProjects = [];
        state.activeProjectId = null;
        writeStoredProjectId(null);
      });
  },
});

export const { setActiveProjectId } = projectSlice.actions;
export default projectSlice.reducer;
