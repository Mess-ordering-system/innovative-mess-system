import { useMemo, useRef, useState } from 'react';
import {
  Minus,
  Plus,
  Search,
  ShoppingBag,
  Smartphone,
  Trash2,
  Utensils,
  X,
} from 'lucide-react';
import type { MenuCategory, MenuItem } from '../types';
import { formatCurrency, normalizeMpesaPhone } from '../utils/format';
import type { OrderStatusData, StartedOrder } from '../lib/api';

interface CustomerViewProps {
  menu: MenuItem[];
  tray: Record<string, number>;
  onUpdateTrayItem: (itemId: string, delta: number) => void;
  onClearTray: () => void;
  onPlaceOrder: (input: {
    customerName: string;
    phone: string;
    idempotencyKey: string;
    items: Array<{ menu_item_id: string; quantity: number }>;
  }) => Promise<StartedOrder>;
  onOrderStarted: (order: OrderStatusData) => void;
  mobileTrayOpen: boolean;
  onCloseMobileTray: () => void;
}

const CATEGORIES: Array<'All' | MenuCategory> = [
  'All',
  'Mains',
  'Breads & Snacks',
  'Drinks',
];

function maskPhone(phone: string): string {
  const national = phone.startsWith('254') ? `0${phone.slice(3)}` : phone;
  return `${national.slice(0, 4)} ••• ${national.slice(-3)}`;
}

export function CustomerView({
  menu,
  tray,
  onUpdateTrayItem,
  onClearTray,
  onPlaceOrder,
  onOrderStarted,
  mobileTrayOpen,
  onCloseMobileTray,
}: CustomerViewProps) {
  const [selectedCategory, setSelectedCategory] = useState<'All' | MenuCategory>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});
  const [paymentModalOpen, setPaymentModalOpen] = useState(false);
  const [customerName, setCustomerName] = useState('');
  const [mpesaPhone, setMpesaPhone] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [orderError, setOrderError] = useState<string | null>(null);
  const submissionInFlight = useRef(false);
  const checkoutIdempotencyKey = useRef<string | null>(null);

  const handleUpdateTrayItem = (itemId: string, delta: number) => {
    checkoutIdempotencyKey.current = null;
    onUpdateTrayItem(itemId, delta);
  };

  const handleClearTray = () => {
    checkoutIdempotencyKey.current = null;
    onClearTray();
  };

  const filteredMenu = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return menu.filter((item) => {
      if (selectedCategory !== 'All' && item.category !== selectedCategory) return false;
      return !query
        || item.name.toLowerCase().includes(query)
        || item.description.toLowerCase().includes(query);
    });
  }, [menu, selectedCategory, searchQuery]);

  const trayLines = useMemo(() => {
    return Object.entries(tray)
      .filter(([, qty]) => qty > 0)
      .map(([itemId, qty]) => {
        const dish = menu.find((m) => m.id === itemId);
        if (!dish) return null;
        return {
          item: dish,
          quantity: qty,
          lineTotal: dish.price * qty,
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);
  }, [tray, menu]);

  const totalAmount = useMemo(
    () => trayLines.reduce((sum, line) => sum + line.lineTotal, 0),
    [trayLines]
  );
  const totalCount = trayLines.reduce((sum, line) => sum + line.quantity, 0);
  const normalizedPhone = normalizeMpesaPhone(mpesaPhone);
  const checkoutHelper = !customerName.trim()
    ? 'Enter your name to continue.'
    : !normalizedPhone
      ? 'Enter a valid M-Pesa phone number like 0712345678 or 254708374149.'
      : null;

  const handleStartPayment = async () => {
    if (submissionInFlight.current) return;
    if (!customerName.trim()) {
      setOrderError('Enter your name to continue.');
      return;
    }
    const phone = normalizeMpesaPhone(mpesaPhone);
    if (!phone) {
      setOrderError('Enter a valid Kenyan phone number.');
      return;
    }
    submissionInFlight.current = true;
    setSubmitting(true);
    setOrderError(null);
    let navigationStarted = false;
    try {
      const idempotencyKey =
        checkoutIdempotencyKey.current ?? crypto.randomUUID();
      checkoutIdempotencyKey.current = idempotencyKey;
      const created = await onPlaceOrder({
        customerName: customerName.trim(),
        phone,
        idempotencyKey,
        items: trayLines.map(({ item, quantity }) => ({
          menu_item_id: item.id,
          quantity,
        })),
      });
      const snapshot: OrderStatusData = {
        id: created.orderId,
        order_no: created.orderNo,
        customer_name: customerName.trim(),
        maskedPhone: maskPhone(phone),
        status: 'PENDING_PAYMENT',
        total_kes: totalAmount,
        needs_swap: false,
        pickup_code: null,
        created_at: created.promptCreatedAt,
        expires_at: created.expiresAt,
        paid_at: null,
        items: trayLines.map(({ item, quantity }) => ({
          itemId: item.id,
          name: item.name,
          quantity,
          unitPrice: item.price,
        })),
        latestPayment: {
          status: created.paymentStatus,
          result_desc: created.message ?? null,
          created_at: created.promptCreatedAt,
        },
      };
      onOrderStarted(snapshot);
      navigationStarted = true;
      checkoutIdempotencyKey.current = null;
      setPaymentModalOpen(false);
      onCloseMobileTray();
    } catch (err) {
      setOrderError(err instanceof Error ? err.message : 'Unable to submit order.');
    } finally {
      if (!navigationStarted) {
        submissionInFlight.current = false;
        setSubmitting(false);
      }
    }
  };

  const renderTrayContent = () => (
    <div className="flex flex-col h-full">
      <div className="px-5 py-4 bg-[#1E964F] text-white flex items-center justify-between gap-4">
        <h2 className="font-display text-base font-semibold">Your Tray</h2>
        {trayLines.length > 0 && (
          <button
            type="button"
            onClick={handleClearTray}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#D7ECE0] hover:text-white transition-colors cursor-pointer"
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
            {trayLines.map(({ item, quantity, lineTotal }) => {
              const canAddMore = item.availableStock > 0;
              return (
                <li key={item.id} className="py-3.5 first:pt-0 last:pb-0">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#1B2720] leading-snug">
                        {item.name}
                      </p>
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
                        onClick={() => handleUpdateTrayItem(item.id, -1)}
                        className="w-9 h-9 flex items-center justify-center text-[#1E964F] hover:bg-[#EBF6EF] rounded-l-lg transition-colors cursor-pointer"
                      >
                        <Minus className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                      <span className="w-8 text-center text-sm font-mono font-medium tabular-nums text-[#1B2720]">
                        {quantity}
                      </span>
                      <button
                        type="button"
                        aria-label={`Add one ${item.name}`}
                        disabled={!canAddMore}
                        onClick={() => handleUpdateTrayItem(item.id, 1)}
                        className="w-9 h-9 flex items-center justify-center text-[#1E964F] hover:bg-[#EBF6EF] disabled:opacity-40 disabled:cursor-not-allowed rounded-r-lg transition-colors cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleUpdateTrayItem(item.id, -quantity)}
                      className="text-xs text-[#64756B] hover:text-[#B43E32] transition-colors cursor-pointer"
                    >
                      Remove
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <div className="px-5 py-4 border-t border-[#DCE8E0] bg-[#F0F6F2]">
        <div className="flex items-center justify-between text-base font-semibold text-[#1B2720]">
          <span>Total Amount</span>
          <span className="font-mono text-lg text-[#1E964F] tabular-nums">
            {formatCurrency(totalAmount)}
          </span>
        </div>

        <button
          type="button"
          disabled={trayLines.length === 0}
          onClick={() => {
            setOrderError(null);
            checkoutIdempotencyKey.current ??= crypto.randomUUID();
            setPaymentModalOpen(true);
          }}
          className="mt-3.5 w-full min-h-[44px] px-4 py-2.5 text-sm font-semibold text-white bg-[#1E964F] hover:bg-[#146B38] disabled:bg-[#D2E4D9] disabled:text-[#64756B] disabled:cursor-not-allowed rounded-lg shadow-[0_1px_2px_rgba(20,74,42,0.12)] transition-colors cursor-pointer tabular-nums"
        >
          Make Payment
        </button>
      </div>
    </div>
  );

  return (
    <div>
      <section className="bg-[#1E964F] text-white">
        <div className="max-w-[1240px] mx-auto px-4 sm:px-6 py-10 sm:py-12 text-center">
          <h1 className="font-display text-2xl sm:text-4xl font-semibold tracking-tight mt-2 text-balance">
            Fresh Campus Meals, Ready Fast
          </h1>
          <p className="text-sm text-[#D7ECE0] mt-2 max-w-xl mx-auto">
            Select your meal, review your tray, and confirm directly with M-Pesa · Est. prep 10 mins
          </p>
        </div>
      </section>

      <div className="max-w-[1240px] mx-auto px-4 sm:px-6 py-9">
        {/* Strictly Menu + Tray */}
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
                  onChange={(event) => setSearchQuery(event.target.value)}
                  placeholder="Search dishes..."
                  className="w-full pl-10 pr-3.5 py-2 text-sm bg-white border border-[#D2E4D9] rounded-lg text-[#1B2720] placeholder:text-[#7F8F85] focus:outline-none focus:border-[#1E964F]"
                />
              </div>

              <div
                role="tablist"
                aria-label="Menu Categories"
                className="inline-flex items-center gap-1 p-1 bg-[#EBF6EF] rounded-lg overflow-x-auto max-w-full"
              >
                {CATEGORIES.map((category) => {
                  const active = selectedCategory === category;
                  return (
                    <button
                      key={category}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setSelectedCategory(category)}
                      className={`px-3.5 py-2 text-xs sm:text-sm font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        active
                          ? 'bg-[#1E964F] text-white font-semibold shadow-[0_1px_2px_rgba(20,74,42,0.12)]'
                          : 'text-[#4A5B51] hover:text-[#1E964F]'
                      }`}
                    >
                      {category}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-6">
              {filteredMenu.map((item) => {
                const inTray = tray[item.id] || 0;
                const soldOut = item.availableStock <= 0;
                const lowStock = item.availableStock > 0 && item.availableStock <= 5;
                const imgFailed = failedImages[item.id];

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
                          referrerPolicy="no-referrer"
                          onError={() =>
                            setFailedImages((prev) => ({ ...prev, [item.id]: true }))
                          }
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="w-full h-full flex flex-col items-center justify-center bg-[#EBF6EF] text-[#4A5B51] p-4 text-center">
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
                            {soldOut
                              ? 'Sold out'
                              : item.stockTracked
                                ? `${item.availableStock} left`
                                : 'Available'}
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
                            disabled={soldOut}
                            onClick={() => handleUpdateTrayItem(item.id, 1)}
                            className="px-4 py-2 min-h-[40px] text-sm font-semibold text-white bg-[#1E964F] hover:bg-[#146B38] disabled:bg-[#DCE8E0] disabled:text-[#7F8F85] disabled:cursor-not-allowed rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                          >
                            {soldOut ? 'Sold out' : 'Add'}
                          </button>
                        ) : (
                          <div className="inline-flex items-center border border-[#BADAC7] rounded-lg bg-[#EBF6EF]">
                            <button
                              type="button"
                              aria-label={`Remove one ${item.name}`}
                              onClick={() => handleUpdateTrayItem(item.id, -1)}
                              className="w-9 h-9 flex items-center justify-center text-[#1E964F] hover:bg-[#D7ECE0] rounded-l-lg transition-colors cursor-pointer"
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
                              onClick={() => handleUpdateTrayItem(item.id, 1)}
                              className="w-9 h-9 flex items-center justify-center text-[#1E964F] hover:bg-[#D7ECE0] disabled:opacity-40 disabled:cursor-not-allowed rounded-r-lg transition-colors cursor-pointer"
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
          </section>

          {/* Desktop Sticky Tray */}
          <aside className="hidden lg:block sticky top-24 card-soft overflow-hidden max-h-[calc(100vh-120px)]">
            {renderTrayContent()}
          </aside>
        </div>
      </div>

      {/* Mobile Tray Drawer */}
      {mobileTrayOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Your Tray"
          className="fixed inset-0 z-40 lg:hidden flex justify-end bg-[#0F2619]/35 backdrop-blur-[2px]"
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
                className="w-9 h-9 flex items-center justify-center rounded-lg hover:bg-[#EBF6EF] text-[#1B2720] transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>
            <div className="flex-1 overflow-hidden">{renderTrayContent()}</div>
          </div>
        </div>
      )}

      {/* Direct M-Pesa Payment Prompt */}
      {paymentModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="M-Pesa Payment Prompt"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0F2619]/40 backdrop-blur-[2px]"
        >
          <div className="bg-white rounded-xl shadow-[0_20px_50px_-15px_rgba(20,74,42,0.28)] max-w-md w-full overflow-hidden">
            <div className="px-6 py-4 bg-[#1E964F] text-white flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <Smartphone className="w-5 h-5 text-[#D5F0DF]" aria-hidden="true" />
                <h2 className="font-display text-lg font-semibold">M-Pesa Payment</h2>
              </div>
              <button
                type="button"
                disabled={submitting}
                aria-label="Close payment prompt"
                onClick={() => {
                  setPaymentModalOpen(false);
                  setOrderError(null);
                }}
                className="w-9 h-9 flex items-center justify-center rounded-lg hover:bg-white/15 text-white transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void handleStartPayment();
              }}
              className="p-6 space-y-4"
            >
              <div className="bg-[#EBF6EF] border border-[#D2E4D9] rounded-xl p-4 flex items-center justify-between">
                <div>
                  <p className="text-xs font-semibold text-[#188043]">M-Pesa STK Prompt</p>
                  <p className="text-sm font-medium text-[#1B2720] mt-0.5">
                    {totalCount} item{totalCount === 1 ? '' : 's'} · Innovative Mess
                  </p>
                </div>
                <div className="font-mono text-2xl font-bold text-[#1E964F] tabular-nums">
                  {formatCurrency(totalAmount)}
                </div>
              </div>

              <div>
                <label htmlFor="pay-name" className="block text-xs font-medium text-[#4A5B51] mb-1.5">
                  Your Name
                </label>
                <input
                  id="pay-name"
                  type="text"
                  required
                  value={customerName}
                  onChange={(e) => {
                    setCustomerName(e.target.value);
                    setOrderError(null);
                  }}
                  placeholder="e.g. Faith"
                  maxLength={40}
                  className="w-full px-3.5 py-2.5 text-sm bg-[#FAFDFB] border border-[#D2E4D9] rounded-lg text-[#1B2720] placeholder:text-[#7F8F85] focus:outline-none focus:bg-white focus:border-[#1E964F] transition-colors"
                />
              </div>

              <div>
                <label htmlFor="mpesa-phone" className="block text-xs font-medium text-[#4A5B51] mb-1.5">
                  M-Pesa Phone Number
                </label>
                <input
                  id="mpesa-phone"
                  type="tel"
                  required
                  value={mpesaPhone}
                  onChange={(e) => {
                    setMpesaPhone(e.target.value);
                    setOrderError(null);
                  }}
                  placeholder="0712345678 or 254708374149"
                  maxLength={16}
                  inputMode="numeric"
                  className="w-full px-3.5 py-2.5 text-sm bg-[#FAFDFB] border border-[#D2E4D9] rounded-lg text-[#1B2720] placeholder:text-[#7F8F85] focus:outline-none focus:bg-white focus:border-[#1E964F] transition-colors"
                />
              </div>

              {checkoutHelper && (
                <p className="text-xs text-[#64756B]" role="status">
                  {checkoutHelper}
                </p>
              )}

              {orderError && (
                <p className="text-xs font-medium text-[#B43E32] bg-[#FCF3F2] border border-[#F0D5D2] rounded-lg px-3.5 py-2.5">
                  {orderError}
                </p>
              )}

              <div className="flex items-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setPaymentModalOpen(false);
                    setOrderError(null);
                  }}
                  disabled={submitting}
                  className="flex-1 min-h-[44px] px-4 py-2 text-sm font-medium text-[#1B2720] bg-[#EBF6EF] hover:bg-[#D7ECE0] rounded-lg transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={
                    submitting ||
                    !customerName.trim() ||
                    !normalizedPhone
                  }
                  className="flex-1 min-h-[44px] px-4 py-2 text-sm font-semibold text-white bg-[#1E964F] hover:bg-[#146B38] disabled:opacity-50 disabled:cursor-not-allowed rounded-lg shadow-[0_1px_2px_rgba(20,74,42,0.12)] transition-colors cursor-pointer tabular-nums"
                >
                  {submitting ? 'Sending M-Pesa prompt…' : `Pay ${formatCurrency(totalAmount)}`}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
