import { createSlice, type PayloadAction } from '@reduxjs/toolkit';
import type {
  AuthResponsePayload,
  AuthUser,
  DataScope,
  SessionPayload,
  SidebarModule,
} from '../types/auth.ts';

interface AuthState {
  user: AuthUser | null;
  accessToken: string | null;
  dataScope: DataScope | null;
  isSuperAdmin: boolean;
  permissions: string[];
  sidebarModules: SidebarModule[];
  isAuthenticated: boolean;
  isInitialized: boolean;
}

const initialState: AuthState = {
  user: null,
  accessToken: null,
  dataScope: null,
  isSuperAdmin: false,
  permissions: [],
  sidebarModules: [],
  isAuthenticated: false,
  isInitialized: false,
};

const authSlice = createSlice({
  name: 'auth',
  initialState,
  reducers: {
    setCredentials(state, action: PayloadAction<AuthResponsePayload>) {
      state.user = action.payload.user;
      state.accessToken = action.payload.accessToken;
      state.dataScope = action.payload.dataScope;
      state.isSuperAdmin = action.payload.isSuperAdmin;
      state.permissions = action.payload.permissions;
      state.sidebarModules = action.payload.sidebarModules;
      state.isAuthenticated = true;
      state.isInitialized = true;
    },
    setSession(state, action: PayloadAction<SessionPayload>) {
      state.user = action.payload.user;
      state.dataScope = action.payload.dataScope;
      state.isSuperAdmin = action.payload.isSuperAdmin;
      state.permissions = action.payload.permissions;
      state.sidebarModules = action.payload.sidebarModules;
      state.isAuthenticated = true;
      state.isInitialized = true;
    },
    setAccessToken(state, action: PayloadAction<string>) {
      state.accessToken = action.payload;
    },
    clearCredentials(state) {
      state.user = null;
      state.accessToken = null;
      state.dataScope = null;
      state.isSuperAdmin = false;
      state.permissions = [];
      state.sidebarModules = [];
      state.isAuthenticated = false;
      state.isInitialized = true;
    },
    markInitialized(state) {
      state.isInitialized = true;
    },
  },
});

export const {
  setCredentials,
  setSession,
  setAccessToken,
  clearCredentials,
  markInitialized,
} = authSlice.actions;

export default authSlice.reducer;
