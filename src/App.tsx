import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Bell } from 'lucide-react';
import { useLocation, useNavigate } from 'react-router-dom';
import { CounterView } from './components/CounterView';
import { CustomerView } from './components/CustomerView';
import { KitchenView } from './components/KitchenView';
import { LoginGate, LoginModal } from './components/LoginGate';
import { TopBar, type StationView } from './components/TopBar';
import { createOrder, fetchMenuItems } from './lib/api';
import { OrderStatusView } from './components/OrderStatusView';
import { getSupabaseClient } from './lib/supabase';
import type {
  ActiveTraySession,
  AuthRole,
  MenuCategory,
  MenuItem,
  Order,
} from './types';
import { playChime } from './utils/format';

function getCustomerDisplayName(metadata: Record<string, unknown> | undefined, email: string | undefined) {
  const fullName = metadata?.full_name;
  return typeof fullName === 'string' && fullName.trim()
    ? fullName.trim()
    : email?.split('@')[0] || 'Customer';
}

export default function App() {
  const navigate = useNavigate();
  const location = useLocation();
  const [activeView, setActiveView] = useState<StationView>('customer');
  const [menu, setMenu] = useState<MenuItem[]>([]);
  const [menuLoading, setMenuLoading] = useState(true);
  const [menuError, setMenuError] = useState<string | null>(null);
  const [orders, setOrders] = useState<Order[]>([]);
  const [tray, setTray] = useState<Record<string, number>>({});
  const [mobileTrayOpen, setMobileTrayOpen] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [signedInRole, setSignedInRole] = useState<AuthRole | 'student' | null>(null);
  const [customerName, setCustomerName] = useState<string | null>(null);
  const [loginModalOpen, setLoginModalOpen] = useState(false);
  const [readyAlerts, setReadyAlerts] = useState<Order[]>([]);
  const soundEnabledRef = useRef(soundEnabled);
  soundEnabledRef.current = soundEnabled;

  useEffect(() => {
    if (location.pathname.startsWith('/orders/')) return;
    if (location.pathname === '/kitchen') setActiveView('kitchen');
    else if (location.pathname === '/counter') setActiveView('counter');
    else setActiveView('customer');
  }, [location.pathname]);

  useEffect(() => {
    let active = true;
    const restoreRole = async () => {
      const supabase = getSupabaseClient();
      const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
      if (sessionError) throw sessionError;
      const user = sessionData.session?.user;
      if (!user) return;

      const { data: staff, error: staffError } = await supabase
        .from('staff_users')
        .select('role, is_active')
        .eq('id', user.id)
        .maybeSingle();
      if (staffError) throw staffError;
      if (active && !staff) {
        setSignedInRole('student');
        setCustomerName(getCustomerDisplayName(user.user_metadata, user.email));
      } else if (active && staff?.is_active) {
        setSignedInRole(staff.role === 'ADMIN' ? 'admin' : 'staff');
        setCustomerName(null);
      }
    };
    void restoreRole().catch((error: unknown) => {
      console.error('Could not restore staff session:', error);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;

    void fetchMenuItems()
      .then((items) => {
        if (active) setMenu(items);
      })
      .catch((error: unknown) => {
        if (active) {
          setMenuError(error instanceof Error ? error.message : 'Could not load the menu.');
        }
      })
      .finally(() => {
        if (active) setMenuLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const isStaffUnlocked = signedInRole === 'staff' || signedInRole === 'admin';
  const isAdminUnlocked = signedInRole === 'admin';

  // Derive live availability from menu stock minus items currently sitting in the tray.
  const menuWithStock = useMemo<MenuItem[]>(
    () =>
      menu.map((item) => {
        const inTray = tray[item.id] || 0;
        const availableStock = item.soldOut
          ? 0
          : item.stockTracked
            ? Math.max(0, item.initialStock - item.soldCount - inTray)
            : Number.MAX_SAFE_INTEGER;
        return { ...item, availableStock };
      }),
    [menu, tray]
  );

  // Mirror the customer's active tray in the Kitchen Display pre-prep preview.
  const activeTrays = useMemo<ActiveTraySession[]>(() => {
    const items = Object.entries(tray)
      .filter(([, qty]) => qty > 0)
      .map(([itemId, quantity]) => {
        const dish = menu.find((m) => m.id === itemId);
        if (!dish) return null;
        return { itemId: dish.id, name: dish.name, price: dish.price, quantity };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);

    if (items.length === 0) return [];
    const totalAmount = items.reduce((sum, i) => sum + i.price * i.quantity, 0);
    return [
      {
        sessionId: 'current-diner',
        customerName: 'Current Diner',
        items,
        totalAmount,
        updatedAt: new Date().toISOString(),
      },
    ];
  }, [tray, menu]);

  const handleUpdateTrayItem = useCallback(
    (itemId: string, delta: number) => {
      const dish = menuWithStock.find((m) => m.id === itemId);
      if (!dish) return;
      setTray((prev) => {
        const current = prev[itemId] || 0;
        const maxAdd = delta > 0 ? Math.min(delta, dish.availableStock) : delta;
        const nextQty = Math.max(0, current + maxAdd);
        const next = { ...prev };
        if (nextQty === 0) {
          delete next[itemId];
        } else {
          next[itemId] = nextQty;
        }
        return next;
      });
    },
    [menuWithStock]
  );

  const handleClearTray = useCallback(() => {
    setTray({});
  }, []);

  const handlePlaceOrder = useCallback(
    (input: {
      customerName: string;
      phone: string;
      items: Array<{ menu_item_id: string; quantity: number }>;
    }) => createOrder(input),
    []
  );

  const handleSignIn = useCallback(async (email: string, password: string, requiredRole?: AuthRole) => {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) throw new Error(error.message);

    const { data: staff, error: staffError } = await supabase
      .from('staff_users')
      .select('role, is_active')
      .eq('id', data.user.id)
      .maybeSingle();
    if (staffError) throw new Error(staffError.message);

    if (!staff) {
      if (requiredRole) {
        await supabase.auth.signOut();
        throw new Error('This account does not have permission to access that station.');
      }
      setSignedInRole('student');
      setCustomerName(getCustomerDisplayName(data.user.user_metadata, data.user.email));
      return '/';
    }

    const actualRole = staff?.role === 'ADMIN' ? 'admin' : staff?.role === 'STAFF' ? 'staff' : null;
    const allowed = staff?.is_active && actualRole
      && (!requiredRole || requiredRole === 'staff' || actualRole === 'admin');
    if (!allowed) {
      await supabase.auth.signOut();
      throw new Error('This account does not have permission to access that station.');
    }

    setSignedInRole(actualRole);
    setCustomerName(null);
    return actualRole === 'admin' ? '/counter' : '/kitchen';
  }, []);

  const handleSignUp = useCallback(async (name: string, email: string, password: string) => {
    const { data, error } = await getSupabaseClient().auth.signUp({
      email,
      password,
      options: { data: { full_name: name } },
    });
    if (error) throw new Error(error.message);
    if (data.session) {
      setSignedInRole('student');
      setCustomerName(getCustomerDisplayName(
        data.session.user.user_metadata,
        data.session.user.email
      ));
    }
    return data.session !== null;
  }, []);

  const handleLogout = useCallback(() => {
    setSignedInRole(null);
    setCustomerName(null);
    void getSupabaseClient().auth.signOut();
    navigate('/');
  }, [navigate]);

  const handleToggleItemReady = useCallback(async (orderId: string, itemId: string) => {
    setOrders((prev) =>
      prev.map((order) => {
        if (order.id !== orderId) return order;
        const items = order.items.map((item) =>
          item.itemId === itemId ? { ...item, ready: !item.ready } : item
        );
        const allReady = items.every((i) => i.ready);
        const updated: Order = {
          ...order,
          items,
          orderStatus:
            allReady && order.orderStatus === 'Preparing'
              ? 'Ready for Pickup'
              : !allReady && order.orderStatus === 'Ready for Pickup'
                ? 'Preparing'
                : order.orderStatus,
          readyAt:
            allReady && order.orderStatus === 'Preparing'
              ? new Date().toISOString()
              : !allReady && order.orderStatus === 'Ready for Pickup'
                ? null
                : order.readyAt,
        };
        if (allReady && order.orderStatus === 'Preparing') {
          setReadyAlerts((alerts) =>
            alerts.some((a) => a.id === updated.id) ? alerts : [updated, ...alerts]
          );
          if (soundEnabledRef.current) playChime('ready');
        }
        return updated;
      })
    );
  }, []);

  const handleMarkOrderReady = useCallback(async (orderId: string) => {
    setOrders((prev) =>
      prev.map((order) => {
        if (order.id !== orderId) return order;
        const updated: Order = {
          ...order,
          items: order.items.map((item) => ({ ...item, ready: true })),
          orderStatus: 'Ready for Pickup',
          readyAt: order.readyAt || new Date().toISOString(),
        };
        setReadyAlerts((alerts) =>
          alerts.some((a) => a.id === updated.id) ? alerts : [updated, ...alerts]
        );
        if (soundEnabledRef.current) playChime('ready');
        return updated;
      })
    );
  }, []);

  const handleMarkPickedUp = useCallback(async (orderId: string) => {
    setOrders((prev) =>
      prev.map((order) =>
        order.id === orderId
          ? {
              ...order,
              items: order.items.map((item) => ({ ...item, ready: true })),
              orderStatus: 'Picked Up',
              readyAt: order.readyAt || new Date().toISOString(),
              pickedUpAt: new Date().toISOString(),
            }
          : order
      )
    );
    setReadyAlerts((prev) => prev.filter((o) => o.id !== orderId));
  }, []);

  const handleCreateMenuItem = useCallback(
    async (payload: {
      name: string;
      category: MenuCategory;
      price: number;
      initialStock: number;
      description: string;
    }) => {
      const name = payload.name.trim();
      if (!name) throw new Error('Dish name is required.');
      const newItem: MenuItem = {
        id: `dish-${Date.now().toString(36)}`,
        name,
        category: payload.category,
        description: payload.description.trim() || 'Freshly prepared daily in our kitchen.',
        price: Math.max(1, Math.round(payload.price)),
        initialStock: Math.max(0, Math.round(payload.initialStock)),
        soldCount: 0,
        availableStock: Math.max(0, Math.round(payload.initialStock)),
        stockTracked: true,
        soldOut: false,
        imageUrl: '/assets/images/kenyan_githeri_1794905145815.jpg',
      };
      setMenu((prev) => [...prev, newItem]);
    },
    []
  );

  const handleUpdateMenuItem = useCallback(
    async (
      itemId: string,
      payload: {
        name?: string;
        category?: MenuCategory;
        price?: number;
        initialStock?: number;
      }
    ) => {
      setMenu((prev) =>
        prev.map((dish) => {
          if (dish.id !== itemId) return dish;
          const initialStock =
            payload.initialStock !== undefined
              ? Math.max(dish.soldCount, Math.round(payload.initialStock))
              : dish.initialStock;
          return {
            ...dish,
            name: payload.name?.trim() || dish.name,
            category: payload.category ?? dish.category,
            price: payload.price !== undefined ? Math.max(1, Math.round(payload.price)) : dish.price,
            initialStock,
            availableStock: Math.max(0, initialStock - dish.soldCount),
          };
        })
      );
    },
    []
  );

  const handleDeleteMenuItem = useCallback(async (itemId: string) => {
    setMenu((prev) => prev.filter((dish) => dish.id !== itemId));
    setTray((prev) => {
      if (!(itemId in prev)) return prev;
      const next = { ...prev };
      delete next[itemId];
      return next;
    });
  }, []);

  const dismissReadyAlert = useCallback((orderId: string) => {
    setReadyAlerts((prev) => prev.filter((o) => o.id !== orderId));
  }, []);

  const traySummary = useMemo(() => {
    let count = 0;
    let total = 0;
    for (const [itemId, qty] of Object.entries(tray)) {
      if (qty <= 0) continue;
      const dish = menu.find((m) => m.id === itemId);
      if (!dish) continue;
      count += qty;
      total += dish.price * qty;
    }
    return { count, total };
  }, [tray, menu]);

  if (location.pathname.startsWith('/orders/')) {
    return <OrderStatusView />;
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#F6F9F7] text-[#1B2720]">
      <TopBar
        onSignIn={() => {
          setLoginModalOpen(true);
        }}
        customerName={signedInRole === 'student' ? customerName : null}
        onSignOut={handleLogout}
        trayCount={traySummary.count}
        trayTotal={traySummary.total}
        onPrimaryAction={() => {
          if (activeView === 'customer') {
            setMobileTrayOpen(true);
            window.scrollTo({ top: 0, behavior: 'smooth' });
          } else {
            setActiveView('customer');
            navigate('/');
          }
        }}
      />

      {activeView !== 'customer' && readyAlerts.length > 0 && (
        <div className="bg-[#EBF6EF] border-b border-[#D2E4D9]">
          <div className="max-w-[1240px] mx-auto px-4 sm:px-6 py-2.5 flex items-center justify-between gap-4">
            <div className="flex items-center gap-2 text-sm text-[#1B2720]">
              <Bell className="w-4 h-4 text-[#1E964F] shrink-0" aria-hidden="true" />
              <span>
                <strong>Ticket #{readyAlerts[0].ticketNumber}</strong> ({readyAlerts[0].customerName})
                is ready for pickup.
              </span>
            </div>
            <button
              type="button"
              onClick={() => dismissReadyAlert(readyAlerts[0].id)}
              className="text-xs font-semibold text-[#1E964F] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      <main className="flex-1">
        {menuLoading && (
          <p className="mx-auto max-w-[1240px] px-4 sm:px-6 py-3 text-sm text-[#4A5B51]" role="status">
            Loading menu…
          </p>
        )}
        {menuError && (
          <p className="mx-auto max-w-[1240px] px-4 sm:px-6 py-3 text-sm text-[#B43E32]" role="alert">
            {menuError}
          </p>
        )}
        {activeView === 'kitchen' && !isStaffUnlocked ? (
          <LoginGate role="staff" onSignIn={handleSignIn} />
        ) : activeView === 'counter' && !isAdminUnlocked ? (
          <LoginGate role="admin" onSignIn={handleSignIn} />
        ) : activeView === 'customer' ? (
          <CustomerView
            menu={menuWithStock}
            tray={tray}
            onUpdateTrayItem={handleUpdateTrayItem}
            onClearTray={handleClearTray}
            onPlaceOrder={handlePlaceOrder}
            onOrderStarted={(orderId) => navigate(`/orders/${orderId}`)}
            mobileTrayOpen={mobileTrayOpen}
            onCloseMobileTray={() => setMobileTrayOpen(false)}
          />
        ) : activeView === 'kitchen' ? (
          <KitchenView
            orders={orders}
            activeTrays={activeTrays}
            soundEnabled={soundEnabled}
            onToggleSound={() => setSoundEnabled((v) => !v)}
            onLogout={handleLogout}
            onToggleItemReady={handleToggleItemReady}
            onMarkOrderReady={handleMarkOrderReady}
            onMarkPickedUp={handleMarkPickedUp}
          />
        ) : (
          <CounterView
            menu={menuWithStock}
            orders={orders}
            onLogout={handleLogout}
            onCreateMenuItem={handleCreateMenuItem}
            onUpdateMenuItem={handleUpdateMenuItem}
            onDeleteMenuItem={handleDeleteMenuItem}
            onMarkPickedUp={handleMarkPickedUp}
          />
        )}
      </main>

      <LoginModal
        open={loginModalOpen}
        onSignIn={(email, password) => handleSignIn(email, password)}
        onSignUp={handleSignUp}
        onClose={() => setLoginModalOpen(false)}
      />
    </div>
  );
}
