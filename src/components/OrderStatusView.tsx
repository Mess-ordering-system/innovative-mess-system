import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { CheckCircle2, Clock3, Smartphone } from 'lucide-react';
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
  return `${minutes}:${String(remainder).padStart(2, '0')}`;
}

export function OrderStatusView() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const [order, setOrder] = useState<OrderStatusData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [now, setNow] = useState(Date.now());
  const [resending, setResending] = useState(false);

  const loadOrder = useCallback(async () => {
    if (!uuidPattern.test(id)) {
      setError('This order link is not valid.');
      return;
    }
    try {
      const current = await fetchOrder(id);
      setOrder(current);
      setError(null);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Could not load this order.');
    }
  }, [id]);

  useEffect(() => {
    void loadOrder();
    const pollTimer = window.setInterval(() => {
      setNow(Date.now());
      if (!order || Date.now() <= new Date(order.expires_at).getTime() + POLL_AFTER_EXPIRY_MS) {
        void loadOrder();
      }
    }, 3_000);
    return () => window.clearInterval(pollTimer);
  }, [loadOrder, order]);

  const resendPrompt = async () => {
    if (!order) return;
    setResending(true);
    setError(null);
    try {
      await createOrder({
        orderId: order.id,
        phone: '',
      });
    } catch (resendError) {
      setError(resendError instanceof Error ? resendError.message : 'Could not resend the M-Pesa prompt.');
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
    return <StatusShell><p className="text-sm text-[#4A5B51]">Loading order status…</p></StatusShell>;
  }

  const promptSeconds = order.latestPayment
    ? remainingSeconds(new Date(new Date(order.latestPayment.created_at).getTime() + 60_000).toISOString(), now)
    : 0;
  const orderSeconds = remainingSeconds(order.expires_at, now);
  const pollUntil = new Date(order.expires_at).getTime() + POLL_AFTER_EXPIRY_MS;
  const shouldContinuePolling = now <= pollUntil;
  const isPaid = ['PAID', 'PREPARING', 'READY', 'COLLECTED'].includes(order.status);
  const isPromptTerminal = ['CANCELLED', 'TIMEOUT', 'FAILED'].includes(order.latestPayment?.status ?? '');

  return (
    <StatusShell>
      {isPaid ? (
        <section className="text-center" aria-live="polite">
          <CheckCircle2 className="w-10 h-10 text-[#1E964F] mx-auto" aria-hidden="true" />
          <p className="mt-3 text-xs font-semibold uppercase tracking-wide text-[#64756B]">Order {order.order_no}</p>
          <h1 className="font-display mt-1 text-2xl font-semibold text-[#1B2720]">Payment confirmed</h1>
          <p className="mt-6 text-xs font-semibold uppercase tracking-widest text-[#64756B]">Pickup code</p>
          <p className="mt-2 font-mono text-5xl font-bold tracking-[0.2em] text-[#1E964F]">
            {order.pickup_code}
          </p>
          {order.needs_swap && (
            <p className="mt-5 rounded-lg border border-[#EADBBF] bg-[#FBF6EC] px-4 py-3 text-sm text-[#80541D]">
              Your order was paid after the food sold out. Your code remains valid for a later pickup.
            </p>
          )}
          <p className="mt-5 text-sm text-[#4A5B51]">
            SMS confirmation will be added soon. Keep this code for pickup.
          </p>
        </section>
      ) : (
        <section aria-live="polite">
          <div className="flex items-center justify-center">
            <Smartphone className="w-8 h-8 text-[#1E964F]" aria-hidden="true" />
          </div>
          <h1 className="font-display mt-3 text-center text-2xl font-semibold text-[#1B2720]">
            Check your phone
          </h1>
          <p className="mt-2 text-center text-sm text-[#4A5B51]">
            Approve the M-Pesa payment request on your phone. Never enter your PIN on this page.
          </p>
          <div className="mt-6 flex items-center justify-between rounded-xl bg-[#EBF6EF] p-4">
            <span className="text-sm font-medium text-[#1B2720]">Order {order.order_no}</span>
            <span className="font-mono text-lg font-semibold text-[#1E964F]">
              {formatCurrency(order.total_kes)}
            </span>
          </div>
          <p className="mt-5 flex items-center justify-center gap-2 text-sm text-[#4A5B51]">
            <Clock3 className="w-4 h-4" aria-hidden="true" />
            {orderSeconds > 0
              ? `Order window: ${displayCountdown(orderSeconds)}`
              : shouldContinuePolling
                ? 'Order window ended. Still checking for late payment…'
                : 'Payment checking window ended.'}
          </p>
          {order.latestPayment && promptSeconds > 0 && (
            <p className="mt-2 text-center text-xs text-[#64756B]">
              This phone prompt expires in {displayCountdown(promptSeconds)}.
            </p>
          )}
          {isPromptTerminal && orderSeconds > 0 && (
            <p className="mt-4 rounded-lg border border-[#D2E4D9] bg-[#F6F9F7] px-4 py-3 text-sm text-[#4A5B51]">
              This payment attempt was {order.latestPayment?.status.toLowerCase()}. Your order remains open until the countdown ends.
            </p>
          )}
          {order.latestPayment?.status === 'INITIATED' && promptSeconds === 0 && orderSeconds > 0 && (
            <p className="mt-4 text-center text-sm font-medium text-[#4A5B51]">
              If the request is no longer on your phone, you can resend it.
            </p>
          )}
          {error && <p role="alert" className="mt-4 text-sm text-[#B43E32]">{error}</p>}
          {orderSeconds > 0 && (promptSeconds === 0 || isPromptTerminal) && (
            <button
              type="button"
              onClick={() => void resendPrompt()}
              disabled={resending}
              className="mt-4 w-full min-h-[44px] rounded-lg bg-[#1E964F] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#146B38] disabled:opacity-60"
            >
              {resending ? 'Resending…' : 'Resend prompt'}
            </button>
          )}
        </section>
      )}
      {!isPaid && shouldContinuePolling && (
        <p className="sr-only">Checking payment status every 3 seconds.</p>
      )}
      <div className="mt-8 border-t border-[#DCE8E0] pt-5 text-center">
        <Link to="/" className="text-sm font-semibold text-[#1E964F] hover:underline">Back to menu</Link>
      </div>
    </StatusShell>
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
