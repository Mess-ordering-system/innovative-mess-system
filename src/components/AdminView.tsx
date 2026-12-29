import { useEffect, useMemo, useRef, useState, type ComponentType, type FormEvent } from 'react';
import {
  BarChart3,
  Bell,
  Boxes,
  ChefHat,
  CreditCard,
  History,
  LayoutDashboard,
  LogOut,
  Menu as MenuIcon,
  Plus,
  RefreshCw,
  Search,
  Settings,
  Shield,
  ShoppingBag,
  Store,
  UserCog,
  UserPlus,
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
  PaymentRecord,
  PaymentStatus,
  PermissionSet,
  RoleDefinition,
  SystemSettings,
} from '../types';
import { formatCurrency } from '../utils/format';
import {
  inviteStaff,
  type AdminOrderRow,
  type AdminPaymentRow,
  type StaffDirectoryEntry,
  type StaffInviteRole,
} from '../lib/api';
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

interface AdminViewProps {
  adminName: string;
  dailySummary: {
    paid_orders: number;
    sales_kes: number;
    late_paid_waiting: number;
    collected_orders: number;
    pending_orders: number;
  } | null;
  dailySummaryLoading: boolean;
  dailySummaryError: string | null;
  adminOrders: AdminOrderRow[];
  adminOrdersLoading: boolean;
  adminOrdersError: string | null;
  adminPayments: AdminPaymentRow[];
  adminPaymentsLoading: boolean;
  adminPaymentsError: string | null;
  staffDirectory: StaffDirectoryEntry[];
  staffDirectoryLoading: boolean;
  staffDirectoryError: string | null;
  menu: MenuItem[];
  categories: Category[];
  orders: Order[];
  payments: PaymentRecord[];
  roles: RoleDefinition[];
  notifications: NotificationItem[];
  activityLogs: ActivityLog[];
  settings: SystemSettings;
  onNavigatePortal: (view: AppView) => void;
  onLogout: () => void;
  // Menu & Categories
  onAddMenuItem: (item: {
    name: string;
    category: MenuItem['category'];
    description: string;
    price: number;
    initialStock: number;
    isAvailable: boolean;
    imageUrl: string;
  }) => Promise<void>;
  onUpdateMenuItem: (
    itemId: string,
    updates: Partial<
      Pick<MenuItem, 'name' | 'category' | 'description' | 'price' | 'initialStock' | 'isAvailable' | 'imageUrl'>
    >
  ) => Promise<void>;
  onToggleSoldOut: (itemId: string) => Promise<void>;
  onDeleteMenuItem: (itemId: string) => Promise<void>;
  onResetMenu: () => void;
  onRefreshDailySummary: () => void;
  onRefreshAdminOrders: () => void;
  onRefreshAdminPayments: () => void;
  onRefreshStaffDirectory: () => void;
  // Inventory
  onRestockItem: (itemId: string, addQty: number) => void;
  onSetItemStock: (itemId: string, initialStock: number) => void;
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

function AdminOrdersPanel({
  rows,
  loading,
  error,
  filter,
  onFilterChange,
  onRefresh,
  compact = false,
}: {
  rows: AdminOrderRow[];
  loading: boolean;
  error: string | null;
  filter: 'All' | 'PAID' | 'COLLECTED' | 'PENDING_PAYMENT' | 'FAILED';
  onFilterChange: (filter: 'All' | 'PAID' | 'COLLECTED' | 'PENDING_PAYMENT' | 'FAILED') => void;
  onRefresh: () => void;
  compact?: boolean;
}) {
  const filters = ['All', 'PAID', 'COLLECTED', 'PENDING_PAYMENT', 'FAILED'] as const;
  const filteredRows = rows.filter((order) => {
    if (filter === 'All') return true;
    if (filter === 'PAID') return ['PAID', 'PREPARING', 'READY'].includes(order.status);
    return order.displayStatus === filter;
  });
  const visibleRows = compact ? filteredRows.slice(0, 6) : filteredRows;

  const statusClass = (status: string) => {
    if (status === 'FAILED' || status === 'EXPIRED' || status === 'CANCELLED') {
      return 'bg-[#FCF3F2] text-[#A53A30]';
    }
    if (status === 'PENDING_PAYMENT') return 'bg-[#FBF6EC] text-[#8E5611]';
    return 'bg-[#EBF6EF] text-[#176B3A]';
  };

  return (
    <section className="bg-white rounded-xl border border-[#DCE8E0] overflow-hidden">
      <div className="px-5 py-3.5 border-b border-[#EBF6EF] flex flex-col gap-3">
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-display text-sm font-bold text-[#1B2720]">Recent Orders</h2>
          <button
            type="button"
            onClick={onRefresh}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#DCE8E0] px-3 py-1.5 text-xs font-semibold text-[#4A5B51] hover:bg-[#F3F7F4] disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
            Refresh
          </button>
        </div>
        <div className="flex flex-wrap items-center gap-1 p-1 bg-[#F3F7F4] rounded-lg w-fit">
          {filters.map((value) => (
            <button
              key={value}
              type="button"
              onClick={() => onFilterChange(value)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                filter === value
                  ? 'bg-white text-[#1B2720] shadow-xs'
                  : 'text-[#64756B] hover:text-[#1B2720]'
              }`}
            >
              {value}
            </button>
          ))}
        </div>
      </div>
      {error && <p role="alert" className="px-5 py-3 text-sm text-[#B43E32]">{error}</p>}
      {loading && rows.length === 0 ? (
        <p className="p-8 text-center text-sm text-[#64756B]">Loading recent orders…</p>
      ) : visibleRows.length === 0 ? (
        <p className="p-8 text-center text-sm text-[#64756B]">No orders match this filter.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-[#F6F9F7] text-xs font-medium text-[#64756B] border-b border-[#EBF6EF]">
              <tr>
                <th className="px-5 py-3">Order #</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Total KES</th>
                <th className="px-4 py-3">M-Pesa Receipt</th>
                <th className="px-5 py-3">Timestamp</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EBF6EF]">
              {visibleRows.map((order) => (
                <tr key={order.id} className="hover:bg-[#FAFDFB]">
                  <td className="px-5 py-3 font-mono font-semibold tabular-nums">#{order.orderNo}</td>
                  <td className="px-4 py-3">
                    <span className={`inline-flex rounded-full px-2.5 py-1 text-[11px] font-semibold ${statusClass(order.displayStatus)}`}>
                      {order.displayStatus}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right font-mono font-semibold tabular-nums whitespace-nowrap">
                    {formatCurrency(order.totalKes)}
                  </td>
                  <td className="px-4 py-3 font-mono text-xs text-[#4A5B51]">
                    {order.mpesaReceipt ?? '—'}
                  </td>
                  <td className="px-5 py-3 text-xs text-[#64756B] whitespace-nowrap">
                    {new Date(order.createdAt).toLocaleString('en-KE', {
                      dateStyle: 'short',
                      timeStyle: 'short',
                    })}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

export function AdminView(props: AdminViewProps) {
  const {
    adminName,
    menu,
    categories,
    orders,
    payments,
    roles,
    notifications,
    activityLogs,
    settings,
    onNavigatePortal,
    onLogout,
  } = props;

  const [section, setSection] = useState<AdminSectionId>(() => readInitialSection());
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [inviteModalOpen, setInviteModalOpen] = useState(false);
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteFullName, setInviteFullName] = useState('');
  const [inviteRole, setInviteRole] = useState<StaffInviteRole>('kitchen');
  const [inviteSubmitting, setInviteSubmitting] = useState(false);
  const [inviteFeedback, setInviteFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const inviteInFlight = useRef(false);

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
  const [menuFeedback, setMenuFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [menuActionBusy, setMenuActionBusy] = useState(false);
  const [soldOutBusyId, setSoldOutBusyId] = useState<string | null>(null);

  // Orders, Payments & Delete Confirm state
  const [recentOrderFilter, setRecentOrderFilter] = useState<
    'All' | 'PAID' | 'COLLECTED' | 'PENDING_PAYMENT' | 'FAILED'
  >('All');
  const [paymentStatusFilter, setPaymentStatusFilter] = useState<'All' | PaymentStatus>('All');
  const [confirmDelete, setConfirmDelete] = useState<{
    kind: 'dish';
    id: string;
    label: string;
  } | null>(null);

  const unreadCount = notifications.filter((n) => !n.read).length;

  const stats = useMemo(() => {
    const lowStock = menu.filter(
      (m) => Math.max(0, m.initialStock - m.soldCount) <= settings.lowStockThreshold
    ).length;
    return { lowStock };
  }, [menu, settings.lowStockThreshold]);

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

  const filteredPayments = useMemo(() => {
    return props.adminPayments.filter((p) => {
      if (paymentStatusFilter !== 'All' && p.status !== paymentStatusFilter) return false;
      return true;
    });
  }, [props.adminPayments, paymentStatusFilter]);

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
    setMenuFeedback(null);
    const save = editingId
      ? props.onUpdateMenuItem(editingId, payload)
      : props.onAddMenuItem(payload);
    return save.then(() => {
      setMenuFeedback({
        type: 'success',
        message: editingId ? 'Dish changes saved.' : 'Dish added to the menu.',
      });
    });
  };

  const handleConfirmDelete = async () => {
    if (!confirmDelete) return;
    if (confirmDelete.kind === 'dish') {
      setMenuActionBusy(true);
      setMenuFeedback(null);
      try {
        await props.onDeleteMenuItem(confirmDelete.id);
        setMenuFeedback({ type: 'success', message: `${confirmDelete.label} archived from the public menu.` });
        setConfirmDelete(null);
      } catch (error) {
        setMenuFeedback({
          type: 'error',
          message: error instanceof Error ? error.message : 'Could not archive this dish.',
        });
      } finally {
        setMenuActionBusy(false);
      }
    }
  };

  const handleToggleSoldOut = async (itemId: string) => {
    setSoldOutBusyId(itemId);
    setMenuFeedback(null);
    try {
      await props.onToggleSoldOut(itemId);
    } catch (error) {
      setMenuFeedback({
        type: 'error',
        message: error instanceof Error ? error.message : 'Could not update sold-out status.',
      });
    } finally {
      setSoldOutBusyId(null);
    }
  };

  const closeInviteModal = () => {
    if (inviteInFlight.current) return;
    setInviteModalOpen(false);
    setInviteFeedback(null);
  };

  const handleInviteSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (inviteInFlight.current) return;

    inviteInFlight.current = true;
    setInviteSubmitting(true);
    setInviteFeedback(null);
    try {
      const result = await inviteStaff({
        email: inviteEmail.trim(),
        fullName: inviteFullName.trim() || undefined,
        role: inviteRole,
      });
      setInviteFeedback({
        type: 'success',
        message: `Invite sent to ${result.email} with ${result.role === 'admin' ? 'Admin' : 'Kitchen / Staff'} access.`,
      });
      setInviteEmail('');
      setInviteFullName('');
      void props.onRefreshStaffDirectory();
    } catch (error) {
      setInviteFeedback({
        type: 'error',
        message: error instanceof Error ? error.message : 'Could not send the staff invite.',
      });
    } finally {
      inviteInFlight.current = false;
      setInviteSubmitting(false);
    }
  };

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
            {section === 'staff' && (
              <button
                type="button"
                aria-label="Invite Staff / Admin"
                onClick={() => {
                  setInviteFeedback(null);
                  setInviteModalOpen(true);
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#188043] hover:bg-[#146B38] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
              >
                <UserPlus className="w-3.5 h-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">Invite Staff / Admin</span>
                <span className="sm:hidden">Invite</span>
              </button>
            )}
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-8 max-w-[1200px] w-full mx-auto space-y-6">
          {/* Dashboard */}
          {section === 'dashboard' && (
            <div className="space-y-6">
              {menuFeedback && (
                <p
                  role={menuFeedback.type === 'error' ? 'alert' : 'status'}
                  className={`rounded-lg border px-4 py-3 text-sm ${
                    menuFeedback.type === 'success'
                      ? 'border-[#B8DCC5] bg-[#EBF6EF] text-[#176B3A]'
                      : 'border-[#F0D5D2] bg-[#FCF3F2] text-[#9F3329]'
                  }`}
                >
                  {menuFeedback.message}
                </p>
              )}
              <div className="flex items-center justify-between gap-3">
                <p className="text-xs text-[#64756B]">Today’s live operations</p>
                <button
                  type="button"
                  onClick={() => {
                    props.onRefreshDailySummary();
                    props.onRefreshAdminOrders();
                  }}
                  disabled={props.dailySummaryLoading || props.adminOrdersLoading}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#DCE8E0] bg-white px-3 py-1.5 text-xs font-semibold text-[#4A5B51] hover:bg-[#F3F7F4] disabled:opacity-50"
                >
                  <RefreshCw
                    className={`h-3.5 w-3.5 ${
                      props.dailySummaryLoading || props.adminOrdersLoading ? 'animate-spin' : ''
                    }`}
                    aria-hidden="true"
                  />
                  Refresh
                </button>
              </div>
              <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                {[
                  {
                    label: 'Total Sales KES',
                    value: formatCurrency(props.dailySummary?.sales_kes ?? 0),
                    target: 'orders' as AdminSectionId,
                    accent: false,
                  },
                  {
                    label: 'Paid',
                    value: String(props.dailySummary?.paid_orders ?? 0),
                    target: 'orders' as AdminSectionId,
                    accent: false,
                  },
                  {
                    label: 'Collected',
                    value: String(props.dailySummary?.collected_orders ?? 0),
                    target: 'orders' as AdminSectionId,
                    accent: false,
                  },
                  {
                    label: 'Pending',
                    value: String(props.dailySummary?.pending_orders ?? 0),
                    target: 'orders' as AdminSectionId,
                    accent: (props.dailySummary?.pending_orders ?? 0) > 0,
                  },
                ].map((kpi) => (
                  <button
                    key={kpi.label}
                    type="button"
                    onClick={() => selectSection(kpi.target)}
                    disabled={props.dailySummaryLoading}
                    className="bg-white rounded-xl border border-[#DCE8E0] hover:border-[#9ECBAE] p-5 text-left transition-colors cursor-pointer disabled:opacity-60"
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
              {(props.dailySummary?.late_paid_waiting ?? 0) > 0 && (
                <p className="rounded-lg border border-[#EADBBF] bg-[#FBF6EC] px-4 py-3 text-sm text-[#8E5611]">
                  {props.dailySummary?.late_paid_waiting} paid order(s) are waiting past the prep estimate.
                </p>
              )}
              <AdminOrdersPanel
                rows={props.adminOrders}
                loading={props.adminOrdersLoading}
                error={props.adminOrdersError}
                filter={recentOrderFilter}
                onFilterChange={setRecentOrderFilter}
                onRefresh={props.onRefreshAdminOrders}
                compact
              />
              <button
                type="button"
                onClick={() => selectSection('orders')}
                className="text-xs font-semibold text-[#188043] hover:underline cursor-pointer"
              >
                View all orders
              </button>
            </div>
          )}

          {/* Menu & Categories — BOTH always visible together (no hidden tabs) */}
          {section === 'menu' && (
            <div className="space-y-6">
              {menuFeedback && (
                <p
                  role={menuFeedback.type === 'error' ? 'alert' : 'status'}
                  className={`rounded-lg border px-4 py-3 text-sm ${
                    menuFeedback.type === 'success'
                      ? 'border-[#B8DCC5] bg-[#EBF6EF] text-[#176B3A]'
                      : 'border-[#F0D5D2] bg-[#FCF3F2] text-[#9F3329]'
                  }`}
                >
                  {menuFeedback.message}
                </p>
              )}
              {/* Categories Strip */}
              <section className="bg-white rounded-xl border border-[#DCE8E0] p-5 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <h2 className="font-display text-sm font-bold text-[#1B2720]">
                    Categories ({categories.length})
                  </h2>
                  <p className="text-xs text-[#64756B]">
                    Built-in menu categories are fixed by the database schema.
                  </p>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                  {categories.map((cat) => {
                    const dishCount = menu.filter((m) => m.category === cat.name).length;
                    return (
                      <div
                        key={cat.id}
                        className="border border-[#E2ECE6] rounded-lg px-3.5 py-2.5 flex items-center justify-between gap-2"
                      >
                        <p className="text-sm font-medium text-[#1B2720] truncate">{cat.name}</p>
                        <span className="text-xs text-[#64756B] tabular-nums">
                          {dishCount} dishes
                        </span>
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
                                      ? 'Sold Out — mark available'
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
                                  Archive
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
          {section === 'orders' && (
            <AdminOrdersPanel
              rows={props.adminOrders}
              loading={props.adminOrdersLoading}
              error={props.adminOrdersError}
              filter={recentOrderFilter}
              onFilterChange={setRecentOrderFilter}
              onRefresh={props.onRefreshAdminOrders}
            />
          )}

          {/* Payments */}
          {section === 'payments' && (
            <div className="bg-white rounded-xl border border-[#DCE8E0] overflow-hidden">
              <div className="px-5 py-3.5 border-b border-[#EBF6EF] flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-1 p-1 bg-[#F3F7F4] rounded-lg w-fit">
                  {(['All', 'Pending', 'Confirmed', 'Failed'] as const).map((st) => (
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
                <button
                  type="button"
                  onClick={props.onRefreshAdminPayments}
                  disabled={props.adminPaymentsLoading}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#DCE8E0] px-3 py-1.5 text-xs font-semibold text-[#4A5B51] hover:bg-[#F3F7F4] disabled:opacity-50"
                >
                  <RefreshCw
                    className={`h-3.5 w-3.5 ${props.adminPaymentsLoading ? 'animate-spin' : ''}`}
                    aria-hidden="true"
                  />
                  Refresh
                </button>
              </div>
              {props.adminPaymentsError && (
                <p role="alert" className="px-5 py-3 text-sm text-[#B43E32]">
                  {props.adminPaymentsError}
                </p>
              )}
              {props.adminPaymentsLoading && props.adminPayments.length === 0 ? (
                <p className="p-8 text-center text-sm text-[#64756B]">Loading payments…</p>
              ) : filteredPayments.length === 0 ? (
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
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#EBF6EF]">
                      {filteredPayments.map((pay) => (
                        <tr key={pay.id} className="hover:bg-[#FAFDFB]">
                          <td className="px-5 py-3 font-mono text-xs font-semibold text-[#1B2720]">
                            {pay.mpesaRef}
                          </td>
                          <td className="px-4 py-3 font-mono tabular-nums text-[#4A5B51]">
                            #{pay.orderNo}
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
            />
          )}

          {section === 'staff' && (
            <section className="bg-white rounded-xl border border-[#DCE8E0] overflow-hidden">
              <div className="flex items-center justify-between gap-3 px-5 py-3.5 border-b border-[#EBF6EF]">
                <div>
                  <h2 className="font-display text-sm font-bold text-[#1B2720]">Staff & Admins</h2>
                  <p className="mt-1 text-xs text-[#64756B]">
                    Accounts and roles from the active Supabase staff directory.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={props.onRefreshStaffDirectory}
                  disabled={props.staffDirectoryLoading}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#DCE8E0] px-3 py-1.5 text-xs font-semibold text-[#4A5B51] hover:bg-[#F3F7F4] disabled:opacity-50"
                >
                  <RefreshCw
                    className={`h-3.5 w-3.5 ${props.staffDirectoryLoading ? 'animate-spin' : ''}`}
                    aria-hidden="true"
                  />
                  Refresh
                </button>
              </div>
              {props.staffDirectoryError && (
                <p role="alert" className="px-5 py-3 text-sm text-[#B43E32]">
                  {props.staffDirectoryError}
                </p>
              )}
              {props.staffDirectoryLoading && props.staffDirectory.length === 0 ? (
                <p className="p-8 text-center text-sm text-[#64756B]">Loading staff directory…</p>
              ) : props.staffDirectory.length === 0 ? (
                <p className="p-8 text-center text-sm text-[#64756B]">No staff accounts found.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm text-left">
                    <thead className="bg-[#F6F9F7] text-xs font-medium text-[#64756B] border-b border-[#EBF6EF]">
                      <tr>
                        <th className="px-5 py-3">Name</th>
                        <th className="px-4 py-3">Email</th>
                        <th className="px-4 py-3">Role</th>
                        <th className="px-5 py-3">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#EBF6EF]">
                      {props.staffDirectory.map((member) => (
                        <tr key={member.id}>
                          <td className="px-5 py-3 font-medium text-[#1B2720]">{member.fullName || '—'}</td>
                          <td className="px-4 py-3 text-[#4A5B51]">{member.email || '—'}</td>
                          <td className="px-4 py-3">
                            <span className="inline-flex rounded-full bg-[#EBF6EF] px-2.5 py-1 text-[11px] font-semibold text-[#176B3A]">
                              {member.role === 'ADMIN' ? 'Admin' : 'Staff'}
                            </span>
                          </td>
                          <td className="px-5 py-3 text-xs font-medium text-[#4A5B51]">
                            {member.isActive ? 'Active' : 'Inactive'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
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

      <Modal
        open={inviteModalOpen}
        onClose={closeInviteModal}
        ariaLabel="Invite Staff / Admin"
        maxWidthClass="max-w-md"
      >
        <div className="overflow-hidden rounded-xl border border-[#DCE8E0] bg-white shadow-xl">
          <div className="flex items-center justify-between border-b border-[#EBF6EF] px-6 py-4">
            <div>
              <h2 className="font-display text-base font-bold text-[#1B2720]">Invite Staff / Admin</h2>
              <p className="mt-1 text-xs text-[#64756B]">They’ll receive an email invitation to create their account.</p>
            </div>
            <button
              type="button"
              aria-label="Close invite modal"
              onClick={closeInviteModal}
              disabled={inviteSubmitting}
              className="rounded-md px-2.5 py-1 text-xs font-medium text-[#64756B] hover:bg-[#F3F7F4] hover:text-[#1B2720] disabled:opacity-50"
            >
              Close
            </button>
          </div>
          <form onSubmit={(event) => void handleInviteSubmit(event)} className="space-y-4 p-6">
            <div>
              <label htmlFor="staff-invite-email" className="mb-1.5 block text-xs font-medium text-[#4A5B51]">
                Email
              </label>
              <input
                id="staff-invite-email"
                type="email"
                autoComplete="email"
                required
                value={inviteEmail}
                onChange={(event) => {
                  setInviteEmail(event.target.value);
                  setInviteFeedback(null);
                }}
                disabled={inviteSubmitting}
                placeholder="name@example.com"
                className="w-full rounded-lg border border-[#D2E4D9] bg-[#FAFDFB] px-3.5 py-2.5 text-sm text-[#1B2720] outline-none transition-colors placeholder:text-[#7F8F85] focus:border-[#1E964F] focus:bg-white disabled:opacity-60"
              />
            </div>
            <div>
              <label htmlFor="staff-invite-full-name" className="mb-1.5 block text-xs font-medium text-[#4A5B51]">
                Full Name <span className="font-normal text-[#7F8F85]">(optional)</span>
              </label>
              <input
                id="staff-invite-full-name"
                type="text"
                autoComplete="name"
                maxLength={100}
                value={inviteFullName}
                onChange={(event) => {
                  setInviteFullName(event.target.value);
                  setInviteFeedback(null);
                }}
                disabled={inviteSubmitting}
                placeholder="e.g. Faith Wanjiku"
                className="w-full rounded-lg border border-[#D2E4D9] bg-[#FAFDFB] px-3.5 py-2.5 text-sm text-[#1B2720] outline-none transition-colors placeholder:text-[#7F8F85] focus:border-[#1E964F] focus:bg-white disabled:opacity-60"
              />
            </div>
            <div>
              <label htmlFor="staff-invite-role" className="mb-1.5 block text-xs font-medium text-[#4A5B51]">
                Role
              </label>
              <select
                id="staff-invite-role"
                value={inviteRole}
                onChange={(event) => {
                  const role = event.target.value;
                  if (role === 'kitchen' || role === 'admin') {
                    setInviteRole(role);
                    setInviteFeedback(null);
                  }
                }}
                disabled={inviteSubmitting}
                className="w-full rounded-lg border border-[#D2E4D9] bg-[#FAFDFB] px-3.5 py-2.5 text-sm text-[#1B2720] outline-none focus:border-[#1E964F] focus:bg-white disabled:opacity-60"
              >
                <option value="kitchen">Kitchen / Staff</option>
                <option value="admin">Admin</option>
              </select>
            </div>
            {inviteFeedback && (
              <p
                role={inviteFeedback.type === 'error' ? 'alert' : 'status'}
                className={`rounded-lg border px-3.5 py-2.5 text-sm ${
                  inviteFeedback.type === 'success'
                    ? 'border-[#B8DCC5] bg-[#EBF6EF] text-[#176B3A]'
                    : 'border-[#F0D5D2] bg-[#FCF3F2] text-[#9F3329]'
                }`}
              >
                {inviteFeedback.message}
              </p>
            )}
            <button
              type="submit"
              disabled={inviteSubmitting}
              className="inline-flex min-h-[44px] w-full items-center justify-center rounded-lg bg-[#188043] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#146B38] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {inviteSubmitting ? 'Sending invite…' : 'Send Invite'}
            </button>
          </form>
        </div>
      </Modal>

      {/* Add / Edit Dish Modal with Image Upload */}
      <DishModal
        open={dishModalOpen}
        editingItem={editingDish}
        categories={categories}
        onClose={() => setDishModalOpen(false)}
        onSave={handleSaveDish}
      />

      {/* Delete / Refund Confirmation Modal with optional stock restoration */}
      <ConfirmDialog
        open={Boolean(confirmDelete)}
        title={`Archive ${confirmDelete?.label ?? ''}?`}
        description="This hides the dish from the public menu while preserving historical order records."
        confirmLabel="Archive"
        onConfirm={handleConfirmDelete}
        busy={menuActionBusy}
        onCancel={() => setConfirmDelete(null)}
      />
    </div>
  );
}
