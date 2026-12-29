import { LogOut, Menu, Moon, Shield, Sun } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth.ts';
import { usePermissions } from '../../hooks/usePermissions.ts';
import { useTheme } from '../../hooks/useTheme.ts';
import { useAppDispatch } from '../../store/hooks.ts';
import { setMobileMenuOpen } from '../../store/uiSlice.ts';
import { StatusBadge } from '../common/StatusBadge.tsx';
import { NotificationBell } from './NotificationBell.tsx';
import { ProjectSwitcher } from './ProjectSwitcher.tsx';

export function Topbar() {
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const { user, logout } = useAuth();
  const { dataScope, isSuperAdmin, activeProject } = usePermissions();
  const { isDark, toggleTheme } = useTheme();

  const handleLogout = async () => {
    await logout();
    navigate('/login', { replace: true });
  };

  return (
    <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-2 border-b border-slate-200 bg-white/95 px-4 backdrop-blur transition-colors lg:px-6 dark:border-slate-800 dark:bg-slate-900/95">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={() => dispatch(setMobileMenuOpen(true))}
          aria-label="Open navigation menu"
          className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden dark:text-slate-300 dark:hover:bg-slate-800"
        >
          <Menu className="h-5 w-5" />
        </button>
        <ProjectSwitcher />
        <div className="hidden xl:block">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Scope:{' '}
            <span className="font-medium text-slate-700 capitalize dark:text-slate-200">
              {dataScope ?? 'own'}
            </span>
          </p>
        </div>
      </div>

      <div className="flex items-center gap-2 sm:gap-3">
        <StatusBadge
          label={
            isSuperAdmin
              ? 'Super Admin'
              : (activeProject?.roleName ?? user?.roleName ?? 'User')
          }
          tone={isSuperAdmin ? 'indigo' : 'slate'}
        />

        <button
          type="button"
          onClick={toggleTheme}
          aria-label={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
          title={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
          className="rounded-lg border border-slate-200 bg-white p-2 text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-amber-300"
        >
          {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
        </button>

        <NotificationBell />

        <div className="hidden items-center gap-2 border-l border-slate-200 pl-3 sm:flex dark:border-slate-800">
          <div className="flex h-8 w-8 items-center justify-center rounded-full bg-indigo-100 text-xs font-semibold text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300">
            {user?.fullName
              ?.split(' ')
              .map((part) => part[0])
              .slice(0, 2)
              .join('')
              .toUpperCase() ?? <Shield className="h-4 w-4" />}
          </div>
          <div className="leading-tight">
            <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
              {user?.fullName}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {user?.email}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => void handleLogout()}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 transition hover:bg-slate-50 hover:text-rose-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 dark:hover:text-rose-400"
        >
          <LogOut className="h-4 w-4" />
          <span className="hidden sm:inline">Logout</span>
        </button>
      </div>
    </header>
  );
}
