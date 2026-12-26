import { useEffect, useState, type ReactNode } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  Users,
  Stethoscope,
  CalendarDays,
  FileText,
  Wallet,
  Receipt,
  BarChart3,
  Settings,
  Search,
  Bell,
  Sun,
  Moon,
  Menu,
  X,
  ChevronLeft,
  ChevronRight,
  ShieldCheck,
} from 'lucide-react';
import { usePhysioStore } from '../../store/usePhysioStore';
import { ROLES, ROLE_LIST } from '../../data/roles';
import { cn, formatDisplayDate } from '../../utils/domainRules';
import { BrandLogo } from '../ui/BrandLogo';
import { GlobalSearchModal } from '../ui/GlobalSearchModal';
import { ToastContainer } from '../ui/ToastContainer';
import { toast } from '../../store/useToastStore';

interface NavGroup {
  label: string;
  items: {
    to: string;
    label: string;
    icon: typeof LayoutDashboard;
    permissionKey?: keyof (typeof ROLES)['centre_manager']['permissions'];
  }[];
}

const NAV_GROUPS: NavGroup[] = [
  {
    label: 'Overview',
    items: [{ to: '/', label: 'Dashboard', icon: LayoutDashboard }],
  },
  {
    label: 'Operations',
    items: [
      { to: '/clients', label: 'Client & Referral Registry', icon: Users, permissionKey: 'clients' },
      { to: '/therapists', label: 'Therapists & Services', icon: Stethoscope, permissionKey: 'therapists' },
      { to: '/bookings', label: 'Bookings & Check-In', icon: CalendarDays, permissionKey: 'bookings' },
    ],
  },
  {
    label: 'Progress & Wallets',
    items: [
      { to: '/sessions', label: 'Session Documentation', icon: FileText, permissionKey: 'sessions' },
      { to: '/packages', label: 'Packages & Wallets', icon: Wallet, permissionKey: 'packages' },
    ],
  },
  {
    label: 'Finance & Insights',
    items: [
      { to: '/billing', label: 'Billing & Follow-up', icon: Receipt, permissionKey: 'billing' },
      { to: '/reports', label: 'Reports Centre', icon: BarChart3, permissionKey: 'reports' },
    ],
  },
  {
    label: 'Administration',
    items: [{ to: '/settings', label: 'Settings', icon: Settings, permissionKey: 'settings' }],
  },
];

export function AppShell({ children }: { children: ReactNode }) {
  const { activeRole, setRole, settings, setTheme, followUps, clients } = usePhysioStore();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [roleOpen, setRoleOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();

  const roleDef = ROLES[activeRole];
  const openFollowUps = followUps.filter((f) => f.status === 'open');
  const clientMap = new Map(clients.map((c) => [c.id, c.alias]));

  // Sync dark class
  useEffect(() => {
    const root = document.documentElement;
    const isDark =
      settings.theme === 'dark' ||
      (settings.theme === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);
    root.classList.toggle('dark', isDark);
  }, [settings.theme]);

  // Ctrl+K shortcut for Global Search
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen(true);
      }
      if (e.key === 'Escape') {
        setSearchOpen(false);
        setNotifOpen(false);
        setRoleOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // Close mobile drawer on route change
  useEffect(() => {
    setMobileOpen(false);
    setNotifOpen(false);
    setRoleOpen(false);
  }, [location.pathname]);

  const toggleTheme = () => {
    const next = settings.theme === 'dark' ? 'light' : 'dark';
    setTheme(next);
  };

  const renderSidebarContent = (isMobile = false) => (
    <div className="flex h-full flex-col">
      <div className={cn('flex h-15 items-center border-b border-slate-200 px-3 dark:border-slate-800', collapsed && !isMobile ? 'justify-center' : 'justify-between')}>
        <BrandLogo collapsed={collapsed && !isMobile} />
        {isMobile ? (
          <button
            onClick={() => setMobileOpen(false)}
            aria-label="Close navigation"
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="h-4 w-4" />
          </button>
        ) : (
          <button
            onClick={() => setCollapsed((c) => !c)}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className={cn(
              'hidden lg:flex h-7 w-7 items-center justify-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200',
              collapsed && 'absolute -right-3 top-4 z-20 border border-slate-200 bg-white shadow-xs dark:border-slate-700 dark:bg-slate-900'
            )}
          >
            {collapsed ? <ChevronRight className="h-3.5 w-3.5" /> : <ChevronLeft className="h-3.5 w-3.5" />}
          </button>
        )}
      </div>

      <nav className="flex-1 overflow-y-auto px-2.5 py-3 space-y-4">
        {NAV_GROUPS.map((group) => {
          const visibleItems = group.items.filter((item) => {
            if (!item.permissionKey) return true;
            return roleDef.permissions[item.permissionKey]?.read !== false;
          });
          if (visibleItems.length === 0) return null;

          return (
            <div key={group.label}>
              {(!collapsed || isMobile) && (
                <div className="mb-1.5 px-2.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                  {group.label}
                </div>
              )}
              <div className="space-y-0.5">
                {visibleItems.map((item) => {
                  const Icon = item.icon;
                  return (
                    <NavLink
                      key={item.to}
                      to={item.to}
                      end={item.to === '/'}
                      title={collapsed && !isMobile ? item.label : undefined}
                      className={({ isActive }) =>
                        cn(
                          'flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13px] font-medium transition-colors',
                          collapsed && !isMobile && 'justify-center px-0',
                          isActive
                            ? 'bg-brand-50 text-brand-700 ring-1 ring-inset ring-brand-200/70 dark:bg-brand-950/60 dark:text-brand-300 dark:ring-brand-800/60'
                            : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800/70 dark:hover:text-slate-100'
                        )
                      }
                    >
                      <Icon className="h-4 w-4 shrink-0" />
                      {(!collapsed || isMobile) && <span className="truncate">{item.label}</span>}
                    </NavLink>
                  );
                })}
              </div>
            </div>
          );
        })}
      </nav>

      <div className="border-t border-slate-200 p-3 dark:border-slate-800">
        {!collapsed || isMobile ? (
          <div className="space-y-1 text-[11px] text-slate-500 dark:text-slate-400">
            <div className="font-medium text-slate-700 dark:text-slate-300">Powered by Legendary One</div>
            <div className="truncate text-[10px]">Where Innovation Meets Excellence</div>
          </div>
        ) : (
          <div className="text-center text-[10px] font-bold text-slate-400" title="Powered by Legendary One">
            L1
          </div>
        )}
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-[var(--surface-bg)] text-[var(--text-primary)]">
      {/* Desktop Sidebar */}
      <aside
        className={cn(
          'no-print sticky top-0 hidden h-screen shrink-0 border-r border-slate-200 bg-white transition-all duration-200 lg:block dark:border-slate-800 dark:bg-slate-900',
          collapsed ? 'w-16' : 'w-64'
        )}
      >
        {renderSidebarContent(false)}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="fixed inset-0 bg-slate-900/45" onClick={() => setMobileOpen(false)} />
          <aside className="fixed inset-y-0 left-0 w-72 bg-white shadow-2xl dark:bg-slate-900">
            {renderSidebarContent(true)}
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="no-print sticky top-0 z-30 flex h-15 items-center justify-between gap-3 border-b border-slate-200 bg-white/95 px-4 backdrop-blur-sm sm:px-6 dark:border-slate-800 dark:bg-slate-900/95">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
              className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-100 lg:hidden dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <Menu className="h-5 w-5" />
            </button>
            <button
              onClick={() => setSearchOpen(true)}
              className="flex h-9 w-48 items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs text-slate-500 transition-colors hover:border-slate-300 hover:bg-white sm:w-72 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-400"
            >
              <span className="flex items-center gap-2 truncate">
                <Search className="h-3.5 w-3.5 shrink-0" />
                <span>Search records...</span>
              </span>
              <kbd className="hidden rounded border border-slate-200 bg-white px-1.5 py-0.5 text-[10px] font-medium text-slate-400 sm:inline-block dark:border-slate-700 dark:bg-slate-900">
                Ctrl K
              </kbd>
            </button>
          </div>

          <div className="flex items-center gap-2">
            {/* Theme toggle */}
            <button
              onClick={toggleTheme}
              title={`Switch to ${settings.theme === 'dark' ? 'light' : 'dark'} theme`}
              aria-label="Toggle color theme"
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              {settings.theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>

            {/* Notifications / Follow-up queue */}
            <div className="relative">
              <button
                onClick={() => {
                  setNotifOpen((o) => !o);
                  setRoleOpen(false);
                }}
                aria-label="Open follow-up reminders"
                className="relative flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                <Bell className="h-4 w-4" />
                {openFollowUps.length > 0 && (
                  <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-sage-600 px-1 text-[10px] font-bold text-white">
                    {openFollowUps.length}
                  </span>
                )}
              </button>
              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 rounded-xl border border-slate-200 bg-white p-2 shadow-xl animate-fade-in dark:border-slate-700 dark:bg-slate-900">
                  <div className="flex items-center justify-between px-2 py-1.5">
                    <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                      Open Follow-Ups ({openFollowUps.length})
                    </span>
                    <button
                      onClick={() => {
                        setNotifOpen(false);
                        navigate('/billing?tab=followups');
                      }}
                      className="text-[11px] font-medium text-brand-600 hover:underline dark:text-brand-400"
                    >
                      View queue
                    </button>
                  </div>
                  <div className="max-h-64 divide-y divide-slate-100 overflow-y-auto dark:divide-slate-800">
                    {openFollowUps.length === 0 ? (
                      <div className="py-6 text-center text-xs text-slate-500">All follow-ups cleared.</div>
                    ) : (
                      openFollowUps.slice(0, 6).map((f) => (
                        <button
                          key={f.id}
                          onClick={() => {
                            setNotifOpen(false);
                            navigate('/billing?tab=followups');
                          }}
                          className="w-full rounded-lg px-2 py-2 text-left hover:bg-slate-50 dark:hover:bg-slate-800"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="truncate text-xs font-medium text-slate-800 dark:text-slate-200">
                              {clientMap.get(f.clientId) ?? 'Client'}
                            </span>
                            <span className="shrink-0 text-[10px] text-slate-400">
                              Due {formatDisplayDate(f.dueDate)}
                            </span>
                          </div>
                          <p className="mt-0.5 line-clamp-2 text-[11px] text-slate-500 dark:text-slate-400">
                            {f.note}
                          </p>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Role Switcher */}
            <div className="relative">
              <button
                onClick={() => {
                  setRoleOpen((o) => !o);
                  setNotifOpen(false);
                }}
                className="flex h-9 items-center gap-2 rounded-lg border border-slate-200 bg-white px-2.5 text-left hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:hover:bg-slate-800"
              >
                <div className="flex h-6 w-6 items-center justify-center rounded-full bg-brand-100 text-brand-700 dark:bg-brand-900/60 dark:text-brand-300">
                  <ShieldCheck className="h-3.5 w-3.5" />
                </div>
                <div className="hidden leading-tight sm:block">
                  <div className="text-[11px] font-semibold text-slate-800 dark:text-slate-100">
                    {roleDef.label}
                  </div>
                  <div className="text-[10px] text-slate-400">Demo Role</div>
                </div>
              </button>
              {roleOpen && (
                <div className="absolute right-0 mt-2 w-72 rounded-xl border border-slate-200 bg-white p-2 shadow-xl animate-fade-in dark:border-slate-700 dark:bg-slate-900">
                  <div className="px-2 py-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    Switch Demo Role (Simulated)
                  </div>
                  <div className="space-y-1">
                    {ROLE_LIST.map((r) => (
                      <button
                        key={r.id}
                        onClick={() => {
                          setRole(r.id);
                          setRoleOpen(false);
                          toast.info(`Switched to ${r.label}`, 'Navigation & actions updated (demo-only).');
                        }}
                        className={cn(
                          'w-full rounded-lg px-2.5 py-2 text-left transition-colors',
                          r.id === activeRole
                            ? 'bg-brand-50 ring-1 ring-inset ring-brand-200 dark:bg-brand-950/60 dark:ring-brand-800'
                            : 'hover:bg-slate-50 dark:hover:bg-slate-800'
                        )}
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">{r.label}</span>
                          {r.id === activeRole && (
                            <span className="rounded bg-brand-600 px-1.5 py-0.5 text-[9px] font-bold text-white">ACTIVE</span>
                          )}
                        </div>
                        <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
                          {r.description}
                        </p>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6">
          <div className="mx-auto w-full max-w-[1440px] space-y-5 animate-fade-in">
            {children}
          </div>
        </main>
      </div>

      <GlobalSearchModal open={searchOpen} onClose={() => setSearchOpen(false)} />
      <ToastContainer />
    </div>
  );
}
