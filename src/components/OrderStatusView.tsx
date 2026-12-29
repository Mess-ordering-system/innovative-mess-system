import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, Circle, Smartphone } from 'lucide-react';
import { createOrder, fetchOrder, type OrderStatusData } from '../lib/api';
import { formatCurrency } from '../utils/format';

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const POLL_AFTER_EXPIRY_MS = 3 * 60_000;

function remainingSeconds(until: string, now: number): number {
  return Math.max(0, Math.ceil((new Date(until).getTime() - now) / 1000));
}

function displayCountdown(seconds: number): string {
  const minutes = Math.floor(seconds / 60);
  const remainder = seconds % 60;
  return `${String(minutes).padStart(2, '0')}:${String(remainder).padStart(2, '0')}`;
}

const pendingStatusMessages = [
  'Prompt sent to your phone...',
  'Waiting for Safaricom confirmation...',
  'Almost there — finalizing your pickup code...',
];
const progressSteps = ['Received', 'Preparing', 'Ready'];

export function OrderStatusView({
  orderId,
  initialOrder = null,
}: {
  orderId: string;
  initialOrder?: OrderStatusData | null;
}) {
  const matchingInitialOrder = initialOrder?.id === orderId ? initialOrder : null;
  const [order, setOrder] = useState<OrderStatusData | null>(matchingInitialOrder);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [now, setNow] = useState(Date.now());
  const [statusMessageIndex, setStatusMessageIndex] = useState(0);
  const [showingPromptSentAnimation, setShowingPromptSentAnimation] = useState(
    matchingInitialOrder?.status === 'PENDING_PAYMENT'
      && matchingInitialOrder.latestPayment?.status !== 'FAILED'
      && matchingInitialOrder.latestPayment?.status !== 'CANCELLED'
      && matchingInitialOrder.latestPayment?.status !== 'TIMEOUT',
  );
  const [resending, setResending] = useState(false);
  const orderRef = useRef<OrderStatusData | null>(matchingInitialOrder);
  const loadingRef = useRef(false);
  const isPaymentFailed = ['CANCELLED', 'TIMEOUT', 'FAILED'].includes(order?.latestPayment?.status ?? '');
  const isWaitingForPayment = order?.status === 'PENDING_PAYMENT'
    && !isPaymentFailed
    && order.latestPayment?.status !== 'SUCCESS';

  const loadOrder = useCallback(async () => {
    if (!uuidPattern.test(orderId)) {
      if (!orderRef.current) setError('This order link is not valid.');
      return;
    }
    if (loadingRef.current) return;
    loadingRef.current = true;
    try {
      const current = await fetchOrder(orderId);
      orderRef.current = current;
      setOrder(current);
      setError(null);
    } catch (loadError) {
      if (!orderRef.current) {
        setError(loadError instanceof Error ? loadError.message : 'Could not load this order.');
      }
    } finally {
      loadingRef.current = false;
    }
  }, [orderId]);

  useEffect(() => {
    const snapshot = initialOrder?.id === orderId ? initialOrder : null;
    orderRef.current = snapshot;
    setOrder(snapshot);
    setError(null);
    setActionError(null);
    setShowingPromptSentAnimation(
      snapshot?.status === 'PENDING_PAYMENT'
        && snapshot.latestPayment?.status !== 'FAILED'
        && snapshot.latestPayment?.status !== 'CANCELLED'
        && snapshot.latestPayment?.status !== 'TIMEOUT',
    );
    void loadOrder();
    if (!uuidPattern.test(orderId)) return;
    const pollTimer = window.setInterval(() => {
      const currentNow = Date.now();
      setNow(currentNow);
      const current = orderRef.current;
      const activeProgress = current && ['PAID', 'PREPARING', 'READY'].includes(current.status);
      const withinPaymentWindow = current
        && currentNow <= new Date(current.expires_at).getTime() + POLL_AFTER_EXPIRY_MS;
      if (!current || (current.status !== 'COLLECTED' && (activeProgress || withinPaymentWindow))) {
        void loadOrder();
      }
    }, 3_000);
    return () => window.clearInterval(pollTimer);
  }, [initialOrder, loadOrder, orderId]);

  useEffect(() => {
    if (!showingPromptSentAnimation) return;
    const animationTimer = window.setTimeout(() => setShowingPromptSentAnimation(false), 850);
    return () => window.clearTimeout(animationTimer);
  }, [showingPromptSentAnimation]);

  useEffect(() => {
    if (order?.status !== 'PENDING_PAYMENT') return;
    const countdownTimer = window.setInterval(() => setNow(Date.now()), 1_000);
    return () => window.clearInterval(countdownTimer);
  }, [order?.status]);

  useEffect(() => {
    if (!isWaitingForPayment) {
      setStatusMessageIndex(0);
      return;
    }
    const messageTimer = window.setInterval(() => {
      setStatusMessageIndex((index) => (index + 1) % pendingStatusMessages.length);
    }, 5_000);
    return () => window.clearInterval(messageTimer);
  }, [isWaitingForPayment]);

  const resendPrompt = async () => {
    if (!order) return;
    setResending(true);
    setActionError(null);
    try {
      await createOrder({
        orderId: order.id,
        phone: '',
      });
    } catch (resendError) {
      setActionError(resendError instanceof Error ? resendError.message : 'Could not retry the M-Pesa prompt.');
    } finally {
      setResending(false);
      void loadOrder();
    }
  };

  if (error && !order) {
    return (
      <StatusShell>
        <p role="alert" className="text-sm text-[#B43E32]">{error}</p>
        <Link to="/" className="mt-5 inline-block text-sm font-semibold text-[#1E964F] hover:underline">
          Back to menu
        </Link>
      </StatusShell>
    );
  }
  if (!order) {
    return <StatusShell><OrderStatusSkeleton /></StatusShell>;
  }

  const promptSeconds = order.latestPayment?.status === 'INITIATED'
    ? remainingSeconds(new Date(new Date(order.latestPayment.created_at).getTime() + 60_000).toISOString(), now)
    : 0;
  const orderSeconds = remainingSeconds(order.expires_at, now);
  const pollUntil = new Date(order.expires_at).getTime() + POLL_AFTER_EXPIRY_MS;
  const shouldContinuePolling = now <= pollUntil;
  const activeProgress = ['PAID', 'PREPARING', 'READY'].includes(order.status);
  const progressIndex = order.status === 'READY' ? 2 : order.status === 'PREPARING' ? 1 : 0;
  const expiryDuration = Math.max(
    1,
    Math.ceil((new Date(order.expires_at).getTime() - new Date(order.created_at).getTime()) / 1_000),
  );
  const remainingRatio = Math.min(1, orderSeconds / expiryDuration);
  const isUrgent = orderSeconds <= 20;

  return (
    <StatusShell>
      {order.status === 'COLLECTED' ? (
        <section className="text-center" aria-live="polite">
          <CheckCircle2 className="w-10 h-10 text-[#1E964F] mx-auto" aria-hidden="true" />
          <p className="mt-3 text-xs font-semibold uppercase tracking-wide text-[#64756B]">
            Order {order.order_no}
          </p>
          <h1 className="font-display mt-2 text-2xl font-semibold text-[#1B2720]">
            Order collected — thank you!
          </h1>
          {order.pickup_code && (
            <p className="mt-5 font-mono text-3xl font-bold tracking-[0.2em] text-[#1E964F]">
              {order.pickup_code}
            </p>
          )}
        </section>
      ) : order.status === 'EXPIRED' ? (
        <section className="text-center" aria-live="polite">
          <p className="rounded-lg border border-[#F0D5D2] bg-[#FCF3F2] px-4 py-3 text-sm font-medium text-[#9F3329]">
            Payment window expired. Please place a new order.
          </p>
          <p className="mt-3 text-xs text-[#64756B]">Order {order.order_no}</p>
        </section>
      ) : order.status === 'CANCELLED' ? (
        <section className="text-center" aria-live="polite">
          <p className="rounded-lg border border-[#F0D5D2] bg-[#FCF3F2] px-4 py-3 text-sm font-medium text-[#9F3329]">
            This order was cancelled. Please place a new order.
          </p>
          <p className="mt-3 text-xs text-[#64756B]">Order {order.order_no}</p>
        </section>
      ) : activeProgress || order.status === 'PENDING_PAYMENT' ? (
        <PaymentProgressPanel
          order={order}
          activeProgress={activeProgress}
          isWaitingForPayment={isWaitingForPayment}
          isPaymentFailed={isPaymentFailed}
          showingPromptSentAnimation={showingPromptSentAnimation}
          orderSeconds={orderSeconds}
          promptSeconds={promptSeconds}
          remainingRatio={remainingRatio}
          expiryDuration={expiryDuration}
          isUrgent={isUrgent}
          progressIndex={progressIndex}
          statusMessage={pendingStatusMessages[statusMessageIndex]}
          actionError={actionError}
          resending={resending}
          onResend={() => void resendPrompt()}
        />
      ) : null}
      {order.status === 'PENDING_PAYMENT' && shouldContinuePolling && (
        <p className="sr-only">Checking payment status every 3 seconds.</p>
      )}
      <div className="mt-8 border-t border-[#DCE8E0] pt-5 text-center">
        <Link to="/" className="text-sm font-semibold text-[#1E964F] hover:underline">Back to menu</Link>
      </div>
    </StatusShell>
  );
}

function PaymentProgressPanel({
  order,
  activeProgress,
  isWaitingForPayment,
  isPaymentFailed,
  showingPromptSentAnimation,
  orderSeconds,
  promptSeconds,
  remainingRatio,
  expiryDuration,
  isUrgent,
  progressIndex,
  statusMessage,
  actionError,
  resending,
  onResend,
}: {
  order: OrderStatusData;
  activeProgress: boolean;
  isWaitingForPayment: boolean;
  isPaymentFailed: boolean;
  showingPromptSentAnimation: boolean;
  orderSeconds: number;
  promptSeconds: number;
  remainingRatio: number;
  expiryDuration: number;
  isUrgent: boolean;
  progressIndex: number;
  statusMessage: string;
  actionError: string | null;
  resending: boolean;
  onResend: () => void;
}) {
  const isConfirmed = activeProgress || order.latestPayment?.status === 'SUCCESS';
  const flowStage = order.pickup_code ? 2 : isConfirmed ? 1 : 0;
  const title = isPaymentFailed
    ? 'Payment was not completed'
    : isWaitingForPayment
      ? showingPromptSentAnimation ? 'Sending M-Pesa prompt…' : 'Check your phone'
      : order.status === 'PREPARING'
        ? 'Your order is being prepared'
        : order.status === 'READY'
          ? 'Your order is ready'
          : 'Confirmed!';
  const canRetry = orderSeconds > 0 && (isPaymentFailed || promptSeconds === 0);

  return (
    <section aria-live={isPaymentFailed ? 'polite' : 'off'}>
      <div className="flex items-center justify-center">
        {isConfirmed
          ? <CheckCircle2 className="h-8 w-8 text-[#1E964F] transition-all duration-300 ease-out" aria-hidden="true" />
          : <Smartphone className={`h-8 w-8 text-[#1E964F] transition-all duration-300 ease-out ${isWaitingForPayment ? 'animate-pulse' : ''}`} aria-hidden="true" />}
      </div>
      <p className="mt-3 text-center text-xs font-semibold uppercase tracking-wide text-[#64756B]">
        Order #{order.order_no}
      </p>
      <h1 className="font-display mt-1 text-center text-2xl font-semibold text-[#1B2720] transition-all duration-300 ease-out">
        {title}
      </h1>

      {isPaymentFailed ? (
        <div className="mt-4 rounded-lg border border-[#F0D5D2] bg-[#FCF3F2] px-4 py-3 text-sm text-[#9F3329]">
          <p className="font-semibold">
            {order.latestPayment?.result_desc || `The payment was ${order.latestPayment?.status.toLowerCase()}.`}
          </p>
          <p className="mt-1">You can try the payment again while the order window is open.</p>
        </div>
      ) : (
        <>
          <p className="mt-2 text-center text-sm text-[#4A5B51] transition-all duration-300 ease-out">
            {isWaitingForPayment
              ? 'Enter your M-Pesa PIN on your phone to pay. Never enter your PIN on this page.'
              : 'Your payment is confirmed. Keep your pickup code ready for collection.'}
          </p>

          {isWaitingForPayment && (
            <div className="mt-6 rounded-xl border border-[#DCE8E0] bg-[#F8FAF8] p-4 transition-all duration-300 ease-out sm:p-5">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-medium text-[#64756B]">
                    {orderSeconds > 0 ? 'Time left to pay' : 'Payment window ended'}
                  </p>
                  <p
                    className={`mt-0.5 font-mono text-lg font-semibold tabular-nums transition-all duration-300 ease-out ${
                      isUrgent ? 'text-[#B7791F]' : 'text-[#1E964F]'
                    }`}
                    aria-label={orderSeconds > 0 ? `${displayCountdown(orderSeconds)} remaining` : 'Payment window ended'}
                    aria-live="off"
                  >
                    {displayCountdown(orderSeconds)}{orderSeconds > 0 ? ' remaining' : ''}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-xs font-medium text-[#64756B]">Confirming M-Pesa PIN on</p>
                  <p className="mt-0.5 text-sm font-semibold text-[#1B2720]">{order.maskedPhone || 'your phone'}</p>
                </div>
              </div>
              <div
                className="mt-3 h-1.5 overflow-hidden rounded-full bg-[#E4ECE6]"
                role="progressbar"
                aria-label="Payment window remaining"
                aria-valuemin={0}
                aria-valuemax={expiryDuration}
                aria-valuenow={Math.min(expiryDuration, orderSeconds)}
              >
                <div
                  className={`h-full rounded-full transition-all duration-1000 ease-linear ${
                    isUrgent ? 'bg-[#D69A37]' : 'bg-[#1E964F]'
                  }`}
                  style={{ width: `${remainingRatio * 100}%` }}
                />
              </div>
            </div>
          )}

          <div className="payment-flow mt-7" aria-label="Payment progress">
            <span className="payment-flow-rail" aria-hidden="true" />
            {isWaitingForPayment && <span className="payment-flow-beam" aria-hidden="true" />}
            <ol className="relative flex justify-between">
              {['M-Pesa', 'Confirmed!', 'Pickup code'].map((step, index) => {
                const complete = index < flowStage;
                const current = index === flowStage;
                return (
                  <li key={step} className="flex w-1/3 flex-col items-center text-center">
                    <span
                      className={`flex h-6 w-6 items-center justify-center rounded-full transition-all duration-300 ease-out ${
                        complete || current
                          ? 'bg-[#EBF6EF] text-[#1E964F]'
                          : 'bg-[#F8FAF8] text-[#A6B4AA]'
                      } ${current && isWaitingForPayment ? 'motion-safe:animate-pulse' : ''}`}
                    >
                      {complete
                        ? <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                        : current && index === 0
                          ? <span className="h-2.5 w-2.5 rounded-full bg-current" aria-hidden="true" />
                          : current
                            ? <span className="h-2.5 w-2.5 rounded-full bg-current" aria-hidden="true" />
                            : <Circle className="h-5 w-5" aria-hidden="true" />}
                    </span>
                    <span className={`mt-2 text-xs transition-all duration-300 ease-out ${
                      complete || current ? 'font-semibold text-[#1B2720]' : 'font-medium text-[#64756B]'
                    }`}>
                      {step}
                    </span>
                  </li>
                );
              })}
            </ol>
          </div>

          <div className="mt-5 text-center transition-all duration-300 ease-out">
            <p className="text-xs font-semibold uppercase tracking-widest text-[#64756B]">Pickup code</p>
            <PickupCodeSlots code={order.pickup_code} pending={isWaitingForPayment} />
            {isWaitingForPayment && (
              <p className="mt-3 min-h-5 text-sm text-[#64756B] transition-all duration-300 ease-out" aria-live="polite">
                {statusMessage}
              </p>
            )}
          </div>

          {activeProgress && (
            <div className="mt-7 grid grid-cols-3 gap-2" aria-label="Order progress">
              {progressSteps.map((step, index) => {
                const isComplete = index <= progressIndex;
                return (
                  <div
                    key={step}
                    aria-current={index === progressIndex ? 'step' : undefined}
                    className={`rounded-lg border px-2 py-2 text-xs font-semibold transition-all duration-300 ease-out ${
                      isComplete
                        ? 'border-[#B8DCC5] bg-[#EBF6EF] text-[#176B3A]'
                        : 'border-[#DCE8E0] bg-[#F6F9F7] text-[#7F8F85]'
                    }`}
                  >
                    {step}
                  </div>
                );
              })}
            </div>
          )}
          {order.needs_swap && (
            <p className="mt-5 rounded-lg border border-[#EADBBF] bg-[#FBF6EC] px-4 py-3 text-sm text-[#80541D]">
              Your order was paid after the food sold out. Your code remains valid for a later pickup.
            </p>
          )}
          {activeProgress && <p className="mt-5 text-sm text-[#4A5B51]">Keep this code for pickup.</p>}
        </>
      )}

      <OrderReceipt order={order} />
      {!isPaymentFailed && order.latestPayment && promptSeconds > 0 && isWaitingForPayment && (
        <p className="mt-3 text-center text-xs text-[#64756B]">
          This phone prompt expires in {displayCountdown(promptSeconds)}.
        </p>
      )}
      {!isPaymentFailed && order.latestPayment?.status === 'INITIATED' && promptSeconds === 0 && orderSeconds > 0 && (
        <p className="mt-4 text-center text-sm font-medium text-[#4A5B51]">
          If the request is no longer on your phone, you can resend it.
        </p>
      )}
      {actionError && <p role="alert" className="mt-4 text-sm text-[#B43E32]">{actionError}</p>}
      {canRetry && (
        <div className="mt-4 flex gap-3">
          <button
            type="button"
            onClick={onResend}
            disabled={resending}
            className="min-h-[44px] flex-1 rounded-lg bg-[#1E964F] px-4 py-2.5 text-sm font-semibold text-white transition-all duration-300 ease-out hover:bg-[#146B38] disabled:opacity-60"
          >
            {resending ? 'Trying again…' : isPaymentFailed ? 'Try again' : 'Resend prompt'}
          </button>
          {isPaymentFailed && (
            <Link
              to="/"
              className="flex flex-1 items-center justify-center rounded-lg bg-[#EBF6EF] px-4 py-2.5 text-sm font-semibold text-[#1B2720] hover:bg-[#D7ECE0]"
            >
              Back to menu
            </Link>
          )}
        </div>
      )}
    </section>
  );
}

function StatusShell({ children }: { children: React.ReactNode }) {
  return (
    <main className="min-h-screen bg-[#F6F9F7] px-4 py-12">
      <div className="mx-auto max-w-lg rounded-xl border border-[#DCE8E0] bg-white p-6 shadow-sm sm:p-8">
        <Link to="/" className="font-display text-lg font-bold text-[#1E964F]">
          Innovative Mess
        </Link>
        <div className="mt-8">{children}</div>
      </div>
    </main>
  );
}

function OrderStatusSkeleton() {
  return (
    <section className="order-status-skeleton space-y-6" role="status" aria-busy="true">
      <span className="sr-only">Loading order details</span>
      <div className="animate-pulse space-y-3">
        <div className="mx-auto h-3 w-24 rounded bg-[#E7EEE9]" />
        <div className="mx-auto h-7 w-48 max-w-full rounded bg-[#E7EEE9]" />
      </div>
      <div className="rounded-xl border border-[#E5ECE7] bg-[#F8FAF8] p-4 sm:p-5">
        <div className="flex items-center justify-between gap-5">
          <div className="animate-pulse space-y-2">
            <div className="h-3 w-24 rounded bg-[#E7EEE9]" />
            <div className="h-6 w-36 rounded bg-[#E7EEE9]" />
          </div>
          <div className="animate-pulse space-y-2">
            <div className="ml-auto h-3 w-28 rounded bg-[#E7EEE9]" />
            <div className="ml-auto h-4 w-24 rounded bg-[#E7EEE9]" />
          </div>
        </div>
        <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-[#E4ECE6]">
          <div className="h-full w-2/3 rounded-full bg-[#D2E4D9]" />
        </div>
        <div className="mt-7 flex justify-between">
          {[0, 1, 2].map((step) => (
            <div key={step} className="flex w-1/3 flex-col items-center gap-2">
              <div className="h-6 w-6 animate-pulse rounded-full bg-[#DCE8E0]" />
              <div className="h-3 w-14 animate-pulse rounded bg-[#E7EEE9]" />
            </div>
          ))}
        </div>
        <div className="mt-6 flex justify-center gap-2">
          {Array.from({ length: 5 }, (_, slot) => (
            <div key={slot} className="h-12 w-10 animate-pulse rounded-lg border-2 border-dashed border-[#DCE8E0] bg-white sm:w-11" />
          ))}
        </div>
      </div>
      <div className="rounded-xl border border-[#E5ECE7] p-4">
        <div className="h-4 w-28 animate-pulse rounded bg-[#E7EEE9]" />
        <div className="mt-4 space-y-3">
          <div className="h-3 w-full animate-pulse rounded bg-[#F0F4F1]" />
          <div className="h-3 w-4/5 animate-pulse rounded bg-[#F0F4F1]" />
        </div>
        <div className="mt-4 h-px bg-[#E5ECE7]" />
        <div className="mt-4 h-4 w-32 animate-pulse rounded bg-[#E7EEE9]" />
      </div>
    </section>
  );
}

function PickupCodeSlots({ code, pending = false }: { code: string | null; pending?: boolean }) {
  const characters = code?.length === 5 ? Array.from(code) : [];

  return (
    <div>
      <div
        className="mt-2 flex justify-center gap-2 sm:gap-2.5"
        role="group"
        aria-label={characters.length === 5 ? `Pickup code ${code}` : 'Pickup code not available yet'}
      >
        {Array.from({ length: 5 }, (_, index) => {
          const character = characters[index];
          return (
            <span
              key={index}
              aria-hidden="true"
              className={`flex h-12 w-11 items-center justify-center rounded-lg border-2 font-mono text-2xl font-bold sm:h-14 sm:w-12 sm:text-3xl ${
                character
                  ? 'pickup-code-reveal border-[#B8DCC5] bg-[#EBF6EF] text-[#1E964F]'
                  : `border-dashed border-[#C7D5CB] bg-[#F8FAF8] text-[#9BA99F] ${
                    pending ? 'pickup-code-placeholder' : ''
                  }`
              }`}
              style={character ? { animationDelay: `${index * 70}ms` } : undefined}
            >
              {character ?? '—'}
            </span>
          );
        })}
      </div>
      {pending && (
        <p className="mt-3 text-xs leading-relaxed text-[#64756B]">
          Check your phone to enter your M-Pesa PIN. Your 5-character pickup code will appear here.
        </p>
      )}
      {!pending && !code && (
        <p className="mt-3 text-xs text-[#64756B]">Your pickup code is being prepared.</p>
      )}
    </div>
  );
}

function OrderReceipt({ order }: { order: OrderStatusData }) {
  return (
    <section className="mt-6 rounded-xl border border-[#E5ECE7] bg-[#F8FAF8] p-4">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-sm font-semibold text-[#4A5B51]">Order summary</h2>
        <span className="text-xs text-[#7B8A80]">Order #{order.order_no}</span>
      </div>
      {order.items.length > 0 && (
        <ul className="mt-3 space-y-2 text-sm text-[#64756B]">
          {order.items.map((item) => (
            <li key={item.itemId} className="flex justify-between gap-3">
              <span>{item.quantity} × {item.name}</span>
              <span className="shrink-0">{formatCurrency(item.unitPrice * item.quantity)}</span>
            </li>
          ))}
        </ul>
      )}
      <div className="mt-3 flex justify-between border-t border-[#E1E9E3] pt-3 text-sm font-semibold text-[#4A5B51]">
        <span>Total</span>
        <span>{formatCurrency(order.total_kes)}</span>
      </div>
    </section>
  );
}
