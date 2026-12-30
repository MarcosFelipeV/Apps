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
  // Identidade da empresa e do aplicativo
  name: string;
  appName?: string;
  businessNiche?: string;
  logoUrl?: string;
  catalogLabel?: string;
  unitLabel?: string;

  // Capa, banner e tela de carregamento
  heroImageUrl?: string;
  bannerEnabled?: boolean;
  bannerTitle?: string;
  bannerSubtitle?: string;
  bannerImageUrl?: string;
  bannerCtaLabel?: string;
  bannerCtaUrl?: string;
  splashEnabled?: boolean;
  splashTitle?: string;
  splashSubtitle?: string;
  splashImageUrl?: string;
  splashBgColor?: string;

  // Paleta de cores personalizada
  themePreset?: string;
  primaryColor?: string;
  backgroundColor?: string;
  surfaceColor?: string;
  textColor?: string;

  // Mensagens de boas-vindas e retorno
  welcomeKicker?: string;
  tagline?: string;
  welcomeMessage?: string;
  orderSuccessMessage?: string;

  // Contatos
  phone?: string;
  whatsapp?: string;
  email?: string;
  website?: string;
  instagram?: string;
  address?: string;
  hours?: string;

  // Regras de negócio
  serviceFeePercent: number;
  currency: string;
  minOrderValue?: number;
  deliveryFee?: number;
  allowTableOrders?: boolean;
  allowCounterPickup?: boolean;
  allowDelivery?: boolean;
  storeOpen?: boolean;
  acceptedPaymentMethods?: string;
  businessRulesNote?: string;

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
