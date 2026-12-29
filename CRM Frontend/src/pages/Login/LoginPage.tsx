import { useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { Lock, Mail, ShieldCheck, Sparkles } from 'lucide-react';
import { useForm } from 'react-hook-form';
import toast from 'react-hot-toast';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { z } from 'zod';
import { NAVIGATION_ITEMS } from '../../config/navigation.ts';
import { useAuth } from '../../hooks/useAuth.ts';
import { usePermissions } from '../../hooks/usePermissions.ts';
import { getApiErrorMessage } from '../../services/api.ts';

const loginSchema = z.object({
  email: z.email('Enter a valid email address'),
  password: z.string().min(1, 'Password is required'),
});

type LoginFormValues = z.infer<typeof loginSchema>;

export function LoginPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { isAuthenticated, isInitialized, login } = useAuth();
  const { firstPermittedRoute } = usePermissions();
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '' },
  });

  if (isInitialized && isAuthenticated) {
    return <Navigate to={firstPermittedRoute} replace />;
  }

  const onSubmit = async (values: LoginFormValues) => {
    setServerError(null);
    try {
      const payload = await login(values);
      const permSet = new Set(payload.permissions);
      const firstAllowed =
        NAVIGATION_ITEMS.find(
          (item) => payload.isSuperAdmin || permSet.has(item.permission),
        )?.path ?? '/no-access';

      const requested = (location.state as { from?: string } | null)?.from;
      const requestedItem = requested
        ? NAVIGATION_ITEMS.find((item) => requested.startsWith(item.path))
        : undefined;

      const target =
        requested &&
        requested !== '/login' &&
        (!requestedItem ||
          payload.isSuperAdmin ||
          permSet.has(requestedItem.permission))
          ? requested
          : firstAllowed;

      toast.success(`Welcome back, ${payload.user.fullName}`);
      navigate(target, { replace: true });
    } catch (err) {
      setServerError(getApiErrorMessage(err, 'Invalid email or password'));
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-950 p-4">
      <div className="grid w-full max-w-4xl overflow-hidden rounded-3xl border border-slate-800 bg-white shadow-2xl lg:grid-cols-2">
        <div className="hidden flex-col justify-between bg-slate-900 p-10 text-white lg:flex">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-600">
              <Sparkles className="h-5 w-5" />
            </div>
            <div>
              <p className="text-base font-bold tracking-tight">IQ POS Sales CRM</p>
              <p className="text-xs text-slate-400">Role-Based Sales Workspace</p>
            </div>
          </div>

          <div className="space-y-4">
            <h1 className="text-3xl leading-tight font-bold">
              Manage POS leads, deals, and team access in one place.
            </h1>
            <p className="text-sm leading-relaxed text-slate-400">
              Super Admins control every module, action, and data scope per user.
              Each user only sees the sidebar items and records granted to them—updated in real time.
            </p>
          </div>

          <div className="flex items-center gap-2 rounded-xl border border-slate-800 bg-slate-800/50 px-4 py-3 text-xs text-slate-300">
            <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-400" />
            Protected by JWT rotation, live RBAC checks, and Socket.IO updates.
          </div>
        </div>

        <div className="flex flex-col justify-center p-8 sm:p-10">
          <div className="mb-8">
            <h2 className="text-2xl font-bold text-slate-900">Sign in</h2>
            <p className="mt-1 text-sm text-slate-500">
              Enter your CRM credentials to continue.
            </p>
          </div>

          {serverError && (
            <div
              role="alert"
              className="mb-5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700"
            >
              {serverError}
            </div>
          )}

          <form onSubmit={handleSubmit(onSubmit)} className="space-y-5" noValidate>
            <div>
              <label
                htmlFor="login-email"
                className="mb-1.5 block text-sm font-medium text-slate-700"
              >
                Email address
              </label>
              <div className="relative">
                <Mail className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  id="login-email"
                  type="email"
                  autoComplete="email"
                  placeholder="admin@iqposcrm.local"
                  {...register('email')}
                  className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pr-4 pl-10 text-sm text-slate-900 transition outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
                />
              </div>
              {errors.email && (
                <p className="mt-1.5 text-xs font-medium text-rose-600">
                  {errors.email.message}
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="login-password"
                className="mb-1.5 block text-sm font-medium text-slate-700"
              >
                Password
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  id="login-password"
                  type="password"
                  autoComplete="current-password"
                  placeholder="Enter your password"
                  {...register('password')}
                  className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pr-4 pl-10 text-sm text-slate-900 transition outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
                />
              </div>
              {errors.password && (
                <p className="mt-1.5 text-xs font-medium text-rose-600">
                  {errors.password.message}
                </p>
              )}
            </div>

            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full rounded-xl bg-indigo-600 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700 focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2 disabled:opacity-60"
            >
              {isSubmitting ? 'Signing in...' : 'Sign in'}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
