import { ChefHat, ClipboardList, LogIn, LogOut, ShieldCheck } from 'lucide-react';
import type { AppView, AuthSession } from '../types';
import { formatCurrency } from '../utils/format';

interface TopBarProps {
  messName: string;
  activeView: AppView;
  trayCount: number;
  trayTotal: number;
  onOpenTray: () => void;
  session: AuthSession | null;
  hasEverSignedIn?: boolean;
  onOpenLogin: () => void;
  onNavigatePortal: (view: AppView) => void;
  onSignOut: () => void;
}

export function TopBar({
  messName,
  activeView,
  trayCount,
  trayTotal,
  onOpenTray,
  session,
  hasEverSignedIn = false,
  onOpenLogin,
  onNavigatePortal,
  onSignOut,
}: TopBarProps) {
  if (activeView === 'kitchen') {
    return (
      <header className="sticky top-0 z-30 bg-[#14241C] text-white border-b border-[#233B2F]">
        <div className="max-w-[1240px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-[#1E964F] flex items-center justify-center shrink-0">
              <ChefHat className="w-5 h-5 text-white" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <p className="font-display text-base font-semibold leading-tight truncate">
                {messName}
              </p>
              <p className="text-xs text-[#9DC5AD] leading-tight">Kitchen Display</p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onNavigatePortal('customer')}
              className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[38px] text-xs font-semibold text-[#D5F0DF] bg-white/10 hover:bg-white/20 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
            >
              <span>Customer Menu</span>
            </button>
            {session?.role === 'admin' && (
              <button
                type="button"
                onClick={() => onNavigatePortal('admin')}
                className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[38px] text-xs font-semibold text-[#D5F0DF] bg-white/10 hover:bg-white/20 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
              >
                <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Admin</span>
              </button>
            )}
            {session && (
              <button
                type="button"
                onClick={onSignOut}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[38px] text-xs font-semibold text-white bg-white/10 hover:bg-white/20 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Sign Out</span>
              </button>
            )}
          </div>
        </div>
      </header>
    );
  }

  if (activeView === 'admin') {
    return (
      <header className="sticky top-0 z-30 bg-white border-b border-[#DCE8E0]">
        <div className="h-1.5 bg-[#146B38]" aria-hidden="true" />
        <div className="max-w-[1240px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-[#EBF6EF] text-[#188043] flex items-center justify-center shrink-0">
              <ShieldCheck className="w-5 h-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <p className="font-display text-base font-bold leading-tight text-[#1B2720] truncate">
                {messName}
              </p>
              <p className="text-xs text-[#64756B] leading-tight">Admin Console</p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onNavigatePortal('customer')}
              className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[38px] text-xs font-semibold text-[#1B2720] bg-[#F3F7F4] hover:bg-[#E5EFE8] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
            >
              <span>Customer Menu</span>
            </button>
            {session && (
              <button
                type="button"
                onClick={onSignOut}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[38px] text-xs font-semibold text-[#188043] bg-[#EBF6EF] hover:bg-[#D7ECE0] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Sign Out</span>
              </button>
            )}
          </div>
        </div>
      </header>
    );
  }

  return (
    <header className="sticky top-0 z-30 bg-[#FFFFFF]/95 backdrop-blur-sm border-b border-[#DCE8E0]">
      <div className="h-1.5 bg-[#1E964F]" aria-hidden="true" />
      <div className="max-w-[1240px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => onNavigatePortal('customer')}
          className="min-w-0 text-left cursor-pointer"
        >
          <p className="font-display text-lg font-bold tracking-tight text-[#1E964F] leading-tight truncate">
            {messName}
          </p>
        </button>

        <div className="flex items-center gap-2 shrink-0">
          {session ? (
            <>
              <button
                type="button"
                onClick={() => onNavigatePortal('student')}
                className={`inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] text-xs font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                  activeView === 'student'
                    ? 'bg-[#188043] text-white'
                    : 'text-[#188043] bg-[#EBF6EF] hover:bg-[#D7ECE0]'
                }`}
              >
                <ClipboardList className="w-3.5 h-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">My Orders</span>
              </button>
              {(session.role === 'staff' || session.role === 'admin') && (
                <button
                  type="button"
                  onClick={() => onNavigatePortal('kitchen')}
                  className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] text-xs font-semibold text-[#188043] bg-[#EBF6EF] hover:bg-[#D7ECE0] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                >
                  <ChefHat className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Kitchen</span>
                </button>
              )}
              {session.role === 'admin' && (
                <button
                  type="button"
                  onClick={() => onNavigatePortal('admin')}
                  className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] text-xs font-semibold text-[#188043] bg-[#EBF6EF] hover:bg-[#D7ECE0] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                >
                  <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Admin</span>
                </button>
              )}
              <button
                type="button"
                onClick={onSignOut}
                title={`Signed in as ${session.email} (${session.role})`}
                className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] text-xs font-semibold text-[#1B2720] bg-[#FAFDFB] border border-[#D2E4D9] hover:bg-[#EBF6EF] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5 text-[#4A5B51]" aria-hidden="true" />
                <span className="hidden sm:inline">Sign Out</span>
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={onOpenLogin}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] text-sm font-semibold text-[#188043] bg-[#EBF6EF] hover:bg-[#D7ECE0] border border-[#C6E2D1] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
            >
              <LogIn className="w-4 h-4" aria-hidden="true" />
              <span>{hasEverSignedIn ? 'Log In' : 'Sign In'}</span>
            </button>
          )}

          {activeView === 'customer' && (
            <button
              type="button"
              onClick={onOpenTray}
              className="px-4 py-2 min-h-[40px] text-sm font-semibold text-white bg-[#188043] hover:bg-[#146B38] rounded-lg shadow-[0_1px_2px_rgba(20,74,42,0.12)] transition-colors whitespace-nowrap cursor-pointer tabular-nums"
            >
              Tray ({trayCount}) · {formatCurrency(trayTotal)}
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
