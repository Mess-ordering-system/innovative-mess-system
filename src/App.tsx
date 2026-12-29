import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Bell } from 'lucide-react';
import { useLocation, useNavigate } from 'react-router-dom';
import { CounterView } from './components/CounterView';
import { CustomerView } from './components/CustomerView';
import { KitchenView } from './components/KitchenView';
import { AdminView } from './components/AdminView';
import { LoginGate, LoginModal } from './components/LoginGate';
import { TopBar, type StationView } from './components/TopBar';
import {
  archiveMenuItem,
  createMenuItem,
  createOrder,
  fetchAdminMenuItems,
  fetchAdminOrders,
  fetchAdminPayments,
  fetchMenuItems,
  fetchStaffDirectory,
  updateMenuItem,
  type AdminOrderRow,
  type AdminPaymentRow,
  type MenuItemInput,
  type OrderStatusData,
  type StaffDirectoryEntry,
} from './lib/api';
import { OrderStatusView } from './components/OrderStatusView';
import { getSupabaseClient } from './lib/supabase';
import { DEFAULT_ROLES, DEFAULT_SETTINGS, INITIAL_CATEGORIES } from './data/seed';
import type {
  ActivityLog,
  ActiveTraySession,
  AuthRole,
  MenuItem,
  NotificationItem,
  Order,
  PaymentRecord,
  PermissionSet,
  RoleDefinition,
  SystemSettings,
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
  const [adminMenu, setAdminMenu] = useState<MenuItem[]>([]);
  const [menuLoading, setMenuLoading] = useState(true);
  const [menuError, setMenuError] = useState<string | null>(null);
  const [orders, setOrders] = useState<Order[]>([]);
  const [freshOrderSnapshot, setFreshOrderSnapshot] = useState<OrderStatusData | null>(null);
  const [tray, setTray] = useState<Record<string, number>>({});
  const [mobileTrayOpen, setMobileTrayOpen] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [signedInRole, setSignedInRole] = useState<AuthRole | 'student' | null>(null);
  const [customerName, setCustomerName] = useState<string | null>(null);
  const [adminName, setAdminName] = useState('Administrator');
  const [adminSettings, setAdminSettings] = useState<SystemSettings>(DEFAULT_SETTINGS);
  const [adminRoles, setAdminRoles] = useState<RoleDefinition[]>(DEFAULT_ROLES);
  const [adminNotifications, setAdminNotifications] = useState<NotificationItem[]>([]);
  const [adminActivityLogs, setAdminActivityLogs] = useState<ActivityLog[]>([]);
  const [adminPayments, setAdminPayments] = useState<AdminPaymentRow[]>([]);
  const [adminPaymentsLoading, setAdminPaymentsLoading] = useState(false);
  const [adminPaymentsError, setAdminPaymentsError] = useState<string | null>(null);
  const [adminOrders, setAdminOrders] = useState<AdminOrderRow[]>([]);
  const [adminOrdersLoading, setAdminOrdersLoading] = useState(false);
  const [adminOrdersError, setAdminOrdersError] = useState<string | null>(null);
  const [staffDirectory, setStaffDirectory] = useState<StaffDirectoryEntry[]>([]);
  const [staffDirectoryLoading, setStaffDirectoryLoading] = useState(false);
  const [staffDirectoryError, setStaffDirectoryError] = useState<string | null>(null);
  const [dailySummary, setDailySummary] = useState<{
    paid_orders: number;
    sales_kes: number;
    late_paid_waiting: number;
    collected_orders: number;
    pending_orders: number;
  } | null>(null);
  const [dailySummaryLoading, setDailySummaryLoading] = useState(false);
  const [dailySummaryError, setDailySummaryError] = useState<string | null>(null);
  const [loginModalOpen, setLoginModalOpen] = useState(false);
  const [readyAlerts, setReadyAlerts] = useState<Order[]>([]);
  const soundEnabledRef = useRef(soundEnabled);
  soundEnabledRef.current = soundEnabled;

  const reportPayments = useMemo<PaymentRecord[]>(
    () =>
      adminPayments.map((payment) => ({
        id: payment.id,
        orderId: '',
        ticketNumber: Number.parseInt(payment.orderNo.replace(/\D/g, ''), 10) || 0,
        customerName: payment.customerName,
        phoneMasked: payment.phoneMasked,
        mpesaRef: payment.mpesaRef,
        amount: payment.amount,
        method: 'M-Pesa',
        status: payment.status,
        createdAt: payment.createdAt,
      })),
    [adminPayments]
  );

  const refreshDailySummary = useCallback(async () => {
    setDailySummaryLoading(true);
    setDailySummaryError(null);
    try {
      const startOfDay = new Date();
      startOfDay.setUTCHours(0, 0, 0, 0);
      const endOfDay = new Date(startOfDay);
      endOfDay.setDate(endOfDay.getDate() + 1);
      const supabase = getSupabaseClient();
      const [summaryResult, ordersResult] = await Promise.all([
        supabase
          .from('daily_summary')
          .select('paid_orders, sales_kes, late_paid_waiting')
          .gte('day', startOfDay.toISOString())
          .lt('day', endOfDay.toISOString())
          .maybeSingle(),
        supabase
          .from('orders')
          .select('status')
          .gte('created_at', startOfDay.toISOString())
          .lt('created_at', endOfDay.toISOString()),
      ]);

      if (summaryResult.error || ordersResult.error) {
        throw new Error(
          summaryResult.error?.message ?? ordersResult.error?.message ?? 'Could not load today’s totals.'
        );
      }
      const todayOrders = ordersResult.data ?? [];
      setDailySummary({
        paid_orders: todayOrders.filter((order) =>
          ['PAID', 'PREPARING', 'READY'].includes(order.status)
        ).length,
        collected_orders: todayOrders.filter((order) => order.status === 'COLLECTED').length,
        pending_orders: todayOrders.filter((order) => order.status === 'PENDING_PAYMENT').length,
        sales_kes: summaryResult.data?.sales_kes ?? 0,
        late_paid_waiting: summaryResult.data?.late_paid_waiting ?? 0,
      });
    } catch (error) {
      setDailySummaryError(error instanceof Error ? error.message : 'Could not load today’s totals.');
    } finally {
      setDailySummaryLoading(false);
    }
  }, []);

  const refreshAdminOrders = useCallback(async () => {
    setAdminOrdersLoading(true);
    try {
      setAdminOrders(await fetchAdminOrders());
      setAdminOrdersError(null);
    } catch (error) {
      setAdminOrdersError(error instanceof Error ? error.message : 'Could not load recent orders.');
    } finally {
      setAdminOrdersLoading(false);
    }
  }, []);

  const refreshAdminPayments = useCallback(async () => {
    setAdminPaymentsLoading(true);
    try {
      setAdminPayments(await fetchAdminPayments());
      setAdminPaymentsError(null);
    } catch (error) {
      setAdminPaymentsError(error instanceof Error ? error.message : 'Could not load payments.');
    } finally {
      setAdminPaymentsLoading(false);
    }
  }, []);

  const refreshStaffDirectory = useCallback(async () => {
    setStaffDirectoryLoading(true);
    try {
      setStaffDirectory(await fetchStaffDirectory());
      setStaffDirectoryError(null);
    } catch (error) {
      setStaffDirectoryError(error instanceof Error ? error.message : 'Could not load the staff directory.');
    } finally {
      setStaffDirectoryLoading(false);
    }
  }, []);

  useEffect(() => {
    if (location.pathname.startsWith('/orders/')) return;
    if (location.pathname === '/kitchen') setActiveView('kitchen');
    else if (location.pathname === '/counter') setActiveView('counter');
    else setActiveView('customer');
  }, [location.pathname]);

  useEffect(() => {
    if (location.pathname !== '/admin' || signedInRole !== 'admin') {
      setAdminMenu([]);
      return;
    }

    let active = true;
    const refresh = () => {
      void fetchAdminMenuItems()
        .then((items) => {
          if (active) setAdminMenu(items);
        })
        .catch((error: unknown) => {
          if (active) setMenuError(error instanceof Error ? error.message : 'Could not load admin menu items.');
        });
    };
    refresh();
    const intervalId = window.setInterval(refresh, 30_000);
    return () => {
      active = false;
      window.clearInterval(intervalId);
    };
  }, [location.pathname, signedInRole]);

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
        .select('role, is_active, full_name')
        .eq('id', user.id)
        .maybeSingle();
      if (staffError) throw staffError;
      if (active && !staff) {
        setSignedInRole('student');
        setCustomerName(getCustomerDisplayName(user.user_metadata, user.email));
      } else if (active && staff?.is_active) {
        setSignedInRole(staff.role === 'ADMIN' ? 'admin' : 'staff');
        setAdminName(staff.full_name);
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

  useEffect(() => {
    const supabase = getSupabaseClient();
    const channel = supabase
      .channel('public-menu-items')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'menu_items' },
        () => {
          void fetchMenuItems()
            .then((items) => setMenu(items))
            .catch((error: unknown) => {
              setMenuError(error instanceof Error ? error.message : 'Could not refresh the menu.');
            });
          if (location.pathname === '/admin' && signedInRole === 'admin') {
            void fetchAdminMenuItems()
              .then(setAdminMenu)
              .catch((error: unknown) => {
                setMenuError(error instanceof Error ? error.message : 'Could not refresh admin menu items.');
              });
          }
        }
      )
      .subscribe((status) => {
        if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
          console.error(`Menu realtime subscription status: ${status}`);
        }
      });

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [location.pathname, signedInRole]);

  useEffect(() => {
    if (location.pathname !== '/admin' || signedInRole !== 'admin') {
      setDailySummary(null);
      setDailySummaryError(null);
      setDailySummaryLoading(false);
      setAdminOrders([]);
      setAdminOrdersError(null);
      setAdminOrdersLoading(false);
      setAdminPayments([]);
      setAdminPaymentsError(null);
      setAdminPaymentsLoading(false);
      setStaffDirectory([]);
      setStaffDirectoryError(null);
      setStaffDirectoryLoading(false);
      return;
    }

    void refreshDailySummary();
    void refreshAdminOrders();
    void refreshAdminPayments();
    void refreshStaffDirectory();
    const channel = getSupabaseClient()
      .channel('admin-daily-summary')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'orders' }, () => {
        void refreshDailySummary();
        void refreshAdminOrders();
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'payments' }, () => {
        void refreshAdminOrders();
        void refreshAdminPayments();
      })
      .subscribe();
    const refreshTimer = window.setInterval(() => {
      void refreshDailySummary();
      void refreshAdminOrders();
      void refreshAdminPayments();
    }, 30_000);

    return () => {
      window.clearInterval(refreshTimer);
      void getSupabaseClient().removeChannel(channel);
    };
  }, [
    location.pathname,
    signedInRole,
    refreshDailySummary,
    refreshAdminOrders,
    refreshAdminPayments,
    refreshStaffDirectory,
  ]);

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
      idempotencyKey: string;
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
      .select('role, is_active, full_name')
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
    setAdminName(staff?.full_name ?? 'Administrator');
    setCustomerName(null);
    return actualRole === 'admin' ? '/admin' : '/kitchen';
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
    setAdminName('Administrator');
    void getSupabaseClient().auth.signOut();
    navigate('/');
  }, [navigate]);

  const handleToggleSoldOut = useCallback(async (itemId: string) => {
    const item = adminMenu.find((entry) => entry.id === itemId) ?? menu.find((entry) => entry.id === itemId);
    if (!item) throw new Error('Menu item no longer exists.');
    const soldOut = !item.soldOut;
    const { error } = await getSupabaseClient()
      .from('menu_items')
      .update({ sold_out: soldOut })
      .eq('id', itemId);
    if (error) throw new Error(`Could not update sold-out status: ${error.message}`);
    setMenu((current) =>
      current.map((entry) =>
        entry.id === itemId
          ? {
              ...entry,
              soldOut,
              availableStock: soldOut ? 0 : entry.stockTracked
                ? Math.max(0, entry.initialStock - entry.soldCount)
                : Number.MAX_SAFE_INTEGER,
            }
          : entry
      )
    );
    setAdminMenu((current) =>
      current.map((entry) =>
        entry.id === itemId
          ? {
              ...entry,
              soldOut,
              availableStock: soldOut ? 0 : entry.stockTracked
                ? Math.max(0, entry.initialStock - entry.soldCount)
                : Number.MAX_SAFE_INTEGER,
            }
          : entry
      )
    );
  }, [adminMenu, menu]);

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
    async (payload: MenuItemInput) => {
      const newItem = await createMenuItem(payload);
      setAdminMenu((prev) => [...prev, newItem].sort((a, b) => a.name.localeCompare(b.name)));
      if (newItem.isAvailable) {
        setMenu((prev) => [...prev, newItem].sort((a, b) => a.name.localeCompare(b.name)));
      }
    },
    []
  );

  const handleUpdateMenuItem = useCallback(
    async (itemId: string, updates: Partial<MenuItemInput>) => {
      const existing = adminMenu.find((item) => item.id === itemId) ?? menu.find((item) => item.id === itemId);
      if (!existing) throw new Error('Menu item no longer exists.');
      const updatedItem = await updateMenuItem(itemId, {
        name: updates.name ?? existing.name,
        category: updates.category ?? existing.category,
        description: updates.description ?? existing.description,
        price: updates.price ?? existing.price,
        initialStock: updates.initialStock ?? existing.initialStock,
        isAvailable: updates.isAvailable ?? existing.isAvailable ?? true,
        imageUrl: updates.imageUrl ?? existing.imageUrl,
        soldOut: existing.soldOut,
      });
      if (!updatedItem.isAvailable) {
        setMenu((current) => current.filter((item) => item.id !== itemId));
        setTray((current) => {
          if (!(itemId in current)) return current;
          const next = { ...current };
          delete next[itemId];
          return next;
        });
      } else {
        setMenu((current) => {
          const previous = current.find((item) => item.id === itemId);
          const nextItem = {
            ...updatedItem,
            soldCount: previous?.soldCount ?? existing.soldCount,
            availableStock: updatedItem.soldOut
              ? 0
              : updatedItem.stockTracked
                ? Math.max(0, updatedItem.initialStock - (previous?.soldCount ?? existing.soldCount))
                : Number.MAX_SAFE_INTEGER,
          };
          return previous
            ? current.map((item) => item.id === itemId ? nextItem : item)
            : [...current, nextItem].sort((a, b) => a.name.localeCompare(b.name));
        });
      }
      setAdminMenu((current) =>
        current.map((item) =>
          item.id === itemId
            ? { ...updatedItem, soldCount: item.soldCount }
            : item
        )
      );
    },
    [adminMenu, menu]
  );

  const handleDeleteMenuItem = useCallback(async (itemId: string) => {
    await archiveMenuItem(itemId);
    setAdminMenu((current) =>
      current.map((dish) => dish.id === itemId ? { ...dish, isAvailable: false } : dish)
    );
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

  if (location.pathname === '/admin') {
    if (!isAdminUnlocked) {
      return <LoginGate role="admin" onSignIn={handleSignIn} />;
    }

    return (
      <AdminView
        adminName={adminName}
        dailySummary={dailySummary}
        dailySummaryLoading={dailySummaryLoading}
        dailySummaryError={dailySummaryError}
        adminOrders={adminOrders}
        adminOrdersLoading={adminOrdersLoading}
        adminOrdersError={adminOrdersError}
        staffDirectory={staffDirectory}
        staffDirectoryLoading={staffDirectoryLoading}
        staffDirectoryError={staffDirectoryError}
        menu={adminMenu}
        categories={INITIAL_CATEGORIES}
        orders={orders}
        payments={reportPayments}
        adminPayments={adminPayments}
        adminPaymentsLoading={adminPaymentsLoading}
        adminPaymentsError={adminPaymentsError}
        roles={adminRoles}
        notifications={adminNotifications}
        activityLogs={adminActivityLogs}
        settings={adminSettings}
        onNavigatePortal={(view) => {
          if (view === 'kitchen') {
            setActiveView('kitchen');
            navigate('/kitchen');
          } else {
            setActiveView('customer');
            navigate('/');
          }
        }}
        onLogout={handleLogout}
        onAddMenuItem={handleCreateMenuItem}
        onUpdateMenuItem={handleUpdateMenuItem}
        onToggleSoldOut={handleToggleSoldOut}
        onDeleteMenuItem={handleDeleteMenuItem}
        onResetMenu={() => {
          void Promise.all([fetchMenuItems(), fetchAdminMenuItems()])
            .then(([activeItems, allItems]) => {
              setMenu(activeItems);
              setAdminMenu(allItems);
            })
            .catch((error: unknown) => {
              setMenuError(error instanceof Error ? error.message : 'Could not refresh the menu.');
            });
        }}
        onRefreshDailySummary={() => void refreshDailySummary()}
        onRefreshAdminOrders={() => void refreshAdminOrders()}
        onRefreshAdminPayments={() => void refreshAdminPayments()}
        onRefreshStaffDirectory={() => void refreshStaffDirectory()}
        onRestockItem={(itemId, addQty) => {
          void handleUpdateMenuItem(itemId, {
            initialStock: (menu.find((item) => item.id === itemId)?.initialStock ?? 0) + addQty,
          });
        }}
        onSetItemStock={(itemId, initialStock) => {
          void handleUpdateMenuItem(itemId, { initialStock });
        }}
        onTogglePermission={(roleId, permKey: keyof PermissionSet) => {
          setAdminRoles((current) => current.map((role) =>
            role.id === roleId
              ? { ...role, permissions: { ...role.permissions, [permKey]: !role.permissions[permKey] } }
              : role
          ));
        }}
        onAddRole={(name, description) => {
          setAdminRoles((current) => [
            ...current,
            {
              id: crypto.randomUUID(),
              name,
              description,
              permissions: {
                manageMenu: false,
                manageInventory: false,
                manageOrders: false,
                manageKitchen: false,
                managePayments: false,
                manageStaff: false,
                manageSettings: false,
                viewReports: false,
                viewLogs: false,
              },
            },
          ]);
        }}
        onDeleteRole={(roleId) => {
          setAdminRoles((current) => current.filter((role) => role.id !== roleId));
        }}
        onMarkNotificationRead={(id) => {
          setAdminNotifications((current) =>
            current.map((notification) => notification.id === id ? { ...notification, read: true } : notification)
          );
        }}
        onMarkAllNotificationsRead={() => {
          setAdminNotifications((current) => current.map((notification) => ({ ...notification, read: true })));
        }}
        onClearNotifications={() => setAdminNotifications([])}
        onClearLogs={() => setAdminActivityLogs([])}
        onSaveSettings={setAdminSettings}
      />
    );
  }

  if (location.pathname.startsWith('/orders/')) {
    const orderId = location.pathname.slice('/orders/'.length).split('/')[0];
    return (
      <OrderStatusView
        orderId={orderId}
        initialOrder={freshOrderSnapshot?.id === orderId ? freshOrderSnapshot : null}
      />
    );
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
            onOrderStarted={(order) => {
              setFreshOrderSnapshot(order);
              navigate(`/orders/${order.id}`);
            }}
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
            onCreateMenuItem={(item) =>
              handleCreateMenuItem({
                ...item,
                isAvailable: true,
                imageUrl: '/assets/images/kenyan_githeri_1794905145815.jpg',
              })
            }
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
