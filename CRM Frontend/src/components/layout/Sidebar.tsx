import { useMemo } from 'react';
import { NavLink } from 'react-router-dom';
import { PanelLeftClose, PanelLeftOpen, Sparkles, X } from 'lucide-react';
import {
  NAVIGATION_SECTIONS,
  type NavItem,
} from '../../config/navigation.ts';
import { usePermissions } from '../../hooks/usePermissions.ts';
import { useAppDispatch, useAppSelector } from '../../store/hooks.ts';
import { setMobileMenuOpen, toggleSidebarCollapsed } from '../../store/uiSlice.ts';

export function Sidebar() {
  const dispatch = useAppDispatch();
  const collapsed = useAppSelector((state) => state.ui.sidebarCollapsed);
  const mobileOpen = useAppSelector((state) => state.ui.mobileMenuOpen);
  const { permittedNavItems, isSuperAdmin, activeProject } = usePermissions();

  const groupedSections = useMemo(() => {
    const bySection = new Map<NavItem['section'], NavItem[]>();
    for (const item of permittedNavItems) {
      const list = bySection.get(item.section) ?? [];
      list.push(item);
      bySection.set(item.section, list);
    }
    return NAVIGATION_SECTIONS.map((section) => ({
      section,
      items: bySection.get(section) ?? [],
    })).filter((g) => g.items.length > 0);
  }, [permittedNavItems]);

  const renderContent = (isMobile: boolean) => {
    const compact = collapsed && !isMobile;

    return (
      <div className="flex h-full flex-col bg-slate-900 text-slate-100">
        <div className="flex h-16 items-center justify-between border-b border-slate-800 px-4">
          <div className="flex items-center gap-2.5 overflow-hidden">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-sm">
              <Sparkles className="h-5 w-5" />
            </div>
            {!compact && (
              <div className="min-w-0">
                <p className="truncate text-sm font-bold tracking-tight text-white">
                  {activeProject ? activeProject.name : 'Multi-Project CRM'}
                </p>
                <p className="truncate text-[11px] text-slate-400">
                  {isSuperAdmin
                    ? activeProject
                      ? `${activeProject.code} • Super Admin`
                      : 'All Projects • Super Admin'
                    : (activeProject?.roleName ?? 'Workspace')}
                </p>
              </div>
            )}
          </div>

          {isMobile ? (
            <button
              type="button"
              onClick={() => dispatch(setMobileMenuOpen(false))}
              aria-label="Close navigation menu"
              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
            >
              <X className="h-5 w-5" />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => dispatch(toggleSidebarCollapsed())}
              aria-label={compact ? 'Expand sidebar' : 'Collapse sidebar'}
              className="hidden rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white lg:inline-flex"
            >
              {compact ? (
                <PanelLeftOpen className="h-4 w-4" />
              ) : (
                <PanelLeftClose className="h-4 w-4" />
              )}
            </button>
          )}
        </div>

        <nav className="no-scrollbar flex-1 space-y-5 overflow-y-auto px-3 py-4">
          {groupedSections.length === 0 ? (
            !compact && (
              <p className="px-2 text-xs text-slate-400">
                No modules assigned.
              </p>
            )
          ) : (
            groupedSections.map(({ section, items }) => (
              <div key={section}>
                {!compact && (
                  <p className="mb-1.5 px-3 text-[11px] font-semibold tracking-wider text-slate-500 uppercase">
                    {section}
                  </p>
                )}
                <ul className="space-y-1">
                  {items.map((item) => {
                    const Icon = item.icon;
                    return (
                      <li key={item.key}>
                        <NavLink
                          to={item.path}
                          title={compact ? item.label : undefined}
                          onClick={() => {
                            if (isMobile) dispatch(setMobileMenuOpen(false));
                          }}
                          className={({ isActive }) =>
                            `flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition ${
                              isActive
                                ? 'bg-indigo-600 text-white shadow-sm'
                                : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                            } ${compact ? 'justify-center' : ''}`
                          }
                        >
                          <Icon className="h-4.5 w-4.5 shrink-0" />
                          {!compact && <span className="truncate">{item.label}</span>}
                        </NavLink>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))
          )}
        </nav>

        {!compact && (
          <div className="border-t border-slate-800 px-4 py-3 text-[11px] text-slate-400">
            Showing <span className="font-semibold text-slate-200">{permittedNavItems.length}</span>{' '}
            permitted module{permittedNavItems.length === 1 ? '' : 's'}
          </div>
        )}
      </div>
    );
  };

  return (
    <>
      <aside
        className={`hidden shrink-0 transition-[width] duration-200 lg:block ${
          collapsed ? 'w-20' : 'w-64'
        }`}
      >
        <div className="sticky top-0 h-screen">{renderContent(false)}</div>
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-900/60"
            onClick={() => dispatch(setMobileMenuOpen(false))}
          />
          <aside className="relative z-10 h-full w-64 max-w-[85vw] shadow-2xl">
            {renderContent(true)}
          </aside>
        </div>
      )}
    </>
  );
}
