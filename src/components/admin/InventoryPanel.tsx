import { RotateCcw } from 'lucide-react';
import type { MenuItem } from '../../types';

interface InventoryPanelProps {
  menu: MenuItem[];
  lowStockThreshold: number;
  onRestock: (itemId: string, addQty: number) => void;
  onSetStock: (itemId: string, initialStock: number) => void;
  onResetSoldCounts: () => void;
}

export function InventoryPanel({
  menu,
  lowStockThreshold,
  onRestock,
  onSetStock,
  onResetSoldCounts,
}: InventoryPanelProps) {
  const lowCount = menu.filter(
    (m) => Math.max(0, m.initialStock - m.soldCount) <= lowStockThreshold
  ).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-semibold text-[#1B2720]">
            Inventory &amp; Stock Control
          </h2>
          <p className="text-xs text-[#64756B]">
            {lowCount} item{lowCount === 1 ? '' : 's'} at or below the low-stock threshold (
            {lowStockThreshold}).
          </p>
        </div>
        <button
          type="button"
          onClick={onResetSoldCounts}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] text-xs font-semibold text-[#188043] bg-[#EBF6EF] hover:bg-[#D7ECE0] rounded-lg cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Reset Daily Sold Counts</span>
        </button>
      </div>

      <div className="card-soft overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-[#F6F9F7] text-xs font-semibold text-[#4A5B51] border-b border-[#EBF6EF]">
              <tr>
                <th className="px-6 py-3">Meal Item</th>
                <th className="px-4 py-3">Category</th>
                <th className="px-4 py-3">Remaining / Total</th>
                <th className="px-4 py-3">Level</th>
                <th className="px-6 py-3 text-right">Quick Restock</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EBF6EF]">
              {menu.map((item) => {
                const remaining = Math.max(0, item.initialStock - item.soldCount);
                const pct =
                  item.initialStock > 0
                    ? Math.min(100, Math.round((remaining / item.initialStock) * 100))
                    : 0;
                const isOut = remaining === 0;
                const isLow = !isOut && remaining <= lowStockThreshold;
                return (
                  <tr key={item.id} className="hover:bg-[#FAFDFB]">
                    <td className="px-6 py-3.5 font-medium text-[#1B2720]">{item.name}</td>
                    <td className="px-4 py-3.5 text-[#4A5B51]">{item.category}</td>
                    <td className="px-4 py-3.5">
                      <div className="flex items-center gap-2">
                        <span
                          className={`font-mono font-semibold tabular-nums ${
                            isOut
                              ? 'text-[#B43E32]'
                              : isLow
                                ? 'text-[#B46A1A]'
                                : 'text-[#188043]'
                          }`}
                        >
                          {remaining}
                        </span>
                        <span className="text-[#64756B]">/</span>
                        <input
                          type="number"
                          min={0}
                          value={item.initialStock}
                          onChange={(e) =>
                            onSetStock(item.id, Math.max(0, Math.round(Number(e.target.value) || 0)))
                          }
                          className="w-16 px-2 py-1 text-xs font-mono bg-[#FAFDFB] border border-[#D2E4D9] rounded"
                        />
                      </div>
                    </td>
                    <td className="px-4 py-3.5 w-40">
                      <div className="h-2 bg-[#EBF6EF] rounded-full overflow-hidden">
                        <div
                          className={`h-full rounded-full ${
                            isOut ? 'bg-[#B43E32]' : isLow ? 'bg-[#D69236]' : 'bg-[#1E964F]'
                          }`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      <p className="text-[11px] text-[#64756B] mt-1">
                        {isOut ? 'Out of stock' : isLow ? 'Low stock' : `${pct}% left`}
                      </p>
                    </td>
                    <td className="px-6 py-3.5 text-right whitespace-nowrap space-x-2">
                      <button
                        type="button"
                        onClick={() => onRestock(item.id, 10)}
                        className="px-2.5 py-1.5 text-xs font-semibold text-[#188043] bg-[#EBF6EF] hover:bg-[#D7ECE0] rounded-md cursor-pointer"
                      >
                        +10
                      </button>
                      <button
                        type="button"
                        onClick={() => onRestock(item.id, 25)}
                        className="px-2.5 py-1.5 text-xs font-semibold text-white bg-[#188043] hover:bg-[#146B38] rounded-md cursor-pointer"
                      >
                        +25
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
