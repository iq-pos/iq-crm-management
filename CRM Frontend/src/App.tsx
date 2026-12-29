import { useEffect } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Toaster } from 'react-hot-toast';
import { Provider } from 'react-redux';
import { BrowserRouter } from 'react-router-dom';
import { ErrorBoundary } from './components/common/ErrorBoundary.tsx';
import { ThemeProvider } from './context/ThemeContext.tsx';
import { useSocket } from './hooks/useSocket.ts';
import { useTheme } from './hooks/useTheme.ts';
import { AppRoutes } from './routes/AppRoutes.tsx';
import { performSingleFlightRefresh } from './services/api.ts';
import { markInitialized } from './store/authSlice.ts';
import { useAppDispatch } from './store/hooks.ts';
import { store } from './store/store.ts';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

function ThemedToaster() {
  const { isDark } = useTheme();
  return (
    <Toaster
      position="top-right"
      toastOptions={{
        duration: 4000,
        style: {
          borderRadius: '12px',
          fontSize: '13px',
          background: isDark ? '#0f172a' : '#ffffff',
          color: isDark ? '#f1f5f9' : '#0f172a',
          border: isDark ? '1px solid #334155' : '1px solid #e2e8f0',
        },
      }}
    />
  );
}

function AuthBootstrap() {
  const dispatch = useAppDispatch();
  useSocket();

  useEffect(() => {
    let active = true;
    performSingleFlightRefresh()
      .catch(() => {
        // No active refresh cookie; stay unauthenticated.
      })
      .finally(() => {
        if (active) {
          dispatch(markInitialized());
        }
      });

    return () => {
      active = false;
    };
  }, [dispatch]);

  return <AppRoutes />;
}

export default function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider>
        <Provider store={store}>
          <QueryClientProvider client={queryClient}>
            <BrowserRouter>
              <AuthBootstrap />
              <ThemedToaster />
            </BrowserRouter>
          </QueryClientProvider>
        </Provider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}
