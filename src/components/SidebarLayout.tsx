import React, { useState } from 'react';
import {
  Activity,
  BarChart3,
  Boxes,
  Cloud,
  CreditCard,
  ExternalLink,
  LayoutDashboard,
  LogOut,
  Menu,
  PackagePlus,
  Receipt,
  ShoppingCart,
  Users,
  X,
} from 'lucide-react';
import { AppSection } from '../types/pos';
import { usePosStore } from '../context/PosStoreContext';
import { CimenLoader } from './CimenLoader';

interface SidebarLayoutProps {
  activeSection: AppSection;
  onSelectSection: (section: AppSection) => void;
  children: React.ReactNode;
}

const NAV_ITEMS: Array<{
  id: AppSection;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'activities', label: 'Activities', icon: Activity },
  { id: 'pos', label: 'POS Terminal', icon: ShoppingCart },
  { id: 'inventory', label: 'Inventory', icon: Boxes },
  { id: 'purchases', label: 'Purchases (COGS)', icon: PackagePlus },
  { id: 'expenses', label: 'Expenses', icon: Receipt },
  { id: 'credit', label: 'Credit Sales', icon: CreditCard },
  { id: 'reports', label: 'Reports & Valuation', icon: BarChart3 },
  { id: 'staff', label: 'Users & Staff', icon: Users },
];

export function SidebarLayout({
  activeSection,
  onSelectSection,
  children,
}: SidebarLayoutProps) {
  const {
    activeStaff,
    syncMode,
    firebaseUser,
    retryCloudSync,
    isConnectingCloud,
    cloudError,
    cloudPopupBlocked,
    logoutStaff,
    workspace,
  } = usePosStore();
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const roleDisplayLabel =
    activeStaff?.role === 'master'
      ? 'Administrator'
      : activeStaff?.role === 'manager'
        ? 'Manager'
        : activeStaff?.role === 'inventory'
          ? 'Inventory Clerk'
          : 'Cashier';

  const currentLabel =
    NAV_ITEMS.find((n) => n.id === activeSection)?.label ?? 'Dashboard';

  const handleSelect = (id: AppSection) => {
    onSelectSection(id);
    setMobileNavOpen(false);
  };

  const currentTabUrl =
    typeof window !== 'undefined' ? window.location.href : '/';

  return (
    <div className="min-h-screen bg-[#EEEEEE] text-[#373A40] flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 bg-[#373A40] text-white no-print">
        <div className="px-6 py-5 border-b border-white/15">
          <div className="text-base font-semibold tracking-tight text-white">
            CIMEN Construction
          </div>
          <p className="text-xs text-[#D6D8DC] mt-0.5">
            Materials Supply · {workspace.phone}
          </p>
        </div>

        <nav aria-label="Primary navigation" className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelect(item.id)}
                aria-current={active ? 'page' : undefined}
                className={`w-full flex items-center gap-3 px-3 py-2.5 text-sm font-medium rounded-md transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-white text-[#373A40]'
                    : 'text-[#EEEEEE] hover:bg-white/10'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-white/15 space-y-2.5">
          <div className="text-xs text-[#D6D8DC] space-y-0.5">
            <div className="font-medium text-white truncate">
              {activeStaff?.name}
            </div>
            <div className="text-[#D6D8DC] truncate">
              {roleDisplayLabel}
              {firebaseUser?.email ? ` · ${firebaseUser.email}` : ''}
            </div>
          </div>

          {syncMode === 'local' && (
            <button
              type="button"
              disabled={isConnectingCloud}
              onClick={retryCloudSync}
              className="w-full py-2 px-3 text-xs font-medium bg-white hover:bg-[#EEEEEE] disabled:opacity-60 text-[#373A40] rounded-md transition-colors flex items-center justify-center gap-1.5"
            >
              {isConnectingCloud ? (
                <CimenLoader variant="inline" className="w-3.5 h-3.5" />
              ) : (
                <Cloud className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              )}
              <span>
                {isConnectingCloud ? 'Connecting...' : 'Reconnect Sync'}
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={() => void logoutStaff()}
            className="w-full py-2 px-3 text-xs font-medium bg-white/10 hover:bg-white/20 text-white rounded-md transition-colors flex items-center justify-center gap-1.5"
          >
            <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Switch Operator</span>
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex no-print">
          <div
            className="fixed inset-0 bg-black/40"
            onClick={() => setMobileNavOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative w-72 max-w-[80vw] bg-[#373A40] text-white flex flex-col h-full">
            <div className="px-5 py-4 border-b border-white/15 flex items-center justify-between">
              <span className="text-base font-semibold">CIMEN Construction</span>
              <button
                type="button"
                aria-label="Close navigation menu"
                onClick={() => setMobileNavOpen(false)}
                className="p-1.5 text-white hover:bg-white/10 rounded-md"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = activeSection === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleSelect(item.id)}
                    className={`w-full flex items-center gap-3 px-3 py-2.5 text-sm font-medium rounded-md transition-colors ${
                      active
                        ? 'bg-white text-[#373A40]'
                        : 'text-[#EEEEEE] hover:bg-white/10'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
            <div className="p-4 border-t border-white/15 space-y-2">
              {syncMode === 'local' && (
                <button
                  type="button"
                  disabled={isConnectingCloud}
                  onClick={retryCloudSync}
                  className="w-full py-2 px-3 text-xs font-medium bg-white text-[#373A40] rounded-md flex items-center justify-center gap-1.5"
                >
                  {isConnectingCloud ? (
                    <CimenLoader variant="inline" className="w-3.5 h-3.5" />
                  ) : (
                    <Cloud className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  )}
                  <span>
                    {isConnectingCloud ? 'Connecting...' : 'Reconnect Sync'}
                  </span>
                </button>
              )}
              <button
                type="button"
                onClick={() => void logoutStaff()}
                className="w-full py-2 px-3 text-xs font-medium bg-white/10 text-white rounded-md"
              >
                Switch Operator
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        {/* Top Bar Contract: 3 clean zones */}
        <header className="sticky top-0 z-30 bg-white border-b border-[#D6D8DC] px-4 md:px-8 py-3.5 flex items-center justify-between gap-3 md:gap-8 no-print">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              aria-label="Open navigation menu"
              onClick={() => setMobileNavOpen(true)}
              className="lg:hidden p-2 -ml-2 text-[#373A40] hover:bg-[#EEEEEE] rounded-md"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm truncate">
              <span className="font-semibold text-[#373A40] whitespace-nowrap">
                CIMEN POS
              </span>
              <span className="text-[#686D76]" aria-hidden="true">/</span>
              <span className="text-[#686D76] truncate">{currentLabel}</span>
            </div>
          </div>

          <div className="hidden md:flex items-center gap-4 text-xs text-[#686D76] whitespace-nowrap shrink-0">
            <span>Operator: {activeStaff?.name}</span>
            <span aria-hidden="true">·</span>
            <span>VAT: 15%</span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {syncMode === 'local' && (
              <button
                type="button"
                disabled={isConnectingCloud}
                onClick={retryCloudSync}
                className="px-3 py-2 text-xs font-medium bg-[#373A40] hover:bg-[#2a2d32] disabled:opacity-60 text-white rounded-md transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5"
              >
                {isConnectingCloud ? (
                  <CimenLoader variant="inline" className="w-3.5 h-3.5" />
                ) : (
                  <Cloud className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                )}
                <span>{isConnectingCloud ? 'Syncing...' : 'Reconnect'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => void logoutStaff()}
              className="px-3.5 py-2 text-xs font-medium bg-[#EEEEEE] text-[#373A40] hover:bg-[#E2E4E8] border border-[#D6D8DC] rounded-md transition-colors whitespace-nowrap shrink-0"
            >
              Lock Terminal
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 md:p-8 max-w-[1440px] w-full mx-auto space-y-6">
          {cloudError && syncMode === 'local' && (
            <div
              role="alert"
              className="p-3 text-xs bg-amber-50 border border-amber-300 text-amber-900 rounded-md flex flex-wrap items-center justify-between gap-2 no-print"
            >
              <span>{cloudError}</span>
              {cloudPopupBlocked && (
                <a
                  href={currentTabUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-medium text-[#373A40] underline underline-offset-2 hover:text-black"
                >
                  <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Open in New Browser Tab</span>
                </a>
              )}
            </div>
          )}
          {children}
        </main>
      </div>
    </div>
  );
}
