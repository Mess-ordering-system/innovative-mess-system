import { useEffect, useMemo, useState, type ComponentType } from 'react';
import {
  BarChart3,
  Bell,
  Boxes,
  Check,
  ChefHat,
  CreditCard,
  History,
  LayoutDashboard,
  LogOut,
  Menu as MenuIcon,
  Plus,
  Search,
  Settings,
  Shield,
  ShoppingBag,
  Store,
  UserCog,
  Users,
  Utensils,
  UtensilsCrossed,
} from 'lucide-react';
import type {
  ActivityLog,
  AdminSectionId,
  AppView,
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
} from '../types';
import { formatCurrency, formatElapsed, formatTime } from '../utils/format';
import { Modal } from './Modal';
import { ActivityLogsPanel } from './admin/ActivityLogsPanel';
import { ConfirmDialog } from './admin/ConfirmDialog';
import { CustomersPanel } from './admin/CustomersPanel';
import { DishModal } from './admin/DishModal';
import { InventoryPanel } from './admin/InventoryPanel';
import { NotificationsPanel } from './admin/NotificationsPanel';
import { ReportsPanel } from './admin/ReportsPanel';
import { RolesPanel } from './admin/RolesPanel';
import { SettingsPanel } from './admin/SettingsPanel';
import { StaffPanel } from './admin/StaffPanel';

interface AdminViewProps {
  adminName: string;
  dailySummary: {
    paid_orders: number;
    sales_kes: number;
    late_paid_waiting: number;
  } | null;
  dailySummaryLoading: boolean;
  dailySummaryError: string | null;
  menu: MenuItem[];
  categories: Category[];
  orders: Order[];
  payments: PaymentRecord[];
  staff: StaffUser[];
  roles: RoleDefinition[];
  notifications: NotificationItem[];
  activityLogs: ActivityLog[];
  settings: SystemSettings;
  onNavigatePortal: (view: AppView) => void;
  onLogout: () => void;
  // Menu & Categories
  onAddMenuItem: (item: Omit<MenuItem, 'id' | 'soldCount' | 'availableStock'>) => void;
  onUpdateMenuItem: (
    itemId: string,
    updates: Partial<
      Pick<MenuItem, 'name' | 'category' | 'description' | 'price' | 'initialStock' | 'isAvailable' | 'imageUrl'>
    >
  ) => void;
  onToggleSoldOut: (itemId: string) => Promise<void>;
  onDeleteMenuItem: (itemId: string) => void;
  onAddCategory: (name: string) => void;
  onUpdateCategory: (id: string, updates: Partial<Pick<Category, 'name' | 'isActive'>>) => void;
  onDeleteCategory: (id: string) => void;
  onResetMenu: () => void;
  // Orders & Kitchen
  onToggleOrderItemReady: (orderId: string, itemId: string) => void;
  onUpdateOrderStatus: (orderId: string, nextStatus: OrderStatus) => void;
  onDeleteOrder: (orderId: string, restoreStock: boolean) => void;
  // Payments
  onUpdatePaymentStatus: (paymentId: string, status: PaymentStatus, restoreStock?: boolean) => void;
  // Inventory
  onRestockItem: (itemId: string, addQty: number) => void;
  onSetItemStock: (itemId: string, initialStock: number) => void;
  onResetSoldCounts: () => void;
  // Staff
  onAddStaff: (user: Omit<StaffUser, 'id' | 'addedAt'>) => void;
  onUpdateStaff: (id: string, updates: Partial<Pick<StaffUser, 'name' | 'email' | 'roleId' | 'active'>>) => void;
  onDeleteStaff: (id: string) => void;
  // Roles
  onTogglePermission: (roleId: string, permKey: keyof PermissionSet) => void;
  onAddRole: (name: string, description: string) => void;
  onDeleteRole: (roleId: string) => void;
  // Notifications & Logs & Settings
  onMarkNotificationRead: (id: string) => void;
  onMarkAllNotificationsRead: () => void;
  onClearNotifications: () => void;
  onClearLogs: () => void;
  onSaveSettings: (next: SystemSettings) => void;
}

interface NavItem {
  id: AdminSectionId;
  label: string;
  icon: ComponentType<{ className?: string }>;
}

const PRIMARY_NAV: NavItem[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'menu', label: 'Menu & Categories', icon: UtensilsCrossed },
  { id: 'orders', label: 'Orders', icon: ShoppingBag },
  { id: 'payments', label: 'Payments', icon: CreditCard },
  { id: 'inventory', label: 'Inventory', icon: Boxes },
  { id: 'staff', label: 'Staff', icon: UserCog },
  { id: 'customers', label: 'Customers', icon: Users },
  { id: 'reports', label: 'Reports', icon: BarChart3 },
];

const SYSTEM_NAV: NavItem[] = [
  { id: 'notifications', label: 'Notifications', icon: Bell },
  { id: 'roles', label: 'Roles & Permissions', icon: Shield },
  { id: 'logs', label: 'Activity Logs', icon: History },
  { id: 'settings', label: 'Settings', icon: Settings },
];

const ALL_SECTIONS: AdminSectionId[] = [
  'dashboard',
  'menu',
  'orders',
  'payments',
  'inventory',
  'staff',
  'customers',
  'reports',
  'notifications',
  'roles',
  'logs',
  'settings',
];

const PAGE_TITLES: Record<AdminSectionId, string> = {
  dashboard: 'Dashboard',
  menu: 'Menu & Categories',
  orders: 'Orders',
  payments: 'Payments',
  kitchen: 'Orders',
  staff: 'Staff',
  customers: 'Customers',
  reports: 'Reports',
  inventory: 'Inventory',
  notifications: 'Notifications',
  roles: 'Roles & Permissions',
  logs: 'Activity Logs',
  settings: 'Settings',
};

function readInitialSection(): AdminSectionId {
  const hash = window.location.hash.replace(/^#/, '').toLowerCase();
  if ((ALL_SECTIONS as string[]).includes(hash)) {
    return hash as AdminSectionId;
  }
  return 'dashboard';
}

function DishThumb({ src, alt }: { src: string; alt: string }) {
  const [broken, setBroken] = useState(false);

  useEffect(() => {
    setBroken(false);
  }, [src]);

  if (!src || broken) {
    return (
      <div className="w-11 h-9 rounded-md bg-[#F0F5F2] border border-[#E2ECE6] flex items-center justify-center shrink-0 text-[#7E9688]">
        <Utensils className="w-3.5 h-3.5" aria-hidden="true" />
      </div>
    );
  }
  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setBroken(true)}
      className="w-11 h-9 rounded-md object-cover border border-[#E2ECE6] shrink-0 bg-[#F0F5F2]"
    />
  );
}

function paymentStatusTextClass(status: PaymentStatus): string {
  switch (status) {
    case 'Confirmed':
      return 'text-[#188043]';
    case 'Pending':
      return 'text-[#8E5611]';
    case 'Failed':
      return 'text-[#B43E32]';
    case 'Refunded':
      return 'text-[#64756B]';
  }
}

export function AdminView(props: AdminViewProps) {
  const {
    adminName,
    menu,
    categories,
    orders,
    payments,
    staff,
    roles,
    notifications,
    activityLogs,
    settings,
    onNavigatePortal,
    onLogout,
  } = props;

  const [section, setSection] = useState<AdminSectionId>(() => readInitialSection());
  const [sidebarOpen, setSidebarOpen] = useState(false);

  // Sync URL hash for smooth browser Back/Forward inside Admin
  useEffect(() => {
    const syncHash = () => setSection(readInitialSection());
    window.addEventListener('hashchange', syncHash);
    window.addEventListener('popstate', syncHash);
    return () => {
      window.removeEventListener('hashchange', syncHash);
      window.removeEventListener('popstate', syncHash);
    };
  }, []);

  // Menu & Categories state (both always visible on Menu page — nothing hidden)
  const [menuSearch, setMenuSearch] = useState('');
  const [menuCategoryFilter, setMenuCategoryFilter] = useState<string>('All');
  const [dishModalOpen, setDishModalOpen] = useState(false);
  const [editingDish, setEditingDish] = useState<MenuItem | null>(null);
  const [newCategoryName, setNewCategoryName] = useState('');
  const [editingCatId, setEditingCatId] = useState<string | null>(null);
  const [editingCatName, setEditingCatName] = useState('');
  const [soldOutBusyId, setSoldOutBusyId] = useState<string | null>(null);
  const [soldOutError, setSoldOutError] = useState<string | null>(null);

  // Orders, Payments & Delete Confirm state
  const [orderStatusFilter, setOrderStatusFilter] = useState<'All' | OrderStatus>('All');
  const [orderSearch, setOrderSearch] = useState('');
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null);
  const [paymentStatusFilter, setPaymentStatusFilter] = useState<'All' | PaymentStatus>('All');
  const [paymentSearch, setPaymentSearch] = useState('');
  const [confirmDelete, setConfirmDelete] = useState<{
    kind: 'dish' | 'category' | 'order' | 'refund';
    id: string;
    label: string;
  } | null>(null);

  const unreadCount = notifications.filter((n) => !n.read).length;
  const selectedOrder = useMemo(
    () => orders.find((o) => o.id === selectedOrderId) ?? null,
    [orders, selectedOrderId]
  );

  const stats = useMemo(() => {
    const revenue = payments
      .filter((p) => p.status === 'Confirmed')
      .reduce((sum, p) => sum + p.amount, 0);
    const preparing = orders.filter((o) => o.orderStatus === 'Preparing').length;
    const ready = orders.filter((o) => o.orderStatus === 'Ready for Pickup').length;
    const pickedUp = orders.filter((o) => o.orderStatus === 'Picked Up').length;
    const mealsSold = orders.reduce(
      (sum, o) => sum + o.items.reduce((s, i) => s + i.quantity, 0),
      0
    );
    const lowStock = menu.filter(
      (m) => Math.max(0, m.initialStock - m.soldCount) <= settings.lowStockThreshold
    ).length;

    const categoryTotals = new Map<string, number>();
    orders.forEach((ord) => {
      ord.items.forEach((line) => {
        const dish = menu.find((m) => m.id === line.itemId);
        const cat = dish?.category ?? 'Other';
        categoryTotals.set(cat, (categoryTotals.get(cat) ?? 0) + (line.unitPrice ?? line.price) * line.quantity);
      });
    });
    const revenueByCategory = Array.from(categoryTotals.entries()).sort((a, b) => b[1] - a[1]);
    const maxCatRev = Math.max(1, ...revenueByCategory.map(([, rev]) => rev));

    return {
      revenue,
      preparing,
      ready,
      pickedUp,
      mealsSold,
      lowStock,
      revenueByCategory,
      maxCatRev,
    };
  }, [orders, payments, menu, settings.lowStockThreshold]);

  const filteredMenu = useMemo(() => {
    const q = menuSearch.trim().toLowerCase();
    return menu.filter((item) => {
      if (menuCategoryFilter !== 'All' && item.category !== menuCategoryFilter) return false;
      if (
        q &&
        !item.name.toLowerCase().includes(q) &&
        !item.description.toLowerCase().includes(q) &&
        !item.category.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [menu, menuSearch, menuCategoryFilter]);

  const filteredOrders = useMemo(() => {
    const q = orderSearch.trim().toLowerCase();
    return orders.filter((o) => {
      if (orderStatusFilter !== 'All' && o.orderStatus !== orderStatusFilter) return false;
      if (q && !String(o.ticketNumber).includes(q) && !o.customerName.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [orders, orderStatusFilter, orderSearch]);

  const filteredPayments = useMemo(() => {
    const q = paymentSearch.trim().toLowerCase();
    return payments.filter((p) => {
      if (paymentStatusFilter !== 'All' && p.status !== paymentStatusFilter) return false;
      if (
        q &&
        !p.mpesaRef.toLowerCase().includes(q) &&
        !p.customerName.toLowerCase().includes(q) &&
        !String(p.ticketNumber).includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [payments, paymentStatusFilter, paymentSearch]);

  const selectSection = (id: AdminSectionId) => {
    setSection(id);
    setSidebarOpen(false);
    const nextHash = id === 'dashboard' ? '' : `#${id}`;
    const nextUrl = `/admin${nextHash}`;
    if (window.location.pathname + window.location.hash !== nextUrl) {
      window.history.pushState({ screen: 'admin', section: id }, '', nextUrl);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openNewDish = () => {
    setEditingDish(null);
    setDishModalOpen(true);
  };

  const openEditDish = (item: MenuItem) => {
    setEditingDish(item);
    setDishModalOpen(true);
  };

  const handleSaveDish = (
    payload: {
      name: string;
      category: string;
      description: string;
      price: number;
      initialStock: number;
      isAvailable: boolean;
      imageUrl: string;
    },
    editingId: string | null
  ) => {
    if (editingId) props.onUpdateMenuItem(editingId, payload);
    else props.onAddMenuItem(payload);
  };

  const handleConfirmDelete = (restoreStock: boolean) => {
    if (!confirmDelete) return;
    if (confirmDelete.kind === 'dish') props.onDeleteMenuItem(confirmDelete.id);
    if (confirmDelete.kind === 'category') props.onDeleteCategory(confirmDelete.id);
    if (confirmDelete.kind === 'order') {
      props.onDeleteOrder(confirmDelete.id, restoreStock);
      if (selectedOrderId === confirmDelete.id) setSelectedOrderId(null);
    }
    if (confirmDelete.kind === 'refund') {
      props.onUpdatePaymentStatus(confirmDelete.id, 'Refunded', restoreStock);
    }
    setConfirmDelete(null);
  };

  const handleToggleSoldOut = async (itemId: string) => {
    setSoldOutBusyId(itemId);
    setSoldOutError(null);
    try {
      await props.onToggleSoldOut(itemId);
    } catch (error) {
      setSoldOutError(error instanceof Error ? error.message : 'Could not update sold-out status.');
    } finally {
      setSoldOutBusyId(null);
    }
  };

  const totalOrdersForBar = Math.max(1, orders.length);

  const renderNavItem = (item: NavItem) => {
    const Icon = item.icon;
    const active = section === item.id || (item.id === 'orders' && section === 'kitchen');
    const count =
      item.id === 'notifications'
        ? unreadCount
        : item.id === 'inventory'
          ? stats.lowStock
          : 0;

    return (
      <button
        key={item.id}
        type="button"
        onClick={() => selectSection(item.id)}
        aria-current={active ? 'page' : undefined}
        className={`w-full flex items-center justify-between gap-2.5 px-3 py-2.5 text-left text-sm rounded-lg transition-colors cursor-pointer ${
          active
            ? 'bg-[#1E964F] text-white font-semibold'
            : 'text-[#D3E5DA] hover:bg-white/10 hover:text-white font-medium'
        }`}
      >
        <span className="flex items-center gap-2.5 min-w-0">
          <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span className="truncate">{item.label}</span>
        </span>
        {count > 0 && (
          <span
            className={`text-xs font-mono font-bold tabular-nums shrink-0 ${
              active ? 'text-white' : item.id === 'inventory' ? 'text-[#F0D897]' : 'text-[#8CE0AC]'
            }`}
          >
            {count}
          </span>
        )}
      </button>
    );
  };

  const renderSidebar = () => (
    <div className="flex flex-col h-full bg-[#13261C] text-white">
      <div className="px-5 h-16 flex items-center justify-between border-b border-white/10 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-[#1E964F] flex items-center justify-center shrink-0">
            <UtensilsCrossed className="w-4 h-4 text-white" aria-hidden="true" />
          </div>
          <span className="font-display text-sm font-bold truncate">{settings.messName}</span>
        </div>
        <button
          type="button"
          aria-label="Close navigation"
          onClick={() => setSidebarOpen(false)}
          className="lg:hidden px-2 py-1 text-xs font-medium text-[#CBE0D4] hover:text-white hover:bg-white/10 rounded-md cursor-pointer"
        >
          Close
        </button>
      </div>

      {/* Single flat, fully visible navigation list — nothing hidden */}
      <nav aria-label="Admin Navigation" className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
        {PRIMARY_NAV.map(renderNavItem)}

        <div className="my-3 border-t border-white/10" aria-hidden="true" />

        {SYSTEM_NAV.map(renderNavItem)}
      </nav>

      {/* Always-visible portal links & labeled Sign Out */}
      <div className="p-3 border-t border-white/10 shrink-0 space-y-1">
        <button
          type="button"
          onClick={() => onNavigatePortal('customer')}
          className="w-full flex items-center gap-2.5 px-3 py-2 text-left text-xs font-medium text-[#CBE0D4] hover:bg-white/10 hover:text-white rounded-lg transition-colors cursor-pointer"
        >
          <Store className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>Customer Menu</span>
        </button>
        <button
          type="button"
          onClick={() => onNavigatePortal('kitchen')}
          className="w-full flex items-center gap-2.5 px-3 py-2 text-left text-xs font-medium text-[#CBE0D4] hover:bg-white/10 hover:text-white rounded-lg transition-colors cursor-pointer"
        >
          <ChefHat className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>Kitchen Display</span>
        </button>
        <div className="pt-2 mt-1 border-t border-white/10">
          <p className="px-3 pb-1.5 text-xs text-[#9EC0AC] truncate">{adminName}</p>
          <button
            type="button"
            onClick={onLogout}
            className="w-full flex items-center gap-2.5 px-3 py-2 text-left text-sm font-semibold text-[#F6D6D2] hover:text-white hover:bg-[#B43E32]/40 rounded-lg transition-colors cursor-pointer"
          >
            <LogOut className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Sign Out</span>
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[#F6F9F7]">
      <aside className="hidden lg:block w-60 shrink-0 sticky top-0 h-screen">{renderSidebar()}</aside>

      {sidebarOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Admin Navigation"
          className="fixed inset-0 z-50 lg:hidden flex bg-[#0A1811]/55 backdrop-blur-[2px]"
        >
          <div className="w-64 max-w-[85vw] h-full shadow-2xl">{renderSidebar()}</div>
          <button
            type="button"
            aria-label="Close navigation"
            className="flex-1 cursor-default"
            onClick={() => setSidebarOpen(false)}
          />
        </div>
      )}

      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 h-16 bg-white border-b border-[#DCE8E0] px-4 sm:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border border-[#DCE8E0] text-[#1B2720] hover:bg-[#F3F7F4] cursor-pointer shrink-0"
            >
              <MenuIcon className="w-4 h-4" aria-hidden="true" />
              <span>Menu</span>
            </button>
            <h1 className="font-display text-lg font-bold text-[#1B2720] truncate">
              {PAGE_TITLES[section]}
            </h1>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() =>
                props.onSaveSettings({ ...settings, orderingOpen: !settings.orderingOpen })
              }
              className={`px-3 py-2 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap cursor-pointer ${
                settings.orderingOpen
                  ? 'bg-[#EBF6EF] border-[#C5E0D0] text-[#188043] hover:bg-[#DCEFE3]'
                  : 'bg-[#FBF6EC] border-[#EADBBF] text-[#8E5611] hover:bg-[#F5EAD5]'
              }`}
            >
              {settings.orderingOpen ? 'Ordering Open' : 'Ordering Paused'}
            </button>

            {(section === 'dashboard' || section === 'menu') && (
              <button
                type="button"
                onClick={openNewDish}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#188043] hover:bg-[#146B38] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Add Dish</span>
              </button>
            )}
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-8 max-w-[1200px] w-full mx-auto space-y-6">
          {/* Dashboard */}
          {section === 'dashboard' && (
            <div className="space-y-6">
              <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                {[
                  {
                    label: 'Paid Orders',
                    value: props.dailySummaryLoading
                      ? 'Loading…'
                      : String(props.dailySummary?.paid_orders ?? 0),
                    target: 'orders' as AdminSectionId,
                    accent: false,
                  },
                  {
                    label: 'Sales KES',
                    value: props.dailySummaryLoading
                      ? 'Loading…'
                      : formatCurrency(props.dailySummary?.sales_kes ?? 0),
                    target: 'payments' as AdminSectionId,
                    accent: false,
                  },
                  {
                    label: 'Late Payments',
                    value: props.dailySummaryLoading
                      ? 'Loading…'
                      : String(props.dailySummary?.late_paid_waiting ?? 0),
                    target: 'orders' as AdminSectionId,
                    accent: (props.dailySummary?.late_paid_waiting ?? 0) > 0,
                  },
                  {
                    label: 'Low Stock',
                    value: stats.lowStock > 0 ? `${stats.lowStock} items` : 'All OK',
                    target: 'inventory' as AdminSectionId,
                    accent: stats.lowStock > 0,
                  },
                ].map((kpi) => (
                  <button
                    key={kpi.label}
                    type="button"
                    onClick={() => selectSection(kpi.target)}
                    className="bg-white rounded-xl border border-[#DCE8E0] hover:border-[#9ECBAE] p-5 text-left transition-colors cursor-pointer"
                  >
                    <p className="text-xs font-medium text-[#64756B]">{kpi.label}</p>
                    <p
                      className={`font-mono text-2xl font-bold mt-1 tabular-nums ${
                        kpi.accent ? 'text-[#B46A1A]' : 'text-[#1B2720]'
                      }`}
                    >
                      {kpi.value}
                    </p>
                  </button>
                ))}
              </section>
              {props.dailySummaryError && (
                <p role="alert" className="text-sm text-[#B43E32]">
                  Could not load the daily summary: {props.dailySummaryError}
                </p>
              )}

              <section className="bg-white rounded-xl border border-[#DCE8E0] p-6 space-y-5">
                <div className="flex items-center justify-between gap-3">
                  <h2 className="font-display text-sm font-bold text-[#1B2720]">Order Summary</h2>
                  <button
                    type="button"
                    onClick={() => selectSection('reports')}
                    className="text-xs font-semibold text-[#188043] hover:underline cursor-pointer"
                  >
                    Open Reports
                  </button>
                </div>

                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#64756B] tabular-nums">
                    <span>
                      Preparing {stats.preparing} · Ready {stats.ready} · Picked Up {stats.pickedUp}
                    </span>
                    <span>{orders.length} total</span>
                  </div>
                  <div className="h-2.5 bg-[#EBF6EF] rounded-full overflow-hidden flex">
                    {orders.length > 0 && (
                      <>
                        <div
                          className="bg-[#CEB268] h-full"
                          style={{ width: `${(stats.preparing / totalOrdersForBar) * 100}%` }}
                        />
                        <div
                          className="bg-[#1E964F] h-full"
                          style={{ width: `${(stats.ready / totalOrdersForBar) * 100}%` }}
                        />
                        <div
                          className="bg-[#13261C] h-full"
                          style={{ width: `${(stats.pickedUp / totalOrdersForBar) * 100}%` }}
                        />
                      </>
                    )}
                  </div>
                </div>

                {stats.revenueByCategory.length > 0 && (
                  <div className="pt-4 border-t border-[#EBF6EF] grid grid-cols-1 sm:grid-cols-3 gap-4">
                    {stats.revenueByCategory.map(([cat, rev]) => (
                      <div key={cat} className="space-y-1.5">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-medium text-[#1B2720]">{cat}</span>
                          <span className="font-mono font-semibold text-[#188043] tabular-nums">
                            {formatCurrency(rev)}
                          </span>
                        </div>
                        <div className="h-1.5 bg-[#EBF6EF] rounded-full overflow-hidden">
                          <div
                            className="h-full bg-[#1E964F] rounded-full"
                            style={{ width: `${Math.max(6, (rev / stats.maxCatRev) * 100)}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              <section className="bg-white rounded-xl border border-[#DCE8E0] overflow-hidden">
                <div className="px-5 py-3.5 border-b border-[#EBF6EF] flex items-center justify-between">
                  <h2 className="font-display text-sm font-bold text-[#1B2720]">Recent Orders</h2>
                  <button
                    type="button"
                    onClick={() => selectSection('orders')}
                    className="text-xs font-semibold text-[#188043] hover:underline cursor-pointer"
                  >
                    View all orders
                  </button>
                </div>
                {orders.length === 0 ? (
                  <p className="p-10 text-center text-sm text-[#64756B]">No orders yet.</p>
                ) : (
                  <div className="overflow-x-auto">
                    {soldOutError && (
                      <p role="alert" className="px-5 py-3 text-sm text-[#B43E32]">
                        {soldOutError}
                      </p>
                    )}
                    <table className="w-full text-sm text-left">
                      <thead className="bg-[#F6F9F7] text-xs font-medium text-[#64756B] border-b border-[#EBF6EF]">
                        <tr>
                          <th className="px-5 py-2.5">Ticket</th>
                          <th className="px-4 py-2.5">Customer</th>
                          <th className="px-4 py-2.5">Status</th>
                          <th className="px-4 py-2.5">Time</th>
                          <th className="px-5 py-2.5 text-right">Amount</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#EBF6EF]">
                        {orders.slice(0, 6).map((ord) => (
                          <tr
                            key={ord.id}
                            onClick={() => setSelectedOrderId(ord.id)}
                            className="hover:bg-[#FAFDFB] cursor-pointer"
                          >
                            <td className="px-5 py-3 font-mono font-semibold tabular-nums">
                              #{ord.ticketNumber}
                            </td>
                            <td className="px-4 py-3 font-medium text-[#1B2720]">
                              {ord.customerName}
                            </td>
                            <td className="px-4 py-3 text-xs font-semibold text-[#188043]">
                              {ord.orderStatus}
                            </td>
                            <td className="px-4 py-3 text-xs text-[#64756B] tabular-nums whitespace-nowrap">
                              {formatTime(ord.createdAt)}
                            </td>
                            <td className="px-5 py-3 text-right font-mono font-semibold tabular-nums">
                              {formatCurrency(ord.totalAmount)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            </div>
          )}

          {/* Menu & Categories — BOTH always visible together (no hidden tabs) */}
          {section === 'menu' && (
            <div className="space-y-6">
              {/* Categories Strip */}
              <section className="bg-white rounded-xl border border-[#DCE8E0] p-5 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <h2 className="font-display text-sm font-bold text-[#1B2720]">
                    Categories ({categories.length})
                  </h2>
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (!newCategoryName.trim()) return;
                      props.onAddCategory(newCategoryName.trim());
                      setNewCategoryName('');
                    }}
                    className="flex gap-2 w-full sm:w-auto"
                  >
                    <input
                      type="text"
                      value={newCategoryName}
                      onChange={(e) => setNewCategoryName(e.target.value)}
                      placeholder="New category..."
                      className="flex-1 sm:w-48 px-3 py-1.5 text-sm bg-[#FAFDFB] border border-[#D2E4D9] rounded-lg focus:outline-none focus:bg-white focus:border-[#1E964F]"
                    />
                    <button
                      type="submit"
                      className="px-3.5 py-1.5 text-xs font-semibold text-white bg-[#188043] hover:bg-[#146B38] rounded-lg whitespace-nowrap cursor-pointer"
                    >
                      Add
                    </button>
                  </form>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                  {categories.map((cat) => {
                    const isEditing = editingCatId === cat.id;
                    const dishCount = menu.filter((m) => m.category === cat.name).length;
                    return (
                      <div
                        key={cat.id}
                        className="border border-[#E2ECE6] rounded-lg px-3.5 py-2.5 flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0 flex-1">
                          {isEditing ? (
                            <input
                              type="text"
                              autoFocus
                              value={editingCatName}
                              onChange={(e) => setEditingCatName(e.target.value)}
                              className="w-full px-2 py-1 text-sm border border-[#1E964F] rounded focus:outline-none"
                            />
                          ) : (
                            <p className="text-sm font-medium text-[#1B2720] truncate">
                              {cat.name}{' '}
                              <span className="text-xs text-[#64756B] font-normal tabular-nums">
                                ({dishCount})
                              </span>
                            </p>
                          )}
                        </div>
                        <div className="flex items-center gap-2.5 shrink-0 text-xs">
                          {isEditing ? (
                            <>
                              <button
                                type="button"
                                onClick={() => {
                                  if (editingCatName.trim()) {
                                    props.onUpdateCategory(cat.id, { name: editingCatName.trim() });
                                  }
                                  setEditingCatId(null);
                                }}
                                className="font-semibold text-[#188043] hover:underline cursor-pointer"
                              >
                                Save
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingCatId(null)}
                                className="text-[#64756B] hover:text-[#1B2720] cursor-pointer"
                              >
                                Cancel
                              </button>
                            </>
                          ) : (
                            <>
                              <button
                                type="button"
                                onClick={() =>
                                  props.onUpdateCategory(cat.id, { isActive: !cat.isActive })
                                }
                                className={`font-semibold cursor-pointer hover:underline ${
                                  cat.isActive ? 'text-[#188043]' : 'text-[#64756B]'
                                }`}
                              >
                                {cat.isActive ? 'Active' : 'Hidden'}
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingCatId(cat.id);
                                  setEditingCatName(cat.name);
                                }}
                                className="font-medium text-[#4A5B51] hover:text-[#1B2720] cursor-pointer"
                              >
                                Edit
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setConfirmDelete({
                                    kind: 'category',
                                    id: cat.id,
                                    label: cat.name,
                                  })
                                }
                                className="font-medium text-[#B43E32] hover:underline cursor-pointer"
                              >
                                Delete
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>

              {/* Dishes Table */}
              <section className="bg-white rounded-xl border border-[#DCE8E0] overflow-hidden">
                <div className="px-5 py-3.5 border-b border-[#EBF6EF] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="relative w-full sm:w-72">
                    <Search
                      className="w-4 h-4 text-[#64756B] absolute left-3 top-1/2 -translate-y-1/2"
                      aria-hidden="true"
                    />
                    <input
                      type="search"
                      value={menuSearch}
                      onChange={(e) => setMenuSearch(e.target.value)}
                      placeholder="Search dishes..."
                      className="w-full pl-9 pr-3 py-2 text-sm bg-[#FAFDFB] border border-[#D2E4D9] rounded-lg focus:outline-none focus:bg-white focus:border-[#1E964F]"
                    />
                  </div>
                  <select
                    aria-label="Filter by category"
                    value={menuCategoryFilter}
                    onChange={(e) => setMenuCategoryFilter(e.target.value)}
                    className="px-3 py-2 text-xs font-medium bg-[#FAFDFB] border border-[#D2E4D9] rounded-lg text-[#1B2720] focus:outline-none focus:border-[#1E964F]"
                  >
                    <option value="All">All Categories</option>
                    {categories.map((c) => (
                      <option key={c.id} value={c.name}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-sm text-left">
                    <thead className="bg-[#F6F9F7] text-xs font-medium text-[#64756B] border-b border-[#EBF6EF]">
                      <tr>
                        <th className="px-5 py-3">Dish</th>
                        <th className="px-4 py-3">Category</th>
                        <th className="px-4 py-3 text-right">Price</th>
                        <th className="px-4 py-3 text-right">Stock</th>
                        <th className="px-4 py-3">Status</th>
                        <th className="px-5 py-3 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#EBF6EF]">
                      {filteredMenu.length === 0 ? (
                        <tr>
                          <td colSpan={6} className="px-5 py-10 text-center text-sm text-[#64756B]">
                            No dishes match your filter.
                          </td>
                        </tr>
                      ) : (
                        filteredMenu.map((item) => {
                          const remaining = Math.max(0, item.initialStock - item.soldCount);
                          return (
                            <tr key={item.id} className="hover:bg-[#FAFDFB]">
                              <td className="px-5 py-3">
                                <div className="flex items-center gap-3 min-w-0">
                                  <DishThumb src={item.imageUrl} alt={item.name} />
                                  <div className="min-w-0">
                                    <p className="font-semibold text-[#1B2720] truncate">
                                      {item.name}
                                    </p>
                                    <p className="text-xs text-[#64756B] truncate max-w-[260px]">
                                      {item.description || '—'}
                                    </p>
                                  </div>
                                </div>
                              </td>
                              <td className="px-4 py-3 text-[#4A5B51] whitespace-nowrap">
                                {item.category}
                              </td>
                              <td className="px-4 py-3 text-right font-mono font-medium tabular-nums whitespace-nowrap">
                                {formatCurrency(item.price)}
                              </td>
                              <td
                                className={`px-4 py-3 text-right font-mono tabular-nums whitespace-nowrap ${
                                  remaining <= settings.lowStockThreshold
                                    ? 'text-[#B46A1A] font-semibold'
                                    : 'text-[#4A5B51]'
                                }`}
                              >
                                {remaining}/{item.initialStock}
                              </td>
                              <td className="px-4 py-3 whitespace-nowrap">
                                <button
                                  type="button"
                                  disabled={soldOutBusyId === item.id}
                                  onClick={() => void handleToggleSoldOut(item.id)}
                                  className={`text-xs font-semibold cursor-pointer hover:underline ${
                                    item.soldOut ? 'text-[#B43E32]' : 'text-[#188043]'
                                  }`}
                                >
                                  {soldOutBusyId === item.id
                                    ? 'Updating…'
                                    : item.soldOut
                                      ? 'Sold Out'
                                      : 'Available — mark sold out'}
                                </button>
                              </td>
                              <td className="px-5 py-3 text-right whitespace-nowrap space-x-3">
                                <button
                                  type="button"
                                  onClick={() => openEditDish(item)}
                                  className="text-xs font-semibold text-[#188043] hover:underline cursor-pointer"
                                >
                                  Edit
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setConfirmDelete({
                                      kind: 'dish',
                                      id: item.id,
                                      label: item.name,
                                    })
                                  }
                                  className="text-xs font-medium text-[#B43E32] hover:underline cursor-pointer"
                                >
                                  Delete
                                </button>
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </section>
            </div>
          )}

          {/* Orders */}
          {(section === 'orders' || section === 'kitchen') && (
            <div className="bg-white rounded-xl border border-[#DCE8E0] overflow-hidden">
              <div className="px-5 py-3.5 border-b border-[#EBF6EF] flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-1 p-1 bg-[#F3F7F4] rounded-lg w-fit">
                  {(['All', 'Preparing', 'Ready for Pickup', 'Picked Up'] as const).map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setOrderStatusFilter(st)}
                      className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                        orderStatusFilter === st
                          ? 'bg-white text-[#1B2720] shadow-xs'
                          : 'text-[#64756B] hover:text-[#1B2720]'
                      }`}
                    >
                      {st}
                    </button>
                  ))}
                </div>
                <div className="relative w-full md:w-64">
                  <Search
                    className="w-4 h-4 text-[#64756B] absolute left-3 top-1/2 -translate-y-1/2"
                    aria-hidden="true"
                  />
                  <input
                    type="search"
                    value={orderSearch}
                    onChange={(e) => setOrderSearch(e.target.value)}
                    placeholder="Search ticket or name..."
                    className="w-full pl-9 pr-3 py-2 text-sm bg-[#FAFDFB] border border-[#D2E4D9] rounded-lg focus:outline-none focus:bg-white focus:border-[#1E964F]"
                  />
                </div>
              </div>

              {filteredOrders.length === 0 ? (
                <div className="p-10 text-center text-sm text-[#64756B]">
                  No orders match the current filter.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm text-left">
                    <thead className="bg-[#F6F9F7] text-xs font-medium text-[#64756B] border-b border-[#EBF6EF]">
                      <tr>
                        <th className="px-5 py-3">Ticket</th>
                        <th className="px-4 py-3">Customer</th>
                        <th className="px-4 py-3">Items</th>
                        <th className="px-4 py-3 text-right">Amount</th>
                        <th className="px-4 py-3">Status</th>
                        <th className="px-5 py-3 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#EBF6EF]">
                      {filteredOrders.map((ord) => (
                        <tr key={ord.id} className="hover:bg-[#FAFDFB]">
                          <td className="px-5 py-3 font-mono font-semibold tabular-nums whitespace-nowrap">
                            #{ord.ticketNumber}
                          </td>
                          <td className="px-4 py-3">
                            <p className="font-medium text-[#1B2720]">{ord.customerName}</p>
                            <p className="text-[11px] text-[#64756B] tabular-nums">
                              {formatElapsed(ord.createdAt)}
                            </p>
                          </td>
                          <td className="px-4 py-3 text-xs text-[#4A5B51] max-w-[240px] truncate">
                            {ord.items.map((i) => `${i.quantity}× ${i.name}`).join(', ')}
                          </td>
                          <td className="px-4 py-3 text-right font-mono font-semibold tabular-nums whitespace-nowrap">
                            {formatCurrency(ord.totalAmount)}
                          </td>
                          <td className="px-4 py-3">
                            <select
                              aria-label={`Status for order #${ord.ticketNumber}`}
                              value={ord.orderStatus}
                              onChange={(e) =>
                                props.onUpdateOrderStatus(ord.id, e.target.value as OrderStatus)
                              }
                              className="px-2.5 py-1 text-xs font-medium bg-[#FAFDFB] border border-[#D2E4D9] rounded-md text-[#1B2720]"
                            >
                              <option value="Preparing">Preparing</option>
                              <option value="Ready for Pickup">Ready for Pickup</option>
                              <option value="Picked Up">Picked Up</option>
                            </select>
                          </td>
                          <td className="px-5 py-3 text-right whitespace-nowrap space-x-3">
                            <button
                              type="button"
                              onClick={() => setSelectedOrderId(ord.id)}
                              className="text-xs font-semibold text-[#188043] hover:underline cursor-pointer"
                            >
                              View
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setConfirmDelete({
                                  kind: 'order',
                                  id: ord.id,
                                  label: `Order #${ord.ticketNumber}`,
                                })
                              }
                              className="text-xs font-medium text-[#B43E32] hover:underline cursor-pointer"
                            >
                              Delete
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* Payments */}
          {section === 'payments' && (
            <div className="bg-white rounded-xl border border-[#DCE8E0] overflow-hidden">
              <div className="px-5 py-3.5 border-b border-[#EBF6EF] flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-1 p-1 bg-[#F3F7F4] rounded-lg w-fit">
                  {(['All', 'Pending', 'Confirmed', 'Failed', 'Refunded'] as const).map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setPaymentStatusFilter(st)}
                      className={`px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer whitespace-nowrap ${
                        paymentStatusFilter === st
                          ? 'bg-white text-[#1B2720] shadow-xs'
                          : 'text-[#64756B] hover:text-[#1B2720]'
                      }`}
                    >
                      {st}
                    </button>
                  ))}
                </div>
                <div className="relative w-full md:w-64">
                  <Search
                    className="w-4 h-4 text-[#64756B] absolute left-3 top-1/2 -translate-y-1/2"
                    aria-hidden="true"
                  />
                  <input
                    type="search"
                    value={paymentSearch}
                    onChange={(e) => setPaymentSearch(e.target.value)}
                    placeholder="Search reference or customer..."
                    className="w-full pl-9 pr-3 py-2 text-sm bg-[#FAFDFB] border border-[#D2E4D9] rounded-lg focus:outline-none focus:bg-white focus:border-[#1E964F]"
                  />
                </div>
              </div>

              {filteredPayments.length === 0 ? (
                <div className="p-10 text-center text-sm text-[#64756B]">
                  No M-Pesa payments match the current filter.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm text-left">
                    <thead className="bg-[#F6F9F7] text-xs font-medium text-[#64756B] border-b border-[#EBF6EF]">
                      <tr>
                        <th className="px-5 py-3">Reference</th>
                        <th className="px-4 py-3">Ticket</th>
                        <th className="px-4 py-3">Customer</th>
                        <th className="px-4 py-3">Phone</th>
                        <th className="px-4 py-3 text-right">Amount</th>
                        <th className="px-4 py-3">Status</th>
                        <th className="px-5 py-3 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#EBF6EF]">
                      {filteredPayments.map((pay) => (
                        <tr key={pay.id} className="hover:bg-[#FAFDFB]">
                          <td className="px-5 py-3 font-mono text-xs font-semibold text-[#1B2720]">
                            {pay.mpesaRef}
                          </td>
                          <td className="px-4 py-3 font-mono tabular-nums text-[#4A5B51]">
                            #{pay.ticketNumber}
                          </td>
                          <td className="px-4 py-3 font-medium text-[#1B2720]">
                            {pay.customerName}
                          </td>
                          <td className="px-4 py-3 text-xs text-[#64756B] tabular-nums">
                            {pay.phoneMasked}
                          </td>
                          <td className="px-4 py-3 text-right font-mono font-semibold tabular-nums">
                            {formatCurrency(pay.amount)}
                          </td>
                          <td className="px-4 py-3">
                            <span
                              className={`text-xs font-semibold ${paymentStatusTextClass(
                                pay.status
                              )}`}
                            >
                              {pay.status}
                            </span>
                          </td>
                          <td className="px-5 py-3 text-right whitespace-nowrap space-x-3">
                            {(pay.status === 'Pending' || pay.status === 'Failed') && (
                              <button
                                type="button"
                                onClick={() =>
                                  props.onUpdatePaymentStatus(pay.id, 'Confirmed', false)
                                }
                                className="text-xs font-semibold text-[#188043] hover:underline cursor-pointer"
                              >
                                Mark Confirmed
                              </button>
                            )}
                            {pay.status === 'Pending' && (
                              <button
                                type="button"
                                onClick={() =>
                                  props.onUpdatePaymentStatus(pay.id, 'Failed', false)
                                }
                                className="text-xs font-medium text-[#B43E32] hover:underline cursor-pointer"
                              >
                                Mark Failed
                              </button>
                            )}
                            {pay.status === 'Confirmed' && (
                              <button
                                type="button"
                                onClick={() =>
                                  setConfirmDelete({
                                    kind: 'refund',
                                    id: pay.id,
                                    label: `Refund ${pay.mpesaRef} (Ticket #${pay.ticketNumber})`,
                                  })
                                }
                                className="text-xs font-semibold text-[#B43E32] hover:underline cursor-pointer"
                              >
                                Refund
                              </button>
                            )}
                            {pay.status === 'Refunded' && (
                              <button
                                type="button"
                                onClick={() =>
                                  props.onUpdatePaymentStatus(pay.id, 'Confirmed', false)
                                }
                                className="text-xs font-semibold text-[#188043] hover:underline cursor-pointer"
                              >
                                Restore
                              </button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {section === 'inventory' && (
            <InventoryPanel
              menu={menu}
              lowStockThreshold={settings.lowStockThreshold}
              onRestock={props.onRestockItem}
              onSetStock={props.onSetItemStock}
              onResetSoldCounts={props.onResetSoldCounts}
            />
          )}

          {section === 'staff' && (
            <StaffPanel
              staff={staff}
              roles={roles}
              onAddStaff={props.onAddStaff}
              onUpdateStaff={props.onUpdateStaff}
              onDeleteStaff={props.onDeleteStaff}
            />
          )}

          {section === 'customers' && <CustomersPanel orders={orders} />}

          {section === 'reports' && (
            <ReportsPanel menu={menu} orders={orders} payments={payments} />
          )}

          {section === 'notifications' && (
            <NotificationsPanel
              notifications={notifications}
              onMarkRead={props.onMarkNotificationRead}
              onMarkAllRead={props.onMarkAllNotificationsRead}
              onClearAll={props.onClearNotifications}
            />
          )}

          {section === 'roles' && (
            <RolesPanel
              roles={roles}
              onTogglePermission={props.onTogglePermission}
              onAddRole={props.onAddRole}
              onDeleteRole={props.onDeleteRole}
            />
          )}

          {section === 'logs' && (
            <ActivityLogsPanel logs={activityLogs} onClearLogs={props.onClearLogs} />
          )}

          {section === 'settings' && (
            <SettingsPanel
              settings={settings}
              onSaveSettings={props.onSaveSettings}
              onResetMenu={props.onResetMenu}
            />
          )}
        </main>
      </div>

      {/* Add / Edit Dish Modal with Image Upload */}
      <DishModal
        open={dishModalOpen}
        editingItem={editingDish}
        categories={categories}
        onClose={() => setDishModalOpen(false)}
        onSave={handleSaveDish}
      />

      {/* Order Detail Modal */}
      <Modal
        open={Boolean(selectedOrder)}
        onClose={() => setSelectedOrderId(null)}
        ariaLabel={selectedOrder ? `Order #${selectedOrder.ticketNumber} Details` : 'Order Details'}
        maxWidthClass="max-w-md"
      >
        {selectedOrder && (
          <div className="bg-white rounded-xl border border-[#DCE8E0] shadow-xl w-full overflow-hidden">
            <div className="px-6 py-4 border-b border-[#EBF6EF] flex items-center justify-between">
              <div>
                <h3 className="font-display text-base font-bold text-[#1B2720]">
                  Order #{selectedOrder.ticketNumber}
                </h3>
                <p className="text-xs text-[#64756B]">
                  {selectedOrder.customerName} · {selectedOrder.phoneMasked}
                </p>
              </div>
              <button
                type="button"
                aria-label="Close order details"
                onClick={() => setSelectedOrderId(null)}
                className="px-2.5 py-1 text-xs font-medium text-[#64756B] hover:text-[#1B2720] hover:bg-[#F3F7F4] rounded-md cursor-pointer"
              >
                Close
              </button>
            </div>
            <div className="p-6 space-y-4">
              <ul className="divide-y divide-[#EBF6EF]">
                {selectedOrder.items.map((item) => (
                  <li key={item.itemId} className="py-2.5 flex items-center justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => props.onToggleOrderItemReady(selectedOrder.id, item.itemId)}
                      className="flex items-center gap-2.5 text-left text-sm cursor-pointer"
                    >
                      <span
                        className={`w-4 h-4 rounded flex items-center justify-center border ${
                          item.ready
                            ? 'bg-[#188043] border-[#188043] text-white'
                            : 'border-[#C9DDD1]'
                        }`}
                      >
                        {item.ready && <Check className="w-3 h-3" aria-hidden="true" />}
                      </span>
                      <span className={item.ready ? 'line-through text-[#64756B]' : 'text-[#1B2720]'}>
                        <strong className="font-mono">{item.quantity}×</strong> {item.name}
                      </span>
                    </button>
                    <span className="font-mono text-xs text-[#4A5B51] tabular-nums">
                      {formatCurrency((item.unitPrice ?? item.price) * item.quantity)}
                    </span>
                  </li>
                ))}
              </ul>
              <div className="pt-3 border-t border-[#EBF6EF] flex items-center justify-between text-sm font-semibold">
                <span>Total ({selectedOrder.paymentStatus})</span>
                <span className="font-mono text-[#188043] tabular-nums">
                  {formatCurrency(selectedOrder.totalAmount)}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2 pt-1">
                <select
                  value={selectedOrder.orderStatus}
                  onChange={(e) =>
                    props.onUpdateOrderStatus(selectedOrder.id, e.target.value as OrderStatus)
                  }
                  className="flex-1 px-3 py-2 text-xs font-medium bg-[#FAFDFB] border border-[#D2E4D9] rounded-lg"
                >
                  <option value="Preparing">Preparing</option>
                  <option value="Ready for Pickup">Ready for Pickup</option>
                  <option value="Picked Up">Picked Up</option>
                </select>
                <button
                  type="button"
                  onClick={() => setSelectedOrderId(null)}
                  className="px-4 py-2 text-xs font-semibold text-white bg-[#188043] hover:bg-[#146B38] rounded-lg cursor-pointer"
                >
                  Done
                </button>
              </div>
            </div>
          </div>
        )}
      </Modal>

      {/* Delete / Refund Confirmation Modal with optional stock restoration */}
      <ConfirmDialog
        open={Boolean(confirmDelete)}
        title={
          confirmDelete?.kind === 'refund'
            ? `${confirmDelete.label}?`
            : `Delete ${confirmDelete?.label ?? ''}?`
        }
        description={
          confirmDelete?.kind === 'refund'
            ? 'This payment will be marked as Refunded.'
            : 'This action cannot be undone.'
        }
        confirmLabel={confirmDelete?.kind === 'refund' ? 'Confirm Refund' : 'Delete'}
        checkboxLabel={
          confirmDelete?.kind === 'order' || confirmDelete?.kind === 'refund'
            ? 'Restore ordered meal quantities back to available stock'
            : undefined
        }
        checkboxDefaultChecked={true}
        onConfirm={handleConfirmDelete}
        onCancel={() => setConfirmDelete(null)}
      />
    </div>
  );
}
