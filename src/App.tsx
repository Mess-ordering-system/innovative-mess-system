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
  StudentAccount,
  SystemSettings,
} from './types';
import { hashPassword, portalRoleForRoleId, verifyPassword } from './utils/auth';
import { playChime } from './utils/format';

const MENU_KEY = 'innovative_mess_menu_v1';
const CATEGORIES_KEY = 'innovative_mess_categories_v1';
const ORDERS_KEY = 'innovative_mess_orders_v1';
const PAYMENTS_KEY = 'innovative_mess_payments_v1';
const STAFF_KEY = 'innovative_mess_staff_v1';
const STUDENTS_KEY = 'innovative_mess_students_v1';
const ROLES_KEY = 'innovative_mess_roles_v1';
const NOTIFS_KEY = 'innovative_mess_notifications_v1';
const LOGS_KEY = 'innovative_mess_logs_v1';
const SETTINGS_KEY = 'innovative_mess_settings_v1';
const SESSION_KEY = 'innovative_mess_session_v1';
const HAS_SIGNED_IN_KEY = 'innovative_mess_has_signed_in_v1';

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
  const [students, setStudents] = useState<StudentAccount[]>(() =>
    loadJson<StudentAccount[]>(STUDENTS_KEY, [])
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
  const [hasEverSignedIn, setHasEverSignedIn] = useState<boolean>(() => {
    try {
      return localStorage.getItem(HAS_SIGNED_IN_KEY) === 'true' || Boolean(loadSession());
    } catch {
      return false;
    }
  });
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
          case STUDENTS_KEY:
            setStudents(JSON.parse(e.newValue) as StudentAccount[]);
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
  useEffect(() => saveJson(STUDENTS_KEY, students), [students]);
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

  const handleAddStaff = async (user: {
    name: string;
    email: string;
    roleId: string;
    active: boolean;
    password: string;
  }): Promise<string | null> => {
    const cleanEmail = user.email.trim().toLowerCase();
    const cleanName = user.name.trim();
    if (!cleanName || !cleanEmail) return 'Name and email are required.';
    if (user.password.length < 6) return 'Password must be at least 6 characters.';
    if (portalRoleForRoleId(roles, user.roleId) === 'student') {
      return 'Student accounts are created via public sign up. Choose a staff or admin role.';
    }
    if (staff.some((s) => s.email.toLowerCase() === cleanEmail)) {
      return 'A staff or admin account with this email already exists.';
    }
    if (students.some((s) => s.email.toLowerCase() === cleanEmail)) {
      return 'This email is already registered to a student account.';
    }

    const { hash, salt } = await hashPassword(user.password);
    const newUser: StaffUser = {
      id: `staff-${Date.now().toString(36)}`,
      name: cleanName,
      email: cleanEmail,
      roleId: user.roleId,
      active: user.active,
      addedAt: new Date().toISOString(),
      passwordHash: hash,
      passwordSalt: salt,
    };
    setStaff((prev) => [...prev, newUser]);
    const assignedRole = roles.find((r) => r.id === user.roleId)?.name ?? user.roleId;
    addLog('Staff', `Created account "${cleanName}" (${cleanEmail}, role: ${assignedRole})`);
    return null;
  };

  const handleUpdateStaff = async (
    id: string,
    updates: {
      name?: string;
      email?: string;
      roleId?: string;
      active?: boolean;
      password?: string;
    }
  ): Promise<string | null> => {
    const target = staff.find((s) => s.id === id);
    if (!target) return 'Account not found.';

    const nextEmail = (updates.email ?? target.email).trim().toLowerCase();
    const nextRoleId = updates.roleId ?? target.roleId;
    const nextActive = updates.active ?? target.active;

    if (portalRoleForRoleId(roles, nextRoleId) === 'student') {
      return 'Choose a staff or admin role for dashboard accounts.';
    }
    if (
      staff.some((s) => s.id !== id && s.email.toLowerCase() === nextEmail) ||
      students.some((s) => s.email.toLowerCase() === nextEmail)
    ) {
      return 'Another account already uses this email address.';
    }
    if (updates.password !== undefined && updates.password.length > 0 && updates.password.length < 6) {
      return 'New password must be at least 6 characters.';
    }

    const wasActiveAdmin =
      target.active && portalRoleForRoleId(roles, target.roleId) === 'admin';
    const remainsActiveAdmin =
      nextActive && portalRoleForRoleId(roles, nextRoleId) === 'admin';
    if (wasActiveAdmin && !remainsActiveAdmin) {
      const otherActiveAdmins = staff.filter(
        (s) => s.id !== id && s.active && portalRoleForRoleId(roles, s.roleId) === 'admin'
      );
      if (otherActiveAdmins.length === 0) {
        return 'At least one active Administrator account is required.';
      }
    }

    let passwordFields: { passwordHash?: string; passwordSalt?: string } = {};
    if (updates.password && updates.password.length >= 6) {
      const { hash, salt } = await hashPassword(updates.password);
      passwordFields = { passwordHash: hash, passwordSalt: salt };
    }

    setStaff((prev) =>
      prev.map((s) =>
        s.id === id
          ? {
              ...s,
              name: updates.name?.trim() || s.name,
              email: nextEmail,
              roleId: nextRoleId,
              active: nextActive,
              ...passwordFields,
            }
          : s
      )
    );
    addLog(
      'Staff',
      `Updated user "${updates.name?.trim() || target.name}"${updates.password ? ' (password reset)' : ''}`
    );
    return null;
  };

  const handleDeleteStaff = (id: string) => {
    const target = staff.find((s) => s.id === id);
    if (!target) return;
    if (target.active && portalRoleForRoleId(roles, target.roleId) === 'admin') {
      const otherActiveAdmins = staff.filter(
        (s) => s.id !== id && s.active && portalRoleForRoleId(roles, s.roleId) === 'admin'
      );
      if (otherActiveAdmins.length === 0) {
        return;
      }
    }
    setStaff((prev) => prev.filter((s) => s.id !== id));
    addLog('Staff', `Removed user "${target.name}"`);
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
      portalRole: 'staff',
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

  const primaryAdmin = useMemo(
    () =>
      staff.find(
        (s) => s.active && portalRoleForRoleId(roles, s.roleId) === 'admin'
      ) ?? null,
    [staff, roles]
  );

  const adminNeedsSetup = useMemo(
    () =>
      Boolean(
        primaryAdmin &&
          !staff.some(
            (s) =>
              s.active &&
              portalRoleForRoleId(roles, s.roleId) === 'admin' &&
              Boolean(s.passwordHash && s.passwordSalt)
          )
      ),
    [primaryAdmin, staff, roles]
  );

  const completeSignIn = (session: AuthSession) => {
    setCurrentUser(session);
    setHasEverSignedIn(true);
    try {
      localStorage.setItem(HAS_SIGNED_IN_KEY, 'true');
    } catch {
      // Ignore storage issues
    }
    setAuthError(null);
    setLoginModalOpen(false);
    addLog('Auth', `Signed in as ${session.role} (${session.email})`, session.name);
    navigateToScreen(targetPortalForRole(session.role));
  };

  const handleUnifiedSignIn = async ({
    email,
    password,
  }: {
    email: string;
    password: string;
  }): Promise<string | null> => {
    const cleanEmail = email.trim().toLowerCase();

    const staffAccount = staff.find((s) => s.email.toLowerCase() === cleanEmail);
    if (staffAccount) {
      if (!staffAccount.active) {
        return 'This account has been deactivated. Contact an administrator.';
      }
      if (!staffAccount.passwordHash || !staffAccount.passwordSalt) {
        if (adminNeedsSetup && primaryAdmin?.id === staffAccount.id) {
          return handleClaimPrimaryAdmin(password);
        }
        return 'No password has been set for this account yet. Ask an administrator to set one.';
      }
      const ok = await verifyPassword(
        password,
        staffAccount.passwordHash,
        staffAccount.passwordSalt
      );
      if (!ok) {
        return 'Invalid email or password.';
      }
      const role = portalRoleForRoleId(roles, staffAccount.roleId);
      completeSignIn({
        name: staffAccount.name,
        email: staffAccount.email,
        role,
        signedInAt: new Date().toISOString(),
      });
      return null;
    }

    const studentAccount = students.find((s) => s.email.toLowerCase() === cleanEmail);
    if (studentAccount) {
      const ok = await verifyPassword(
        password,
        studentAccount.passwordHash,
        studentAccount.passwordSalt
      );
      if (!ok) {
        return 'Invalid email or password.';
      }
      completeSignIn({
        name: studentAccount.name,
        email: studentAccount.email,
        role: 'student',
        signedInAt: new Date().toISOString(),
      });
      return null;
    }

    return 'Invalid email or password.';
  };

  const handlePublicSignUp = async ({
    name,
    email,
    password,
  }: {
    name: string;
    email: string;
    password: string;
  }): Promise<string | null> => {
    const cleanName = name.trim();
    const cleanEmail = email.trim().toLowerCase();

    if (!cleanName) return 'Please enter your full name.';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      return 'Please enter a valid email address.';
    }
    if (password.length < 6) {
      return 'Password must be at least 6 characters.';
    }
    if (
      staff.some((s) => s.email.toLowerCase() === cleanEmail) ||
      students.some((s) => s.email.toLowerCase() === cleanEmail)
    ) {
      return 'An account with this email already exists.';
    }

    const { hash, salt } = await hashPassword(password);
    const newStudent: StudentAccount = {
      id: `stu-${Date.now().toString(36)}`,
      name: cleanName,
      email: cleanEmail,
      passwordHash: hash,
      passwordSalt: salt,
      createdAt: new Date().toISOString(),
    };
    setStudents((prev) => [...prev, newStudent]);
    addLog('Auth', `Registered student account (${cleanEmail})`, cleanName);
    completeSignIn({
      name: newStudent.name,
      email: newStudent.email,
      role: 'student',
      signedInAt: new Date().toISOString(),
    });
    return null;
  };

  const handleClaimPrimaryAdmin = async (password: string): Promise<string | null> => {
    if (!adminNeedsSetup || !primaryAdmin) {
      return 'Primary admin password has already been configured. Please sign in.';
    }
    if (password.length < 6) {
      return 'Password must be at least 6 characters.';
    }
    const { hash, salt } = await hashPassword(password);
    setStaff((prev) =>
      prev.map((s) =>
        s.id === primaryAdmin.id
          ? { ...s, passwordHash: hash, passwordSalt: salt }
          : s
      )
    );
    addLog('Auth', `Activated primary admin account (${primaryAdmin.email})`, primaryAdmin.name);
    completeSignIn({
      name: primaryAdmin.name,
      email: primaryAdmin.email,
      role: 'admin',
      signedInAt: new Date().toISOString(),
    });
    return null;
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
          hasEverSignedIn={hasEverSignedIn}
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
              currentSession={currentUser}
              hasEverSignedIn={hasEverSignedIn}
              authError={authError}
              primaryAdminEmail={primaryAdmin?.email}
              adminNeedsSetup={adminNeedsSetup}
              onSignIn={handleUnifiedSignIn}
              onSignUp={handlePublicSignUp}
              onClaimPrimaryAdmin={handleClaimPrimaryAdmin}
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
              currentSession={currentUser}
              hasEverSignedIn={hasEverSignedIn}
              accessDeniedMessage={kitchenDeniedMsg}
              authError={authError}
              primaryAdminEmail={primaryAdmin?.email}
              adminNeedsSetup={adminNeedsSetup}
              onSignIn={handleUnifiedSignIn}
              onSignUp={handlePublicSignUp}
              onClaimPrimaryAdmin={handleClaimPrimaryAdmin}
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
              currentSession={currentUser}
              hasEverSignedIn={hasEverSignedIn}
              accessDeniedMessage={adminDeniedMsg}
              authError={authError}
              primaryAdminEmail={primaryAdmin?.email}
              adminNeedsSetup={adminNeedsSetup}
              onSignIn={handleUnifiedSignIn}
              onSignUp={handlePublicSignUp}
              onClaimPrimaryAdmin={handleClaimPrimaryAdmin}
              onCancel={() => navigateToScreen('customer')}
              onSignOut={handleSignOut}
            />
          ))}
      </div>

      <LoginModal
        open={loginModalOpen}
        currentSession={currentUser}
        hasEverSignedIn={hasEverSignedIn}
        authError={authError}
        primaryAdminEmail={primaryAdmin?.email}
        adminNeedsSetup={adminNeedsSetup}
        onSignIn={handleUnifiedSignIn}
        onSignUp={handlePublicSignUp}
        onClaimPrimaryAdmin={handleClaimPrimaryAdmin}
        onClose={() => {
          setLoginModalOpen(false);
          setAuthError(null);
        }}
        onSignOut={handleSignOut}
      />
    </div>
  );
}
