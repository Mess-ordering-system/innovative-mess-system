import { useCallback, useEffect, useMemo, useState } from 'react';
import { AdminView } from './components/AdminView';
import { CustomerView } from './components/CustomerView';
import { KitchenView } from './components/KitchenView';
import { LoginGate, LoginModal } from './components/LoginGate';
import { StudentView } from './components/StudentView';
import { TopBar } from './components/TopBar';
import {
  DEFAULT_ROLES,
  DEFAULT_SETTINGS,
  INITIAL_CATEGORIES,
  INITIAL_MENU_ITEMS,
  INITIAL_STAFF,
} from './data/seed';
import type {
  ActivityLog,
  AppUserRole,
  AppView,
  AuthSession,
  Category,
  MenuItem,
  NotificationItem,
  Order,
  OrderStatus,
  PaymentRecord,
  PaymentStatus,
  PermissionSet,
  RoleDefinition,
  StaffUser,
  SystemSettings,
} from './types';
import { playChime } from './utils/format';

const MENU_KEY = 'innovative_mess_menu_v1';
const CATEGORIES_KEY = 'innovative_mess_categories_v1';
const ORDERS_KEY = 'innovative_mess_orders_v1';
const PAYMENTS_KEY = 'innovative_mess_payments_v1';
const STAFF_KEY = 'innovative_mess_staff_v1';
const ROLES_KEY = 'innovative_mess_roles_v1';
const NOTIFS_KEY = 'innovative_mess_notifications_v1';
const LOGS_KEY = 'innovative_mess_logs_v1';
const SETTINGS_KEY = 'innovative_mess_settings_v1';
const SESSION_KEY = 'innovative_mess_session_v1';

function targetPortalForRole(role: AppUserRole): AppView {
  if (role === 'admin') return 'admin';
  if (role === 'staff') return 'kitchen';
  return 'student';
}

function loadSession(): AuthSession | null {
  try {
    const raw = sessionStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as AuthSession;
  } catch {
    return null;
  }
}

function saveSession(value: AuthSession | null): void {
  try {
    if (value) sessionStorage.setItem(SESSION_KEY, JSON.stringify(value));
    else sessionStorage.removeItem(SESSION_KEY);
  } catch {
    // Ignore storage issues
  }
}

function matchScreenToken(raw: string): AppView | null {
  const token = raw.replace(/^[/#]+|[/#]+$/g, '').split('/')[0]?.toLowerCase() ?? '';
  if (token === 'kitchen' || token === 'staff') return 'kitchen';
  if (token === 'admin' || token === 'dashboard') return 'admin';
  if (token === 'student' || token === 'my-orders' || token === 'orders') return 'student';
  if (token === 'customer' || token === 'menu' || token === 'order') return 'customer';
  return null;
}

function resolveScreenFromLocation(): AppView {
  const fromPath = matchScreenToken(window.location.pathname);
  if (fromPath) return fromPath;
  const fromHash = matchScreenToken(window.location.hash);
  if (fromHash) return fromHash;
  const params = new URLSearchParams(window.location.search);
  const queryToken = params.get('screen') ?? params.get('portal') ?? params.get('view') ?? '';
  const fromQuery = matchScreenToken(queryToken);
  if (fromQuery) return fromQuery;
  return 'customer';
}

function getScreenPath(screen: AppView): string {
  return screen === 'customer' ? '/' : `/${screen}`;
}

function loadJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function saveJson(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota issues
  }
}

function maskPhone(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (!digits) return 'Not provided';
  if (digits.length < 4) return '••••';
  return `${digits.slice(0, 2)}•• ••• ${digits.slice(-3)}`;
}

function generateMpesaRef(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const arr = new Uint8Array(8);
  crypto.getRandomValues(arr);
  return 'MP' + Array.from(arr, (b) => chars[b % chars.length]).join('');
}

export default function App() {
  const [activeView, setActiveView] = useState<AppView>(() => resolveScreenFromLocation());

  const [menu, setMenu] = useState<MenuItem[]>(() =>
    loadJson<MenuItem[]>(MENU_KEY, INITIAL_MENU_ITEMS).map((m) => ({
      ...m,
      isAvailable: m.isAvailable ?? true,
    }))
  );
  const [categories, setCategories] = useState<Category[]>(() =>
    loadJson<Category[]>(CATEGORIES_KEY, INITIAL_CATEGORIES)
  );
  const [orders, setOrders] = useState<Order[]>(() =>
    loadJson<Order[]>(ORDERS_KEY, []).map((o) => ({
      ...o,
      paymentStatus: o.paymentStatus ?? 'Confirmed',
    }))
  );
  const [payments, setPayments] = useState<PaymentRecord[]>(() =>
    loadJson<PaymentRecord[]>(PAYMENTS_KEY, [])
  );
  const [staff, setStaff] = useState<StaffUser[]>(() =>
    loadJson<StaffUser[]>(STAFF_KEY, INITIAL_STAFF)
  );
  const [roles, setRoles] = useState<RoleDefinition[]>(() =>
    loadJson<RoleDefinition[]>(ROLES_KEY, DEFAULT_ROLES)
  );
  const [notifications, setNotifications] = useState<NotificationItem[]>(() =>
    loadJson<NotificationItem[]>(NOTIFS_KEY, [])
  );
  const [activityLogs, setActivityLogs] = useState<ActivityLog[]>(() =>
    loadJson<ActivityLog[]>(LOGS_KEY, [])
  );
  const [settings, setSettings] = useState<SystemSettings>(() => ({
    ...DEFAULT_SETTINGS,
    ...loadJson<Partial<SystemSettings>>(SETTINGS_KEY, {}),
  }));

  const [tray, setTray] = useState<Record<string, number>>({});
  const [mobileTrayOpen, setMobileTrayOpen] = useState(false);

  const [currentUser, setCurrentUser] = useState<AuthSession | null>(() => loadSession());
  const [authError, setAuthError] = useState<string | null>(null);
  const [loginModalOpen, setLoginModalOpen] = useState(false);

  // Normalize initial hash/query/trailing-slash URLs to clean canonical routes (keep #section hash on /admin)
  useEffect(() => {
    const screen = resolveScreenFromLocation();
    const canonical = getScreenPath(screen);
    const preserveHash = screen === 'admin' && /^#[a-z]+$/i.test(window.location.hash);
    const target = preserveHash ? `${canonical}${window.location.hash}` : canonical;
    if (
      window.location.pathname + window.location.hash !== target ||
      window.location.search !== ''
    ) {
      window.history.replaceState({ screen }, '', target);
    }
    setActiveView(screen);
  }, []);

  useEffect(() => {
    const syncFromLocation = () => {
      setActiveView(resolveScreenFromLocation());
      setMobileTrayOpen(false);
    };
    window.addEventListener('popstate', syncFromLocation);
    window.addEventListener('hashchange', syncFromLocation);
    return () => {
      window.removeEventListener('popstate', syncFromLocation);
      window.removeEventListener('hashchange', syncFromLocation);
    };
  }, []);

  useEffect(() => {
    const titles: Record<AppView, string> = {
      customer: `${settings.messName} — Order Menu`,
      student: `${settings.messName} — My Orders`,
      kitchen: `${settings.messName} — Kitchen Display`,
      admin: `${settings.messName} — Admin Console`,
    };
    document.title = titles[activeView];
  }, [activeView, settings.messName]);

  // Real-time cross-tab synchronization across /, /kitchen, and /admin
  useEffect(() => {
    const handleStorage = (e: StorageEvent) => {
      if (!e.newValue) return;
      try {
        switch (e.key) {
          case MENU_KEY:
            setMenu(JSON.parse(e.newValue) as MenuItem[]);
            break;
          case CATEGORIES_KEY:
            setCategories(JSON.parse(e.newValue) as Category[]);
            break;
          case ORDERS_KEY:
            setOrders(JSON.parse(e.newValue) as Order[]);
            break;
          case PAYMENTS_KEY:
            setPayments(JSON.parse(e.newValue) as PaymentRecord[]);
            break;
          case STAFF_KEY:
            setStaff(JSON.parse(e.newValue) as StaffUser[]);
            break;
          case ROLES_KEY:
            setRoles(JSON.parse(e.newValue) as RoleDefinition[]);
            break;
          case NOTIFS_KEY:
            setNotifications(JSON.parse(e.newValue) as NotificationItem[]);
            break;
          case LOGS_KEY:
            setActivityLogs(JSON.parse(e.newValue) as ActivityLog[]);
            break;
          case SETTINGS_KEY:
            setSettings({ ...DEFAULT_SETTINGS, ...(JSON.parse(e.newValue) as Partial<SystemSettings>) });
            break;
        }
      } catch {
        // Ignore malformed cross-tab data
      }
    };
    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, []);

  useEffect(() => saveJson(MENU_KEY, menu), [menu]);
  useEffect(() => saveJson(CATEGORIES_KEY, categories), [categories]);
  useEffect(() => saveJson(ORDERS_KEY, orders), [orders]);
  useEffect(() => saveJson(PAYMENTS_KEY, payments), [payments]);
  useEffect(() => saveJson(STAFF_KEY, staff), [staff]);
  useEffect(() => saveJson(ROLES_KEY, roles), [roles]);
  useEffect(() => saveJson(NOTIFS_KEY, notifications), [notifications]);
  useEffect(() => saveJson(LOGS_KEY, activityLogs), [activityLogs]);
  useEffect(() => saveJson(SETTINGS_KEY, settings), [settings]);

  useEffect(() => saveSession(currentUser), [currentUser]);

  const navigateToScreen = useCallback((screen: AppView) => {
    const targetPath = getScreenPath(screen);
    if (window.location.pathname !== targetPath) {
      window.history.pushState({ screen }, '', targetPath);
    }
    setActiveView(screen);
    setMobileTrayOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const addLog = useCallback((area: ActivityLog['area'], action: string, actorOverride?: string) => {
    const actor = actorOverride ?? currentUser?.name ?? (activeView === 'customer' ? 'Customer' : 'User');
    const entry: ActivityLog = {
      id: `log-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      actor,
      area,
      action,
      createdAt: new Date().toISOString(),
    };
    setActivityLogs((prev) => [entry, ...prev].slice(0, 200));
  }, [activeView, currentUser?.name]);

  const addNotification = useCallback(
    (title: string, message: string, kind: NotificationItem['kind']) => {
      const note: NotificationItem = {
        id: `ntf-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
        title,
        message,
        kind,
        createdAt: new Date().toISOString(),
        read: false,
      };
      setNotifications((prev) => [note, ...prev].slice(0, 100));
    },
    []
  );

  const { trayCount, trayTotal } = useMemo(() => {
    let count = 0;
    let total = 0;
    Object.entries(tray).forEach(([id, qty]) => {
      if (qty <= 0) return;
      const dish = menu.find((m) => m.id === id);
      if (!dish) return;
      count += qty;
      total += dish.price * qty;
    });
    return { trayCount: count, trayTotal: total };
  }, [tray, menu]);

  const handleUpdateTray = (itemId: string, delta: number) => {
    const dish = menu.find((m) => m.id === itemId);
    if (!dish) return;
    setTray((prev) => {
      const current = prev[itemId] || 0;
      const remaining = Math.max(0, dish.initialStock - dish.soldCount - current);
      const nextDelta = delta > 0 ? Math.min(delta, remaining) : delta;
      const nextQty = Math.max(0, current + nextDelta);
      const next = { ...prev };
      if (nextQty === 0) delete next[itemId];
      else next[itemId] = nextQty;
      return next;
    });
  };

  const restoreOrderStock = useCallback((order: Order) => {
    const qtyByItem = new Map<string, number>();
    order.items.forEach((item) => {
      qtyByItem.set(item.itemId, (qtyByItem.get(item.itemId) ?? 0) + item.quantity);
    });
    setMenu((prev) =>
      prev.map((dish) => {
        const restored = qtyByItem.get(dish.id) ?? 0;
        if (restored === 0) return dish;
        const soldCount = Math.max(0, dish.soldCount - restored);
        return {
          ...dish,
          soldCount,
          availableStock: Math.max(0, dish.initialStock - soldCount),
        };
      })
    );
  }, []);

  const handlePlaceOrder = (
    customerName: string,
    phoneNumber: string,
    options?: { initialPaymentStatus?: PaymentStatus; customerEmail?: string; mpesaRefOverride?: string }
  ): Order => {
    const now = new Date().toISOString();
    const paymentStatus: PaymentStatus = options?.initialPaymentStatus ?? 'Confirmed';
    const items = Object.entries(tray)
      .filter(([, qty]) => qty > 0)
      .map(([itemId, qty]) => {
        const dish = menu.find((m) => m.id === itemId)!;
        return {
          itemId: dish.id,
          name: dish.name,
          quantity: qty,
          unitPrice: dish.price,
          ready: false,
        };
      });

    const totalAmount = items.reduce((sum, i) => sum + i.unitPrice * i.quantity, 0);
    const nextTicket =
      orders.length > 0 ? Math.max(...orders.map((o) => o.ticketNumber)) + 1 : 101;
    const cleanName = customerName.trim() || currentUser?.name || 'Diner';
    const phoneMasked = maskPhone(phoneNumber);
    const orderId = `ord-${Date.now().toString(36)}`;

    const newOrder: Order = {
      id: orderId,
      ticketNumber: nextTicket,
      customerName: cleanName,
      customerEmail: options?.customerEmail ?? currentUser?.email,
      phoneMasked,
      items,
      totalAmount,
      paymentMethod: 'M-Pesa',
      paymentStatus,
      orderStatus: 'Preparing',
      createdAt: now,
      readyAt: null,
      pickedUpAt: null,
    };

    const payment: PaymentRecord = {
      id: `pay-${orderId.slice(4)}`,
      orderId,
      ticketNumber: nextTicket,
      customerName: cleanName,
      phoneMasked,
      mpesaRef: options?.mpesaRefOverride || generateMpesaRef(),
      amount: totalAmount,
      method: 'M-Pesa',
      status: paymentStatus,
      createdAt: now,
    };

    setMenu((prev) =>
      prev.map((dish) => {
        const orderedQty = tray[dish.id] || 0;
        if (orderedQty === 0) return dish;
        const soldCount = dish.soldCount + orderedQty;
        const availableStock = Math.max(0, dish.initialStock - soldCount);
        if (availableStock <= settings.lowStockThreshold && dish.availableStock > settings.lowStockThreshold) {
          addNotification(
            `Low Stock: ${dish.name}`,
            `Only ${availableStock} portions remaining.`,
            'stock'
          );
        }
        return { ...dish, soldCount, availableStock };
      })
    );

    setOrders((prev) => [newOrder, ...prev]);
    setPayments((prev) => [payment, ...prev]);
    setTray({});
    addNotification(
      `New Order #${nextTicket}`,
      paymentStatus === 'Pending'
        ? `${cleanName} initiated M-Pesa STK Push (KES ${totalAmount.toLocaleString('en-KE')}).`
        : `${cleanName} paid KES ${totalAmount.toLocaleString('en-KE')} via M-Pesa.`,
      'order'
    );
    addLog('Orders', `Placed order #${nextTicket} (${paymentStatus}, KES ${totalAmount})`, cleanName);
    playChime('ticket');
    return newOrder;
  };

  const handleToggleItemReady = (orderId: string, itemId: string) => {
    setOrders((prev) =>
      prev.map((ord) => {
        if (ord.id !== orderId) return ord;
        return {
          ...ord,
          items: ord.items.map((item) =>
            item.itemId === itemId ? { ...item, ready: !item.ready } : item
          ),
        };
      })
    );
  };

  const handleUpdateOrderStatus = (orderId: string, nextStatus: OrderStatus) => {
    const target = orders.find((o) => o.id === orderId);
    setOrders((prev) =>
      prev.map((ord) => {
        if (ord.id !== orderId) return ord;
        const now = new Date().toISOString();
        return {
          ...ord,
          orderStatus: nextStatus,
          items:
            nextStatus === 'Ready for Pickup' || nextStatus === 'Picked Up'
              ? ord.items.map((i) => ({ ...i, ready: true }))
              : ord.items,
          readyAt: nextStatus === 'Ready for Pickup' ? ord.readyAt ?? now : ord.readyAt,
          pickedUpAt: nextStatus === 'Picked Up' ? now : ord.pickedUpAt,
        };
      })
    );
    if (target) {
      addLog('Kitchen', `Marked order #${target.ticketNumber} as ${nextStatus}`);
      if (nextStatus === 'Ready for Pickup') {
        addNotification(
          `Order #${target.ticketNumber} Ready`,
          `Ready for pickup by ${target.customerName}.`,
          'order'
        );
        playChime('ready');
      }
    }
  };

  const handleDeleteOrder = (orderId: string, restoreStock = false) => {
    const target = orders.find((o) => o.id === orderId);
    if (target && restoreStock) {
      restoreOrderStock(target);
    }
    setOrders((prev) => prev.filter((o) => o.id !== orderId));
    if (target) {
      addLog(
        'Orders',
        `Deleted order #${target.ticketNumber}${restoreStock ? ' (stock restored)' : ''}`
      );
    }
  };

  const handleUpdateOrderPaymentStatus = (orderId: string, status: PaymentStatus) => {
    const targetOrder = orders.find((o) => o.id === orderId);
    setOrders((prev) =>
      prev.map((o) => (o.id === orderId ? { ...o, paymentStatus: status } : o))
    );
    setPayments((prev) =>
      prev.map((p) => (p.orderId === orderId ? { ...p, status } : p))
    );
    if (targetOrder) {
      addNotification(
        `Payment ${status}`,
        `Ticket #${targetOrder.ticketNumber} payment marked ${status}.`,
        'payment'
      );
      addLog('Payments', `Order #${targetOrder.ticketNumber} payment set to ${status}`);
    }
  };

  const handleUpdatePaymentStatus = (
    paymentId: string,
    status: PaymentStatus,
    restoreStock = false
  ) => {
    const target = payments.find((p) => p.id === paymentId);
    setPayments((prev) => prev.map((p) => (p.id === paymentId ? { ...p, status } : p)));
    if (target) {
      setOrders((prev) =>
        prev.map((o) => (o.id === target.orderId ? { ...o, paymentStatus: status } : o))
      );
      if (restoreStock && status === 'Refunded') {
        const order = orders.find((o) => o.id === target.orderId);
        if (order) restoreOrderStock(order);
      }
      addNotification(
        `Payment ${status}`,
        `Ticket #${target.ticketNumber} (${target.mpesaRef}) marked ${status}.`,
        'payment'
      );
      addLog(
        'Payments',
        `Updated payment ${target.mpesaRef} to ${status}${restoreStock && status === 'Refunded' ? ' (stock restored)' : ''}`
      );
    }
  };

  const handleAddMenuItem = (item: Omit<MenuItem, 'id' | 'soldCount' | 'availableStock'>) => {
    const newItem: MenuItem = {
      ...item,
      id: `dish-${Date.now().toString(36)}`,
      soldCount: 0,
      availableStock: item.initialStock,
    };
    setMenu((prev) => [...prev, newItem]);
    addLog('Menu', `Added dish "${item.name}" (${item.category})`);
  };

  const handleUpdateMenuItem = (
    itemId: string,
    updates: Partial<
      Pick<MenuItem, 'name' | 'category' | 'description' | 'price' | 'initialStock' | 'isAvailable' | 'imageUrl'>
    >
  ) => {
    const existing = menu.find((m) => m.id === itemId);
    setMenu((prev) =>
      prev.map((dish) => {
        if (dish.id !== itemId) return dish;
        const initialStock = updates.initialStock ?? dish.initialStock;
        return {
          ...dish,
          ...updates,
          initialStock,
          availableStock: Math.max(0, initialStock - dish.soldCount),
        };
      })
    );
    if (existing) addLog('Menu', `Updated dish "${existing.name}"`);
  };

  const handleDeleteMenuItem = (itemId: string) => {
    const existing = menu.find((m) => m.id === itemId);
    setMenu((prev) => prev.filter((dish) => dish.id !== itemId));
    setTray((prev) => {
      if (!(itemId in prev)) return prev;
      const next = { ...prev };
      delete next[itemId];
      return next;
    });
    if (existing) addLog('Menu', `Deleted dish "${existing.name}"`);
  };

  const handleAddCategory = (name: string) => {
    if (categories.some((c) => c.name.toLowerCase() === name.toLowerCase())) return;
    const cat: Category = {
      id: `cat-${Date.now().toString(36)}`,
      name,
      sortOrder: categories.length + 1,
      isActive: true,
    };
    setCategories((prev) => [...prev, cat]);
    addLog('Menu', `Added category "${name}"`);
  };

  const handleUpdateCategory = (id: string, updates: Partial<Pick<Category, 'name' | 'isActive'>>) => {
    const existing = categories.find((c) => c.id === id);
    setCategories((prev) => prev.map((c) => (c.id === id ? { ...c, ...updates } : c)));
    if (existing && updates.name && updates.name !== existing.name) {
      setMenu((prev) =>
        prev.map((dish) =>
          dish.category === existing.name ? { ...dish, category: updates.name! } : dish
        )
      );
    }
    if (existing) addLog('Menu', `Updated category "${existing.name}"`);
  };

  const handleDeleteCategory = (id: string) => {
    const existing = categories.find((c) => c.id === id);
    setCategories((prev) => prev.filter((c) => c.id !== id));
    if (existing) addLog('Menu', `Deleted category "${existing.name}"`);
  };

  const handleRestockItem = (itemId: string, addQty: number) => {
    const existing = menu.find((m) => m.id === itemId);
    setMenu((prev) =>
      prev.map((dish) => {
        if (dish.id !== itemId) return dish;
        const initialStock = dish.initialStock + addQty;
        return {
          ...dish,
          initialStock,
          availableStock: Math.max(0, initialStock - dish.soldCount),
        };
      })
    );
    if (existing) addLog('Inventory', `Restocked "${existing.name}" (+${addQty})`);
  };

  const handleSetItemStock = (itemId: string, initialStock: number) => {
    setMenu((prev) =>
      prev.map((dish) => {
        if (dish.id !== itemId) return dish;
        return {
          ...dish,
          initialStock,
          availableStock: Math.max(0, initialStock - dish.soldCount),
        };
      })
    );
  };

  const handleResetSoldCounts = () => {
    setMenu((prev) =>
      prev.map((dish) => ({
        ...dish,
        soldCount: 0,
        availableStock: dish.initialStock,
      }))
    );
    addLog('Inventory', 'Reset daily sold counts for all dishes');
  };

  const handleResetMenu = () => {
    setMenu(INITIAL_MENU_ITEMS);
    setCategories(INITIAL_CATEGORIES);
    setTray({});
    addLog('Menu', 'Reset menu and categories to starter defaults');
  };

  const handleAddStaff = (user: Omit<StaffUser, 'id' | 'addedAt'>) => {
    const newUser: StaffUser = {
      ...user,
      id: `staff-${Date.now().toString(36)}`,
      addedAt: new Date().toISOString(),
    };
    setStaff((prev) => {
      const exists = prev.some((s) => s.email.toLowerCase() === user.email.toLowerCase());
      if (exists) {
        return prev.map((s) =>
          s.email.toLowerCase() === user.email.toLowerCase() ? { ...s, ...user } : s
        );
      }
      return [...prev, newUser];
    });
    addLog('Staff', `Added user "${user.name}" (${user.email})`);
  };

  const handleUpdateStaff = (
    id: string,
    updates: Partial<Pick<StaffUser, 'name' | 'email' | 'roleId' | 'active'>>
  ) => {
    const target = staff.find((s) => s.id === id);
    setStaff((prev) => prev.map((s) => (s.id === id ? { ...s, ...updates } : s)));
    if (target) addLog('Staff', `Updated user "${target.name}"`);
  };

  const handleDeleteStaff = (id: string) => {
    const target = staff.find((s) => s.id === id);
    setStaff((prev) => prev.filter((s) => s.id !== id));
    if (target) addLog('Staff', `Removed user "${target.name}"`);
  };

  const handleTogglePermission = (roleId: string, permKey: keyof PermissionSet) => {
    const target = roles.find((r) => r.id === roleId);
    setRoles((prev) =>
      prev.map((r) =>
        r.id === roleId
          ? { ...r, permissions: { ...r.permissions, [permKey]: !r.permissions[permKey] } }
          : r
      )
    );
    if (target) addLog('Roles', `Toggled ${permKey} for role "${target.name}"`);
  };

  const handleAddRole = (name: string, description: string) => {
    const newRole: RoleDefinition = {
      id: `role-${Date.now().toString(36)}`,
      name,
      description: description || 'Custom dining hall role.',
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
    };
    setRoles((prev) => [...prev, newRole]);
    addLog('Roles', `Created role "${name}"`);
  };

  const handleDeleteRole = (roleId: string) => {
    const target = roles.find((r) => r.id === roleId);
    setRoles((prev) => prev.filter((r) => r.id !== roleId));
    if (target) addLog('Roles', `Deleted role "${target.name}"`);
  };

  const handleSaveSettings = (next: SystemSettings) => {
    setSettings(next);
    addLog('Settings', 'Updated system settings');
    addNotification('Settings Updated', 'System configuration changes are now live.', 'system');
  };

  const handlePortalSignIn = ({
    name,
    email,
    role,
  }: {
    name: string;
    email: string;
    role: AppUserRole;
  }) => {
    const session: AuthSession = {
      name,
      email,
      role,
      signedInAt: new Date().toISOString(),
    };
    setCurrentUser(session);
    setAuthError(null);
    setLoginModalOpen(false);
    addLog('Auth', `Signed in to ${role} portal (${email})`, name);
    navigateToScreen(targetPortalForRole(role));
  };

  const handleSignOut = () => {
    const actor = currentUser?.name;
    if (actor) addLog('Auth', 'Signed out', actor);
    setCurrentUser(null);
    setAuthError(null);
    if (activeView !== 'customer') navigateToScreen('customer');
  };

  const hasKitchenAccess =
    Boolean(currentUser) && (currentUser?.role === 'staff' || currentUser?.role === 'admin');
  const hasAdminAccess = Boolean(currentUser) && currentUser?.role === 'admin';

  const kitchenDeniedMsg =
    currentUser && !hasKitchenAccess
      ? `Your account (${currentUser.email}) does not have Kitchen Staff access.`
      : null;
  const adminDeniedMsg =
    currentUser && !hasAdminAccess
      ? `Your account (${currentUser.email}) does not have Admin access.`
      : null;

  const isFullAdminConsole = activeView === 'admin' && hasAdminAccess;

  return (
    <div className="min-h-screen flex flex-col bg-[#F6F9F7] text-[#1B2720]">
      {!isFullAdminConsole && (
        <TopBar
          messName={settings.messName}
          activeView={activeView}
          trayCount={trayCount}
          trayTotal={trayTotal}
          onOpenTray={() => setMobileTrayOpen(true)}
          session={currentUser}
          onOpenLogin={() => {
            setAuthError(null);
            setLoginModalOpen(true);
          }}
          onNavigatePortal={navigateToScreen}
          onSignOut={handleSignOut}
        />
      )}

      <div className="flex-1">
        {activeView === 'customer' && (
          <CustomerView
            menu={menu}
            categories={categories}
            settings={settings}
            tray={tray}
            mobileTrayOpen={mobileTrayOpen}
            onCloseMobileTray={() => setMobileTrayOpen(false)}
            onUpdateTray={handleUpdateTray}
            onClearTray={() => setTray({})}
            onPlaceOrder={handlePlaceOrder}
            onUpdateOrderPaymentStatus={handleUpdateOrderPaymentStatus}
            recentOrders={orders}
            signedInName={currentUser?.name}
            signedInEmail={currentUser?.email}
            onViewMyOrders={currentUser ? () => navigateToScreen('student') : undefined}
          />
        )}

        {activeView === 'student' &&
          (currentUser ? (
            <StudentView
              session={currentUser}
              orders={orders}
              onOrderMore={() => navigateToScreen('customer')}
              onUpdatePaymentStatus={handleUpdateOrderPaymentStatus}
            />
          ) : (
            <LoginGate
              role="student"
              currentSession={currentUser}
              authError={authError}
              onSignIn={handlePortalSignIn}
              onCancel={() => navigateToScreen('customer')}
              onSignOut={handleSignOut}
            />
          ))}

        {activeView === 'kitchen' &&
          (hasKitchenAccess ? (
            <KitchenView
              orders={orders}
              onToggleItemReady={handleToggleItemReady}
              onUpdateStatus={handleUpdateOrderStatus}
            />
          ) : (
            <LoginGate
              role="staff"
              currentSession={currentUser}
              accessDeniedMessage={kitchenDeniedMsg}
              authError={authError}
              onSignIn={handlePortalSignIn}
              onCancel={() => navigateToScreen('customer')}
              onSignOut={handleSignOut}
            />
          ))}

        {activeView === 'admin' &&
          (hasAdminAccess && currentUser ? (
            <AdminView
              adminName={currentUser.name}
              menu={menu}
              categories={categories}
              orders={orders}
              payments={payments}
              staff={staff}
              roles={roles}
              notifications={notifications}
              activityLogs={activityLogs}
              settings={settings}
              onNavigatePortal={navigateToScreen}
              onLogout={handleSignOut}
              onAddMenuItem={handleAddMenuItem}
              onUpdateMenuItem={handleUpdateMenuItem}
              onDeleteMenuItem={handleDeleteMenuItem}
              onAddCategory={handleAddCategory}
              onUpdateCategory={handleUpdateCategory}
              onDeleteCategory={handleDeleteCategory}
              onResetMenu={handleResetMenu}
              onToggleOrderItemReady={handleToggleItemReady}
              onUpdateOrderStatus={handleUpdateOrderStatus}
              onDeleteOrder={handleDeleteOrder}
              onUpdatePaymentStatus={handleUpdatePaymentStatus}
              onRestockItem={handleRestockItem}
              onSetItemStock={handleSetItemStock}
              onResetSoldCounts={handleResetSoldCounts}
              onAddStaff={handleAddStaff}
              onUpdateStaff={handleUpdateStaff}
              onDeleteStaff={handleDeleteStaff}
              onTogglePermission={handleTogglePermission}
              onAddRole={handleAddRole}
              onDeleteRole={handleDeleteRole}
              onMarkNotificationRead={(id) =>
                setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, read: true } : n)))
              }
              onMarkAllNotificationsRead={() =>
                setNotifications((prev) => prev.map((n) => ({ ...n, read: true })))
              }
              onClearNotifications={() => setNotifications([])}
              onClearLogs={() => setActivityLogs([])}
              onSaveSettings={handleSaveSettings}
            />
          ) : (
            <LoginGate
              role="admin"
              currentSession={currentUser}
              accessDeniedMessage={adminDeniedMsg}
              authError={authError}
              onSignIn={handlePortalSignIn}
              onCancel={() => navigateToScreen('customer')}
              onSignOut={handleSignOut}
            />
          ))}
      </div>

      <LoginModal
        open={loginModalOpen}
        currentSession={currentUser}
        authError={authError}
        onSignIn={handlePortalSignIn}
        onClose={() => {
          setLoginModalOpen(false);
          setAuthError(null);
        }}
        onSignOut={handleSignOut}
      />
    </div>
  );
}
