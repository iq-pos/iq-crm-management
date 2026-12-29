import { configureStore } from '@reduxjs/toolkit';
import authReducer from './authSlice.ts';
import projectReducer from './projectSlice.ts';
import uiReducer from './uiSlice.ts';

export const store = configureStore({
  reducer: {
    auth: authReducer,
    project: projectReducer,
    ui: uiReducer,
  },
});

export type RootState = ReturnType<typeof store.getState>;
export type AppDispatch = typeof store.dispatch;
export type AppStore = typeof store;
