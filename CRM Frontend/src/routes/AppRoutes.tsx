import { Navigate, Route, Routes } from 'react-router-dom';
import { AppLayout } from '../components/layout/AppLayout.tsx';
import { NAVIGATION_ITEMS } from '../config/navigation.ts';
import { usePermissions } from '../hooks/usePermissions.ts';
import { BugsPage } from '../pages/Bugs/BugsPage.tsx';
import { CustomersPage } from '../pages/Customers/CustomersPage.tsx';
import { DashboardPage } from '../pages/Dashboard/DashboardPage.tsx';
import { DealsPage } from '../pages/Deals/DealsPage.tsx';
import { NoAccessPage } from '../pages/Errors/NoAccessPage.tsx';
import { NotFoundPage } from '../pages/Errors/NotFoundPage.tsx';
import { FollowUpsPage } from '../pages/FollowUps/FollowUpsPage.tsx';
import { LeadsPage } from '../pages/Leads/LeadsPage.tsx';
import { LoginPage } from '../pages/Login/LoginPage.tsx';
import { MeetingsPage } from '../pages/Meetings/MeetingsPage.tsx';
import { ProjectsPage } from '../pages/Projects/ProjectsPage.tsx';
import { QuotationsPage } from '../pages/Quotations/QuotationsPage.tsx';
import { ReportsPage } from '../pages/Reports/ReportsPage.tsx';
import { SalesTeamPage } from '../pages/SalesTeam/SalesTeamPage.tsx';
import { UsersPage } from '../pages/Users/UsersPage.tsx';
import { PermissionRoute } from './PermissionRoute.tsx';
import { ProtectedRoute } from './ProtectedRoute.tsx';

function DefaultRedirect() {
  const { firstPermittedRoute } = usePermissions();
  return <Navigate to={firstPermittedRoute} replace />;
}

function renderModulePage(moduleKey: string) {
  switch (moduleKey) {
    case 'dashboard':
      return <DashboardPage />;
    case 'projects':
      return <ProjectsPage />;
    case 'bugs':
      return <BugsPage />;
    case 'leads':
      return <LeadsPage />;
    case 'customers':
      return <CustomersPage />;
    case 'deals':
      return <DealsPage />;
    case 'follow_ups':
      return <FollowUpsPage />;
    case 'meetings':
      return <MeetingsPage />;
    case 'quotations':
      return <QuotationsPage />;
    case 'sales_team':
      return <SalesTeamPage />;
    case 'reports':
      return <ReportsPage />;
    case 'users':
      return <UsersPage />;
    default:
      return <NotFoundPage />;
  }
}

export function AppRoutes() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />

      <Route element={<ProtectedRoute />}>
        <Route path="/no-access" element={<NoAccessPage />} />

        <Route element={<AppLayout />}>
          <Route index element={<DefaultRedirect />} />

          {NAVIGATION_ITEMS.map((item) => (
            <Route
              key={item.key}
              path={item.path}
              element={
                <PermissionRoute permission={item.permission}>
                  {renderModulePage(item.key)}
                </PermissionRoute>
              }
            />
          ))}

          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Route>
    </Routes>
  );
}
