import { LogIn, LogOut } from 'lucide-react';
import { formatCurrency } from '../utils/format';

export type StationView = 'customer' | 'kitchen' | 'counter';

interface TopBarProps {
  onSignIn: () => void;
  customerName: string | null;
  onSignOut: () => void;
  trayCount: number;
  trayTotal: number;
  onPrimaryAction: () => void;
}

export function TopBar({
  onSignIn,
  customerName,
  onSignOut,
  trayCount,
  trayTotal,
  onPrimaryAction,
}: TopBarProps) {
  return (
    <header className="sticky top-0 z-30 bg-[#FFFFFF]/95 backdrop-blur-sm border-b border-[#DCE8E0]">
      <div className="h-1.5 bg-[#1E964F]" aria-hidden="true" />
      <div className="max-w-[1240px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
        <a
          href="/"
          className="font-display text-lg font-bold tracking-tight text-[#1E964F] whitespace-nowrap shrink-0"
        >
          Innovative Mess
        </a>
        <div className="flex items-center gap-2 shrink-0">
          {customerName ? (
            <div className="inline-flex items-center gap-2">
              <span
                title={customerName}
                className="inline text-xs sm:text-sm font-medium text-[#4A5B51] max-w-[72px] sm:max-w-36 truncate"
              >
                {customerName}
              </span>
              <button
                type="button"
                onClick={onSignOut}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] text-sm font-semibold text-[#188043] bg-[#EBF6EF] hover:bg-[#D7ECE0] border border-[#C6E2D1] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
              >
                <LogOut className="w-4 h-4" aria-hidden="true" />
                <span>Sign Out</span>
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={onSignIn}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] text-sm font-semibold text-[#188043] bg-[#EBF6EF] hover:bg-[#D7ECE0] border border-[#C6E2D1] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
            >
              <LogIn className="w-4 h-4" aria-hidden="true" />
              <span>Sign In</span>
            </button>
          )}
          <button
            type="button"
            onClick={onPrimaryAction}
            className="px-4 py-2 min-h-[40px] text-sm font-semibold text-white bg-[#188043] hover:bg-[#146B38] rounded-lg shadow-[0_1px_2px_rgba(20,74,42,0.12)] transition-colors whitespace-nowrap shrink-0 cursor-pointer tabular-nums focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1E964F]"
          >
            {`Tray (${trayCount}) · ${formatCurrency(trayTotal)}`}
          </button>
        </div>
      </div>
    </header>
  );
}
