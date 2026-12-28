import { useEffect, useMemo, useState } from 'react';
import { ShoppingBag, Search, Plus, Check, QrCode, Shield, WifiOff, Edit3, LogOut, ArrowUpRight } from 'lucide-react';
import {
  collection,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
} from 'firebase/firestore';
import { db } from './lib/firebase';
import { extractTimestampMs, formatBRL } from './lib/crypto';
import {
  DEFAULT_SETTINGS,
  HERO_IMAGE,
  INITIAL_CATEGORIES,
  INITIAL_PRODUCTS,
  INITIAL_TABLES,
} from './lib/seedData';
import type {
  CartItem,
  Category,
  DiningTable,
  Order,
  Product,
  RestaurantSettings,
  SessionUser,
} from './types';
import { useOnlineStatus } from './hooks/usePWAInstall';
import { ErrorBoundary } from './components/ErrorBoundary';
import { PWAInstallButton } from './components/PWAInstallButton';
import { ProductImage } from './components/ProductImage';
import { ProductDetailModal } from './components/ProductDetailModal';
import { CartDrawer } from './components/CartDrawer';
import { AuthModal } from './components/AuthModal';
import { QRCodeModal } from './components/QRCodeModal';
import { AdminPanel } from './components/AdminPanel';
import { CrownLogo } from './components/CrownLogo';

const SESSION_KEY = 'menue_session_v1';
const VIEW_KEY = 'menue_view_v1';

function readSavedSession(): SessionUser | null {
  try {
    const raw = sessionStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as SessionUser;
    if (parsed && parsed.fullName && parsed.role) return parsed;
    return null;
  } catch {
    return null;
  }
}

function readSavedView(user: SessionUser | null): 'menu' | 'admin' {
  if (user?.role !== 'administrador') return 'menu';
  try {
    const saved = sessionStorage.getItem(VIEW_KEY);
    return saved === 'menu' ? 'menu' : 'admin';
  } catch {
    return 'admin';
  }
}

function readTableFromUrl(): string {
  if (typeof window === 'undefined') return '';
  const params = new URLSearchParams(window.location.search);
  return (params.get('mesa') || '').trim().slice(0, 20);
}

function DigitalMenuApp() {
  const isOnline = useOnlineStatus();
  const [urlTable] = useState<string>(() => readTableFromUrl());

  // Firestore real-time state with graceful fallback to curated showcase data
  const [dbCategories, setDbCategories] = useState<Category[] | null>(null);
  const [dbProducts, setDbProducts] = useState<Product[] | null>(null);
  const [dbTables, setDbTables] = useState<DiningTable[] | null>(null);
  const [dbSettings, setDbSettings] = useState<RestaurantSettings | null>(null);
  const [orders, setOrders] = useState<Order[]>([]);

  // Cart & session
  const [cart, setCart] = useState<CartItem[]>([]);
  const [sessionUser, setSessionUser] = useState<SessionUser | null>(() =>
    readSavedSession()
  );

  // View & UI state
  const [view, setViewState] = useState<'menu' | 'admin'>(() =>
    readSavedView(readSavedSession())
  );
  const [adminInitialTab, setAdminInitialTab] = useState<'visao' | 'pedidos' | 'catalogo' | 'categorias' | 'mesas' | 'config'>('visao');
  const [adminOpenNewProduct, setAdminOpenNewProduct] = useState(false);
  const [adminEditProduct, setAdminEditProduct] = useState<Product | null>(null);
  const [selectedCategory, setSelectedCategory] = useState<string>('todas');
  const [searchTerm, setSearchTerm] = useState('');
  const [activeProduct, setActiveProduct] = useState<Product | null>(null);
  const [cartOpen, setCartOpen] = useState(false);
  const [authOpen, setAuthOpen] = useState(false);
  const [authPreferAdmin, setAuthPreferAdmin] = useState(false);
  const [qrOpen, setQrOpen] = useState(false);
  const [justAddedId, setJustAddedId] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const setView = (next: 'menu' | 'admin') => {
    setViewState(next);
    try {
      sessionStorage.setItem(VIEW_KEY, next);
    } catch {
      // ignore
    }
  };

  const notify = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((curr) => (curr === msg ? null : curr));
    }, 3200);
  };

  useEffect(() => {
    const unsubCats = onSnapshot(
      query(collection(db, 'categories'), orderBy('sortOrder', 'asc'), limit(40)),
      (snap) => {
        const list: Category[] = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<Category, 'id'>),
        }));
        setDbCategories(list);
      },
      () => {
        setDbCategories([]);
      }
    );

    const unsubProds = onSnapshot(
      query(collection(db, 'products'), orderBy('sortOrder', 'asc'), limit(120)),
      (snap) => {
        const list: Product[] = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<Product, 'id'>),
        }));
        setDbProducts(list);
      },
      () => {
        setDbProducts([]);
      }
    );

    const unsubTables = onSnapshot(
      query(collection(db, 'tables'), limit(60)),
      (snap) => {
        const list: DiningTable[] = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<DiningTable, 'id'>),
        }));
        setDbTables(list);
      },
      () => {
        setDbTables([]);
      }
    );

    const unsubSettings = onSnapshot(
      doc(db, 'settings', 'restaurant'),
      (snap) => {
        if (snap.exists()) {
          setDbSettings(snap.data() as RestaurantSettings);
        } else {
          setDbSettings(null);
        }
      },
      () => {
        setDbSettings(null);
      }
    );

    return () => {
      unsubCats();
      unsubProds();
      unsubTables();
      unsubSettings();
    };
  }, []);

  // Carrega pedidos em tempo real apenas para administradores (economiza leituras)
  const isAdminUser = sessionUser?.role === 'administrador';
  useEffect(() => {
    if (!isAdminUser) {
      setOrders([]);
      return;
    }
    const unsubOrders = onSnapshot(
      query(collection(db, 'orders'), limit(80)),
      (snap) => {
        const list: Order[] = snap.docs
          .map((d) => ({
            id: d.id,
            ...(d.data() as Omit<Order, 'id'>),
          }))
          .sort((a, b) => extractTimestampMs(b.createdAt) - extractTimestampMs(a.createdAt));
        setOrders(list);
      },
      () => {
        setOrders([]);
      }
    );
    return unsubOrders;
  }, [isAdminUser]);

  const isUsingSeedFallback =
    (dbProducts !== null && dbProducts.length === 0) &&
    (dbCategories !== null && dbCategories.length === 0);

  const persistedProductIds = useMemo(
    () => new Set((dbProducts || []).map((p) => p.id)),
    [dbProducts]
  );

  const categories = useMemo(
    () => (dbCategories && dbCategories.length > 0 ? dbCategories : INITIAL_CATEGORIES),
    [dbCategories]
  );

  const products = useMemo(
    () => (dbProducts && dbProducts.length > 0 ? dbProducts : INITIAL_PRODUCTS),
    [dbProducts]
  );

  const tables = useMemo(
    () => (dbTables && dbTables.length > 0 ? dbTables : INITIAL_TABLES),
    [dbTables]
  );

  const settings = dbSettings || DEFAULT_SETTINGS;

  useEffect(() => {
    if (settings.name) {
      document.title = `${settings.name} — Cardápio Digital`;
    }
  }, [settings.name]);

  const visibleProducts = useMemo(() => {
    const term = searchTerm.trim().toLowerCase();
    return products.filter((prod) => {
      if (!prod.available && !isAdminUser) return false;
      const matchesCat =
        selectedCategory === 'todas' || prod.categoryId === selectedCategory;
      const matchesSearch =
        !term ||
        prod.name.toLowerCase().includes(term) ||
        (prod.description || '').toLowerCase().includes(term) ||
        prod.categoryName.toLowerCase().includes(term);
      return matchesCat && matchesSearch;
    });
  }, [products, selectedCategory, searchTerm, isAdminUser]);

  const featuredProducts = useMemo(
    () => products.filter((p) => p.featured && (p.available || isAdminUser)).slice(0, 3),
    [products, isAdminUser]
  );

  const totalItems = useMemo(
    () => cart.reduce((sum, item) => sum + item.quantity, 0),
    [cart]
  );

  const addToCart = (product: Product, qty = 1) => {
    setCart((prev) => {
      const existing = prev.find((item) => item.product.id === product.id);
      if (existing) {
        return prev.map((item) =>
          item.product.id === product.id
            ? { ...item, quantity: Math.min(20, item.quantity + qty) }
            : item
        );
      }
      return [...prev, { product, quantity: qty }];
    });
    setJustAddedId(product.id);
    window.setTimeout(() => {
      setJustAddedId((curr) => (curr === product.id ? null : curr));
    }, 900);
    notify(`${product.name} adicionado à sacola.`);
  };

  const updateCartQty = (productId: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((item) =>
          item.product.id === productId
            ? { ...item, quantity: item.quantity + delta }
            : item
        )
        .filter((item) => item.quantity > 0)
    );
  };

  const handleAuthenticated = (user: SessionUser) => {
    setSessionUser(user);
    try {
      sessionStorage.setItem(SESSION_KEY, JSON.stringify(user));
    } catch {
      // sessionStorage indisponível
    }
    notify(`Bem-vindo(a), ${user.firstName}.`);
    setAuthPreferAdmin(false);
    // Qualquer login como administrador leva diretamente ao Painel Executivo
    if (user.role === 'administrador') {
      setAdminInitialTab('visao');
      setView('admin');
    }
  };

  const handleLogout = () => {
    setSessionUser(null);
    setView('menu');
    setAdminOpenNewProduct(false);
    setAdminEditProduct(null);
    try {
      sessionStorage.removeItem(SESSION_KEY);
      sessionStorage.removeItem(VIEW_KEY);
    } catch {
      // ignore
    }
    notify('Você saiu da sua conta.');
  };

  const openAdminArea = () => {
    if (sessionUser?.role === 'administrador') {
      setAdminInitialTab('visao');
      setView('admin');
      return;
    }
    setAuthPreferAdmin(true);
    setAuthOpen(true);
  };

  const openAdminToNewProduct = () => {
    setAdminInitialTab('catalogo');
    setAdminEditProduct(null);
    setAdminOpenNewProduct(true);
    setView('admin');
  };

  const openAdminToEditProduct = (product: Product) => {
    setAdminInitialTab('catalogo');
    setAdminOpenNewProduct(false);
    setAdminEditProduct(product);
    setView('admin');
  };

  if (view === 'admin' && sessionUser?.role === 'administrador') {
    return (
      <>
        <AdminPanel
          onBack={() => setView('menu')}
          sessionUser={sessionUser}
          categories={categories}
          products={products}
          tables={tables}
          orders={orders}
          settings={settings}
          isUsingSeedFallback={isUsingSeedFallback}
          persistedProductIds={persistedProductIds}
          initialTab={adminInitialTab}
          initialOpenNewProduct={adminOpenNewProduct}
          initialEditProduct={adminEditProduct}
          onConsumeInitialAction={() => {
            setAdminOpenNewProduct(false);
            setAdminEditProduct(null);
          }}
          onNotify={notify}
          onOpenAuth={() => {
            setAuthPreferAdmin(false);
            setAuthOpen(true);
          }}
        />
        <AuthModal
          open={authOpen}
          onClose={() => setAuthOpen(false)}
          sessionUser={sessionUser}
          onAuthenticated={handleAuthenticated}
          onLogout={handleLogout}
          onOpenAdminPanel={() => setView('admin')}
          preferAdmin={authPreferAdmin}
        />
        {toast && (
          <div className="animate-toast-in fixed bottom-6 left-1/2 z-[60] px-5 py-3 rounded-lg bg-[#1A1A1F] border border-[#C9A96E]/45 text-xs font-medium text-[#F5F3EF] shadow-2xl whitespace-nowrap">
            {toast}
          </div>
        )}
      </>
    );
  }

  return (
    <div className="min-h-screen bg-[#0B0B0D] text-[#F5F3EF] flex flex-col">
      {/* Faixa superior não-fixa de identificação do protótipo ProboHub */}
      <div className="bg-[#121114] border-b border-[#C9A96E]/25">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-2 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-[11px] sm:text-xs">
          <p className="text-[#C9C3B8] tracking-wide">
            <span className="text-[#DFC28D] font-semibold">ProboHub</span>
            <span className="mx-2 text-[#66635C]">·</span>
            <span>Protótipo teste</span>
          </p>
          <a
            href="https://probohubapp.com.br"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 font-medium text-[#DFC28D] hover:text-[#F5F3EF] transition-colors whitespace-nowrap"
          >
            <span>Versão sob medida em https://probohubapp.com.br</span>
            <ArrowUpRight className="w-3.5 h-3.5" />
          </a>
        </div>
      </div>

      {/* Barra superior: 3 zonas exatas */}
      <header className="sticky top-0 z-30 h-16 border-b border-white/8 bg-[#0B0B0D]/88 backdrop-blur-md">
        <div className="max-w-7xl mx-auto h-full px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-8">
          <a
            href="#inicio"
            className="inline-flex items-center gap-2.5 font-display text-2xl sm:text-[26px] font-semibold tracking-tight text-[#F5F3EF] hover:text-[#DFC28D] transition-colors whitespace-nowrap shrink-0 group"
          >
            <CrownLogo className="w-6 h-5 shrink-0 transition-transform duration-300 group-hover:-translate-y-0.5" />
            <span>{settings.name}</span>
          </a>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-[#A8A39A]">
            <a
              href="#destaques"
              className="hover:text-[#F5F3EF] transition-colors whitespace-nowrap shrink-0"
            >
              Destaques
            </a>
            <a
              href="#cardapio"
              className="hover:text-[#F5F3EF] transition-colors whitespace-nowrap shrink-0"
            >
              Cardápio
            </a>
            <button
              type="button"
              onClick={() => setQrOpen(true)}
              className="hover:text-[#F5F3EF] transition-colors whitespace-nowrap shrink-0"
            >
              QR Mesa
            </button>
            <button
              type="button"
              onClick={openAdminArea}
              className="hover:text-[#DFC28D] transition-colors whitespace-nowrap shrink-0"
            >
              Painel
            </button>
          </nav>

          <button
            type="button"
            onClick={() => setCartOpen(true)}
            className="btn-champagne inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 min-h-[40px]"
          >
            <ShoppingBag className="w-3.5 h-3.5" />
            <span>Sacola</span>
            {totalItems > 0 && (
              <span className="tabular-nums font-bold">({totalItems})</span>
            )}
          </button>
        </div>
      </header>

      {/* Barra de controles ativa quando o Administrador visualiza o cardápio */}
      {isAdminUser && (
        <div className="border-b border-[#C9A96E]/30 bg-[#171510]">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-2.5 flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex items-center gap-2 text-xs text-[#DFC28D]">
              <Shield className="w-3.5 h-3.5 shrink-0" />
              <span>
                Modo Administrador · <strong>{sessionUser?.firstName}</strong>
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={openAdminToNewProduct}
                className="btn-obsidian inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium min-h-[34px] whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                Novo prato
              </button>
              <button
                type="button"
                onClick={openAdminArea}
                className="btn-champagne inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold min-h-[34px] whitespace-nowrap"
              >
                Abrir Painel
              </button>
              <button
                type="button"
                onClick={handleLogout}
                aria-label="Sair"
                className="inline-flex items-center justify-center min-h-[34px] min-w-[34px] rounded-lg border border-white/12 text-[#A8A39A] hover:text-[#F5F3EF] transition-colors"
              >
                <LogOut className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}

      <main className="flex-1">
        {/* Hero editorial */}
        <section
          id="inicio"
          className="relative min-h-[520px] sm:min-h-[600px] lg:min-h-[650px] flex items-end overflow-hidden border-b border-white/8"
        >
          <img
            src={HERO_IMAGE}
            alt="Salão do Menuê"
            referrerPolicy="no-referrer"
            className="absolute inset-0 w-full h-full object-cover object-center scale-[1.01]"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#0B0B0D] via-[#0B0B0D]/60 to-[#0B0B0D]/25" />

          <div className="relative z-10 w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pb-14 sm:pb-20 pt-24">
            <div className="max-w-2xl">
              <p className="text-xs tracking-[0.22em] text-[#DFC28D] mb-4">
                {urlTable
                  ? `Bem-vindo à Mesa ${urlTable}`
                  : settings.address || 'Jardins, São Paulo'}
              </p>
              <h1
                className="font-display font-medium text-[#F5F3EF] leading-[1.03] tracking-tight mb-5"
                style={{
                  fontSize: 'clamp(2.5rem, 5.2vw, 4.5rem)',
                  textWrap: 'balance',
                }}
              >
                {settings.tagline || 'Alta gastronomia contemporânea em cada detalhe'}
              </h1>
              <p className="text-sm sm:text-base text-[#D5CFC4] leading-relaxed max-w-xl mb-8">
                Escolha seus pratos, envie seu pedido diretamente da mesa e acompanhe o preparo com discrição e agilidade.
              </p>

              <div className="flex flex-wrap items-center gap-3">
                <a
                  href="#cardapio"
                  className="btn-champagne luxury-sheen inline-flex items-center justify-center px-6 py-3 rounded-lg text-sm font-semibold min-h-[44px] whitespace-nowrap"
                >
                  Explorar cardápio
                </a>
                <PWAInstallButton variant="hero" />
                <button
                  type="button"
                  onClick={() => {
                    setAuthPreferAdmin(false);
                    setAuthOpen(true);
                  }}
                  className="btn-obsidian inline-flex items-center justify-center px-5 py-3 rounded-lg text-sm font-medium min-h-[44px] whitespace-nowrap"
                >
                  {sessionUser ? sessionUser.firstName : 'Entrar'}
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* Destaques do Chef */}
        {featuredProducts.length > 0 && (
          <section
            id="destaques"
            className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 sm:py-20 border-b border-white/8"
          >
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-10">
              <div>
                <p className="text-xs tracking-[0.2em] text-[#C9A96E] mb-2">
                  Curadoria da noite
                </p>
                <h2 className="font-display text-3xl sm:text-4xl font-medium text-[#F5F3EF]">
                  Assinaturas da casa
                </h2>
              </div>
              <p className="text-sm text-[#A8A39A] max-w-md">
                Criações sazonais executadas com insumos nobres e finalizadas à mesa.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6 lg:gap-8">
              {featuredProducts.map((product) => {
                const isAdded = justAddedId === product.id;
                return (
                  <article
                    key={product.id}
                    className="luxury-card group rounded-2xl bg-[#131316] border border-white/8 overflow-hidden flex flex-col"
                  >
                    <button
                      type="button"
                      onClick={() => setActiveProduct(product)}
                      className="text-left block w-full overflow-hidden"
                    >
                      <ProductImage
                        src={product.imageUrl}
                        alt={product.name}
                        categoryName={product.categoryName}
                      />
                    </button>

                    <div className="p-6 flex-1 flex flex-col">
                      <div className="flex items-center gap-2 text-xs text-[#A8A39A] mb-2">
                        <span className="text-[#C9A96E]">{product.categoryName}</span>
                        {product.prepTime && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>{product.prepTime}</span>
                          </>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => setActiveProduct(product)}
                        className="text-left"
                      >
                        <h3 className="font-display text-2xl font-medium text-[#F5F3EF] group-hover:text-[#DFC28D] transition-colors leading-snug mb-2">
                          {product.name}
                        </h3>
                      </button>

                      <p className="text-sm text-[#A8A39A] leading-relaxed line-clamp-2 mb-6">
                        {product.description}
                      </p>

                      <div className="mt-auto pt-4 border-t border-white/8 flex items-center justify-between gap-2">
                        <span className="text-base font-semibold tabular-nums text-[#F5F3EF]">
                          {formatBRL(product.price)}
                        </span>
                        <div className="flex items-center gap-2">
                          {isAdminUser && (
                            <button
                              type="button"
                              onClick={() => openAdminToEditProduct(product)}
                              className="btn-obsidian inline-flex items-center justify-center gap-1 px-3 py-2 rounded-lg text-xs font-medium min-h-[40px] whitespace-nowrap"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                              Editar
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={!product.available}
                            onClick={() => addToCart(product, 1)}
                            className={`inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold min-h-[40px] whitespace-nowrap transition-all disabled:opacity-45 ${
                              isAdded
                                ? 'bg-[#2C4A38] text-[#D8F3E1] border border-[#56A876]/50'
                                : 'btn-obsidian'
                            }`}
                          >
                            {isAdded ? (
                              <>
                                <Check className="w-3.5 h-3.5" />
                                Adicionado
                              </>
                            ) : (
                              <>
                                <Plus className="w-3.5 h-3.5" />
                                Adicionar
                              </>
                            )}
                          </button>
                        </div>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          </section>
        )}

        {/* Cardápio completo com categorias e busca */}
        <section
          id="cardapio"
          className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 sm:py-20"
        >
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 mb-8">
            <div>
              <p className="text-xs tracking-[0.2em] text-[#C9A96E] mb-2">
                Menu completo
              </p>
              <h2 className="font-display text-3xl sm:text-4xl font-medium text-[#F5F3EF]">
                Explore por categoria
              </h2>
            </div>

            <div className="relative w-full lg:w-80">
              <Search className="w-4 h-4 text-[#A8A39A] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Buscar prato, drink ou ingrediente..."
                className="w-full h-11 pl-10 pr-4 rounded-lg bg-[#131316] border border-white/12 text-sm text-[#F5F3EF] placeholder:text-[#757168] focus:outline-none focus:border-[#C9A96E] transition-colors"
              />
            </div>
          </div>

          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-3 mb-10 border-b border-white/8">
            <button
              type="button"
              onClick={() => setSelectedCategory('todas')}
              className={`px-4 py-2 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 min-h-[40px] transition-colors ${
                selectedCategory === 'todas'
                  ? 'bg-[#C9A96E] text-[#0B0B0D]'
                  : 'bg-[#131316] text-[#A8A39A] border border-white/10 hover:text-[#F5F3EF] hover:border-[#C9A96E]/40'
              }`}
            >
              Todas
            </button>
            {categories
              .filter((c) => c.active)
              .map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setSelectedCategory(cat.id)}
                  className={`px-4 py-2 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 min-h-[40px] transition-colors ${
                    selectedCategory === cat.id
                      ? 'bg-[#C9A96E] text-[#0B0B0D]'
                      : 'bg-[#131316] text-[#A8A39A] border border-white/10 hover:text-[#F5F3EF] hover:border-[#C9A96E]/40'
                  }`}
                >
                  {cat.name}
                </button>
              ))}
          </div>

          {visibleProducts.length === 0 ? (
            <div className="border border-white/10 bg-[#131316] rounded-2xl py-16 text-center">
              <p className="font-display text-2xl text-[#F5F3EF] mb-2">
                Nenhum item encontrado
              </p>
              <p className="text-sm text-[#A8A39A] mb-5">
                Tente buscar outro termo ou exibir todas as categorias.
              </p>
              <button
                type="button"
                onClick={() => {
                  setSelectedCategory('todas');
                  setSearchTerm('');
                }}
                className="btn-obsidian px-5 py-2.5 rounded-lg text-xs font-medium"
              >
                Limpar filtros
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 lg:gap-8">
              {visibleProducts.map((product) => {
                const isAdded = justAddedId === product.id;
                return (
                  <article
                    key={product.id}
                    className="luxury-card group rounded-2xl bg-[#131316] border border-white/8 overflow-hidden flex flex-col"
                  >
                    <button
                      type="button"
                      onClick={() => setActiveProduct(product)}
                      className="block w-full text-left overflow-hidden"
                    >
                      <ProductImage
                        src={product.imageUrl}
                        alt={product.name}
                        categoryName={product.categoryName}
                      />
                    </button>

                    <div className="p-6 flex-1 flex flex-col">
                      <div className="flex items-center gap-2 text-xs text-[#A8A39A] mb-1.5">
                        <span className="text-[#C9A96E]">{product.categoryName}</span>
                        {product.servingNote && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>{product.servingNote}</span>
                          </>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => setActiveProduct(product)}
                        className="text-left"
                      >
                        <h3 className="font-display text-2xl font-medium text-[#F5F3EF] group-hover:text-[#DFC28D] transition-colors leading-snug mb-2">
                          {product.name}
                        </h3>
                      </button>

                      <p className="text-sm text-[#A8A39A] leading-relaxed line-clamp-2 mb-6">
                        {product.description}
                      </p>

                      <div className="mt-auto pt-4 border-t border-white/8 flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="text-base font-semibold tabular-nums text-[#F5F3EF]">
                            {formatBRL(product.price)}
                          </span>
                          {!product.available && (
                            <span className="text-[11px] text-[#E6B87A]">Pausado</span>
                          )}
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          {isAdminUser && (
                            <button
                              type="button"
                              onClick={() => openAdminToEditProduct(product)}
                              className="btn-obsidian inline-flex items-center justify-center gap-1 px-3 py-2 rounded-lg text-xs font-medium min-h-[40px] whitespace-nowrap"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                              Editar
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={!product.available}
                            onClick={() => addToCart(product, 1)}
                            className={`inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold min-h-[40px] whitespace-nowrap transition-all disabled:opacity-45 ${
                              isAdded
                                ? 'bg-[#2C4A38] text-[#D8F3E1] border border-[#56A876]/50'
                                : 'btn-obsidian'
                            }`}
                          >
                            {isAdded ? (
                              <>
                                <Check className="w-3.5 h-3.5" />
                                No carrinho
                              </>
                            ) : (
                              <>
                                <Plus className="w-3.5 h-3.5" />
                                Pedir
                              </>
                            )}
                          </button>
                        </div>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>

        {/* Experiência & QR Code na mesa */}
        <section className="border-t border-white/8 bg-[#0F0F12]">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 sm:py-20 grid grid-cols-1 lg:grid-cols-2 gap-10 items-center">
            <div>
              <p className="text-xs tracking-[0.2em] text-[#C9A96E] mb-3">
                Atendimento em mesa
              </p>
              <h2 className="font-display text-3xl sm:text-4xl font-medium text-[#F5F3EF] leading-tight mb-4">
                QR Code exclusivo para cada mesa do seu salão
              </h2>
              <p className="text-sm sm:text-base text-[#A8A39A] leading-relaxed mb-7 max-w-lg">
                Seus convidados apontam a câmera do celular e abrem o cardápio instantaneamente no navegador — sem baixar nada e com o número da mesa já vinculado ao pedido.
              </p>
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => setQrOpen(true)}
                  className="btn-champagne inline-flex items-center gap-2 px-6 py-3 rounded-lg text-sm font-semibold min-h-[44px]"
                >
                  <QrCode className="w-4 h-4" />
                  Gerar QR Code da mesa
                </button>
                <button
                  type="button"
                  onClick={openAdminArea}
                  className="btn-obsidian inline-flex items-center gap-2 px-5 py-3 rounded-lg text-sm font-medium min-h-[44px]"
                >
                  <Shield className="w-4 h-4" />
                  Gerenciar estabelecimento
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4 sm:gap-6 border-t lg:border-t-0 lg:border-l border-white/10 pt-8 lg:pt-0 lg:pl-12">
              <div>
                <p className="font-display text-4xl sm:text-5xl text-[#DFC28D] tabular-nums mb-1">
                  {categories.length}
                </p>
                <p className="text-xs text-[#A8A39A]">Categorias organizadas</p>
              </div>
              <div>
                <p className="font-display text-4xl sm:text-5xl text-[#DFC28D] tabular-nums mb-1">
                  {products.length}
                </p>
                <p className="text-xs text-[#A8A39A]">Pratos, drinks e experiências</p>
              </div>
              <div>
                <p className="font-display text-4xl sm:text-5xl text-[#DFC28D] tabular-nums mb-1">
                  {tables.length}
                </p>
                <p className="text-xs text-[#A8A39A]">Mesas com QR Code pronto</p>
              </div>
              <div>
                <p className="font-display text-4xl sm:text-5xl text-[#DFC28D] tabular-nums mb-1">
                  4
                </p>
                <p className="text-xs text-[#A8A39A]">Dígitos para login rápido</p>
              </div>
            </div>
          </div>
        </section>
        {/* Apresentação do protótipo ProboHub */}
        <section className="border-t border-[#C9A96E]/20 bg-[#111013]">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 sm:py-16 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-8">
            <div className="max-w-2xl">
              <p className="text-xs tracking-[0.2em] uppercase text-[#C9A96E] mb-3">
                Protótipo teste · ProboHub
              </p>
              <h2 className="font-display text-3xl sm:text-4xl font-medium text-[#F5F3EF] leading-tight mb-3">
                Quer um aplicativo como este, personalizado sob medida?
              </h2>
              <p className="text-sm sm:text-base text-[#A8A39A] leading-relaxed">
                Este cardápio digital é um protótipo teste desenvolvido pela marca{' '}
                <strong className="text-[#F5F3EF] font-medium">ProboHub</strong>. Encomende uma versão exclusiva com sua marca, domínio, catálogo e funcionalidades sob medida para o seu negócio.
              </p>
            </div>

            <div className="flex flex-col sm:flex-row lg:flex-col items-start sm:items-center lg:items-end gap-3 shrink-0">
              <a
                href="https://probohubapp.com.br"
                target="_blank"
                rel="noopener noreferrer"
                className="btn-champagne inline-flex items-center gap-2 px-6 py-3.5 rounded-lg text-sm font-semibold min-h-[46px] whitespace-nowrap"
              >
                <span>Conhecer a ProboHub</span>
                <ArrowUpRight className="w-4 h-4" />
              </a>
              <a
                href="https://probohubapp.com.br"
                target="_blank"
                rel="noopener noreferrer"
                className="text-xs tracking-wide text-[#DFC28D] hover:text-[#F5F3EF] transition-colors"
              >
                https://probohubapp.com.br
              </a>
            </div>
          </div>
        </section>
      </main>

      {/* Rodapé limpo */}
      <footer className="border-t border-white/8 bg-[#0B0B0D] pb-20 md:pb-8">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 flex flex-col gap-6">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
            <div>
              <p className="inline-flex items-center gap-2 font-display text-2xl font-medium text-[#F5F3EF]">
                <CrownLogo className="w-5 h-4 shrink-0" />
                <span>{settings.name}</span>
              </p>
              <p className="text-xs text-[#A8A39A] mt-1">
                {settings.hours} · {settings.phone}
              </p>
              <p className="text-xs text-[#757168] mt-1">{settings.address}</p>
            </div>
            <div className="flex flex-wrap items-center gap-6">
              <PWAInstallButton variant="footer" />
              <button
                type="button"
                onClick={() => setQrOpen(true)}
                className="text-xs text-[#A8A39A] hover:text-[#F5F3EF] transition-colors"
              >
                QR Codes
              </button>
              <button
                type="button"
                onClick={openAdminArea}
                className="text-xs text-[#A8A39A] hover:text-[#DFC28D] transition-colors"
              >
                Área administrativa
              </button>
            </div>
          </div>

          <div className="pt-5 border-t border-white/8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 text-xs text-[#8A857C]">
            <p>
              Protótipo teste da marca{' '}
              <span className="text-[#C9C3B8] font-medium">ProboHub</span>
            </p>
            <a
              href="https://probohubapp.com.br"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-[#DFC28D] hover:text-[#F5F3EF] transition-colors"
            >
              <span>Adquira sob medida em https://probohubapp.com.br</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </a>
          </div>
        </div>
      </footer>

      {/* Barra mobile compacta (respeita limite de 15% da altura) */}
      <div className="md:hidden fixed bottom-0 left-0 right-0 z-30 border-t border-white/10 bg-[#0B0B0D]/95 backdrop-blur-md pb-safe">
        <div className="grid grid-cols-4 h-14">
          <a
            href="#cardapio"
            className="flex flex-col items-center justify-center text-[11px] font-medium text-[#DFC28D]"
          >
            Cardápio
          </a>
          <button
            type="button"
            onClick={() => setQrOpen(true)}
            className="flex flex-col items-center justify-center text-[11px] font-medium text-[#A8A39A] active:text-[#DFC28D]"
          >
            QR Mesa
          </button>
          <button
            type="button"
            onClick={() => setCartOpen(true)}
            className="flex flex-col items-center justify-center text-[11px] font-medium text-[#A8A39A] active:text-[#DFC28D] tabular-nums"
          >
            Sacola{totalItems > 0 ? ` (${totalItems})` : ''}
          </button>
          <button
            type="button"
            onClick={openAdminArea}
            className="flex flex-col items-center justify-center text-[11px] font-medium text-[#A8A39A] active:text-[#DFC28D]"
          >
            Painel
          </button>
        </div>
      </div>

      {/* Indicador offline discreto */}
      {!isOnline && (
        <div className="fixed bottom-16 md:bottom-4 left-4 z-50 flex items-center gap-2 rounded-lg bg-[#3D2E14] border border-[#C9A96E]/50 px-3.5 py-2 text-xs font-medium text-[#F5E6C8] shadow-xl">
          <WifiOff className="w-3.5 h-3.5" />
          Modo offline — exibindo cardápio salvo
        </div>
      )}

      {/* Toast discreto */}
      {toast && (
        <div className="animate-toast-in fixed bottom-20 md:bottom-6 left-1/2 z-[60] px-5 py-3 rounded-lg bg-[#1A1A1F] border border-[#C9A96E]/45 text-xs font-medium text-[#F5F3EF] shadow-2xl whitespace-nowrap">
          {toast}
        </div>
      )}

      <ProductDetailModal
        product={activeProduct}
        onClose={() => setActiveProduct(null)}
        onAdd={addToCart}
        isAdmin={isAdminUser}
        onEdit={openAdminToEditProduct}
      />

      <CartDrawer
        open={cartOpen}
        onClose={() => setCartOpen(false)}
        items={cart}
        onUpdateQty={updateCartQty}
        onClearCart={() => setCart([])}
        tables={tables}
        initialTable={urlTable}
        serviceFeePercent={settings.serviceFeePercent}
        sessionUser={sessionUser}
        onOrderCreated={(ord) => notify(`Pedido ${ord.orderNumber} enviado.`)}
      />

      <AuthModal
        open={authOpen}
        onClose={() => {
          setAuthOpen(false);
          setAuthPreferAdmin(false);
        }}
        sessionUser={sessionUser}
        onAuthenticated={handleAuthenticated}
        onLogout={handleLogout}
        onOpenAdminPanel={() => setView('admin')}
        preferAdmin={authPreferAdmin}
      />

      <QRCodeModal
        open={qrOpen}
        onClose={() => setQrOpen(false)}
        tables={tables}
        restaurantName={settings.name}
        initialTable={urlTable}
      />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <DigitalMenuApp />
    </ErrorBoundary>
  );
}
