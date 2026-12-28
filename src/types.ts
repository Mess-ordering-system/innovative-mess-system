export type AppView = 'customer' | 'student' | 'kitchen' | 'admin';

export type MenuCategory = string;

export type PaymentMethod = 'M-Pesa';

export type PaymentStatus = 'Pending' | 'Confirmed' | 'Failed' | 'Refunded';

export type OrderStatus = 'Preparing' | 'Ready for Pickup' | 'Picked Up';

export type AuthRole = 'staff' | 'admin';

export type AdminSectionId =
  | 'dashboard'
  | 'menu'
  | 'orders'
  | 'payments'
  | 'kitchen'
  | 'staff'
  | 'customers'
  | 'reports'
  | 'inventory'
  | 'notifications'
  | 'settings'
  | 'roles'
  | 'logs';

export interface Category {
  id: string;
  name: string;
  sortOrder: number;
  isActive: boolean;
}



export interface ActiveTrayItem {
  itemId: string;
  name: string;
  price: number;
  quantity: number;
}

export interface ActiveTraySession {
  sessionId: string;
  customerName: string;
  items: ActiveTrayItem[];
  totalAmount: number;
  updatedAt: string;
}

export interface MenuItem {
  id: string;
  name: string;
  category: MenuCategory;
  description: string;
  price: number;
  initialStock: number;
  soldCount: number;
  availableStock: number;
  stockTracked?: boolean;
  soldOut?: boolean;
  isAvailable?: boolean;
  imageUrl: string;
}

export interface OrderItem {
  itemId: string;
  name: string;
  price: number;
  unitPrice?: number;
  quantity: number;
  ready?: boolean;
}

export interface Order {
  id: string;
  ticketNumber: number;
  customerName: string;
  customerEmail?: string;
  phoneMasked: string;
  items: OrderItem[];
  totalAmount: number;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  mpesaRef: string;
  orderStatus: OrderStatus;
  createdAt: string;
  readyAt: string | null;
  pickedUpAt: string | null;
}

export interface PaymentRecord {
  id: string;
  orderId: string;
  ticketNumber: number;
  customerName: string;
  phoneMasked: string;
  mpesaRef: string;
  amount: number;
  method: PaymentMethod;
  status: PaymentStatus;
  createdAt: string;
}

export interface StaffUser {
  id: string;
  name: string;
  email: string;
  roleId: string;
  active: boolean;
  addedAt: string;
}

export interface PermissionSet {
  manageMenu: boolean;
  manageInventory: boolean;
  manageOrders: boolean;
  manageKitchen: boolean;
  managePayments: boolean;
  manageStaff: boolean;
  manageSettings: boolean;
  viewReports: boolean;
  viewLogs: boolean;
}

export interface RoleDefinition {
  id: string;
  name: string;
  description: string;
  permissions: PermissionSet;
  isSystem?: boolean;
}

export interface NotificationItem {
  id: string;
  title: string;
  message: string;
  kind: 'order' | 'stock' | 'payment' | 'system';
  createdAt: string;
  read: boolean;
}

export interface ActivityLog {
  id: string;
  actor: string;
  area:
    | 'Orders'
    | 'Menu'
    | 'Inventory'
    | 'Payments'
    | 'Kitchen'
    | 'Staff'
    | 'Roles'
    | 'Settings'
    | 'Auth';
  action: string;
  createdAt: string;
}

export interface SystemSettings {
  messName: string;
  tagline: string;
  currency: 'KES';
  orderingOpen: boolean;
  kitchenAccepting: boolean;
  mpesaPaybillOrTill: string;
  estimatedPrepMinutes: number;
  lowStockThreshold: number;
}

export type AppUserRole = 'student' | 'staff' | 'admin';

export interface AuthSession {
  email: string;
  role: AppUserRole;
  name: string;
  signedInAt: string;
}