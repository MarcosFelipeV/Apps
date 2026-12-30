import { useEffect, useMemo, useState } from 'react';
import {
  ShoppingBag,
  Search,
  Plus,
  Check,
  QrCode,
  Shield,
  WifiOff,
  Edit3,
  LogOut,
  ArrowUpRight,
  MessageCircle,
  Palette,
} from 'lucide-react';
import {
  collection,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
} from 'firebase/firestore';
import { db } from './lib/firebase';
import {
  buildWhatsappHref,
  extractTimestampMs,
  formatBRL,
  isSafeExternalOrHashUrl,
  isSafeImageUrl,
} from './lib/crypto';
import {
  HERO_IMAGE,
  INITIAL_CATEGORIES,
  INITIAL_PRODUCTS,
  INITIAL_TABLES,
  mergeWithDefaultSettings,
} from './lib/seedData';
import { applyThemeToDocument } from './lib/theme';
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
import { AdminPanel, type AdminTab } from './components/AdminPanel';
import { BrandMark } from './components/BrandMark';
import { SplashScreen } from './components/SplashScreen';

const SESSION_KEY = 'menue_session_v1';
const VIEW_KEY = 'menue_view_v1';
const SPLASH_SEEN_KEY = 'menue_splash_seen_v1';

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

function hasSeenSplashThisSession(): boolean {
  try {
    return sessionStorage.getItem(SPLASH_SEEN_KEY) === '1';
  } catch {
    return false;
  }
}

function DigitalMenuApp() {
  const isOnline = useOnlineStatus();
  const [urlTable] = useState<string>(() => readTableFromUrl());

  // Firestore real-time state with graceful fallback to curated showcase data
  const [dbCategories, setDbCategories] = useState<Category[] | null>(null);
  const [dbProducts, setDbProducts] = useState<Product[] | null>(null);
  const [dbTables, setDbTables] = useState<DiningTable[] | null>(null);
  const [dbSettings, setDbSettings] = useState<Partial<RestaurantSettings> | null>(null);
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
  const [adminInitialTab, setAdminInitialTab] = useState<AdminTab>('visao');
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
  const [showSplash, setShowSplash] = useState<boolean>(() => !hasSeenSplashThisSession());
  const [previewSplashSettings, setPreviewSplashSettings] =
    useState<RestaurantSettings | null>(null);
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [bannerImgFailed, setBannerImgFailed] = useState(false);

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
          setDbSettings(snap.data() as Partial<RestaurantSettings>);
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

  // Carrega pedidos em tempo real apenas para administradores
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
    dbProducts !== null &&
    dbProducts.length === 0 &&
    dbCategories !== null &&
    dbCategories.length === 0;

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

  const settings = useMemo(() => mergeWithDefaultSettings(dbSettings), [dbSettings]);

  const appName = settings.appName || settings.name;
  const catalogLabel = settings.catalogLabel || 'Cardápio';
  const unitLabel = settings.unitLabel || 'Mesa';

  // Aplica paleta de cores personalizada e título dinâmico
  useEffect(() => {
    applyThemeToDocument(settings);
    if (appName) {
      document.title = `${appName} — ${catalogLabel} Digital`;
    }
  }, [settings, appName, catalogLabel]);

  useEffect(() => {
    setHeroImgFailed(false);
  }, [settings.heroImageUrl]);

  useEffect(() => {
    setBannerImgFailed(false);
  }, [settings.bannerImageUrl]);

  const handleSplashFinish = () => {
    setShowSplash(false);
    setPreviewSplashSettings(null);
    try {
      sessionStorage.setItem(SPLASH_SEEN_KEY, '1');
    } catch {
      // ignore
    }
  };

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

  const openAdminArea = (targetTab: AdminTab = 'visao') => {
    if (sessionUser?.role === 'administrador') {
      setAdminInitialTab(targetTab);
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

  const activeSplashSettings = previewSplashSettings
    ? previewSplashSettings
    : showSplash && settings.splashEnabled
      ? settings
      : null;

  if (view === 'admin' && sessionUser?.role === 'administrador') {
    return (
      <>
        {activeSplashSettings && (
          <SplashScreen
            settings={activeSplashSettings}
            onFinish={handleSplashFinish}
          />
        )}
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
          onPreviewSplash={(draft) => setPreviewSplashSettings(draft)}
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
          appName={appName}
          logoUrl={settings.logoUrl}
        />
        {toast && (
          <div className="animate-toast-in fixed bottom-6 left-1/2 z-[60] px-5 py-3 rounded-lg bg-[var(--brand-surface-elevated)] border border-[var(--brand-accent)]/45 text-xs font-medium text-[var(--brand-text)] shadow-2xl whitespace-nowrap">
            {toast}
          </div>
        )}
      </>
    );
  }

  const resolvedHeroSrc =
    !heroImgFailed && settings.heroImageUrl && isSafeImageUrl(settings.heroImageUrl, 200000)
      ? settings.heroImageUrl
      : HERO_IMAGE;

  const hasBanner =
    Boolean(settings.bannerEnabled) &&
    Boolean(settings.bannerTitle?.trim() || settings.bannerSubtitle?.trim());
  const resolvedBannerImg =
    !bannerImgFailed &&
    settings.bannerImageUrl &&
    isSafeImageUrl(settings.bannerImageUrl, 200000)
      ? settings.bannerImageUrl
      : null;
  const bannerHref =
    settings.bannerCtaUrl && isSafeExternalOrHashUrl(settings.bannerCtaUrl)
      ? settings.bannerCtaUrl
      : '#cardapio';
  const bannerIsExternal = bannerHref.startsWith('http');
  const whatsappHref = buildWhatsappHref(settings.whatsapp);
  const websiteHref =
    settings.website && isSafeExternalOrHashUrl(settings.website) && settings.website.startsWith('http')
      ? settings.website
      : null;

  return (
    <div className="min-h-screen brand-bg flex flex-col">
      {activeSplashSettings && (
        <SplashScreen settings={activeSplashSettings} onFinish={handleSplashFinish} />
      )}

      {/* Barra superior: 3 zonas exatas */}
      <header
        className="sticky top-0 z-30 h-16 border-b border-[var(--brand-border)] backdrop-blur-md"
        style={{ backgroundColor: 'rgba(var(--brand-bg-rgb), 0.88)' }}
      >
        <div className="max-w-7xl mx-auto h-full px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-8">
          <a
            href="#inicio"
            className="inline-flex items-center gap-2.5 font-display text-2xl sm:text-[26px] font-semibold tracking-tight hover:text-[var(--brand-accent-light)] transition-colors whitespace-nowrap shrink-0 group"
          >
            <BrandMark
              logoUrl={settings.logoUrl}
              alt={appName}
              className="h-8 w-auto max-w-[120px] object-contain rounded shrink-0"
              fallbackClassName="w-6 h-5 shrink-0 transition-transform duration-300 group-hover:-translate-y-0.5"
            />
            <span>{appName}</span>
          </a>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-[var(--brand-muted)]">
            <a
              href="#destaques"
              className="hover:text-[var(--brand-text)] transition-colors whitespace-nowrap shrink-0"
            >
              Destaques
            </a>
            <a
              href="#cardapio"
              className="hover:text-[var(--brand-text)] transition-colors whitespace-nowrap shrink-0"
            >
              {catalogLabel}
            </a>
            <button
              type="button"
              onClick={() => setQrOpen(true)}
              className="hover:text-[var(--brand-text)] transition-colors whitespace-nowrap shrink-0"
            >
              QR {unitLabel}
            </button>
            <button
              type="button"
              onClick={() => openAdminArea('visao')}
              className="hover:text-[var(--brand-accent-light)] transition-colors whitespace-nowrap shrink-0"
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

      {/* Aviso discreto quando estabelecimento está fechado para novos pedidos */}
      {settings.storeOpen === false && (
        <div className="border-b border-[#F2B8B5]/25 bg-[#3B1717]/80 text-[#FDE8E8]">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-2.5 text-xs flex flex-wrap items-center justify-between gap-2">
            <span>
              <strong>{settings.name}</strong> está temporariamente fechado para novos pedidos.
            </span>
            {settings.hours && <span className="opacity-85">Horário: {settings.hours}</span>}
          </div>
        </div>
      )}

      {/* Barra de controles ativa quando o Administrador visualiza o catálogo */}
      {isAdminUser && (
        <div className="border-b border-[var(--brand-accent)]/30 bg-[var(--brand-surface)]">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-2.5 flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex items-center gap-2 text-xs text-[var(--brand-accent-light)]">
              <Shield className="w-3.5 h-3.5 shrink-0" />
              <span>
                Modo Administrador · <strong>{sessionUser?.firstName}</strong>
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => openAdminArea('personalizacao')}
                className="btn-obsidian inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium min-h-[34px] whitespace-nowrap"
              >
                <Palette className="w-3.5 h-3.5" />
                Personalizar
              </button>
              <button
                type="button"
                onClick={openAdminToNewProduct}
                className="btn-obsidian inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium min-h-[34px] whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                Novo item
              </button>
              <button
                type="button"
                onClick={() => openAdminArea('visao')}
                className="btn-champagne inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold min-h-[34px] whitespace-nowrap"
              >
                Abrir Painel
              </button>
              <button
                type="button"
                onClick={handleLogout}
                aria-label="Sair"
                className="inline-flex items-center justify-center min-h-[34px] min-w-[34px] rounded-lg border border-[var(--brand-border-strong)] text-[var(--brand-muted)] hover:text-[var(--brand-text)] transition-colors"
              >
                <LogOut className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}

      <main className="flex-1">
        {/* Hero editorial com imagem de capa personalizável */}
        <section
          id="inicio"
          className="relative min-h-[520px] sm:min-h-[600px] lg:min-h-[650px] flex items-end overflow-hidden border-b border-[var(--brand-border)]"
        >
          <img
            src={resolvedHeroSrc}
            alt={settings.name}
            referrerPolicy="no-referrer"
            onError={() => setHeroImgFailed(true)}
            className="absolute inset-0 w-full h-full object-cover object-center scale-[1.01]"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/55 to-black/25" />

          <div className="relative z-10 w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pb-14 sm:pb-20 pt-24">
            <div className="max-w-2xl">
              <p className="text-xs tracking-[0.22em] text-[#DFC28D] mb-4">
                {urlTable
                  ? `Bem-vindo — ${unitLabel} ${urlTable}`
                  : settings.welcomeKicker || settings.address || settings.name}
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
              <p className="text-sm sm:text-base text-[#E2DDD5] leading-relaxed max-w-xl mb-8">
                {settings.welcomeMessage ||
                  'Escolha seus itens favoritos, envie seu pedido diretamente do celular e acompanhe o atendimento com discrição e agilidade.'}
              </p>

              <div className="flex flex-wrap items-center gap-3">
                <a
                  href="#cardapio"
                  className="btn-champagne luxury-sheen inline-flex items-center justify-center px-6 py-3 rounded-lg text-sm font-semibold min-h-[44px] whitespace-nowrap"
                >
                  Explorar {catalogLabel.toLowerCase()}
                </a>
                <PWAInstallButton variant="hero" appName={appName} />
                <button
                  type="button"
                  onClick={() => {
                    setAuthPreferAdmin(false);
                    setAuthOpen(true);
                  }}
                  className="inline-flex items-center justify-center px-5 py-3 rounded-lg text-sm font-medium min-h-[44px] whitespace-nowrap border border-white/25 bg-black/35 text-white hover:bg-black/55 hover:border-white/45 transition-colors backdrop-blur-sm"
                >
                  {sessionUser ? sessionUser.firstName : 'Entrar'}
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* Destaques */}
        {featuredProducts.length > 0 && (
          <section
            id="destaques"
            className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 sm:py-20 border-b border-[var(--brand-border)]"
          >
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-10">
              <div>
                <p className="text-xs tracking-[0.2em] text-[var(--brand-accent-light)] mb-2">
                  Seleção em destaque
                </p>
                <h2 className="font-display text-3xl sm:text-4xl font-medium">
                  Assinaturas {settings.name}
                </h2>
              </div>
              <p className="text-sm text-[var(--brand-muted)] max-w-md">
                {settings.businessNiche || 'Itens selecionados'} em evidência no nosso {catalogLabel.toLowerCase()}.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6 lg:gap-8">
              {featuredProducts.map((product) => {
                const isAdded = justAddedId === product.id;
                return (
                  <article
                    key={product.id}
                    className="luxury-card group rounded-2xl bg-[var(--brand-surface)] border border-[var(--brand-border)] overflow-hidden flex flex-col"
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
                      <div className="flex items-center gap-2 text-xs text-[var(--brand-muted)] mb-2">
                        <span className="text-[var(--brand-accent-light)]">
                          {product.categoryName}
                        </span>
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
                        <h3 className="font-display text-2xl font-medium group-hover:text-[var(--brand-accent-light)] transition-colors leading-snug mb-2">
                          {product.name}
                        </h3>
                      </button>

                      <p className="text-sm text-[var(--brand-muted)] leading-relaxed line-clamp-2 mb-6">
                        {product.description}
                      </p>

                      <div className="mt-auto pt-4 border-t border-[var(--brand-border)] flex items-center justify-between gap-2">
                        <span className="text-base font-semibold tabular-nums">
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

        {/* Banner promocional personalizável */}
        {hasBanner && (
          <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-14">
            <div className="relative rounded-2xl overflow-hidden border border-[var(--brand-border)] bg-[var(--brand-surface)] grid grid-cols-1 lg:grid-cols-12 items-stretch">
              <div className="lg:col-span-7 p-8 sm:p-10 lg:p-12 flex flex-col justify-center">
                <p className="text-xs tracking-[0.2em] text-[var(--brand-accent-light)] mb-2.5">
                  Destaque {settings.name}
                </p>
                {settings.bannerTitle && (
                  <h2
                    className="font-display text-3xl sm:text-4xl font-medium leading-tight mb-3"
                    style={{ textWrap: 'balance' }}
                  >
                    {settings.bannerTitle}
                  </h2>
                )}
                {settings.bannerSubtitle && (
                  <p className="text-sm sm:text-base text-[var(--brand-muted)] leading-relaxed mb-6 max-w-xl">
                    {settings.bannerSubtitle}
                  </p>
                )}
                <div className="flex flex-wrap items-center gap-3">
                  <a
                    href={bannerHref}
                    target={bannerIsExternal ? '_blank' : undefined}
                    rel={bannerIsExternal ? 'noopener noreferrer' : undefined}
                    className="btn-champagne inline-flex items-center gap-2 px-6 py-3 rounded-lg text-sm font-semibold min-h-[44px] whitespace-nowrap"
                  >
                    <span>{settings.bannerCtaLabel || `Ver ${catalogLabel.toLowerCase()}`}</span>
                    {bannerIsExternal && <ArrowUpRight className="w-4 h-4" />}
                  </a>
                  {isAdminUser && (
                    <button
                      type="button"
                      onClick={() => openAdminArea('personalizacao')}
                      className="btn-obsidian inline-flex items-center gap-1.5 px-4 py-3 rounded-lg text-xs font-medium min-h-[44px] whitespace-nowrap"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      Editar banner
                    </button>
                  )}
                </div>
              </div>

              {resolvedBannerImg && (
                <div className="lg:col-span-5 relative min-h-[220px] lg:min-h-full overflow-hidden">
                  <img
                    src={resolvedBannerImg}
                    alt={settings.bannerTitle || settings.name}
                    referrerPolicy="no-referrer"
                    onError={() => setBannerImgFailed(true)}
                    className="w-full h-full object-cover"
                  />
                </div>
              )}
            </div>
          </section>
        )}

        {/* Catálogo completo com filtros por categoria e busca */}
        <section
          id="cardapio"
          className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 sm:py-20"
        >
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 mb-8">
            <div>
              <p className="text-xs tracking-[0.2em] text-[var(--brand-accent-light)] mb-2">
                {catalogLabel} completo
              </p>
              <h2 className="font-display text-3xl sm:text-5xl font-medium">
                {catalogLabel} {settings.name}
              </h2>
            </div>

            <div className="relative w-full lg:w-80">
              <Search className="w-4 h-4 text-[var(--brand-muted)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder={`Buscar no ${catalogLabel.toLowerCase()}...`}
                className="brand-input w-full h-11 pl-10 pr-4 rounded-lg text-sm"
              />
            </div>
          </div>

          {/* Abas de categoria */}
          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-4 mb-8 border-b border-[var(--brand-border)]">
            <button
              type="button"
              onClick={() => setSelectedCategory('todas')}
              className={`px-4 py-2 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors min-h-[38px] ${
                selectedCategory === 'todas'
                  ? 'bg-[var(--brand-accent)] text-[var(--brand-accent-contrast)] font-semibold'
                  : 'bg-[var(--brand-surface)] text-[var(--brand-muted)] border border-[var(--brand-border)] hover:text-[var(--brand-text)]'
              }`}
            >
              Todos ({products.filter((p) => p.available || isAdminUser).length})
            </button>
            {categories
              .filter((c) => c.active)
              .map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setSelectedCategory(cat.id)}
                  className={`px-4 py-2 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors min-h-[38px] ${
                    selectedCategory === cat.id
                      ? 'bg-[var(--brand-accent)] text-[var(--brand-accent-contrast)] font-semibold'
                      : 'bg-[var(--brand-surface)] text-[var(--brand-muted)] border border-[var(--brand-border)] hover:text-[var(--brand-text)]'
                  }`}
                >
                  {cat.name}
                </button>
              ))}
          </div>

          {!isOnline && (
            <div className="mb-8 flex items-center gap-2.5 text-xs text-[var(--brand-accent-light)] bg-[var(--brand-surface)] border border-[var(--brand-accent)]/30 rounded-lg px-4 py-3">
              <WifiOff className="w-4 h-4 shrink-0" />
              <span>
                Você está sem conexão no momento. O {catalogLabel.toLowerCase()} salvo permanece disponível para consulta.
              </span>
            </div>
          )}

          {visibleProducts.length === 0 ? (
            <div className="py-16 text-center border border-[var(--brand-border)] rounded-2xl bg-[var(--brand-surface)]">
              <p className="font-display text-2xl opacity-85 mb-2">
                Nenhum item encontrado
              </p>
              <p className="text-sm text-[var(--brand-muted)] mb-5">
                Tente limpar a busca ou selecionar outra categoria.
              </p>
              <button
                type="button"
                onClick={() => {
                  setSearchTerm('');
                  setSelectedCategory('todas');
                }}
                className="btn-obsidian px-5 py-2.5 rounded-lg text-xs font-medium"
              >
                Mostrar tudo
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 lg:gap-8">
              {visibleProducts.map((product) => {
                const isAdded = justAddedId === product.id;
                return (
                  <article
                    key={product.id}
                    className={`luxury-card group rounded-2xl bg-[var(--brand-surface)] border border-[var(--brand-border)] overflow-hidden flex flex-col ${
                      !product.available ? 'opacity-65' : ''
                    }`}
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
                      <div className="flex items-center gap-2 text-xs text-[var(--brand-muted)] mb-1.5">
                        <span className="text-[var(--brand-accent-light)]">
                          {product.categoryName}
                        </span>
                        {!product.available && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="text-[#F2B8B5]">Pausado</span>
                          </>
                        )}
                        {product.servingNote && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>{product.servingNote}</span>
                          </>
                        )}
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
                        <h3 className="font-display text-2xl font-medium group-hover:text-[var(--brand-accent-light)] transition-colors leading-snug mb-2">
                          {product.name}
                        </h3>
                      </button>

                      <p className="text-sm text-[var(--brand-muted)] leading-relaxed line-clamp-3 mb-6">
                        {product.description}
                      </p>

                      <div className="mt-auto pt-4 border-t border-[var(--brand-border)] flex items-center justify-between gap-2">
                        <span className="text-base font-semibold tabular-nums">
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

        {/* Experiência, Regras de Atendimento & QR Code */}
        <section className="border-t border-[var(--brand-border)] bg-[var(--brand-surface)]">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 sm:py-20 grid grid-cols-1 lg:grid-cols-2 gap-10 items-center">
            <div>
              <p className="text-xs tracking-[0.2em] text-[var(--brand-accent-light)] mb-3">
                Atendimento digital
              </p>
              <h2 className="font-display text-3xl sm:text-4xl font-medium leading-tight mb-4">
                QR Code exclusivo para cada {unitLabel.toLowerCase()} do seu espaço
              </h2>
              <p className="text-sm sm:text-base text-[var(--brand-muted)] leading-relaxed mb-5 max-w-lg">
                {settings.businessRulesNote ||
                  'Seus clientes apontam a câmera do celular e abrem o catálogo instantaneamente no navegador — sem precisar baixar aplicativo nas lojas.'}
              </p>
              {settings.acceptedPaymentMethods && (
                <p className="text-xs text-[var(--brand-muted)] mb-7">
                  Formas de pagamento:{' '}
                  <span className="text-[var(--brand-text)] font-medium">
                    {settings.acceptedPaymentMethods}
                  </span>
                </p>
              )}
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => setQrOpen(true)}
                  className="btn-champagne inline-flex items-center gap-2 px-6 py-3 rounded-lg text-sm font-semibold min-h-[44px]"
                >
                  <QrCode className="w-4 h-4" />
                  Gerar QR Code
                </button>
                <button
                  type="button"
                  onClick={() => openAdminArea('personalizacao')}
                  className="btn-obsidian inline-flex items-center gap-2 px-5 py-3 rounded-lg text-sm font-medium min-h-[44px]"
                >
                  <Shield className="w-4 h-4" />
                  Personalizar aplicativo
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4 sm:gap-6 border-t lg:border-t-0 lg:border-l border-[var(--brand-border)] pt-8 lg:pt-0 lg:pl-12">
              <div>
                <p className="font-display text-4xl sm:text-5xl text-[var(--brand-accent-light)] tabular-nums mb-1">
                  {categories.length}
                </p>
                <p className="text-xs text-[var(--brand-muted)]">Categorias organizadas</p>
              </div>
              <div>
                <p className="font-display text-4xl sm:text-5xl text-[var(--brand-accent-light)] tabular-nums mb-1">
                  {products.length}
                </p>
                <p className="text-xs text-[var(--brand-muted)]">Itens e serviços ativos</p>
              </div>
              <div>
                <p className="font-display text-4xl sm:text-5xl text-[var(--brand-accent-light)] tabular-nums mb-1">
                  {tables.length}
                </p>
                <p className="text-xs text-[var(--brand-muted)]">
                  {unitLabel}s com QR Code pronto
                </p>
              </div>
              <div>
                <p className="font-display text-4xl sm:text-5xl text-[var(--brand-accent-light)] tabular-nums mb-1">
                  4
                </p>
                <p className="text-xs text-[var(--brand-muted)]">Dígitos para login rápido</p>
              </div>
            </div>
          </div>
        </section>

      </main>

      {/* Rodapé com contatos completos da empresa */}
      <footer className="border-t border-[var(--brand-border)] bg-[var(--brand-surface)] pb-20 md:pb-8">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 flex flex-col gap-6">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
            <div className="space-y-1">
              <p className="inline-flex items-center gap-2 font-display text-2xl font-medium">
                <BrandMark
                  logoUrl={settings.logoUrl}
                  alt={settings.name}
                  className="h-6 w-auto max-w-[100px] object-contain"
                  fallbackClassName="w-5 h-4 shrink-0"
                />
                <span>{settings.name}</span>
              </p>
              <p className="text-xs text-[var(--brand-muted)]">
                {[settings.hours, settings.phone, settings.instagram]
                  .filter(Boolean)
                  .join(' · ')}
              </p>
              {settings.address && (
                <p className="text-xs text-[var(--brand-subtle)]">{settings.address}</p>
              )}
              {(settings.email || websiteHref) && (
                <p className="text-xs text-[var(--brand-subtle)]">
                  {settings.email && <span>{settings.email}</span>}
                  {settings.email && websiteHref && <span> · </span>}
                  {websiteHref && (
                    <a
                      href={websiteHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[var(--brand-accent-light)] hover:underline"
                    >
                      {websiteHref}
                    </a>
                  )}
                </p>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-5">
              {whatsappHref && (
                <a
                  href={whatsappHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--brand-accent-light)] hover:text-[var(--brand-text)] transition-colors"
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  WhatsApp
                </a>
              )}
              <PWAInstallButton variant="footer" appName={appName} />
              <button
                type="button"
                onClick={() => setQrOpen(true)}
                className="text-xs text-[var(--brand-muted)] hover:text-[var(--brand-text)] transition-colors"
              >
                QR Codes
              </button>
              <button
                type="button"
                onClick={() => openAdminArea('visao')}
                className="text-xs text-[var(--brand-muted)] hover:text-[var(--brand-accent-light)] transition-colors"
              >
                Área administrativa
              </button>
            </div>
          </div>

          <div className="pt-5 border-t border-[var(--brand-border)] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 text-xs text-[var(--brand-subtle)]">
            <p>
              © {new Date().getFullYear()}{' '}
              <span className="text-[var(--brand-muted)] font-medium">{settings.name}</span>
              {settings.businessNiche ? ` · ${settings.businessNiche}` : ''}
            </p>
            <p className="text-[var(--brand-subtle)]">
              Todos os direitos reservados
            </p>
          </div>
        </div>
      </footer>

      {/* Barra mobile compacta (respeita limite de 15% da altura) */}
      <div
        className="md:hidden fixed bottom-0 left-0 right-0 z-30 border-t border-[var(--brand-border)] backdrop-blur-md pb-safe"
        style={{ backgroundColor: 'rgba(var(--brand-bg-rgb), 0.95)' }}
      >
        <div className="grid grid-cols-4 h-14">
          <a
            href="#cardapio"
            className="flex flex-col items-center justify-center text-[11px] font-medium text-[var(--brand-accent-light)]"
          >
            {catalogLabel}
          </a>
          <button
            type="button"
            onClick={() => setQrOpen(true)}
            className="flex flex-col items-center justify-center text-[11px] font-medium text-[var(--brand-muted)] active:text-[var(--brand-accent-light)]"
          >
            QR {unitLabel}
          </button>
          <button
            type="button"
            onClick={() => setCartOpen(true)}
            className="flex flex-col items-center justify-center text-[11px] font-medium text-[var(--brand-muted)] active:text-[var(--brand-accent-light)] tabular-nums"
          >
            Sacola{totalItems > 0 ? ` (${totalItems})` : ''}
          </button>
          <button
            type="button"
            onClick={() => openAdminArea('visao')}
            className="flex flex-col items-center justify-center text-[11px] font-medium text-[var(--brand-muted)] active:text-[var(--brand-accent-light)]"
          >
            Painel
          </button>
        </div>
      </div>

      {/* Modais e gavetas */}
      <ProductDetailModal
        product={activeProduct}
        companyName={settings.name}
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
        settings={settings}
        sessionUser={sessionUser}
        onOrderCreated={(order) =>
          notify(`Pedido ${order.orderNumber} enviado com sucesso.`)
        }
      />

      <AuthModal
        open={authOpen}
        onClose={() => setAuthOpen(false)}
        sessionUser={sessionUser}
        onAuthenticated={handleAuthenticated}
        onLogout={handleLogout}
        onOpenAdminPanel={() => setView('admin')}
        preferAdmin={authPreferAdmin}
        appName={appName}
        logoUrl={settings.logoUrl}
      />

      <QRCodeModal
        open={qrOpen}
        onClose={() => setQrOpen(false)}
        tables={tables}
        restaurantName={settings.name}
        logoUrl={settings.logoUrl}
        unitLabel={unitLabel}
        catalogLabel={catalogLabel}
        initialTable={urlTable}
      />

      {toast && (
        <div className="animate-toast-in fixed bottom-20 md:bottom-6 left-1/2 z-[60] px-5 py-3 rounded-lg bg-[var(--brand-surface-elevated)] border border-[var(--brand-accent)]/45 text-xs font-medium text-[var(--brand-text)] shadow-2xl whitespace-nowrap">
          {toast}
        </div>
      )}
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
