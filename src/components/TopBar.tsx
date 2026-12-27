import { formatCurrency } from '../utils/format';

export type StationView = 'customer' | 'kitchen' | 'counter';

interface TopBarProps {
  activeView: StationView;
  onSelectView: (view: StationView) => void;
  trayCount: number;
  trayTotal: number;
  activeKitchenCount: number;
  pendingPaymentCount: number;
  kitchenUnlocked: boolean;
  adminUnlocked: boolean;
  onPrimaryAction: () => void;
}

export function TopBar({
  activeView,
  onSelectView,
  trayCount,
  trayTotal,
  activeKitchenCount,
  pendingPaymentCount,
  kitchenUnlocked,
  adminUnlocked,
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
        <nav className="flex items-center gap-2" aria-label="Main navigation">
          <button type="button" onClick={() => onSelectView('customer')} aria-current={activeView === 'customer' ? 'page' : undefined}>
            Menu
          </button>
          <button type="button" onClick={() => onSelectView('kitchen')} aria-current={activeView === 'kitchen' ? 'page' : undefined}>
            Kitchen{activeKitchenCount > 0 ? ` (${activeKitchenCount})` : ''}
            {kitchenUnlocked ? ' · signed in' : ''}
          </button>
          <button type="button" onClick={() => onSelectView('counter')} aria-current={activeView === 'counter' ? 'page' : undefined}>
            Counter{pendingPaymentCount > 0 ? ` (${pendingPaymentCount})` : ''}
            {adminUnlocked ? ' · signed in' : ''}
          </button>
        </nav>
        <button
          type="button"
          onClick={onPrimaryAction}
          className="px-4 py-2 min-h-[40px] text-sm font-semibold text-white bg-[#188043] hover:bg-[#146B38] rounded-lg shadow-[0_1px_2px_rgba(20,74,42,0.12)] transition-colors whitespace-nowrap shrink-0 cursor-pointer tabular-nums focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1E964F]"
        >
          {activeView === 'customer' ? `Tray (${trayCount}) · ${formatCurrency(trayTotal)}` : 'Customer menu'}
        </button>
      </div>
    </header>
  );
}
