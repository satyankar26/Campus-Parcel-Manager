import React, { useEffect, useRef, useState } from 'react';
import {
  LayoutDashboard,
  PackagePlus,
  ScanBarcode,
  Boxes,
  Users,
  Settings,
  LogOut,
  Menu,
  X,
  PackageCheck,
  Languages,
  Bell,
  BellRing,
  ShieldCheck,
  UserCheck,
  XCircle,
  Loader2,
  ArrowRight,
} from 'lucide-react';
import {
  AccessRequestRecord,
  CampusSettings,
  NavView,
  UserProfile,
  UserRole,
} from '../types';
import { formatDateTime } from '../lib/utils';
import { interpolate, useTranslation } from '../lib/i18n';

interface AppShellProps {
  activeView: NavView;
  onNavigate: (view: NavView) => void;
  user: UserProfile;
  settings: CampusSettings | null;
  onLogout: () => void;
  pendingRequests: AccessRequestRecord[];
  drawerOpen: boolean;
  onToggleDrawer: (open: boolean) => void;
  onApproveRequest: (request: AccessRequestRecord, role: UserRole) => Promise<void>;
  onRejectRequest: (request: AccessRequestRecord) => Promise<void>;
  onOpenStaffSettings: () => void;
  notificationPermission: NotificationPermission | 'unsupported';
  onEnableBrowserAlerts: () => Promise<void>;
  children: React.ReactNode;
}

export const AppShell: React.FC<AppShellProps> = ({
  activeView,
  onNavigate,
  user,
  settings,
  onLogout,
  pendingRequests,
  drawerOpen,
  onToggleDrawer,
  onApproveRequest,
  onRejectRequest,
  onOpenStaffSettings,
  notificationPermission,
  onEnableBrowserAlerts,
  children,
}) => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [busyRequestUid, setBusyRequestUid] = useState<string | null>(null);
  const drawerContainerRef = useRef<HTMLDivElement>(null);
  const { lang, setLang, t } = useTranslation();

  const isAdmin = user.role === 'ADMIN';

  useEffect(() => {
    if (!drawerOpen) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (
        drawerContainerRef.current &&
        !drawerContainerRef.current.contains(e.target as Node)
      ) {
        onToggleDrawer(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onToggleDrawer(false);
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [drawerOpen, onToggleDrawer]);

  const navItems: Array<{
    id: NavView;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badgeCount?: number;
  }> = [
    { id: 'dashboard', label: t.nav.dashboard, icon: LayoutDashboard },
    { id: 'receive', label: t.nav.receive, icon: PackagePlus },
    { id: 'retrieve', label: t.nav.retrieve, icon: ScanBarcode },
    { id: 'all-parcels', label: t.nav.allParcels, icon: Boxes },
    { id: 'students', label: t.nav.students, icon: Users },
    {
      id: 'settings',
      label: t.nav.settings,
      icon: Settings,
      badgeCount: isAdmin && pendingRequests.length > 0 ? pendingRequests.length : undefined,
    },
  ];

  const viewTitles: Record<NavView, string> = {
    dashboard: t.nav.dashboard,
    receive: t.nav.receive,
    retrieve: t.nav.retrieve,
    'all-parcels': t.nav.allParcels,
    students: t.nav.students,
    settings: t.nav.settings,
  };

  const handleSelectNav = (view: NavView) => {
    onNavigate(view);
    setMobileMenuOpen(false);
  };

  const handleAction = async (
    uid: string,
    fn: () => Promise<void>
  ) => {
    if (busyRequestUid) return;
    setBusyRequestUid(uid);
    try {
      await fn();
    } finally {
      setBusyRequestUid(null);
    }
  };

  const sidebarContent = (
    <div className="flex flex-col h-full bg-white border-r border-slate-200 w-60">
      <div className="px-5 h-16 border-b border-slate-200 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-blue-600 text-white flex items-center justify-center shrink-0">
            <PackageCheck className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="text-sm font-bold text-slate-900 truncate font-display">
              {t.app.shortName}
            </div>
            <div className="text-xs text-slate-500 truncate">
              {settings?.campusName || t.app.defaultDesk}
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setMobileMenuOpen(false)}
          className="lg:hidden p-2 text-slate-500 hover:text-slate-800 rounded-lg cursor-pointer"
          aria-label="Close navigation menu"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto" aria-label="Primary">
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeView === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleSelectNav(item.id)}
              className={`w-full flex items-center justify-between gap-2 px-3.5 min-h-[44px] rounded-lg text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                isActive
                  ? 'bg-blue-50 text-blue-700 font-semibold'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <span className="flex items-center gap-3 min-w-0">
                <Icon
                  className={`w-4 h-4 shrink-0 ${
                    isActive ? 'text-blue-600' : 'text-slate-400'
                  }`}
                />
                <span className="truncate">{item.label}</span>
              </span>
              {item.badgeCount !== undefined && (
                <span className="inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 text-[11px] font-bold tabular-nums rounded-md bg-red-600 text-white shrink-0">
                  {item.badgeCount}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      <div className="p-4 border-t border-slate-200 bg-slate-50/70 space-y-3">
        {/* Language Toggle */}
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500">
            <Languages className="w-3.5 h-3.5" />
            {t.app.languageLabel}
          </span>
          <div className="inline-flex items-center p-0.5 bg-slate-200/80 rounded-lg">
            <button
              type="button"
              onClick={() => setLang('en')}
              className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                lang === 'en' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              EN
            </button>
            <button
              type="button"
              onClick={() => setLang('hi')}
              className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                lang === 'hi' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              हिन्दी
            </button>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-slate-900 text-white text-xs font-semibold flex items-center justify-center shrink-0">
            {user.name
              .split(/\s+/)
              .slice(0, 2)
              .map((w) => w[0]?.toUpperCase() || '')
              .join('') || 'OP'}
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-medium text-slate-900 truncate">
              {user.name}
            </p>
            <p className="text-xs text-slate-500">
              {user.role === 'ADMIN' ? t.app.adminRole : t.app.operatorRole}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onLogout}
          className="w-full flex items-center justify-center gap-2 px-3 min-h-[40px] text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-100 hover:text-slate-900 transition-colors cursor-pointer"
        >
          <LogOut className="w-3.5 h-3.5" />
          {t.app.signOut}
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-slate-50 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block shrink-0 sticky top-0 h-screen no-print">
        {sidebarContent}
      </aside>

      {/* Mobile & Tablet Drawer Overlay */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-40 lg:hidden flex no-print">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setMobileMenuOpen(false)}
            aria-hidden="true"
          />
          <div className="relative z-50 h-full">{sidebarContent}</div>
        </div>
      )}

      {/* Main Content Shell */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-20 bg-white border-b border-slate-200 px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4 no-print">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2.5 -ml-2 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg cursor-pointer"
              aria-label="Open navigation menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <h1 className="text-base sm:text-lg font-semibold text-slate-900 truncate font-display">
              {viewTitles[activeView]}
            </h1>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {isAdmin && (
              <div className="relative" ref={drawerContainerRef}>
                <button
                  type="button"
                  onClick={() => onToggleDrawer(!drawerOpen)}
                  aria-label={t.notifications.bellLabel}
                  aria-expanded={drawerOpen}
                  className={`relative inline-flex items-center justify-center w-10 h-10 rounded-lg border transition-colors cursor-pointer shrink-0 ${
                    drawerOpen
                      ? 'bg-slate-100 border-slate-300 text-slate-900'
                      : pendingRequests.length > 0
                      ? 'bg-amber-50 border-amber-200 text-amber-800 hover:bg-amber-100'
                      : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                  }`}
                >
                  <Bell className="w-4 h-4" />
                  {pendingRequests.length > 0 && (
                    <span className="absolute -top-1.5 -right-1.5 min-w-[20px] h-5 px-1 rounded-full bg-red-600 text-white text-[11px] font-bold tabular-nums flex items-center justify-center border-2 border-white">
                      {pendingRequests.length}
                    </span>
                  )}
                </button>

                {drawerOpen && (
                  <div className="fixed sm:absolute right-3 sm:right-0 top-16 sm:top-12 w-[calc(100vw-1.5rem)] sm:w-[400px] max-h-[80vh] flex flex-col bg-white border border-slate-200 rounded-xl shadow-lg z-40 overflow-hidden">
                    <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between gap-3 bg-slate-50/70">
                      <div className="min-w-0">
                        <h2 className="text-sm font-semibold text-slate-900 font-display truncate">
                          {t.notifications.drawerTitle}
                        </h2>
                        <p className="text-xs text-slate-500 tabular-nums">
                          {interpolate(t.notifications.pendingCount, {
                            count: pendingRequests.length,
                          })}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => onToggleDrawer(false)}
                        className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg cursor-pointer"
                        aria-label="Close notifications"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>

                    {notificationPermission !== 'unsupported' && (
                      <div className="px-4 py-2.5 border-b border-slate-100 bg-slate-50/40 flex items-center justify-between gap-2 text-xs">
                        {notificationPermission === 'granted' ? (
                          <span className="inline-flex items-center gap-1.5 text-emerald-700 font-medium">
                            <BellRing className="w-3.5 h-3.5 shrink-0" />
                            {t.notifications.alertsEnabledLabel}
                          </span>
                        ) : notificationPermission === 'denied' ? (
                          <span className="text-slate-500">
                            {t.notifications.alertsBlockedHint}
                          </span>
                        ) : (
                          <>
                            <span className="text-slate-600 truncate">
                              {t.notifications.enableAlertsBtn}
                            </span>
                            <button
                              type="button"
                              onClick={onEnableBrowserAlerts}
                              className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold text-blue-700 bg-blue-50 border border-blue-200 rounded-md hover:bg-blue-100 cursor-pointer whitespace-nowrap shrink-0"
                            >
                              <BellRing className="w-3.5 h-3.5" />
                              {t.notifications.enableAlertsBtn}
                            </button>
                          </>
                        )}
                      </div>
                    )}

                    <div className="overflow-y-auto divide-y divide-slate-100 flex-1">
                      {pendingRequests.length === 0 ? (
                        <div className="p-6 text-center">
                          <p className="text-sm font-medium text-slate-700">
                            {t.notifications.noPending}
                          </p>
                          <p className="mt-1 text-xs text-slate-500">
                            {t.notifications.noPendingSub}
                          </p>
                        </div>
                      ) : (
                        pendingRequests.map((req) => {
                          const isBusy = busyRequestUid === req.uid;
                          return (
                            <div key={req.uid} className="p-4 space-y-3">
                              <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0">
                                  <p className="text-sm font-semibold text-slate-900 truncate">
                                    {req.name}
                                  </p>
                                  <p className="text-xs text-slate-600 truncate">
                                    {req.email}
                                  </p>
                                  <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-slate-500 tabular-nums">
                                    <span>{formatDateTime(req.requestedAt)}</span>
                                    {req.attemptCount > 1 && (
                                      <>
                                        <span aria-hidden="true">·</span>
                                        <span>
                                          {interpolate(t.login.attemptLabel, {
                                            count: req.attemptCount,
                                          })}
                                        </span>
                                      </>
                                    )}
                                  </div>
                                </div>
                              </div>

                              {req.note && (
                                <p className="text-xs text-slate-700 bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5">
                                  {req.note}
                                </p>
                              )}

                              <div className="flex flex-wrap items-center gap-2">
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() =>
                                    handleAction(req.uid, () =>
                                      onApproveRequest(req, 'OPERATOR')
                                    )
                                  }
                                  className="inline-flex items-center gap-1.5 px-2.5 min-h-[34px] text-xs font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-60 cursor-pointer whitespace-nowrap"
                                >
                                  {isBusy ? (
                                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                  ) : (
                                    <UserCheck className="w-3.5 h-3.5" />
                                  )}
                                  {t.notifications.approveOperator}
                                </button>

                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() =>
                                    handleAction(req.uid, () =>
                                      onApproveRequest(req, 'ADMIN')
                                    )
                                  }
                                  className="inline-flex items-center gap-1.5 px-2.5 min-h-[34px] text-xs font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg hover:bg-emerald-100 disabled:opacity-60 cursor-pointer whitespace-nowrap"
                                >
                                  <ShieldCheck className="w-3.5 h-3.5" />
                                  {t.notifications.approveAdmin}
                                </button>

                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() =>
                                    handleAction(req.uid, () => onRejectRequest(req))
                                  }
                                  className="inline-flex items-center gap-1 px-2.5 min-h-[34px] text-xs font-medium text-red-700 bg-white border border-red-200 rounded-lg hover:bg-red-50 disabled:opacity-60 cursor-pointer whitespace-nowrap"
                                >
                                  <XCircle className="w-3.5 h-3.5" />
                                  {t.notifications.reject}
                                </button>
                              </div>
                            </div>
                          );
                        })
                      )}
                    </div>

                    <div className="px-4 py-2.5 border-t border-slate-200 bg-slate-50/70">
                      <button
                        type="button"
                        onClick={() => {
                          onToggleDrawer(false);
                          onOpenStaffSettings();
                        }}
                        className="w-full inline-flex items-center justify-center gap-1.5 py-1.5 text-xs font-semibold text-blue-700 hover:text-blue-800 cursor-pointer whitespace-nowrap"
                      >
                        <span>{t.notifications.openStaffTab}</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {activeView !== 'receive' && (
              <button
                type="button"
                onClick={() => onNavigate('receive')}
                className="inline-flex items-center gap-2 px-4 min-h-[40px] text-xs font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-700 transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <PackagePlus className="w-4 h-4" />
                <span>{t.nav.receive}</span>
              </button>
            )}
            {activeView !== 'retrieve' && (
              <button
                type="button"
                onClick={() => onNavigate('retrieve')}
                className="inline-flex items-center gap-2 px-4 min-h-[40px] text-xs font-semibold text-slate-800 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <ScanBarcode className="w-4 h-4 text-blue-600" />
                <span>{t.nav.retrieve}</span>
              </button>
            )}
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1360px] w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
};
