import { useMemo, useState } from 'react';
import { Download } from 'lucide-react';
import type { MenuItem, Order, PaymentRecord } from '../../types';
import { formatCurrency } from '../../utils/format';

type ReportRange = 'today' | 'week' | 'month' | 'all';

const RANGE_OPTIONS: Array<{ id: ReportRange; label: string }> = [
  { id: 'today', label: 'Today' },
  { id: 'week', label: 'This Week' },
  { id: 'month', label: 'This Month' },
  { id: 'all', label: 'All Time' },
];

function isInRange(iso: string, range: ReportRange): boolean {
  if (range === 'all') return true;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return false;
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const ts = date.getTime();

  if (range === 'today') return ts >= startOfToday;
  if (range === 'week') return ts >= startOfToday - 6 * 24 * 60 * 60 * 1000;
  return date.getFullYear() === now.getFullYear() && date.getMonth() === now.getMonth();
}

interface ReportsPanelProps {
  menu: MenuItem[];
  orders: Order[];
  payments: PaymentRecord[];
}

export function ReportsPanel({ menu, orders, payments }: ReportsPanelProps) {
  const [range, setRange] = useState<ReportRange>('all');

  const scopedOrders = useMemo(
    () => orders.filter((o) => isInRange(o.createdAt, range)),
    [orders, range]
  );

  const scopedPayments = useMemo(
    () => payments.filter((p) => isInRange(p.createdAt, range)),
    [payments, range]
  );

  const analytics = useMemo(() => {
    const confirmedTotal = scopedPayments
      .filter((p) => p.status === 'Confirmed')
      .reduce((sum, p) => sum + p.amount, 0);
    const pendingTotal = scopedPayments
      .filter((p) => p.status === 'Pending')
      .reduce((sum, p) => sum + p.amount, 0);
    const refundedTotal = scopedPayments
      .filter((p) => p.status === 'Refunded')
      .reduce((sum, p) => sum + p.amount, 0);
    const confirmedCount = scopedPayments.filter((p) => p.status === 'Confirmed').length;
    const avgOrder = confirmedCount > 0 ? confirmedTotal / confirmedCount : 0;

    const byDish = new Map<string, { name: string; qty: number; revenue: number }>();
    const byCategory = new Map<string, number>();

    scopedOrders.forEach((ord) => {
      ord.items.forEach((line) => {
        const current = byDish.get(line.itemId) ?? { name: line.name, qty: 0, revenue: 0 };
        current.qty += line.quantity;
        current.revenue += line.quantity * (line.unitPrice ?? line.price);
        byDish.set(line.itemId, current);

        const dish = menu.find((m) => m.id === line.itemId);
        const cat = dish?.category ?? 'Other';
        byCategory.set(cat, (byCategory.get(cat) ?? 0) + line.quantity * (line.unitPrice ?? line.price));
      });
    });

    const topDishes = Array.from(byDish.values()).sort((a, b) => b.revenue - a.revenue);
    const maxDishRevenue = Math.max(1, ...topDishes.map((d) => d.revenue));
    const categoryBreakdown = Array.from(byCategory.entries()).sort((a, b) => b[1] - a[1]);
    const maxCatRevenue = Math.max(1, ...categoryBreakdown.map(([, rev]) => rev));

    return {
      confirmedTotal,
      pendingTotal,
      refundedTotal,
      avgOrder,
      topDishes,
      maxDishRevenue,
      categoryBreakdown,
      maxCatRevenue,
    };
  }, [menu, scopedOrders, scopedPayments]);

  const exportCsv = () => {
    const headers = ['Ticket', 'Customer', 'Method', 'Status', 'Amount (KES)', 'Created At'];
    const rows = scopedOrders.map((o) => [
      `#${o.ticketNumber}`,
      `"${o.customerName.replace(/"/g, '""')}"`,
      o.paymentMethod,
      o.paymentStatus,
      String(o.totalAmount),
      o.createdAt,
    ]);
    const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `innovative-mess-sales-${range}-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1 p-1 bg-[#EBF6EF] rounded-lg w-fit">
          {RANGE_OPTIONS.map((opt) => {
            const active = range === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => setRange(opt.id)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  active ? 'bg-[#188043] text-white' : 'text-[#4A5B51] hover:text-[#188043]'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={exportCsv}
          disabled={scopedOrders.length === 0}
          className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[38px] text-xs font-semibold text-white bg-[#188043] hover:bg-[#146B38] disabled:bg-[#D2E4D9] disabled:text-[#64756B] rounded-lg cursor-pointer self-start sm:self-auto"
        >
          <Download className="w-4 h-4" aria-hidden="true" />
          <span>Export CSV Report</span>
        </button>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="card-soft p-5">
          <p className="text-xs font-medium text-[#64756B]">Confirmed Revenue</p>
          <p className="font-mono text-2xl font-bold text-[#188043] mt-1 tabular-nums">
            {formatCurrency(analytics.confirmedTotal)}
          </p>
        </div>
        <div className="card-soft p-5">
          <p className="text-xs font-medium text-[#64756B]">Pending Payments</p>
          <p className="font-mono text-2xl font-bold text-[#8E5611] mt-1 tabular-nums">
            {formatCurrency(analytics.pendingTotal)}
          </p>
        </div>
        <div className="card-soft p-5">
          <p className="text-xs font-medium text-[#64756B]">Average Order Value</p>
          <p className="font-mono text-2xl font-bold text-[#1B2720] mt-1 tabular-nums">
            {formatCurrency(analytics.avgOrder)}
          </p>
        </div>
        <div className="card-soft p-5">
          <p className="text-xs font-medium text-[#64756B]">Refunded Total</p>
          <p className="font-mono text-2xl font-bold text-[#B43E32] mt-1 tabular-nums">
            {formatCurrency(analytics.refundedTotal)}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="card-soft p-6 space-y-4">
          <h3 className="font-display text-base font-semibold text-[#1B2720]">
            Revenue by Category
          </h3>
          {analytics.categoryBreakdown.length === 0 ? (
            <p className="text-sm text-[#64756B]">No sales recorded for this period.</p>
          ) : (
            <div className="space-y-3.5">
              {analytics.categoryBreakdown.map(([cat, rev]) => (
                <div key={cat} className="space-y-1.5">
                  <div className="flex items-center justify-between text-sm">
                    <span className="font-medium text-[#1B2720]">{cat}</span>
                    <span className="font-mono font-semibold text-[#188043] tabular-nums">
                      {formatCurrency(rev)}
                    </span>
                  </div>
                  <div className="h-2.5 bg-[#EBF6EF] rounded-full overflow-hidden">
                    <div
                      className="h-full bg-[#1E964F] rounded-full transition-all"
                      style={{ width: `${Math.max(4, (rev / analytics.maxCatRevenue) * 100)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="card-soft p-6 space-y-4">
          <h3 className="font-display text-base font-semibold text-[#1B2720]">Top Selling Dishes</h3>
          {analytics.topDishes.length === 0 ? (
            <p className="text-sm text-[#64756B]">No dishes sold for this period.</p>
          ) : (
            <div className="space-y-3.5">
              {analytics.topDishes.slice(0, 6).map((dish) => (
                <div key={dish.name} className="space-y-1.5">
                  <div className="flex items-center justify-between text-sm gap-2">
                    <span className="font-medium text-[#1B2720] truncate">
                      {dish.name}{' '}
                      <span className="text-xs text-[#64756B]">({dish.qty} sold)</span>
                    </span>
                    <span className="font-mono font-semibold text-[#1B2720] tabular-nums shrink-0">
                      {formatCurrency(dish.revenue)}
                    </span>
                  </div>
                  <div className="h-2.5 bg-[#EBF6EF] rounded-full overflow-hidden">
                    <div
                      className="h-full bg-[#CEB268] rounded-full transition-all"
                      style={{ width: `${Math.max(4, (dish.revenue / analytics.maxDishRevenue) * 100)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
