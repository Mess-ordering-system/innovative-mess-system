import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Bell,
  CheckCircle2,
  Loader2,
  Minus,
  Plus,
  RefreshCw,
  Search,
  ShoppingBag,
  Smartphone,
  Trash2,
  Utensils,
  X,
} from 'lucide-react';
import type {
  Category,
  MenuCategory,
  MenuItem,
  Order,
  PaymentStatus,
  SystemSettings,
} from '../types';
import { formatCurrency, formatTime } from '../utils/format';
import { Modal } from './Modal';

type StkStep = 'idle' | 'sending' | 'waiting' | 'failed' | 'confirmed';

interface CustomerViewProps {
  menu: MenuItem[];
  categories: Category[];
  settings: SystemSettings;
  tray: Record<string, number>;
  mobileTrayOpen: boolean;
  onCloseMobileTray: () => void;
  onUpdateTray: (itemId: string, delta: number) => void;
  onClearTray: () => void;
  onPlaceOrder: (
    customerName: string,
    phoneNumber: string,
    options?: { initialPaymentStatus?: PaymentStatus; customerEmail?: string }
  ) => Order;
  onUpdateOrderPaymentStatus: (orderId: string, status: PaymentStatus) => void;
  recentOrders: Order[];
  signedInName?: string;
  signedInEmail?: string;
  onViewMyOrders?: () => void;
}

export function CustomerView({
  menu,
  categories,
  settings,
  tray,
  mobileTrayOpen,
  onCloseMobileTray,
  onUpdateTray,
  onClearTray,
  onPlaceOrder,
  onUpdateOrderPaymentStatus,
  recentOrders,
  signedInName,
  signedInEmail,
  onViewMyOrders,
}: CustomerViewProps) {
  const [selectedCategory, setSelectedCategory] = useState<'All' | MenuCategory>('All');
  const categoryList = useMemo(
    () => ['All', ...categories.filter((c) => c.isActive).map((c) => c.name)],
    [categories]
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});

  // Safaricom Daraja M-Pesa STK Push modal (no PIN ever collected inside the app)
  const [paymentModalOpen, setPaymentModalOpen] = useState(false);
  const [customerName, setCustomerName] = useState(signedInName ?? '');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [stkStep, setStkStep] = useState<StkStep>('idle');
  const [stkFailureReason, setStkFailureReason] = useState<string | null>(null);
  const [activeOrder, setActiveOrder] = useState<Order | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [lastPlacedOrder, setLastPlacedOrder] = useState<Order | null>(null);
  const [dismissedReadyIds, setDismissedReadyIds] = useState<Record<string, boolean>>({});

  useEffect(() => {
    if (signedInName && !customerName) {
      setCustomerName(signedInName);
    }
  }, [signedInName, customerName]);

  const menuWithStock = useMemo(
    () =>
      menu.map((item) => {
        const inTray = tray[item.id] || 0;
        return {
          ...item,
          availableStock: Math.max(0, item.initialStock - item.soldCount - inTray),
        };
      }),
    [menu, tray]
  );

  const trayLines = useMemo(
    () =>
      Object.entries(tray)
        .filter(([, qty]) => qty > 0)
        .map(([itemId, qty]) => {
          const item = menuWithStock.find((m) => m.id === itemId);
          if (!item) return null;
          return { item, quantity: qty, lineTotal: item.price * qty };
        })
        .filter((line): line is NonNullable<typeof line> => line !== null),
    [tray, menuWithStock]
  );

  const totalAmount = trayLines.reduce((sum, l) => sum + l.lineTotal, 0);
  const totalCount = trayLines.reduce((sum, l) => sum + l.quantity, 0);

  const filteredMenu = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return menuWithStock.filter((item) => {
      if (selectedCategory !== 'All' && item.category !== selectedCategory) return false;
      if (q && !item.name.toLowerCase().includes(q) && !item.description.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [menuWithStock, selectedCategory, searchQuery]);

  const readyAlerts = useMemo(
    () =>
      recentOrders.filter(
        (order) => order.orderStatus === 'Ready for Pickup' && !dismissedReadyIds[order.id]
      ),
    [recentOrders, dismissedReadyIds]
  );

  const closePaymentModal = () => {
    if (stkStep === 'sending') return;
    setPaymentModalOpen(false);
    setFormError(null);
    setStkFailureReason(null);
    setStkStep('idle');
    setActiveOrder(null);
  };

  const openPaymentModal = () => {
    setFormError(null);
    setStkFailureReason(null);
    setStkStep('idle');
    setActiveOrder(null);
    setPaymentModalOpen(true);
  };

  const handleSendStkPush = () => {
    if (trayLines.length === 0 || stkStep === 'sending') return;
    const compactPhone = phoneNumber.replace(/[\s\-()]/g, '');
    if (!/^(?:\+?254|0)(?:7|1)\d{8}$/.test(compactPhone)) {
      setFormError('Enter a valid Kenyan M-Pesa number (e.g. 0712 345 678 or 254712345678).');
      return;
    }

    setFormError(null);
    setStkFailureReason(null);
    setStkStep('sending');

    const effectiveName = customerName.trim() || signedInName || '';
    window.setTimeout(() => {
      const order = onPlaceOrder(effectiveName, compactPhone, {
        initialPaymentStatus: 'Pending',
        customerEmail: signedInEmail,
      });
      setActiveOrder(order);
      setLastPlacedOrder(order);
      setStkStep('waiting');
      onCloseMobileTray();
    }, 650);
  };

  const handleSimulateConfirmed = () => {
    if (!activeOrder) return;
    onUpdateOrderPaymentStatus(activeOrder.id, 'Confirmed');
    const updated: Order = { ...activeOrder, paymentStatus: 'Confirmed' };
    setActiveOrder(updated);
    setLastPlacedOrder(updated);
    setStkStep('confirmed');
  };

  const handleSimulateFailed = (reason: string) => {
    if (!activeOrder) return;
    onUpdateOrderPaymentStatus(activeOrder.id, 'Failed');
    const updated: Order = { ...activeOrder, paymentStatus: 'Failed' };
    setActiveOrder(updated);
    setLastPlacedOrder(updated);
    setStkFailureReason(reason);
    setStkStep('failed');
  };

  const handleRetryStk = () => {
    if (!activeOrder) {
      setStkStep('idle');
      return;
    }
    setStkStep('sending');
    setStkFailureReason(null);
    window.setTimeout(() => {
      onUpdateOrderPaymentStatus(activeOrder.id, 'Pending');
      const updated: Order = { ...activeOrder, paymentStatus: 'Pending' };
      setActiveOrder(updated);
      setLastPlacedOrder(updated);
      setStkStep('waiting');
    }, 600);
  };

  const renderTrayContent = () => (
    <div className="flex flex-col h-full">
      <div className="px-5 py-4 bg-[#1E964F] text-white flex items-center justify-between gap-4">
        <h2 className="font-display text-base font-semibold">Your Tray</h2>
        {trayLines.length > 0 && (
          <button
            type="button"
            onClick={onClearTray}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#D5F0DF] hover:text-white cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Clear</span>
          </button>
        )}
      </div>

      <div className="flex-1 overflow-y-auto px-5 py-5 bg-white">
        {trayLines.length === 0 ? (
          <div className="py-12 text-center">
            <div className="w-12 h-12 rounded-xl bg-[#EBF6EF] text-[#188043] flex items-center justify-center mx-auto mb-3.5">
              <ShoppingBag className="w-5 h-5" aria-hidden="true" />
            </div>
            <p className="text-sm font-semibold text-[#1B2720]">Tray is empty</p>
            <p className="text-xs text-[#64756B] mt-1 leading-relaxed">
              Select food from the menu to add it here.
            </p>
          </div>
        ) : (
          <ul className="divide-y divide-[#EBF6EF]">
            {trayLines.map(({ item, quantity, lineTotal }) => (
              <li key={item.id} className="py-3.5 first:pt-0 last:pb-0">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[#1B2720] leading-snug">{item.name}</p>
                    <p className="text-xs text-[#64756B] mt-0.5 tabular-nums">
                      {formatCurrency(item.price)} each
                    </p>
                  </div>
                  <span className="text-sm font-semibold text-[#1B2720] tabular-nums shrink-0">
                    {formatCurrency(lineTotal)}
                  </span>
                </div>
                <div className="mt-2.5 flex items-center justify-between">
                  <div className="inline-flex items-center border border-[#D2E4D9] rounded-lg bg-[#FAFDFB]">
                    <button
                      type="button"
                      aria-label={`Remove one ${item.name}`}
                      onClick={() => onUpdateTray(item.id, -1)}
                      className="w-9 h-9 flex items-center justify-center text-[#188043] hover:bg-[#EBF6EF] rounded-l-lg cursor-pointer"
                    >
                      <Minus className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                    <span className="w-8 text-center text-sm font-mono font-medium tabular-nums text-[#1B2720]">
                      {quantity}
                    </span>
                    <button
                      type="button"
                      aria-label={`Add one ${item.name}`}
                      disabled={item.availableStock <= 0}
                      onClick={() => onUpdateTray(item.id, 1)}
                      className="w-9 h-9 flex items-center justify-center text-[#188043] hover:bg-[#EBF6EF] disabled:opacity-40 disabled:cursor-not-allowed rounded-r-lg cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => onUpdateTray(item.id, -quantity)}
                    className="text-xs text-[#64756B] hover:text-[#B43E32] cursor-pointer"
                  >
                    Remove
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="px-5 py-4 border-t border-[#DCE8E0] bg-[#F0F6F2]">
        <div className="flex items-center justify-between text-base font-semibold text-[#1B2720]">
          <span>Total Amount</span>
          <span className="font-mono text-lg text-[#188043] tabular-nums">
            {formatCurrency(totalAmount)}
          </span>
        </div>

        <button
          type="button"
          disabled={trayLines.length === 0 || !settings.orderingOpen}
          onClick={openPaymentModal}
          className="mt-3.5 w-full min-h-[44px] px-4 py-2.5 text-sm font-semibold text-white bg-[#188043] hover:bg-[#146B38] disabled:bg-[#D2E4D9] disabled:text-[#64756B] disabled:cursor-not-allowed rounded-lg shadow-[0_1px_2px_rgba(20,74,42,0.12)] transition-colors cursor-pointer"
        >
          {settings.orderingOpen ? 'Make Payment' : 'Ordering Paused'}
        </button>
      </div>
    </div>
  );

  return (
    <>
      <section className="bg-[#1E964F] text-white">
        <div className="max-w-[1240px] mx-auto px-4 sm:px-6 py-9 sm:py-11 text-center">
          <h1 className="font-display text-2xl sm:text-4xl font-semibold tracking-tight text-balance">
            Fresh Campus Meals, Ready Fast
          </h1>
          <p className="text-sm text-[#E6F5EC] mt-2 max-w-xl mx-auto">
            {settings.tagline} · Est. prep {settings.estimatedPrepMinutes} mins
          </p>
        </div>
      </section>

      <main className="max-w-[1240px] mx-auto px-4 sm:px-6 py-8 space-y-6">
        {!settings.orderingOpen && (
          <div className="bg-[#FBF6EC] border border-[#EADBBF] rounded-xl p-4 text-sm text-[#7A4710]">
            Ordering is currently paused by the dining hall. You can still browse today&apos;s menu.
          </div>
        )}
        {readyAlerts.map((order) => (
          <div
            key={order.id}
            role="status"
            className="bg-[#EBF6EF] border border-[#C5E0D0] rounded-xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
          >
            <div className="flex items-start gap-3.5">
              <div className="w-10 h-10 rounded-lg bg-[#1E964F] text-white flex items-center justify-center shrink-0">
                <Bell className="w-5 h-5" aria-hidden="true" />
              </div>
              <div>
                <p className="font-display text-base font-semibold text-[#1B2720]">
                  Order #{order.ticketNumber} is Ready for Pickup
                </p>
                <p className="text-sm text-[#4A5B51] mt-0.5">
                  {order.items.map((i) => `${i.quantity}× ${i.name}`).join(', ')}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setDismissedReadyIds((prev) => ({ ...prev, [order.id]: true }))}
              className="px-3.5 py-2 min-h-[40px] text-sm font-medium text-[#1B2720] bg-white border border-[#D2E4D9] rounded-lg cursor-pointer shrink-0"
            >
              Dismiss
            </button>
          </div>
        ))}

        {lastPlacedOrder && (
          <div className="card-soft p-4 sm:p-5 border border-[#C5E0D0] flex flex-wrap items-center justify-between gap-4">
            <div>
              <p
                className={`text-sm font-semibold ${
                  lastPlacedOrder.paymentStatus === 'Failed'
                    ? 'text-[#B43E32]'
                    : lastPlacedOrder.paymentStatus === 'Pending'
                      ? 'text-[#8E5611]'
                      : 'text-[#188043]'
                }`}
              >
                {lastPlacedOrder.paymentStatus === 'Confirmed'
                  ? `Payment Confirmed · Ticket #${lastPlacedOrder.ticketNumber}`
                  : lastPlacedOrder.paymentStatus === 'Pending'
                    ? `Awaiting M-Pesa Confirmation · Ticket #${lastPlacedOrder.ticketNumber}`
                    : `Payment Failed · Ticket #${lastPlacedOrder.ticketNumber}`}
              </p>
              <p className="text-xs text-[#4A5B51] mt-0.5">
                {lastPlacedOrder.customerName} · {formatCurrency(lastPlacedOrder.totalAmount)} ·{' '}
                {formatTime(lastPlacedOrder.createdAt)} · Status: {lastPlacedOrder.orderStatus}
              </p>
            </div>
            <div className="flex items-center gap-3">
              {onViewMyOrders && (
                <button
                  type="button"
                  onClick={onViewMyOrders}
                  className="text-xs font-semibold text-[#188043] hover:underline cursor-pointer"
                >
                  My Orders
                </button>
              )}
              <button
                type="button"
                onClick={() => setLastPlacedOrder(null)}
                className="text-xs font-medium text-[#64756B] hover:text-[#1B2720] cursor-pointer"
              >
                Hide
              </button>
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-[1fr_360px] gap-8 items-start">
          <section>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6 pb-4 border-b border-[#DCE8E0]">
              <div className="relative flex-1 max-w-sm">
                <Search
                  className="w-4 h-4 text-[#64756B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search dishes..."
                  className="w-full pl-10 pr-3.5 py-2 text-sm bg-white border border-[#D2E4D9] rounded-lg text-[#1B2720] placeholder:text-[#7F8F85] focus:outline-none focus:border-[#1E964F]"
                />
              </div>

              <div
                role="tablist"
                aria-label="Menu Categories"
                className="inline-flex items-center gap-1 p-1 bg-[#EBF6EF] rounded-lg overflow-x-auto max-w-full"
              >
                {categoryList.map((cat) => {
                  const active = selectedCategory === cat;
                  return (
                    <button
                      key={cat}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setSelectedCategory(cat)}
                      className={`px-3.5 py-2 text-xs sm:text-sm font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        active
                          ? 'bg-[#188043] text-white font-semibold'
                          : 'text-[#4A5B51] hover:text-[#188043]'
                      }`}
                    >
                      {cat}
                    </button>
                  );
                })}
              </div>
            </div>

            {filteredMenu.length === 0 ? (
              <div className="card-soft p-12 text-center space-y-2">
                <Utensils className="w-8 h-8 text-[#58A878] mx-auto" aria-hidden="true" />
                <p className="text-base font-semibold text-[#1B2720]">No dishes found</p>
                <p className="text-sm text-[#64756B]">
                  Try selecting another category or clearing your search.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-6">
                {filteredMenu.map((item) => {
                  const inTray = tray[item.id] || 0;
                  const unavailable = !(item.isAvailable ?? true);
                  const soldOut = unavailable || item.availableStock <= 0;
                  const lowStock = !soldOut && item.availableStock <= settings.lowStockThreshold;
                  const imgFailed = failedImages[item.id] || !item.imageUrl;

                  return (
                    <article
                      key={item.id}
                      className="card-soft card-soft-hover overflow-hidden flex flex-col"
                    >
                      <div className="aspect-[4/3] bg-[#EBF6EF] overflow-hidden">
                        {!imgFailed ? (
                          <img
                            src={item.imageUrl}
                            alt={item.name}
                            onError={() => setFailedImages((prev) => ({ ...prev, [item.id]: true }))}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <div className="w-full h-full flex flex-col items-center justify-center text-[#4A5B51] p-4 text-center">
                            <Utensils className="w-7 h-7 mb-2" aria-hidden="true" />
                            <span className="text-xs font-medium">{item.name}</span>
                          </div>
                        )}
                      </div>

                      <div className="p-4 flex-1 flex flex-col justify-between">
                        <div>
                          <div className="flex items-center gap-1.5 text-xs text-[#64756B] mb-1">
                            <span>{item.category}</span>
                            <span aria-hidden="true">·</span>
                            <span
                              className={`font-medium tabular-nums ${
                                soldOut
                                  ? 'text-[#B43E32]'
                                  : lowStock
                                    ? 'text-[#B46A1A]'
                                    : 'text-[#188043]'
                              }`}
                            >
                              {unavailable
                                ? 'Unavailable'
                                : item.availableStock <= 0
                                  ? 'Sold out'
                                  : `${item.availableStock} left`}
                            </span>
                          </div>
                          <h3 className="font-display text-base font-semibold text-[#1B2720] leading-snug">
                            {item.name}
                          </h3>
                          <p className="text-xs text-[#4A5B51] mt-1 line-clamp-2 leading-relaxed">
                            {item.description}
                          </p>
                        </div>

                        <div className="mt-4 pt-3 border-t border-[#EBF6EF] flex items-center justify-between gap-3">
                          <span className="font-mono text-base font-semibold text-[#1B2720] tabular-nums">
                            {formatCurrency(item.price)}
                          </span>

                          {inTray === 0 ? (
                            <button
                              type="button"
                              disabled={soldOut || !settings.orderingOpen}
                              onClick={() => onUpdateTray(item.id, 1)}
                              className="px-4 py-2 min-h-[40px] text-sm font-semibold text-white bg-[#188043] hover:bg-[#146B38] disabled:bg-[#DCE8E0] disabled:text-[#7F8F85] disabled:cursor-not-allowed rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                            >
                              {unavailable ? 'Unavailable' : item.availableStock <= 0 ? 'Sold out' : 'Add'}
                            </button>
                          ) : (
                            <div className="inline-flex items-center border border-[#BADAC7] rounded-lg bg-[#EBF6EF]">
                              <button
                                type="button"
                                aria-label={`Remove one ${item.name}`}
                                onClick={() => onUpdateTray(item.id, -1)}
                                className="w-9 h-9 flex items-center justify-center text-[#188043] hover:bg-[#D7ECE0] rounded-l-lg cursor-pointer"
                              >
                                <Minus className="w-3.5 h-3.5" aria-hidden="true" />
                              </button>
                              <span className="w-8 text-center text-sm font-mono font-semibold text-[#1B2720] tabular-nums">
                                {inTray}
                              </span>
                              <button
                                type="button"
                                aria-label={`Add one ${item.name}`}
                                disabled={soldOut}
                                onClick={() => onUpdateTray(item.id, 1)}
                                className="w-9 h-9 flex items-center justify-center text-[#188043] hover:bg-[#D7ECE0] disabled:opacity-40 disabled:cursor-not-allowed rounded-r-lg cursor-pointer"
                              >
                                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>

          <aside className="hidden lg:block sticky top-24 card-soft overflow-hidden max-h-[calc(100vh-120px)]">
            {renderTrayContent()}
          </aside>
        </div>
      </main>

      {/* Mobile Tray Drawer */}
      <Modal
        open={mobileTrayOpen}
        onClose={onCloseMobileTray}
        ariaLabel="Your Tray"
        align="right"
      >
        <div className="w-full max-w-md bg-white h-full flex flex-col shadow-xl">
          <div className="px-4 py-3 border-b border-[#DCE8E0] flex items-center justify-between bg-[#F6F9F7]">
            <span className="font-display font-semibold text-sm text-[#1B2720]">
              Tray ({totalCount})
            </span>
            <button
              type="button"
              aria-label="Close tray"
              onClick={onCloseMobileTray}
              className="w-9 h-9 flex items-center justify-center rounded-lg hover:bg-[#EBF6EF] text-[#1B2720] cursor-pointer"
            >
              <X className="w-5 h-5" aria-hidden="true" />
            </button>
          </div>
          <div className="flex-1 overflow-hidden">{renderTrayContent()}</div>
        </div>
      </Modal>

      {/* Async Safaricom Daraja M-Pesa STK Push Modal */}
      <Modal
        open={paymentModalOpen}
        onClose={closePaymentModal}
        ariaLabel="M-Pesa Payment Prompt"
        maxWidthClass="max-w-md"
      >
        <div className="bg-white rounded-xl shadow-[0_20px_50px_-15px_rgba(20,74,42,0.28)] w-full overflow-hidden">
          <div className="px-6 py-4 bg-[#1E964F] text-white flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <Smartphone className="w-5 h-5 text-[#D5F0DF]" aria-hidden="true" />
              <h2 className="font-display text-lg font-semibold">M-Pesa Payment</h2>
            </div>
            <button
              type="button"
              aria-label="Close payment prompt"
              disabled={stkStep === 'sending'}
              onClick={closePaymentModal}
              className="w-9 h-9 flex items-center justify-center rounded-lg hover:bg-white/15 disabled:opacity-40 text-white cursor-pointer"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          {(stkStep === 'idle' || stkStep === 'sending') && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleSendStkPush();
              }}
              className="p-6 space-y-4"
            >
              <div className="bg-[#EBF6EF] border border-[#D2E4D9] rounded-xl p-4 flex items-center justify-between">
                <div>
                  <p className="text-xs font-semibold text-[#188043]">
                    Safaricom Daraja STK Push · Till {settings.mpesaPaybillOrTill}
                  </p>
                  <p className="text-sm font-medium text-[#1B2720] mt-0.5">
                    {totalCount} item{totalCount === 1 ? '' : 's'} · {settings.messName}
                  </p>
                </div>
                <div className="font-mono text-2xl font-bold text-[#188043] tabular-nums">
                  {formatCurrency(totalAmount)}
                </div>
              </div>

              <div>
                <label htmlFor="pay-name" className="block text-xs font-medium text-[#4A5B51] mb-1.5">
                  Your Name (optional)
                </label>
                <input
                  id="pay-name"
                  type="text"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder={signedInName || 'e.g. Faith'}
                  maxLength={40}
                  disabled={stkStep === 'sending'}
                  className="w-full px-3.5 py-2.5 text-sm bg-[#FAFDFB] border border-[#D2E4D9] rounded-lg text-[#1B2720] focus:outline-none focus:bg-white focus:border-[#1E964F] disabled:opacity-60"
                />
              </div>

              <div>
                <label htmlFor="pay-phone" className="block text-xs font-medium text-[#4A5B51] mb-1.5">
                  M-Pesa Phone Number
                </label>
                <input
                  id="pay-phone"
                  type="tel"
                  autoFocus
                  required
                  disabled={stkStep === 'sending'}
                  value={phoneNumber}
                  onChange={(e) => {
                    setPhoneNumber(e.target.value);
                    setFormError(null);
                  }}
                  placeholder="0712 345 678"
                  className="w-full px-3.5 py-2.5 text-sm bg-[#FAFDFB] border border-[#D2E4D9] rounded-lg text-[#1B2720] focus:outline-none focus:bg-white focus:border-[#1E964F] disabled:opacity-60"
                />
              </div>

              <div className="rounded-lg bg-[#F6F9F7] border border-[#DCE8E0] px-3.5 py-3 flex items-start gap-2.5">
                <Smartphone className="w-4 h-4 text-[#188043] shrink-0 mt-0.5" aria-hidden="true" />
                <p className="text-xs text-[#4A5B51] leading-relaxed">
                  An M-Pesa STK Push prompt will appear directly on your phone. Enter your M-Pesa
                  PIN on your handset to authorize payment — we never ask for your PIN here.
                </p>
              </div>

              {formError && (
                <p
                  role="alert"
                  className="text-xs font-medium text-[#B43E32] bg-[#FCF3F2] border border-[#F0D5D2] rounded-lg px-3.5 py-2.5"
                >
                  {formError}
                </p>
              )}

              <div className="flex items-center gap-3 pt-1">
                <button
                  type="button"
                  disabled={stkStep === 'sending'}
                  onClick={closePaymentModal}
                  className="flex-1 min-h-[44px] px-4 py-2 text-sm font-medium text-[#1B2720] bg-[#EBF6EF] hover:bg-[#D7ECE0] disabled:opacity-50 rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={stkStep === 'sending' || !phoneNumber.trim()}
                  className="flex-1 min-h-[44px] px-4 py-2 text-sm font-semibold text-white bg-[#188043] hover:bg-[#146B38] disabled:opacity-50 disabled:cursor-not-allowed rounded-lg cursor-pointer tabular-nums inline-flex items-center justify-center gap-2"
                >
                  {stkStep === 'sending' && (
                    <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                  )}
                  <span>
                    {stkStep === 'sending'
                      ? 'Sending Prompt...'
                      : `Send STK Push · ${formatCurrency(totalAmount)}`}
                  </span>
                </button>
              </div>
            </form>
          )}

          {stkStep === 'waiting' && activeOrder && (
            <div className="p-6 space-y-5 text-center">
              <div className="w-14 h-14 rounded-full bg-[#EBF6EF] text-[#188043] flex items-center justify-center mx-auto">
                <Loader2 className="w-7 h-7 animate-spin" aria-hidden="true" />
              </div>
              <div className="space-y-1.5">
                <h3 className="font-display text-lg font-semibold text-[#1B2720]">
                  Waiting for Phone Confirmation
                </h3>
                <p className="text-xs text-[#4A5B51] leading-relaxed">
                  STK Push sent for <strong className="font-mono">{formatCurrency(activeOrder.totalAmount)}</strong>{' '}
                  (Ticket #{activeOrder.ticketNumber}). Check your handset ({activeOrder.phoneMasked}) and enter your M-Pesa PIN to complete payment.
                </p>
              </div>

              <div className="rounded-lg bg-[#F6F9F7] border border-[#DCE8E0] p-3.5 space-y-2">
                <p className="text-[11px] font-medium text-[#64756B]">
                  UI Preview — simulate Daraja callback state:
                </p>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleSimulateConfirmed}
                    className="flex-1 px-3 py-2 text-xs font-semibold text-white bg-[#188043] hover:bg-[#146B38] rounded-lg cursor-pointer"
                  >
                    Simulate Paid
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      handleSimulateFailed('The M-Pesa request timed out or was cancelled on your phone.')
                    }
                    className="flex-1 px-3 py-2 text-xs font-semibold text-[#B43E32] bg-[#FCF3F2] border border-[#F0D5D2] hover:bg-[#F7E3E0] rounded-lg cursor-pointer"
                  >
                    Simulate Failed
                  </button>
                </div>
              </div>

              <button
                type="button"
                onClick={closePaymentModal}
                className="w-full min-h-[40px] px-4 py-2 text-xs font-medium text-[#64756B] hover:text-[#1B2720] cursor-pointer"
              >
                Close &amp; keep order pending
              </button>
            </div>
          )}

          {stkStep === 'failed' && activeOrder && (
            <div className="p-6 space-y-5 text-center">
              <div className="w-14 h-14 rounded-full bg-[#FCF3F2] text-[#B43E32] flex items-center justify-center mx-auto">
                <AlertCircle className="w-7 h-7" aria-hidden="true" />
              </div>
              <div className="space-y-1.5">
                <h3 className="font-display text-lg font-semibold text-[#1B2720]">
                  Payment Failed or Cancelled
                </h3>
                <p className="text-xs text-[#4A5B51] leading-relaxed">
                  {stkFailureReason ||
                    'Your M-Pesa payment could not be completed. No money was deducted.'}
                </p>
                <p className="text-xs font-mono text-[#64756B]">
                  Ticket #{activeOrder.ticketNumber} · {formatCurrency(activeOrder.totalAmount)}
                </p>
              </div>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={closePaymentModal}
                  className="flex-1 min-h-[42px] px-4 py-2 text-sm font-medium text-[#1B2720] bg-[#F3F7F4] hover:bg-[#E5EFE8] rounded-lg cursor-pointer"
                >
                  Close
                </button>
                <button
                  type="button"
                  onClick={handleRetryStk}
                  className="flex-1 min-h-[42px] px-4 py-2 text-sm font-semibold text-white bg-[#188043] hover:bg-[#146B38] rounded-lg inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <RefreshCw className="w-4 h-4" aria-hidden="true" />
                  <span>Retry Payment</span>
                </button>
              </div>
            </div>
          )}

          {stkStep === 'confirmed' && activeOrder && (
            <div className="p-6 space-y-5 text-center">
              <div className="w-14 h-14 rounded-full bg-[#EBF6EF] text-[#188043] flex items-center justify-center mx-auto">
                <CheckCircle2 className="w-7 h-7" aria-hidden="true" />
              </div>
              <div className="space-y-1.5">
                <h3 className="font-display text-lg font-semibold text-[#1B2720]">
                  Payment Confirmed!
                </h3>
                <p className="text-xs text-[#4A5B51] leading-relaxed">
                  Ticket <strong className="font-mono">#{activeOrder.ticketNumber}</strong> for{' '}
                  <strong className="font-mono">{formatCurrency(activeOrder.totalAmount)}</strong> is
                  now being prepared in the kitchen.
                </p>
              </div>
              <div className="flex items-center gap-3">
                {onViewMyOrders && (
                  <button
                    type="button"
                    onClick={() => {
                      closePaymentModal();
                      onViewMyOrders();
                    }}
                    className="flex-1 min-h-[42px] px-4 py-2 text-sm font-medium text-[#188043] bg-[#EBF6EF] hover:bg-[#D7ECE0] rounded-lg cursor-pointer"
                  >
                    View My Orders
                  </button>
                )}
                <button
                  type="button"
                  onClick={closePaymentModal}
                  className="flex-1 min-h-[42px] px-4 py-2 text-sm font-semibold text-white bg-[#188043] hover:bg-[#146B38] rounded-lg cursor-pointer"
                >
                  Done
                </button>
              </div>
            </div>
          )}
        </div>
      </Modal>
    </>
  );
}
