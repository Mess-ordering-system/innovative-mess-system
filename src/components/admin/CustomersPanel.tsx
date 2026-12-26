import { useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import type { Order } from '../../types';
import { formatCurrency, formatElapsed, formatTime } from '../../utils/format';

interface CustomersPanelProps {
  orders: Order[];
}

export function CustomersPanel({ orders }: CustomersPanelProps) {
  const [search, setSearch] = useState('');
  const [selectedKey, setSelectedKey] = useState<string | null>(null);

  const customers = useMemo(() => {
    const map = new Map<
      string,
      {
        key: string;
        name: string;
        phoneMasked: string;
        orderCount: number;
        totalSpent: number;
        lastOrderAt: string;
        orders: Order[];
      }
    >();
    orders.forEach((ord) => {
      const key = `${ord.customerName.toLowerCase()}__${ord.phoneMasked}`;
      const existing = map.get(key);
      if (existing) {
        existing.orderCount += 1;
        existing.totalSpent += ord.totalAmount;
        existing.orders.push(ord);
        if (new Date(ord.createdAt).getTime() > new Date(existing.lastOrderAt).getTime()) {
          existing.lastOrderAt = ord.createdAt;
        }
      } else {
        map.set(key, {
          key,
          name: ord.customerName,
          phoneMasked: ord.phoneMasked,
          orderCount: 1,
          totalSpent: ord.totalAmount,
          lastOrderAt: ord.createdAt,
          orders: [ord],
        });
      }
    });
    const list = Array.from(map.values()).sort((a, b) => b.totalSpent - a.totalSpent);
    const q = search.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (c) => c.name.toLowerCase().includes(q) || c.phoneMasked.toLowerCase().includes(q)
    );
  }, [orders, search]);

  const selected = customers.find((c) => c.key === selectedKey) ?? null;

  return (
    <div className="space-y-6">
      <div className="card-soft overflow-hidden">
        <div className="px-6 py-4 border-b border-[#EBF6EF] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-base font-semibold text-[#1B2720]">
              Customers ({customers.length})
            </h2>
            <p className="text-xs text-[#64756B]">Compiled automatically from placed orders.</p>
          </div>
          <div className="relative w-full sm:w-64">
            <Search className="w-4 h-4 text-[#64756B] absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search customer..."
              className="w-full pl-9 pr-3 py-1.5 text-sm bg-[#FAFDFB] border border-[#D2E4D9] rounded-lg focus:outline-none focus:border-[#1E964F]"
            />
          </div>
        </div>

        {customers.length === 0 ? (
          <div className="p-10 text-center text-sm text-[#64756B]">
            No customer records yet. Customers appear here once orders are placed.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-[#F6F9F7] text-xs font-semibold text-[#4A5B51] border-b border-[#EBF6EF]">
                <tr>
                  <th className="px-6 py-3">Customer</th>
                  <th className="px-4 py-3">Phone (Masked)</th>
                  <th className="px-4 py-3">Orders</th>
                  <th className="px-4 py-3">Total Spent</th>
                  <th className="px-4 py-3">Last Order</th>
                  <th className="px-6 py-3 text-right">History</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EBF6EF]">
                {customers.map((c) => (
                  <tr key={c.key} className="hover:bg-[#FAFDFB]">
                    <td className="px-6 py-3.5 font-medium text-[#1B2720]">{c.name}</td>
                    <td className="px-4 py-3.5 font-mono text-xs text-[#4A5B51]">{c.phoneMasked}</td>
                    <td className="px-4 py-3.5 font-mono tabular-nums">{c.orderCount}</td>
                    <td className="px-4 py-3.5 font-mono font-semibold text-[#188043] tabular-nums">
                      {formatCurrency(c.totalSpent)}
                    </td>
                    <td className="px-4 py-3.5 text-xs text-[#64756B]">
                      {formatElapsed(c.lastOrderAt)}
                    </td>
                    <td className="px-6 py-3.5 text-right">
                      <button
                        type="button"
                        onClick={() => setSelectedKey(selectedKey === c.key ? null : c.key)}
                        className="px-3 py-1.5 text-xs font-semibold text-[#188043] bg-[#EBF6EF] hover:bg-[#D7ECE0] rounded-md cursor-pointer"
                      >
                        {selectedKey === c.key ? 'Hide' : 'View Orders'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {selected && (
        <div className="card-soft p-6 space-y-3">
          <h3 className="font-display text-base font-semibold text-[#1B2720]">
            Order History — {selected.name}
          </h3>
          <ul className="divide-y divide-[#EBF6EF] text-sm">
            {selected.orders.map((ord) => (
              <li key={ord.id} className="py-2.5 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="font-mono font-semibold text-[#1B2720]">#{ord.ticketNumber}</span>
                  <span className="text-[#4A5B51] ml-2">
                    {ord.items.map((i) => `${i.quantity}× ${i.name}`).join(', ')}
                  </span>
                </div>
                <div className="flex items-center gap-3 text-xs">
                  <span className="text-[#64756B]">{formatTime(ord.createdAt)}</span>
                  <span className="font-semibold text-[#188043]">{ord.orderStatus}</span>
                  <span className="font-mono font-semibold tabular-nums text-[#1B2720]">
                    {formatCurrency(ord.totalAmount)}
                  </span>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
