export interface Category {
  id: string;
  name: string;
  description?: string;
  sortOrder: number;
  active: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Product {
  id: string;
  name: string;
  categoryId: string;
  categoryName: string;
  description?: string;
  price: number;
  imageUrl?: string;
  featured: boolean;
  available: boolean;
  prepTime?: string;
  servingNote?: string;
  sortOrder: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface DiningTable {
  id: string;
  number: string;
  label: string;
  seats: number;
  active: boolean;
  createdAt?: unknown;
}

export type OrderStatus = 'pendente' | 'em_preparo' | 'pronto' | 'entregue' | 'cancelado';

export interface OrderItem {
  productId: string;
  name: string;
  unitPrice: number;
  quantity: number;
}

export interface Order {
  id: string;
  orderNumber: string;
  tableNumber: string;
  customerName: string;
  accountId?: string;
  notes?: string;
  items: OrderItem[];
  subtotal: number;
  serviceFee: number;
  total: number;
  status: OrderStatus;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type UserRole = 'cliente' | 'administrador';

export interface Account {
  id: string;
  firstName: string;
  lastName: string;
  fullName: string;
  role: UserRole;
  pinSalt: string;
  pinHash: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface SessionUser {
  id: string;
  firstName: string;
  lastName: string;
  fullName: string;
  role: UserRole;
  authSource: 'pin' | 'google';
}

export interface RestaurantSettings {
  name: string;
  tagline?: string;
  serviceFeePercent: number;
  currency: string;
  phone?: string;
  address?: string;
  hours?: string;
  instagram?: string;
  updatedAt?: unknown;
}

export interface CartItem {
  product: Product;
  quantity: number;
}

export const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  pendente: 'Recebido',
  em_preparo: 'Em preparo',
  pronto: 'Pronto',
  entregue: 'Entregue',
  cancelado: 'Cancelado',
};
