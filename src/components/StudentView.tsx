import { useMemo, useState } from 'react';
import {
  CheckCircle2,
  ChefHat,
  Clock,
  RefreshCw,
  ShoppingBag,
  Smartphone,
  Utensils,
} from 'lucide-react';
import type { AuthSession, Order, OrderStatus, PaymentStatus } from '../types';
import { formatCurrency, formatElapsed, formatTime } from '../utils/format';

interface StudentViewProps {
  session: AuthSession;
  orders: Order[];
  onOrderMore: () => void;
  onUpdatePaymentStatus: (orderId: string, status: PaymentStatus) => void;
}

const ORDER_STEPS: OrderStatus[] = ['Preparing', 'Ready for Pickup', 'Picked Up'];

function paymentBadgeClass(status: PaymentStatus): string {
  switch (status) {
    case 'Confirmed':
      return 'bg-[#EBF6EF] text-[#188043] border-[#C5E0D0]';
    case 'Pending':
      return 'bg-[#FBF6EC] text-[#8E5611] border-[#EADBBF]';
    case 'Failed':
      return 'bg-[#FCF3F2] text-[#B43E32] border-[#F0D5D2]';
    case 'Refunded':
      return 'bg-[#F3F5F4] text-[#4A5B51] border-[#DCE2DE]';
  }
}

export function StudentView({
  session,
  orders,
  onOrderMore,
  onUpdatePaymentStatus,
}: StudentViewProps) {
  const [filter, setFilter] = useState<'active' | 'history'>('active');
  const [retryingOrderId, setRetryingOrderId] = useState<string | null>(null);

  const myOrders = useMemo(() => {
    const emailLower = session.email.toLowerCase();
    const nameLower = session.name.toLowerCase();
    return orders.filter((ord) => {
      if (ord.customerEmail && ord.customerEmail.toLowerCase() === emailLower) return true;
      return !ord.customerEmail && ord.customerName.toLowerCase() === nameLower;
    });
  }, [orders, session.email, session.name]);

  const activeOrders = useMemo(
    () => myOrders.filter((ord) => ord.orderStatus !== 'Picked Up'),
    [myOrders]
  );
  const pastOrders = useMemo(
    () => myOrders.filter((ord) => ord.orderStatus === 'Picked Up'),
    [myOrders]
  );

  const totalSpent = useMemo(
    () =>
      myOrders
        .filter((o) => o.paymentStatus === 'Confirmed')
        .reduce((sum, o) => sum + o.totalAmount, 0),
    [myOrders]
  );

  const readyCount = activeOrders.filter((o) => o.orderStatus === 'Ready for Pickup').length;
  const visibleOrders = filter === 'active' ? activeOrders : pastOrders;

  const handleRetryPayment = (orderId: string) => {
    setRetryingOrderId(orderId);
    onUpdatePaymentStatus(orderId, 'Pending');
  };

  return (
    <main className="max-w-[1040px] mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#1B2720]">My Orders</h1>
          <p className="text-sm text-[#64756B] mt-0.5">
            Welcome back, {session.name}. Track live pickup status and review your dining history.
          </p>
        </div>
        <button
          type="button"
          onClick={onOrderMore}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[42px] text-sm font-semibold text-white bg-[#188043] hover:bg-[#146B38] rounded-lg transition-colors whitespace-nowrap cursor-pointer self-start sm:self-auto"
        >
          <Utensils className="w-4 h-4" aria-hidden="true" />
          <span>Order Food</span>
        </button>
      </div>

      {/* Summary KPIs */}
      <section className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="card-soft p-5">
          <p className="text-xs font-medium text-[#64756B]">Active Orders</p>
          <p className="font-mono text-2xl font-bold text-[#1B2720] mt-1 tabular-nums">
            {activeOrders.length}
          </p>
        </div>
        <div className="card-soft p-5">
          <p className="text-xs font-medium text-[#64756B]">Ready for Pickup</p>
          <p
            className={`font-mono text-2xl font-bold mt-1 tabular-nums ${
              readyCount > 0 ? 'text-[#188043]' : 'text-[#1B2720]'
            }`}
          >
            {readyCount}
          </p>
        </div>
        <div className="card-soft p-5">
          <p className="text-xs font-medium text-[#64756B]">Confirmed Spend</p>
          <p className="font-mono text-2xl font-bold text-[#188043] mt-1 tabular-nums">
            {formatCurrency(totalSpent)}
          </p>
        </div>
      </section>

      {/* Tabs */}
      <div className="flex items-center justify-between gap-4 border-b border-[#DCE8E0] pb-4">
        <div className="inline-flex items-center gap-1 p-1 bg-[#EBF6EF] rounded-lg">
          <button
            type="button"
            onClick={() => setFilter('active')}
            className={`px-4 py-2 text-xs sm:text-sm font-medium rounded-md transition-colors cursor-pointer ${
              filter === 'active'
                ? 'bg-[#188043] text-white font-semibold'
                : 'text-[#4A5B51] hover:text-[#188043]'
            }`}
          >
            Active ({activeOrders.length})
          </button>
          <button
            type="button"
            onClick={() => setFilter('history')}
            className={`px-4 py-2 text-xs sm:text-sm font-medium rounded-md transition-colors cursor-pointer ${
              filter === 'history'
                ? 'bg-[#188043] text-white font-semibold'
                : 'text-[#4A5B51] hover:text-[#188043]'
            }`}
          >
            History ({pastOrders.length})
          </button>
        </div>
      </div>

      {/* Orders List */}
      {visibleOrders.length === 0 ? (
        <div className="card-soft p-12 text-center space-y-3">
          <div className="w-12 h-12 rounded-xl bg-[#EBF6EF] text-[#188043] flex items-center justify-center mx-auto">
            <ShoppingBag className="w-5 h-5" aria-hidden="true" />
          </div>
          <p className="text-base font-semibold text-[#1B2720]">
            {filter === 'active' ? 'No active orders right now' : 'No completed orders yet'}
          </p>
          <p className="text-sm text-[#64756B] max-w-sm mx-auto">
            {filter === 'active'
              ? 'Orders placed while signed in appear here with live kitchen preparation progress.'
              : 'Orders you pick up from the dining hall counter will be saved here.'}
          </p>
          <button
            type="button"
            onClick={onOrderMore}
            className="mt-2 inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-[#188043] bg-[#EBF6EF] hover:bg-[#D7ECE0] rounded-lg cursor-pointer"
          >
            Browse Menu
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {visibleOrders.map((order) => {
            const currentStepIdx = ORDER_STEPS.indexOf(order.orderStatus);
            const isPaymentActionNeeded =
              order.paymentStatus === 'Pending' || order.paymentStatus === 'Failed';

            return (
              <article key={order.id} className="card-soft p-5 sm:p-6 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2.5">
                      <h2 className="font-mono text-lg font-bold text-[#1B2720] tabular-nums">
                        Ticket #{order.ticketNumber}
                      </h2>
                      <span
                        className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-full border ${paymentBadgeClass(
                          order.paymentStatus
                        )}`}
                      >
                        Payment: {order.paymentStatus}
                      </span>
                    </div>
                    <p className="text-xs text-[#64756B] mt-1">
                      Placed {formatElapsed(order.createdAt)} · {formatTime(order.createdAt)} ·{' '}
                      {order.paymentMethod}
                    </p>
                  </div>
                  <p className="font-mono text-lg font-bold text-[#188043] tabular-nums">
                    {formatCurrency(order.totalAmount)}
                  </p>
                </div>

                {/* Items summary */}
                <ul className="divide-y divide-[#EBF6EF] border-t border-b border-[#EBF6EF] py-1 text-sm">
                  {order.items.map((item) => (
                    <li key={item.itemId} className="py-2 flex items-center justify-between gap-3">
                      <span className="text-[#1B2720]">
                        <strong className="font-mono text-[#188043] mr-1.5">
                          {item.quantity}×
                        </strong>
                        {item.name}
                      </span>
                      <span className="font-mono text-xs text-[#4A5B51] tabular-nums">
                        {formatCurrency(item.quantity * (item.unitPrice ?? item.price))}
                      </span>
                    </li>
                  ))}
                </ul>

                {/* Live status tracker */}
                <div className="grid grid-cols-3 gap-2">
                  {ORDER_STEPS.map((step, idx) => {
                    const reached = idx <= currentStepIdx;
                    const Icon =
                      idx === 0 ? ChefHat : idx === 1 ? Clock : CheckCircle2;
                    return (
                      <div key={step} className="space-y-1.5">
                        <div
                          className={`h-1.5 rounded-full transition-colors ${
                            reached ? 'bg-[#1E964F]' : 'bg-[#E5EFE8]'
                          }`}
                        />
                        <div
                          className={`flex items-center gap-1.5 text-[11px] sm:text-xs font-medium ${
                            reached ? 'text-[#188043] font-semibold' : 'text-[#7F8F85]'
                          }`}
                        >
                          <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                          <span className="truncate">{step}</span>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Async M-Pesa Payment Actions */}
                {isPaymentActionNeeded && (
                  <div className="rounded-lg border border-[#EADBBF] bg-[#FBF6EC] p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-start gap-2.5">
                      <Smartphone
                        className="w-4 h-4 text-[#8E5611] shrink-0 mt-0.5"
                        aria-hidden="true"
                      />
                      <p className="text-xs text-[#7A4710] leading-relaxed">
                        {order.paymentStatus === 'Pending'
                          ? 'Waiting for M-Pesa STK Push confirmation on your phone.'
                          : 'Previous M-Pesa payment attempt failed or was cancelled.'}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {order.paymentStatus === 'Failed' && (
                        <button
                          type="button"
                          onClick={() => handleRetryPayment(order.id)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#188043] hover:bg-[#146B38] rounded-md cursor-pointer"
                        >
                          <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Retry Payment</span>
                        </button>
                      )}
                      {order.paymentStatus === 'Pending' && (
                        <button
                          type="button"
                          onClick={() => {
                            setRetryingOrderId(null);
                            onUpdatePaymentStatus(order.id, 'Confirmed');
                          }}
                          className="px-3 py-1.5 text-xs font-semibold text-[#188043] bg-white border border-[#C5E0D0] hover:bg-[#EBF6EF] rounded-md cursor-pointer"
                        >
                          {retryingOrderId === order.id ? 'Simulate Paid' : 'Check / Mark Paid'}
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </main>
  );
}
