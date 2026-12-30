import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Plus,
  Trash2,
  Edit3,
  QrCode,
  Download,
  Check,
  Database,
  Printer,
  Copy,
  X,
  FileText,
  LayoutDashboard,
  ClipboardList,
  ShoppingBag,
  FolderKanban,
  Palette,
  SlidersHorizontal,
  Menu,
  Eye,
  RotateCcw,
} from 'lucide-react';
import { QRCodeCanvas } from 'qrcode.react';
import { deleteDoc, doc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  formatBRL,
  formatDateTimeBR,
  isSafeExternalOrHashUrl,
  isSafeImageUrl,
  parseBRLInput,
  sanitizeHexColor,
  sanitizeId,
} from '../lib/crypto';
import { DEFAULT_SETTINGS, GALLERY_IMAGES, seedInitialCatalog } from '../lib/seedData';
import { BUSINESS_NICHES, THEME_PRESETS, applyThemeToDocument } from '../lib/theme';
import { downloadAdminManualPdf } from '../lib/manualPdf';
import type {
  Category,
  DiningTable,
  Order,
  OrderStatus,
  Product,
  RestaurantSettings,
  SessionUser,
} from '../types';
import { ORDER_STATUS_LABELS } from '../types';
import { ProductImage } from './ProductImage';
import { BrandMark } from './BrandMark';
import { ImageFieldInput } from './ImageFieldInput';

export type AdminTab =
  | 'visao'
  | 'pedidos'
  | 'catalogo'
  | 'categorias'
  | 'mesas'
  | 'personalizacao'
  | 'config';

interface AdminPanelProps {
  onBack: () => void;
  sessionUser: SessionUser;
  categories: Category[];
  products: Product[];
  tables: DiningTable[];
  orders: Order[];
  settings: RestaurantSettings;
  isUsingSeedFallback: boolean;
  persistedProductIds: Set<string>;
  initialTab?: AdminTab;
  initialOpenNewProduct?: boolean;
  initialEditProduct?: Product | null;
  onConsumeInitialAction?: () => void;
  onPreviewSplash: (draftSettings: RestaurantSettings) => void;
  onNotify: (msg: string) => void;
  onOpenAuth: () => void;
}

const STATUS_FLOW: OrderStatus[] = ['pendente', 'em_preparo', 'pronto', 'entregue', 'cancelado'];

export const AdminPanel: React.FC<AdminPanelProps> = ({
  onBack,
  sessionUser,
  categories,
  products,
  tables,
  orders,
  settings,
  isUsingSeedFallback,
  persistedProductIds,
  initialTab = 'visao',
  initialOpenNewProduct = false,
  initialEditProduct = null,
  onConsumeInitialAction,
  onPreviewSplash,
  onNotify,
  onOpenAuth,
}) => {
  const [activeTab, setActiveTab] = useState<AdminTab>(initialTab);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [confirmDeleteKey, setConfirmDeleteKey] = useState<string | null>(null);

  // Order filter
  const [orderFilter, setOrderFilter] = useState<'todos' | OrderStatus>('todos');

  // Product form modal
  const [productModalOpen, setProductModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [pName, setPName] = useState('');
  const [pCatId, setPCatId] = useState(categories[0]?.id || '');
  const [pPrice, setPPrice] = useState('');
  const [pDesc, setPDesc] = useState('');
  const [pImg, setPImg] = useState('');
  const [pPrep, setPPrep] = useState('18 min');
  const [pServing, setPServing] = useState('Individual');
  const [pFeatured, setPFeatured] = useState(false);
  const [pAvailable, setPAvailable] = useState(true);
  const [savingProduct, setSavingProduct] = useState(false);

  // Category form
  const [cName, setCName] = useState('');
  const [cDesc, setCDesc] = useState('');
  const [savingCat, setSavingCat] = useState(false);

  // Table form
  const [tNumber, setTNumber] = useState('');
  const [tLabel, setTLabel] = useState('Salão Principal');
  const [tSeats, setTSeats] = useState('4');
  const [savingTable, setSavingTable] = useState(false);
  const [qrPreviewTable, setQrPreviewTable] = useState<DiningTable | null>(null);

  // Unified white-label settings form state
  const [sName, setSName] = useState(settings.name);
  const [sAppName, setSAppName] = useState(settings.appName || settings.name);
  const [sNiche, setSNiche] = useState(settings.businessNiche || 'Gastronomia & Restaurante');
  const [sLogoUrl, setSLogoUrl] = useState(settings.logoUrl || '');
  const [sCatalogLabel, setSCatalogLabel] = useState(settings.catalogLabel || 'Cardápio');
  const [sUnitLabel, setSUnitLabel] = useState(settings.unitLabel || 'Mesa');

  // Visuals: cover, banner, splash
  const [sHeroImageUrl, setSHeroImageUrl] = useState(settings.heroImageUrl || '');
  const [sBannerEnabled, setSBannerEnabled] = useState(settings.bannerEnabled ?? true);
  const [sBannerTitle, setSBannerTitle] = useState(settings.bannerTitle || '');
  const [sBannerSubtitle, setSBannerSubtitle] = useState(settings.bannerSubtitle || '');
  const [sBannerImageUrl, setSBannerImageUrl] = useState(settings.bannerImageUrl || '');
  const [sBannerCtaLabel, setSBannerCtaLabel] = useState(settings.bannerCtaLabel || '');
  const [sBannerCtaUrl, setSBannerCtaUrl] = useState(settings.bannerCtaUrl || '#cardapio');

  const [sSplashEnabled, setSSplashEnabled] = useState(settings.splashEnabled ?? true);
  const [sSplashTitle, setSSplashTitle] = useState(settings.splashTitle || settings.name);
  const [sSplashSubtitle, setSSplashSubtitle] = useState(settings.splashSubtitle || '');
  const [sSplashImageUrl, setSSplashImageUrl] = useState(settings.splashImageUrl || '');
  const [sSplashBgColor, setSSplashBgColor] = useState(settings.splashBgColor || '#0B0B0D');

  // Palette
  const [sThemePreset, setSThemePreset] = useState(settings.themePreset || 'obsidian-gold');
  const [sPrimaryColor, setSPrimaryColor] = useState(settings.primaryColor || '#C9A96E');
  const [sBgColor, setSBgColor] = useState(settings.backgroundColor || '#0B0B0D');
  const [sSurfaceColor, setSSurfaceColor] = useState(settings.surfaceColor || '#131316');
  const [sTextColor, setSTextColor] = useState(settings.textColor || '#F5F3EF');

  // Welcome messages
  const [sWelcomeKicker, setSWelcomeKicker] = useState(settings.welcomeKicker || '');
  const [sTagline, setSTagline] = useState(settings.tagline || '');
  const [sWelcomeMessage, setSWelcomeMessage] = useState(settings.welcomeMessage || '');
  const [sOrderSuccessMessage, setSOrderSuccessMessage] = useState(
    settings.orderSuccessMessage || ''
  );

  // Contacts
  const [sPhone, setSPhone] = useState(settings.phone || '');
  const [sWhatsapp, setSWhatsapp] = useState(settings.whatsapp || '');
  const [sEmail, setSEmail] = useState(settings.email || '');
  const [sWebsite, setSWebsite] = useState(settings.website || '');
  const [sInstagram, setSInstagram] = useState(settings.instagram || '');
  const [sAddress, setSAddress] = useState(settings.address || '');
  const [sHours, setSHours] = useState(settings.hours || '');

  // Business rules
  const [sFee, setSFee] = useState(String(settings.serviceFeePercent));
  const [sMinOrder, setSMinOrder] = useState(
    String(settings.minOrderValue ?? 0).replace('.', ',')
  );
  const [sDeliveryFee, setSDeliveryFee] = useState(
    String(settings.deliveryFee ?? 0).replace('.', ',')
  );
  const [sAllowTable, setSAllowTable] = useState(settings.allowTableOrders ?? true);
  const [sAllowCounter, setSAllowCounter] = useState(settings.allowCounterPickup ?? true);
  const [sAllowDelivery, setSAllowDelivery] = useState(settings.allowDelivery ?? false);
  const [sStoreOpen, setSStoreOpen] = useState(settings.storeOpen ?? true);
  const [sPaymentMethods, setSPaymentMethods] = useState(
    settings.acceptedPaymentMethods || ''
  );
  const [sRulesNote, setSRulesNote] = useState(settings.businessRulesNote || '');

  const [savingSettings, setSavingSettings] = useState(false);

  // Sincroniza formulário quando as configurações do Firestore mudam
  useEffect(() => {
    setSName(settings.name);
    setSAppName(settings.appName || settings.name);
    setSNiche(settings.businessNiche || 'Gastronomia & Restaurante');
    setSLogoUrl(settings.logoUrl || '');
    setSCatalogLabel(settings.catalogLabel || 'Cardápio');
    setSUnitLabel(settings.unitLabel || 'Mesa');

    setSHeroImageUrl(settings.heroImageUrl || '');
    setSBannerEnabled(settings.bannerEnabled ?? true);
    setSBannerTitle(settings.bannerTitle || '');
    setSBannerSubtitle(settings.bannerSubtitle || '');
    setSBannerImageUrl(settings.bannerImageUrl || '');
    setSBannerCtaLabel(settings.bannerCtaLabel || '');
    setSBannerCtaUrl(settings.bannerCtaUrl || '#cardapio');

    setSSplashEnabled(settings.splashEnabled ?? true);
    setSSplashTitle(settings.splashTitle || settings.appName || settings.name);
    setSSplashSubtitle(settings.splashSubtitle || '');
    setSSplashImageUrl(settings.splashImageUrl || '');
    setSSplashBgColor(settings.splashBgColor || settings.backgroundColor || '#0B0B0D');

    setSThemePreset(settings.themePreset || 'obsidian-gold');
    setSPrimaryColor(settings.primaryColor || '#C9A96E');
    setSBgColor(settings.backgroundColor || '#0B0B0D');
    setSSurfaceColor(settings.surfaceColor || '#131316');
    setSTextColor(settings.textColor || '#F5F3EF');

    setSWelcomeKicker(settings.welcomeKicker || '');
    setSTagline(settings.tagline || '');
    setSWelcomeMessage(settings.welcomeMessage || '');
    setSOrderSuccessMessage(settings.orderSuccessMessage || '');

    setSPhone(settings.phone || '');
    setSWhatsapp(settings.whatsapp || '');
    setSEmail(settings.email || '');
    setSWebsite(settings.website || '');
    setSInstagram(settings.instagram || '');
    setSAddress(settings.address || '');
    setSHours(settings.hours || '');

    setSFee(String(settings.serviceFeePercent));
    setSMinOrder(String(settings.minOrderValue ?? 0).replace('.', ','));
    setSDeliveryFee(String(settings.deliveryFee ?? 0).replace('.', ','));
    setSAllowTable(settings.allowTableOrders ?? true);
    setSAllowCounter(settings.allowCounterPickup ?? true);
    setSAllowDelivery(settings.allowDelivery ?? false);
    setSStoreOpen(settings.storeOpen ?? true);
    setSPaymentMethods(settings.acceptedPaymentMethods || '');
    setSRulesNote(settings.businessRulesNote || '');
  }, [settings]);

  // Restaura o tema salvo ao sair do painel se houve prévia não salva
  useEffect(() => {
    return () => {
      applyThemeToDocument(settings);
    };
  }, [settings]);

  // Limpa confirmação de exclusão ao trocar de aba
  useEffect(() => {
    setConfirmDeleteKey(null);
    setMobileMenuOpen(false);
  }, [activeTab]);

  // Aplica ação inicial vinda da barra de modo administrador do cardápio
  useEffect(() => {
    if (initialOpenNewProduct) {
      setActiveTab('catalogo');
      setEditingProduct(null);
      setPName('');
      setPCatId(categories[0]?.id || 'entradas');
      setPPrice('');
      setPDesc('');
      setPImg(GALLERY_IMAGES[0].url);
      setPPrep('18 min');
      setPServing('Individual');
      setPFeatured(false);
      setPAvailable(true);
      setProductModalOpen(true);
      onConsumeInitialAction?.();
    } else if (initialEditProduct) {
      setActiveTab('catalogo');
      setEditingProduct(initialEditProduct);
      setPName(initialEditProduct.name);
      setPCatId(initialEditProduct.categoryId);
      setPPrice(String(initialEditProduct.price).replace('.', ','));
      setPDesc(initialEditProduct.description || '');
      setPImg(initialEditProduct.imageUrl || '');
      setPPrep(initialEditProduct.prepTime || '');
      setPServing(initialEditProduct.servingNote || '');
      setPFeatured(initialEditProduct.featured);
      setPAvailable(initialEditProduct.available);
      setProductModalOpen(true);
      onConsumeInitialAction?.();
    }
  }, [initialOpenNewProduct, initialEditProduct, categories, onConsumeInitialAction]);

  const ensureCatalogPersisted = async () => {
    if (isUsingSeedFallback) {
      await seedInitialCatalog();
    }
  };

  const metrics = useMemo(() => {
    const validOrders = orders.filter((o) => o.status !== 'cancelado');
    const revenue = validOrders.reduce((sum, o) => sum + Number(o.total || 0), 0);
    const activeCount = orders.filter(
      (o) => o.status === 'pendente' || o.status === 'em_preparo' || o.status === 'pronto'
    ).length;
    return {
      revenue,
      activeCount,
      productCount: products.length,
      tableCount: tables.filter((t) => t.active).length,
    };
  }, [orders, products, tables]);

  const filteredOrders = useMemo(() => {
    if (orderFilter === 'todos') return orders;
    return orders.filter((o) => o.status === orderFilter);
  }, [orders, orderFilter]);

  const buildDraftSettings = (): RestaurantSettings => {
    const parsedMin = parseBRLInput(sMinOrder);
    const parsedDelivery = parseBRLInput(sDeliveryFee);
    return {
      name: sName.trim().slice(0, 80) || 'Menuê',
      appName: sAppName.trim().slice(0, 60) || sName.trim().slice(0, 60) || 'Menuê',
      businessNiche: sNiche.trim().slice(0, 60) || 'Personalizado',
      logoUrl: sLogoUrl.trim().slice(0, 120000),
      catalogLabel: sCatalogLabel.trim().slice(0, 30) || 'Cardápio',
      unitLabel: sUnitLabel.trim().slice(0, 30) || 'Mesa',

      heroImageUrl: sHeroImageUrl.trim().slice(0, 200000),
      bannerEnabled: sBannerEnabled,
      bannerTitle: sBannerTitle.trim().slice(0, 100),
      bannerSubtitle: sBannerSubtitle.trim().slice(0, 220),
      bannerImageUrl: sBannerImageUrl.trim().slice(0, 200000),
      bannerCtaLabel: sBannerCtaLabel.trim().slice(0, 40),
      bannerCtaUrl: sBannerCtaUrl.trim().slice(0, 300),

      splashEnabled: sSplashEnabled,
      splashTitle: sSplashTitle.trim().slice(0, 80),
      splashSubtitle: sSplashSubtitle.trim().slice(0, 140),
      splashImageUrl: sSplashImageUrl.trim().slice(0, 200000),
      splashBgColor: sanitizeHexColor(sSplashBgColor, '#0B0B0D'),

      themePreset: sThemePreset.slice(0, 40),
      primaryColor: sanitizeHexColor(sPrimaryColor, '#C9A96E'),
      backgroundColor: sanitizeHexColor(sBgColor, '#0B0B0D'),
      surfaceColor: sanitizeHexColor(sSurfaceColor, '#131316'),
      textColor: sanitizeHexColor(sTextColor, '#F5F3EF'),

      welcomeKicker: sWelcomeKicker.trim().slice(0, 80),
      tagline: sTagline.trim().slice(0, 140),
      welcomeMessage: sWelcomeMessage.trim().slice(0, 300),
      orderSuccessMessage: sOrderSuccessMessage.trim().slice(0, 240),

      phone: sPhone.trim().slice(0, 30),
      whatsapp: sWhatsapp.trim().slice(0, 30),
      email: sEmail.trim().slice(0, 100),
      website: sWebsite.trim().slice(0, 160),
      instagram: sInstagram.trim().slice(0, 80),
      address: sAddress.trim().slice(0, 180),
      hours: sHours.trim().slice(0, 120),

      serviceFeePercent: Math.max(0, Math.min(30, Number(sFee) || 0)),
      currency: 'BRL',
      minOrderValue:
        Number.isFinite(parsedMin) && parsedMin >= 0
          ? Math.min(100000, Number(parsedMin.toFixed(2)))
          : 0,
      deliveryFee:
        Number.isFinite(parsedDelivery) && parsedDelivery >= 0
          ? Math.min(10000, Number(parsedDelivery.toFixed(2)))
          : 0,
      allowTableOrders: sAllowTable,
      allowCounterPickup: sAllowCounter,
      allowDelivery: sAllowDelivery,
      storeOpen: sStoreOpen,
      acceptedPaymentMethods: sPaymentMethods.trim().slice(0, 160),
      businessRulesNote: sRulesNote.trim().slice(0, 400),
    };
  };

  const applyColorPreset = (presetId: string) => {
    const found = THEME_PRESETS.find((p) => p.id === presetId);
    if (!found) return;
    setSThemePreset(found.id);
    setSPrimaryColor(found.primaryColor);
    setSBgColor(found.backgroundColor);
    setSSurfaceColor(found.surfaceColor);
    setSTextColor(found.textColor);
    setSSplashBgColor(found.splashBgColor);
    applyThemeToDocument({
      ...buildDraftSettings(),
      primaryColor: found.primaryColor,
      backgroundColor: found.backgroundColor,
      surfaceColor: found.surfaceColor,
      textColor: found.textColor,
    });
  };

  const updateCustomColor = (
    field: 'primary' | 'bg' | 'surface' | 'text',
    hex: string
  ) => {
    setSThemePreset('custom');
    const draft = buildDraftSettings();
    if (field === 'primary') {
      setSPrimaryColor(hex);
      draft.primaryColor = hex;
    } else if (field === 'bg') {
      setSBgColor(hex);
      draft.backgroundColor = hex;
    } else if (field === 'surface') {
      setSSurfaceColor(hex);
      draft.surfaceColor = hex;
    } else {
      setSTextColor(hex);
      draft.textColor = hex;
    }
    applyThemeToDocument(draft);
  };

  const handleNicheChange = (nextNiche: string) => {
    setSNiche(nextNiche);
    const preset = BUSINESS_NICHES.find((n) => n.id === nextNiche);
    if (preset && nextNiche !== 'Personalizado') {
      setSCatalogLabel(preset.catalogLabel);
      setSUnitLabel(preset.unitLabel);
    }
  };

  const handleDownloadManual = () => {
    try {
      downloadAdminManualPdf(buildDraftSettings(), {
        categoriesCount: categories.length,
        productsCount: products.length,
        tablesCount: tables.filter((t) => t.active).length,
        ordersCount: orders.length,
        appUrl: baseUrl,
      });
      onNotify('Manual do Administrador em PDF gerado e baixado.');
    } catch {
      onNotify('Não foi possível gerar o PDF agora. Tente novamente.');
    }
  };

  const handleSeedDatabase = async () => {
    setSeeding(true);
    try {
      await seedInitialCatalog();
      onNotify('Catálogo modelo publicado no banco de dados com sucesso.');
    } catch {
      onNotify('Não foi possível inicializar o banco agora.');
    } finally {
      setSeeding(false);
    }
  };

  const openNewProduct = () => {
    setEditingProduct(null);
    setPName('');
    setPCatId(categories[0]?.id || 'entradas');
    setPPrice('');
    setPDesc('');
    setPImg(GALLERY_IMAGES[0].url);
    setPPrep('18 min');
    setPServing('Individual');
    setPFeatured(false);
    setPAvailable(true);
    setProductModalOpen(true);
  };

  const openEditProduct = (product: Product) => {
    setEditingProduct(product);
    setPName(product.name);
    setPCatId(product.categoryId);
    setPPrice(String(product.price).replace('.', ','));
    setPDesc(product.description || '');
    setPImg(product.imageUrl || '');
    setPPrep(product.prepTime || '');
    setPServing(product.servingNote || '');
    setPFeatured(product.featured);
    setPAvailable(product.available);
    setProductModalOpen(true);
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    const numericPrice = parseBRLInput(pPrice);
    if (!pName.trim()) {
      onNotify('Informe o nome do item.');
      return;
    }
    if (!Number.isFinite(numericPrice) || numericPrice <= 0 || numericPrice > 100000) {
      onNotify('Informe um preço válido entre R$ 0,01 e R$ 100.000,00.');
      return;
    }
    const trimmedImg = pImg.trim();
    if (trimmedImg && !isSafeImageUrl(trimmedImg, 180000)) {
      onNotify('Envie uma imagem válida ou cole uma URL iniciando com https://.');
      return;
    }

    setSavingProduct(true);
    const chosenCat = categories.find((c) => c.id === pCatId) || categories[0];
    const prodId = editingProduct?.id || sanitizeId(`${pName}-${Date.now().toString().slice(-4)}`);
    const payload = {
      name: pName.trim().slice(0, 80),
      categoryId: (chosenCat?.id || 'entradas').slice(0, 128),
      categoryName: (chosenCat?.name || 'Entradas').slice(0, 60),
      description: pDesc.trim().slice(0, 400),
      price: Number(numericPrice.toFixed(2)),
      imageUrl: trimmedImg.slice(0, 180000),
      featured: pFeatured,
      available: pAvailable,
      prepTime: pPrep.trim().slice(0, 30),
      servingNote: pServing.trim().slice(0, 80),
      sortOrder: editingProduct?.sortOrder ?? products.length + 1,
      updatedAt: serverTimestamp(),
    };

    try {
      await ensureCatalogPersisted();
      const existsInDb = persistedProductIds.has(prodId);
      if (editingProduct && existsInDb) {
        await updateDoc(doc(db, 'products', prodId), payload);
      } else {
        await setDoc(doc(db, 'products', prodId), {
          ...payload,
          createdAt: serverTimestamp(),
        });
      }
      setProductModalOpen(false);
      onNotify(editingProduct ? 'Item atualizado no catálogo.' : 'Novo item adicionado ao catálogo.');
    } catch (err) {
      if (err instanceof Error && err.message.includes('Missing or insufficient permissions')) {
        handleFirestoreError(err, OperationType.WRITE, `products/${prodId}`);
      }
      onNotify('Erro ao salvar o item. Tente novamente.');
    } finally {
      setSavingProduct(false);
    }
  };

  const handleDeleteProduct = async (product: Product) => {
    const key = `prod-${product.id}`;
    if (confirmDeleteKey !== key) {
      setConfirmDeleteKey(key);
      return;
    }
    setConfirmDeleteKey(null);
    try {
      await ensureCatalogPersisted();
      await deleteDoc(doc(db, 'products', product.id));
      onNotify(`"${product.name}" removido do catálogo.`);
    } catch (err) {
      if (err instanceof Error && err.message.includes('Missing or insufficient permissions')) {
        handleFirestoreError(err, OperationType.DELETE, `products/${product.id}`);
      }
      onNotify('Não foi possível remover o item.');
    }
  };

  const handleToggleProductAvailability = async (product: Product) => {
    try {
      await ensureCatalogPersisted();
      if (persistedProductIds.has(product.id)) {
        await updateDoc(doc(db, 'products', product.id), {
          available: !product.available,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(doc(db, 'products', product.id), {
          name: product.name,
          categoryId: product.categoryId,
          categoryName: product.categoryName,
          description: product.description || '',
          price: product.price,
          imageUrl: product.imageUrl || '',
          featured: product.featured,
          available: !product.available,
          prepTime: product.prepTime || '',
          servingNote: product.servingNote || '',
          sortOrder: product.sortOrder,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      onNotify(
        !product.available ? 'Item disponível no catálogo.' : 'Item pausado temporariamente.'
      );
    } catch {
      onNotify('Erro ao atualizar disponibilidade.');
    }
  };

  const handleAddCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cName.trim()) {
      onNotify('Informe o nome da categoria.');
      return;
    }
    setSavingCat(true);
    const id = sanitizeId(cName);
    try {
      await ensureCatalogPersisted();
      await setDoc(doc(db, 'categories', id), {
        name: cName.trim().slice(0, 60),
        description: cDesc.trim().slice(0, 180),
        sortOrder: categories.length + 1,
        active: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setCName('');
      setCDesc('');
      onNotify('Categoria criada com sucesso.');
    } catch (err) {
      if (err instanceof Error && err.message.includes('Missing or insufficient permissions')) {
        handleFirestoreError(err, OperationType.CREATE, `categories/${id}`);
      }
      onNotify('Erro ao criar categoria.');
    } finally {
      setSavingCat(false);
    }
  };

  const handleDeleteCategory = async (cat: Category) => {
    const key = `cat-${cat.id}`;
    if (confirmDeleteKey !== key) {
      setConfirmDeleteKey(key);
      return;
    }
    setConfirmDeleteKey(null);
    try {
      await ensureCatalogPersisted();
      await deleteDoc(doc(db, 'categories', cat.id));
      onNotify(`Categoria "${cat.name}" removida.`);
    } catch {
      onNotify('Erro ao remover categoria.');
    }
  };

  const handleAddTable = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tNumber.trim()) {
      onNotify(`Informe o número ou identificação.`);
      return;
    }
    setSavingTable(true);
    const id = sanitizeId(`mesa-${tNumber}`);
    try {
      await ensureCatalogPersisted();
      await setDoc(doc(db, 'tables', id), {
        number: tNumber.trim().slice(0, 20),
        label: tLabel.trim().slice(0, 60) || 'Salão Principal',
        seats: Math.max(1, Math.min(30, Number(tSeats) || 4)),
        active: true,
        createdAt: serverTimestamp(),
      });
      setTNumber('');
      onNotify(`${unitLabel} ${tNumber} criada com QR Code pronto.`);
    } catch {
      onNotify('Erro ao criar registro.');
    } finally {
      setSavingTable(false);
    }
  };

  const handleDeleteTable = async (table: DiningTable) => {
    const key = `table-${table.id}`;
    if (confirmDeleteKey !== key) {
      setConfirmDeleteKey(key);
      return;
    }
    setConfirmDeleteKey(null);
    try {
      await ensureCatalogPersisted();
      await deleteDoc(doc(db, 'tables', table.id));
      onNotify(`${unitLabel} ${table.number} removida.`);
    } catch {
      onNotify('Erro ao remover registro.');
    }
  };

  const handleOrderStatus = async (order: Order, nextStatus: OrderStatus) => {
    try {
      await updateDoc(doc(db, 'orders', order.id), {
        status: nextStatus,
        updatedAt: serverTimestamp(),
      });
      onNotify(`Pedido ${order.orderNumber} marcado como "${ORDER_STATUS_LABELS[nextStatus]}".`);
    } catch {
      onNotify('Erro ao atualizar status do pedido.');
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    const draft = buildDraftSettings();

    if (draft.logoUrl && !isSafeImageUrl(draft.logoUrl, 120000)) {
      onNotify('Logotipo inválido. Envie PNG/JPG/WebP ou use uma URL https://.');
      return;
    }
    if (draft.heroImageUrl && !isSafeImageUrl(draft.heroImageUrl, 200000)) {
      onNotify('Imagem de capa inválida. Envie uma imagem ou use uma URL https://.');
      return;
    }
    if (draft.bannerImageUrl && !isSafeImageUrl(draft.bannerImageUrl, 200000)) {
      onNotify('Imagem do banner inválida. Envie uma imagem ou use uma URL https://.');
      return;
    }
    if (draft.splashImageUrl && !isSafeImageUrl(draft.splashImageUrl, 200000)) {
      onNotify('Imagem da tela de carregamento inválida.');
      return;
    }
    if (draft.bannerCtaUrl && !isSafeExternalOrHashUrl(draft.bannerCtaUrl)) {
      onNotify('O link do banner deve iniciar com # ou https://.');
      return;
    }
    if (draft.website && !isSafeExternalOrHashUrl(draft.website)) {
      onNotify('O site informado deve iniciar com https:// ou http://.');
      return;
    }
    if (!draft.allowTableOrders && !draft.allowCounterPickup && !draft.allowDelivery) {
      onNotify('Mantenha pelo menos uma modalidade de pedido ativada.');
      return;
    }

    const estimatedBytes = new Blob([JSON.stringify(draft)]).size;
    if (estimatedBytes > 850000) {
      onNotify(
        'As imagens enviadas excedem o limite total do documento. Use URLs HTTPS ou imagens menores.'
      );
      return;
    }

    setSavingSettings(true);
    try {
      await setDoc(doc(db, 'settings', 'restaurant'), {
        ...draft,
        updatedAt: serverTimestamp(),
      });
      applyThemeToDocument(draft);
      onNotify('Personalização e regras salvas na nuvem com sucesso.');
    } catch (err) {
      if (err instanceof Error && err.message.includes('Missing or insufficient permissions')) {
        handleFirestoreError(err, OperationType.WRITE, 'settings/restaurant');
      }
      onNotify('Erro ao salvar configurações. Verifique sua conexão e tente novamente.');
    } finally {
      setSavingSettings(false);
    }
  };

  const baseUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}${window.location.pathname}`
      : '';

  const unitLabel = sUnitLabel.trim() || settings.unitLabel || 'Mesa';
  const catalogLabel = sCatalogLabel.trim() || settings.catalogLabel || 'Cardápio';

  const navItems: {
    id: AdminTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: number;
  }[] = [
    { id: 'visao', label: 'Visão Geral', icon: LayoutDashboard },
    { id: 'pedidos', label: 'Pedidos', icon: ClipboardList, badge: metrics.activeCount },
    { id: 'catalogo', label: catalogLabel, icon: ShoppingBag },
    { id: 'categorias', label: 'Categorias', icon: FolderKanban },
    { id: 'mesas', label: `${unitLabel}s & QR`, icon: QrCode },
    { id: 'personalizacao', label: 'Personalização', icon: Palette },
    { id: 'config', label: 'Regras & Contatos', icon: SlidersHorizontal },
  ];

  const activeNavTitle =
    navItems.find((item) => item.id === activeTab)?.label || 'Visão Geral';

  const SidebarContent = (
    <div className="flex flex-col h-full">
      <div className="px-5 h-16 border-b border-[var(--brand-border)] flex items-center justify-between gap-2 shrink-0">
        <div className="inline-flex items-center gap-2.5 min-w-0">
          <BrandMark
            logoUrl={sLogoUrl}
            alt={sAppName || sName}
            className="h-7 w-auto max-w-[96px] object-contain rounded shrink-0"
            fallbackClassName="w-5 h-4 shrink-0"
          />
          <div className="min-w-0">
            <p className="font-display text-lg font-semibold truncate leading-tight">
              {sAppName || sName}
            </p>
            <p className="text-[11px] text-[var(--brand-muted)] truncate">
              Painel Administrativo
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setMobileMenuOpen(false)}
          aria-label="Fechar menu"
          className="lg:hidden min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-[var(--brand-muted)] hover:text-[var(--brand-text)]"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto no-scrollbar p-3 space-y-1">
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              className={`w-full flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-lg text-xs font-medium transition-colors min-h-[42px] ${
                isActive
                  ? 'bg-[var(--brand-accent)]/15 text-[var(--brand-accent-light)] border border-[var(--brand-accent)]/35'
                  : 'text-[var(--brand-muted)] hover:text-[var(--brand-text)] hover:bg-white/[0.04] border border-transparent'
              }`}
            >
              <span className="inline-flex items-center gap-2.5 truncate">
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </span>
              {typeof item.badge === 'number' && item.badge > 0 && (
                <span className="text-[11px] font-semibold tabular-nums text-[var(--brand-accent-light)]">
                  {item.badge}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      <div className="p-3 border-t border-[var(--brand-border)] space-y-2 shrink-0">
        <button
          type="button"
          onClick={handleDownloadManual}
          className="btn-champagne w-full px-3.5 py-2.5 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-2 min-h-[42px] whitespace-nowrap"
        >
          <FileText className="w-4 h-4 shrink-0" />
          <span>Baixar Manual PDF</span>
        </button>
        <button
          type="button"
          onClick={onBack}
          className="btn-obsidian w-full px-3.5 py-2.5 rounded-lg text-xs font-medium inline-flex items-center justify-center gap-2 min-h-[40px] whitespace-nowrap"
        >
          <ArrowLeft className="w-3.5 h-3.5 shrink-0" />
          <span>Ver {catalogLabel}</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen brand-bg flex">
      {/* Barra lateral fixa em desktop */}
      <aside className="hidden lg:flex lg:flex-col w-64 shrink-0 border-r border-[var(--brand-border)] bg-[var(--brand-surface)] sticky top-0 h-screen">
        {SidebarContent}
      </aside>

      {/* Gaveta lateral mobile */}
      {mobileMenuOpen && (
        <div
          className="lg:hidden fixed inset-0 z-50 flex bg-black/75 backdrop-blur-sm"
          onClick={() => setMobileMenuOpen(false)}
        >
          <aside
            className="w-72 max-w-[85vw] h-full bg-[var(--brand-surface)] border-r border-[var(--brand-border)] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            {SidebarContent}
          </aside>
        </div>
      )}

      {/* Área principal */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 h-16 border-b border-[var(--brand-border)] bg-[var(--brand-bg)]/92 backdrop-blur-md">
          <div className="max-w-6xl mx-auto h-full px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                aria-label="Abrir menu lateral"
                className="lg:hidden btn-obsidian min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg shrink-0"
              >
                <Menu className="w-4 h-4" />
              </button>
              <div className="min-w-0">
                <p className="text-[11px] text-[var(--brand-muted)] truncate">
                  {settings.name} / {activeNavTitle}
                </p>
                <h1 className="font-display text-xl sm:text-2xl font-medium truncate leading-tight">
                  {activeNavTitle}
                </h1>
              </div>
            </div>

            <div className="flex items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={handleDownloadManual}
                className="btn-obsidian inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium min-h-[38px] whitespace-nowrap shrink-0"
              >
                <FileText className="w-3.5 h-3.5 text-[var(--brand-accent-light)]" />
                <span>Manual PDF</span>
              </button>
              <button
                type="button"
                onClick={onOpenAuth}
                className="hidden sm:inline-flex items-center text-xs text-[var(--brand-accent-light)] hover:text-[var(--brand-text)] transition-colors whitespace-nowrap shrink-0 px-2 py-1"
              >
                {sessionUser.fullName}
              </button>
            </div>
          </div>
        </header>

        <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
          {isUsingSeedFallback && (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border border-[var(--brand-accent)]/35 bg-[var(--brand-surface)] rounded-xl p-5">
              <div>
                <p className="text-xs text-[var(--brand-accent-light)] mb-1">
                  Sincronização inicial
                </p>
                <p className="text-sm">
                  O catálogo modelo está ativo. Publique-o no banco de dados Firebase para salvar e personalizar tudo na nuvem.
                </p>
              </div>
              <button
                type="button"
                onClick={handleSeedDatabase}
                disabled={seeding}
                className="btn-champagne px-5 py-2.5 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 min-h-[42px]"
              >
                <Database className="w-4 h-4" />
                {seeding ? 'Publicando...' : 'Publicar catálogo modelo'}
              </button>
            </div>
          )}

          {activeTab === 'visao' && (
            <div className="space-y-8">
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6">
                <div className="border border-[var(--brand-border)] bg-[var(--brand-surface)] rounded-xl p-5 sm:p-6">
                  <p className="text-xs text-[var(--brand-muted)] mb-2">Receita registrada</p>
                  <p className="font-display text-3xl sm:text-4xl font-medium text-[var(--brand-accent-light)] tabular-nums">
                    {formatBRL(metrics.revenue)}
                  </p>
                </div>
                <div className="border border-[var(--brand-border)] bg-[var(--brand-surface)] rounded-xl p-5 sm:p-6">
                  <p className="text-xs text-[var(--brand-muted)] mb-2">Pedidos em andamento</p>
                  <p className="font-display text-3xl sm:text-4xl font-medium tabular-nums">
                    {metrics.activeCount}
                  </p>
                </div>
                <div className="border border-[var(--brand-border)] bg-[var(--brand-surface)] rounded-xl p-5 sm:p-6">
                  <p className="text-xs text-[var(--brand-muted)] mb-2">Itens no catálogo</p>
                  <p className="font-display text-3xl sm:text-4xl font-medium tabular-nums">
                    {metrics.productCount}
                  </p>
                </div>
                <div className="border border-[var(--brand-border)] bg-[var(--brand-surface)] rounded-xl p-5 sm:p-6">
                  <p className="text-xs text-[var(--brand-muted)] mb-2">
                    {unitLabel}s com QR Code
                  </p>
                  <p className="font-display text-3xl sm:text-4xl font-medium tabular-nums">
                    {metrics.tableCount}
                  </p>
                </div>
              </div>

              {/* Atalhos rápidos de configuração pós-compra */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <button
                  type="button"
                  onClick={() => setActiveTab('personalizacao')}
                  className="text-left border border-[var(--brand-border)] bg-[var(--brand-surface)] hover:border-[var(--brand-accent)]/50 rounded-xl p-5 transition-colors"
                >
                  <p className="text-xs text-[var(--brand-accent-light)] mb-1">Identidade Visual</p>
                  <h3 className="font-display text-2xl font-medium mb-1">
                    Logo, Cores & Banners
                  </h3>
                  <p className="text-xs text-[var(--brand-muted)] leading-relaxed">
                    Altere logotipo no cabeçalho, paleta de cores, capa, banner e tela de carregamento.
                  </p>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('config')}
                  className="text-left border border-[var(--brand-border)] bg-[var(--brand-surface)] hover:border-[var(--brand-accent)]/50 rounded-xl p-5 transition-colors"
                >
                  <p className="text-xs text-[var(--brand-accent-light)] mb-1">Operação</p>
                  <h3 className="font-display text-2xl font-medium mb-1">
                    Regras & Contatos
                  </h3>
                  <p className="text-xs text-[var(--brand-muted)] leading-relaxed">
                    Ajuste taxas, pedido mínimo, canais de atendimento, WhatsApp e mensagens de boas-vindas.
                  </p>
                </button>
                <button
                  type="button"
                  onClick={handleDownloadManual}
                  className="text-left border border-[var(--brand-border)] bg-[var(--brand-surface)] hover:border-[var(--brand-accent)]/50 rounded-xl p-5 transition-colors"
                >
                  <p className="text-xs text-[var(--brand-accent-light)] mb-1">Documentação</p>
                  <h3 className="font-display text-2xl font-medium mb-1">
                    Manual do Administrador
                  </h3>
                  <p className="text-xs text-[var(--brand-muted)] leading-relaxed">
                    Baixe o PDF já personalizado com guia passo a passo de uso e solução de problemas.
                  </p>
                </button>
              </div>

              <div className="border-t border-[var(--brand-border)] pt-8">
                <div className="flex items-center justify-between mb-5">
                  <h2 className="font-display text-2xl sm:text-3xl font-medium">
                    Últimos pedidos
                  </h2>
                  <button
                    type="button"
                    onClick={() => setActiveTab('pedidos')}
                    className="text-xs text-[var(--brand-accent-light)] hover:text-[var(--brand-text)]"
                  >
                    Ver todos
                  </button>
                </div>
                {orders.length === 0 ? (
                  <p className="text-sm text-[var(--brand-muted)] py-8 border border-[var(--brand-border)] rounded-xl text-center bg-[var(--brand-surface)]">
                    Nenhum pedido registrado ainda. Quando os clientes confirmarem pedidos, eles aparecerão aqui em tempo real.
                  </p>
                ) : (
                  <div className="overflow-x-auto border border-[var(--brand-border)] rounded-xl bg-[var(--brand-surface)]">
                    <table className="w-full text-left text-sm">
                      <thead className="border-b border-[var(--brand-border)] text-xs text-[var(--brand-muted)]">
                        <tr>
                          <th className="py-3.5 px-4 font-medium">Pedido</th>
                          <th className="py-3.5 px-4 font-medium">{unitLabel} / Canal</th>
                          <th className="py-3.5 px-4 font-medium">Cliente</th>
                          <th className="py-3.5 px-4 font-medium">Total</th>
                          <th className="py-3.5 px-4 font-medium">Status</th>
                          <th className="py-3.5 px-4 font-medium text-right">Horário</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--brand-border)]">
                        {orders.slice(0, 6).map((order) => (
                          <tr key={order.id} className="hover:bg-white/[0.02]">
                            <td className="py-3.5 px-4 font-medium tabular-nums">
                              {order.orderNumber}
                            </td>
                            <td className="py-3.5 px-4 text-[var(--brand-accent-light)]">
                              {order.tableNumber}
                            </td>
                            <td className="py-3.5 px-4 opacity-90">{order.customerName}</td>
                            <td className="py-3.5 px-4 tabular-nums">
                              {formatBRL(order.total)}
                            </td>
                            <td className="py-3.5 px-4 text-xs text-[var(--brand-muted)]">
                              {ORDER_STATUS_LABELS[order.status]}
                            </td>
                            <td className="py-3.5 px-4 text-right text-xs text-[var(--brand-muted)] tabular-nums">
                              {formatDateTimeBR(order.createdAt)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}

          {activeTab === 'pedidos' && (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <h2 className="font-display text-3xl font-medium">Fila de pedidos</h2>
                <div className="flex items-center gap-1 p-1 bg-[var(--brand-surface)] border border-[var(--brand-border)] rounded-lg overflow-x-auto no-scrollbar">
                  <button
                    type="button"
                    onClick={() => setOrderFilter('todos')}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap transition-colors ${
                      orderFilter === 'todos'
                        ? 'bg-[var(--brand-accent)] text-[var(--brand-accent-contrast)]'
                        : 'text-[var(--brand-muted)] hover:text-[var(--brand-text)]'
                    }`}
                  >
                    Todos
                  </button>
                  {STATUS_FLOW.map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setOrderFilter(st)}
                      className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap transition-colors ${
                        orderFilter === st
                          ? 'bg-[var(--brand-accent)] text-[var(--brand-accent-contrast)]'
                          : 'text-[var(--brand-muted)] hover:text-[var(--brand-text)]'
                      }`}
                    >
                      {ORDER_STATUS_LABELS[st]}
                    </button>
                  ))}
                </div>
              </div>

              {filteredOrders.length === 0 ? (
                <div className="border border-[var(--brand-border)] rounded-xl bg-[var(--brand-surface)] py-14 text-center">
                  <p className="text-sm text-[var(--brand-muted)]">
                    Nenhum pedido neste filtro.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                  {filteredOrders.map((order) => (
                    <div
                      key={order.id}
                      className="border border-[var(--brand-border)] bg-[var(--brand-surface)] rounded-xl p-6 flex flex-col gap-4"
                    >
                      <div className="flex items-start justify-between gap-4 border-b border-[var(--brand-border)] pb-4">
                        <div>
                          <p className="text-xs text-[var(--brand-accent-light)] mb-1">
                            {order.tableNumber} · {formatDateTimeBR(order.createdAt)}
                          </p>
                          <h3 className="font-display text-2xl font-medium">
                            {order.orderNumber} — {order.customerName}
                          </h3>
                        </div>
                        <span className="text-sm font-semibold tabular-nums text-[var(--brand-accent-light)] shrink-0">
                          {formatBRL(order.total)}
                        </span>
                      </div>

                      <div className="space-y-1.5 text-sm">
                        {order.items.map((it, idx) => (
                          <div key={idx} className="flex justify-between gap-3">
                            <span className="opacity-90">
                              <span className="text-[var(--brand-accent-light)] tabular-nums mr-1.5">
                                {it.quantity}x
                              </span>
                              {it.name}
                            </span>
                            <span className="text-[var(--brand-muted)] tabular-nums shrink-0">
                              {formatBRL(it.unitPrice * it.quantity)}
                            </span>
                          </div>
                        ))}
                      </div>

                      {order.notes && (
                        <p className="text-xs text-[var(--brand-muted)] bg-[var(--brand-bg)] border border-[var(--brand-border)] rounded-lg px-3 py-2">
                          Observação: {order.notes}
                        </p>
                      )}

                      <div className="pt-3 border-t border-[var(--brand-border)] flex flex-wrap items-center justify-between gap-3">
                        <span className="text-xs text-[var(--brand-muted)]">
                          Status atual:{' '}
                          <strong className="text-[var(--brand-text)]">
                            {ORDER_STATUS_LABELS[order.status]}
                          </strong>
                        </span>
                        <select
                          value={order.status}
                          onChange={(e) =>
                            handleOrderStatus(order, e.target.value as OrderStatus)
                          }
                          className="brand-input h-9 px-3 rounded-lg text-xs"
                        >
                          {STATUS_FLOW.map((st) => (
                            <option key={st} value={st}>
                              {ORDER_STATUS_LABELS[st]}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {activeTab === 'catalogo' && (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h2 className="font-display text-3xl font-medium">
                    Produtos e serviços
                  </h2>
                  <p className="text-xs text-[var(--brand-muted)] mt-1">
                    Adicione, edite, pause ou remova itens em tempo real.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={openNewProduct}
                  className="btn-champagne px-5 py-2.5 rounded-lg text-xs font-semibold inline-flex items-center gap-2 min-h-[42px]"
                >
                  <Plus className="w-4 h-4" />
                  Novo item
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {products.map((prod) => {
                  const isConfirming = confirmDeleteKey === `prod-${prod.id}`;
                  return (
                    <div
                      key={prod.id}
                      className="border border-[var(--brand-border)] bg-[var(--brand-surface)] rounded-xl overflow-hidden flex flex-col"
                    >
                      <ProductImage
                        src={prod.imageUrl}
                        alt={prod.name}
                        categoryName={prod.categoryName}
                        aspectClass="aspect-[16/10]"
                      />
                      <div className="p-5 flex-1 flex flex-col">
                        <div className="flex items-center justify-between text-xs text-[var(--brand-muted)] mb-1">
                          <span className="text-[var(--brand-accent-light)]">
                            {prod.categoryName}
                          </span>
                          <span>{prod.available ? 'Disponível' : 'Pausado'}</span>
                        </div>
                        <h3 className="font-display text-xl font-medium mb-1">
                          {prod.name}
                        </h3>
                        <p className="text-sm font-semibold tabular-nums text-[var(--brand-accent-light)] mb-4">
                          {formatBRL(prod.price)}
                        </p>
                        <div className="mt-auto pt-4 border-t border-[var(--brand-border)] flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => openEditProduct(prod)}
                            className="btn-obsidian flex-1 py-2 rounded-lg text-xs font-medium inline-flex items-center justify-center gap-1.5 min-h-[38px]"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                            Editar
                          </button>
                          <button
                            type="button"
                            onClick={() => handleToggleProductAvailability(prod)}
                            className="btn-obsidian px-3 py-2 rounded-lg text-xs font-medium min-h-[38px]"
                          >
                            {prod.available ? 'Pausar' : 'Ativar'}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteProduct(prod)}
                            aria-label={`Remover ${prod.name}`}
                            className={`min-h-[38px] rounded-lg border text-xs font-medium flex items-center justify-center transition-colors ${
                              isConfirming
                                ? 'px-3 bg-[#7F1D1D] border-[#F2B8B5]/60 text-white'
                                : 'min-w-[38px] border-[var(--brand-border)] text-[#F2B8B5] hover:bg-[#3B1717]/60 hover:border-[#F2B8B5]/40'
                            }`}
                          >
                            {isConfirming ? 'Confirmar?' : <Trash2 className="w-4 h-4" />}
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {activeTab === 'categorias' && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
              <form
                onSubmit={handleAddCategory}
                className="border border-[var(--brand-border)] bg-[var(--brand-surface)] rounded-xl p-6 space-y-4 h-fit"
              >
                <h2 className="font-display text-2xl font-medium">Nova categoria</h2>
                <div>
                  <label className="block text-xs text-[var(--brand-muted)] mb-1.5">Nome</label>
                  <input
                    type="text"
                    maxLength={60}
                    value={cName}
                    onChange={(e) => setCName(e.target.value)}
                    placeholder="Ex.: Destaques, Serviços, Combos"
                    className="brand-input w-full h-11 px-3.5 rounded-lg text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[var(--brand-muted)] mb-1.5">
                    Descrição curta (opcional)
                  </label>
                  <input
                    type="text"
                    maxLength={180}
                    value={cDesc}
                    onChange={(e) => setCDesc(e.target.value)}
                    placeholder="Subtítulo exibido na seção"
                    className="brand-input w-full h-11 px-3.5 rounded-lg text-sm"
                  />
                </div>
                <button
                  type="submit"
                  disabled={savingCat}
                  className="btn-champagne w-full py-3 rounded-lg text-sm font-semibold min-h-[44px]"
                >
                  {savingCat ? 'Salvando...' : 'Adicionar categoria'}
                </button>
              </form>

              <div className="lg:col-span-2 divide-y divide-[var(--brand-border)] border border-[var(--brand-border)] bg-[var(--brand-surface)] rounded-xl">
                {categories.map((cat) => {
                  const isConfirming = confirmDeleteKey === `cat-${cat.id}`;
                  return (
                    <div
                      key={cat.id}
                      className="flex items-center justify-between gap-4 p-5"
                    >
                      <div>
                        <h3 className="font-display text-xl font-medium">{cat.name}</h3>
                        {cat.description && (
                          <p className="text-xs text-[var(--brand-muted)] mt-0.5">
                            {cat.description}
                          </p>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDeleteCategory(cat)}
                        className={`min-h-[38px] px-3 rounded-lg border text-xs inline-flex items-center gap-1.5 transition-colors shrink-0 ${
                          isConfirming
                            ? 'bg-[#7F1D1D] border-[#F2B8B5]/60 text-white font-semibold'
                            : 'border-[var(--brand-border)] text-[#F2B8B5] hover:bg-[#3B1717]/60'
                        }`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        {isConfirming ? 'Confirmar?' : 'Remover'}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {activeTab === 'mesas' && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
              <form
                onSubmit={handleAddTable}
                className="border border-[var(--brand-border)] bg-[var(--brand-surface)] rounded-xl p-6 space-y-4 h-fit"
              >
                <h2 className="font-display text-2xl font-medium">
                  Adicionar {unitLabel.toLowerCase()}
                </h2>
                <div>
                  <label className="block text-xs text-[var(--brand-muted)] mb-1.5">
                    Número ou código
                  </label>
                  <input
                    type="text"
                    maxLength={20}
                    value={tNumber}
                    onChange={(e) => setTNumber(e.target.value)}
                    placeholder="Ex.: 05, VIP 02 ou Sala A"
                    className="brand-input w-full h-11 px-3.5 rounded-lg text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[var(--brand-muted)] mb-1.5">
                    Ambiente / Setor
                  </label>
                  <input
                    type="text"
                    maxLength={60}
                    value={tLabel}
                    onChange={(e) => setTLabel(e.target.value)}
                    className="brand-input w-full h-11 px-3.5 rounded-lg text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[var(--brand-muted)] mb-1.5">
                    Capacidade / Lugares
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={30}
                    value={tSeats}
                    onChange={(e) => setTSeats(e.target.value)}
                    className="brand-input w-full h-11 px-3.5 rounded-lg text-sm tabular-nums"
                  />
                </div>
                <button
                  type="submit"
                  disabled={savingTable}
                  className="btn-champagne w-full py-3 rounded-lg text-sm font-semibold min-h-[44px]"
                >
                  {savingTable ? 'Gerando...' : `Criar ${unitLabel.toLowerCase()} e QR Code`}
                </button>
              </form>

              <div className="lg:col-span-2 grid grid-cols-1 sm:grid-cols-2 gap-4">
                {tables.map((table) => {
                  const isConfirming = confirmDeleteKey === `table-${table.id}`;
                  return (
                    <div
                      key={table.id}
                      className="border border-[var(--brand-border)] bg-[var(--brand-surface)] rounded-xl p-5 flex items-center justify-between gap-4"
                    >
                      <div>
                        <p className="text-xs text-[var(--brand-accent-light)]">
                          {table.label} · {table.seats} lugares
                        </p>
                        <h3 className="font-display text-2xl font-medium mt-0.5">
                          {unitLabel} {table.number}
                        </h3>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setQrPreviewTable(table)}
                          className="btn-obsidian px-3.5 py-2 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 min-h-[38px]"
                        >
                          <QrCode className="w-3.5 h-3.5" />
                          QR Code
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteTable(table)}
                          aria-label={`Remover ${unitLabel} ${table.number}`}
                          className={`min-h-[38px] rounded-lg border text-xs font-medium flex items-center justify-center transition-colors ${
                            isConfirming
                              ? 'px-3 bg-[#7F1D1D] border-[#F2B8B5]/60 text-white'
                              : 'min-w-[38px] border-[var(--brand-border)] text-[#F2B8B5] hover:bg-[#3B1717]/60'
                          }`}
                        >
                          {isConfirming ? 'OK?' : <Trash2 className="w-3.5 h-3.5" />}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {activeTab === 'personalizacao' && (
            <form onSubmit={handleSaveSettings} className="space-y-8 max-w-4xl">
              {/* Bloco 1: Identidade, Nicho e Logotipo */}
              <section className="border border-[var(--brand-border)] bg-[var(--brand-surface)] rounded-xl p-6 sm:p-8 space-y-6">
                <div>
                  <p className="text-xs text-[var(--brand-accent-light)] mb-1">
                    1. Identidade da marca
                  </p>
                  <h2 className="font-display text-3xl font-medium">
                    Logotipo, nome do aplicativo e nicho
                  </h2>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs text-[var(--brand-muted)] mb-1.5">
                      Nome da empresa / loja
                    </label>
                    <input
                      type="text"
                      maxLength={80}
                      value={sName}
                      onChange={(e) => setSName(e.target.value)}
                      placeholder="Ex.: Studio Bela Vida, Bistro Lumière"
                      className="brand-input w-full h-11 px-3.5 rounded-lg text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-[var(--brand-muted)] mb-1.5">
                      Nome do aplicativo (título e cabeçalho)
                    </label>
                    <input
                      type="text"
                      maxLength={60}
                      value={sAppName}
                      onChange={(e) => setSAppName(e.target.value)}
                      placeholder="Ex.: Menuê, BelaApp, Loja Prime"
                      className="brand-input w-full h-11 px-3.5 rounded-lg text-sm"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs text-[var(--brand-muted)] mb-1.5">
                      Nicho de negócio
                    </label>
                    <select
                      value={sNiche}
                      onChange={(e) => handleNicheChange(e.target.value)}
                      className="brand-input w-full h-11 px-3 rounded-lg text-sm"
                    >
                      {BUSINESS_NICHES.map((n) => (
                        <option key={n.id} value={n.id}>
                          {n.id}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs text-[var(--brand-muted)] mb-1.5">
                      Rótulo do catálogo
                    </label>
                    <input
                      type="text"
                      maxLength={30}
                      value={sCatalogLabel}
                      onChange={(e) => setSCatalogLabel(e.target.value)}
                      placeholder="Cardápio, Catálogo, Serviços"
                      className="brand-input w-full h-11 px-3.5 rounded-lg text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-[var(--brand-muted)] mb-1.5">
                      Rótulo da unidade / local
                    </label>
                    <input
                      type="text"
                      maxLength={30}
                      value={sUnitLabel}
                      onChange={(e) => setSUnitLabel(e.target.value)}
                      placeholder="Mesa, Sala, Cadeira, Suíte"
                      className="brand-input w-full h-11 px-3.5 rounded-lg text-sm"
                    />
                  </div>
                </div>

                <ImageFieldInput
                  label="Logotipo do cabeçalho (opcional — se vazio, usa o emblema padrão)"
                  helperText="Envie um PNG com fundo transparente ou JPG/WebP. A imagem é otimizada automaticamente e aplicada no cabeçalho, rodapé, QR Codes e tela de carregamento."
                  value={sLogoUrl}
                  onChange={setSLogoUrl}
                  onNotify={onNotify}
                  maxWidth={480}
                  maxHeight={180}
                  maxChars={95000}
                  preserveTransparency
                  showGallery={false}
                  previewAspect="h-24"
                />
              </section>

              {/* Bloco 2: Paleta de Cores */}
              <section className="border border-[var(--brand-border)] bg-[var(--brand-surface)] rounded-xl p-6 sm:p-8 space-y-6">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <p className="text-xs text-[var(--brand-accent-light)] mb-1">
                      2. Paleta de cores
                    </p>
                    <h2 className="font-display text-3xl font-medium">
                      Tema visual e cores personalizadas
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => applyColorPreset('obsidian-gold')}
                    className="btn-obsidian px-3.5 py-2 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 min-h-[38px]"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Restaurar padrão
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {THEME_PRESETS.map((preset) => {
                    const selected = sThemePreset === preset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => applyColorPreset(preset.id)}
                        className={`text-left p-4 rounded-xl border transition-all ${
                          selected
                            ? 'border-[var(--brand-accent)] bg-[var(--brand-accent)]/10'
                            : 'border-[var(--brand-border)] bg-[var(--brand-bg)]/50 hover:border-[var(--brand-accent)]/45'
                        }`}
                      >
                        <div className="flex items-center gap-2 mb-2.5">
                          <span
                            className="w-5 h-5 rounded-full border border-white/20"
                            style={{ backgroundColor: preset.backgroundColor }}
                          />
                          <span
                            className="w-5 h-5 rounded-full border border-white/20"
                            style={{ backgroundColor: preset.surfaceColor }}
                          />
                          <span
                            className="w-5 h-5 rounded-full border border-white/20"
                            style={{ backgroundColor: preset.primaryColor }}
                          />
                          <span
                            className="w-5 h-5 rounded-full border border-white/20"
                            style={{ backgroundColor: preset.textColor }}
                          />
                        </div>
                        <p className="text-xs font-semibold mb-0.5">{preset.name}</p>
                        <p className="text-[11px] text-[var(--brand-muted)] leading-snug">
                          {preset.description}
                        </p>
                      </button>
                    );
                  })}
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-2 border-t border-[var(--brand-border)]">
                  <div>
                    <label className="block text-xs text-[var(--brand-muted)] mb-1.5">
                      Cor principal (botões)
                    </label>
                    <div className="flex items-center gap-2 brand-input rounded-lg px-2.5 h-11">
                      <input
                        type="color"
                        value={sanitizeHexColor(sPrimaryColor, '#C9A96E')}
                        onChange={(e) => updateCustomColor('primary', e.target.value)}
                        className="w-7 h-7 rounded cursor-pointer bg-transparent border-0"
                      />
                      <span className="text-xs font-mono tabular-nums">{sPrimaryColor}</span>
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs text-[var(--brand-muted)] mb-1.5">
                      Fundo da página
                    </label>
                    <div className="flex items-center gap-2 brand-input rounded-lg px-2.5 h-11">
                      <input
                        type="color"
                        value={sanitizeHexColor(sBgColor, '#0B0B0D')}
                        onChange={(e) => updateCustomColor('bg', e.target.value)}
                        className="w-7 h-7 rounded cursor-pointer bg-transparent border-0"
                      />
                      <span className="text-xs font-mono tabular-nums">{sBgColor}</span>
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs text-[var(--brand-muted)] mb-1.5">
                      Cartões e painéis
                    </label>
                    <div className="flex items-center gap-2 brand-input rounded-lg px-2.5 h-11">
                      <input
                        type="color"
                        value={sanitizeHexColor(sSurfaceColor, '#131316')}
                        onChange={(e) => updateCustomColor('surface', e.target.value)}
                        className="w-7 h-7 rounded cursor-pointer bg-transparent border-0"
                      />
                      <span className="text-xs font-mono tabular-nums">{sSurfaceColor}</span>
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs text-[var(--brand-muted)] mb-1.5">
                      Textos principais
                    </label>
                    <div className="flex items-center gap-2 brand-input rounded-lg px-2.5 h-11">
                      <input
                        type="color"
                        value={sanitizeHexColor(sTextColor, '#F5F3EF')}
                        onChange={(e) => updateCustomColor('text', e.target.value)}
                        className="w-7 h-7 rounded cursor-pointer bg-transparent border-0"
                      />
                      <span className="text-xs font-mono tabular-nums">{sTextColor}</span>
                    </div>
                  </div>
                </div>
              </section>

              {/* Bloco 3: Imagem de Capa e Banner Promocional */}
              <section className="border border-[var(--brand-border)] bg-[var(--brand-surface)] rounded-xl p-6 sm:p-8 space-y-6">
                <div>
                  <p className="text-xs text-[var(--brand-accent-light)] mb-1">
                    3. Vitrine e campanhas
                  </p>
                  <h2 className="font-display text-3xl font-medium">
                    Imagem de capa e banner promocional
                  </h2>
                </div>

                <ImageFieldInput
                  label="Imagem de capa principal (Hero)"
                  helperText="Recomendado formato paisagem (16:9). Aparece em destaque no topo do aplicativo."
                  value={sHeroImageUrl}
                  onChange={setSHeroImageUrl}
                  onNotify={onNotify}
                  maxWidth={1400}
                  maxHeight={820}
                  maxChars={165000}
                />

                <div className="pt-5 border-t border-[var(--brand-border)] space-y-4">
                  <label className="inline-flex items-center gap-2.5 text-sm font-medium cursor-pointer">
                    <input
                      type="checkbox"
                      checked={sBannerEnabled}
                      onChange={(e) => setSBannerEnabled(e.target.checked)}
                      className="accent-[var(--brand-accent)] w-4 h-4"
                    />
                    Exibir banner promocional / destaque no aplicativo
                  </label>

                  {sBannerEnabled && (
                    <div className="space-y-4 pt-2">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                          <label className="block text-xs text-[var(--brand-muted)] mb-1.5">
                            Título do banner
                          </label>
                          <input
                            type="text"
                            maxLength={100}
                            value={sBannerTitle}
                            onChange={(e) => setSBannerTitle(e.target.value)}
                            placeholder="Ex.: Nova coleção de inverno com 15% OFF"
                            className="brand-input w-full h-11 px-3.5 rounded-lg text-sm"
                          />
                        </div>
                        <div>
                          <label className="block text-xs text-[var(--brand-muted)] mb-1.5">
                            Texto do botão (CTA)
                          </label>
                          <input
                            type="text"
                            maxLength={40}
                            value={sBannerCtaLabel}
                            onChange={(e) => setSBannerCtaLabel(e.target.value)}
                            placeholder="Ex.: Ver oferta"
                            className="brand-input w-full h-11 px-3.5 rounded-lg text-sm"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="block text-xs text-[var(--brand-muted)] mb-1.5">
                          Descrição do banner
                        </label>
                        <textarea
                          rows={2}
                          maxLength={220}
                          value={sBannerSubtitle}
                          onChange={(e) => setSBannerSubtitle(e.target.value)}
                          placeholder="Descreva sua promoção, lançamento ou diferencial..."
                          className="brand-input w-full p-3 rounded-lg text-sm resize-none"
                        />
                      </div>

                      <div>
                        <label className="block text-xs text-[var(--brand-muted)] mb-1.5">
                          Destino do botão (#cardapio ou link https://)
                        </label>
                        <input
                          type="text"
                          maxLength={300}
                          value={sBannerCtaUrl}
                          onChange={(e) => setSBannerCtaUrl(e.target.value)}
                          placeholder="#cardapio ou https://seusite.com.br"
                          className="brand-input w-full h-11 px-3.5 rounded-lg text-sm"
                        />
                      </div>

                      <ImageFieldInput
                        label="Imagem do banner promocional"
                        value={sBannerImageUrl}
                        onChange={setSBannerImageUrl}
                        onNotify={onNotify}
                        maxWidth={1200}
                        maxHeight={700}
                        maxChars={155000}
                      />
                    </div>
                  )}
                </div>
              </section>

              {/* Bloco 4: Tela de Carregamento (Splash Screen) */}
              <section className="border border-[var(--brand-border)] bg-[var(--brand-surface)] rounded-xl p-6 sm:p-8 space-y-5">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <p className="text-xs text-[var(--brand-accent-light)] mb-1">
                      4. Abertura do aplicativo
                    </p>
                    <h2 className="font-display text-3xl font-medium">
                      Tela de carregamento (Splash Screen)
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => onPreviewSplash(buildDraftSettings())}
                    className="btn-obsidian px-4 py-2 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 min-h-[38px]"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    Pré-visualizar tela de carregamento
                  </button>
                </div>

                <label className="inline-flex items-center gap-2.5 text-sm font-medium cursor-pointer">
                  <input
                    type="checkbox"
                    checked={sSplashEnabled}
                    onChange={(e) => setSSplashEnabled(e.target.checked)}
                    className="accent-[var(--brand-accent)] w-4 h-4"
                  />
                  Ativar tela de carregamento personalizada na abertura
                </label>

                {sSplashEnabled && (
                  <div className="space-y-4 pt-2">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                      <div>
                        <label className="block text-xs text-[var(--brand-muted)] mb-1.5">
                          Título na abertura
                        </label>
                        <input
                          type="text"
                          maxLength={80}
                          value={sSplashTitle}
                          onChange={(e) => setSSplashTitle(e.target.value)}
                          className="brand-input w-full h-11 px-3.5 rounded-lg text-sm"
                        />
                      </div>
                      <div>
                        <label className="block text-xs text-[var(--brand-muted)] mb-1.5">
                          Frase de carregamento
                        </label>
                        <input
                          type="text"
                          maxLength={140}
                          value={sSplashSubtitle}
                          onChange={(e) => setSSplashSubtitle(e.target.value)}
                          placeholder="Preparando sua experiência..."
                          className="brand-input w-full h-11 px-3.5 rounded-lg text-sm"
                        />
                      </div>
                      <div>
                        <label className="block text-xs text-[var(--brand-muted)] mb-1.5">
                          Cor de fundo
                        </label>
                        <div className="flex items-center gap-2 brand-input rounded-lg px-2.5 h-11">
                          <input
                            type="color"
                            value={sanitizeHexColor(sSplashBgColor, '#0B0B0D')}
                            onChange={(e) => setSSplashBgColor(e.target.value)}
                            className="w-7 h-7 rounded cursor-pointer bg-transparent border-0"
                          />
                          <span className="text-xs font-mono tabular-nums">
                            {sSplashBgColor}
                          </span>
                        </div>
                      </div>
                    </div>

                    <ImageFieldInput
                      label="Imagem de fundo da tela de carregamento (opcional)"
                      value={sSplashImageUrl}
                      onChange={setSSplashImageUrl}
                      onNotify={onNotify}
                      maxWidth={1080}
                      maxHeight={1280}
                      maxChars={150000}
                    />
                  </div>
                )}
              </section>

              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="submit"
                  disabled={savingSettings}
                  className="btn-champagne px-7 py-3.5 rounded-lg text-sm font-semibold min-h-[46px] inline-flex items-center gap-2"
                >
                  <Check className="w-4 h-4" />
                  {savingSettings ? 'Salvando personalização...' : 'Salvar personalização'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    applyColorPreset('obsidian-gold');
                    setSLogoUrl('');
                    setSHeroImageUrl(DEFAULT_SETTINGS.heroImageUrl || '');
                    setSBannerImageUrl(DEFAULT_SETTINGS.bannerImageUrl || '');
                    setSSplashImageUrl('');
                    onNotify('Aparência padrão carregada. Clique em Salvar para confirmar.');
                  }}
                  className="btn-obsidian px-5 py-3.5 rounded-lg text-sm font-medium min-h-[46px]"
                >
                  Redefinir visual padrão
                </button>
              </div>
            </form>
          )}

          {activeTab === 'config' && (
            <form onSubmit={handleSaveSettings} className="space-y-8 max-w-4xl">
              {/* Mensagens de boas-vindas */}
              <section className="border border-[var(--brand-border)] bg-[var(--brand-surface)] rounded-xl p-6 sm:p-8 space-y-5">
                <div>
                  <p className="text-xs text-[var(--brand-accent-light)] mb-1">
                    1. Comunicação com o cliente
                  </p>
                  <h2 className="font-display text-3xl font-medium">
                    Mensagens de boas-vindas e retorno
                  </h2>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs text-[var(--brand-muted)] mb-1.5">
                      Chamada superior da capa
                    </label>
                    <input
                      type="text"
                      maxLength={80}
                      value={sWelcomeKicker}
                      onChange={(e) => setSWelcomeKicker(e.target.value)}
                      placeholder="Ex.: Seja bem-vindo · Jardins, SP"
                      className="brand-input w-full h-11 px-3.5 rounded-lg text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-[var(--brand-muted)] mb-1.5">
                      Título principal de boas-vindas
                    </label>
                    <input
                      type="text"
                      maxLength={140}
                      value={sTagline}
                      onChange={(e) => setSTagline(e.target.value)}
                      className="brand-input w-full h-11 px-3.5 rounded-lg text-sm"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs text-[var(--brand-muted)] mb-1.5">
                    Mensagem de boas-vindas (subtítulo da capa)
                  </label>
                  <textarea
                    rows={2}
                    maxLength={300}
                    value={sWelcomeMessage}
                    onChange={(e) => setSWelcomeMessage(e.target.value)}
                    className="brand-input w-full p-3 rounded-lg text-sm resize-none"
                  />
                </div>

                <div>
                  <label className="block text-xs text-[var(--brand-muted)] mb-1.5">
                    Mensagem após confirmação do pedido
                  </label>
                  <input
                    type="text"
                    maxLength={240}
                    value={sOrderSuccessMessage}
                    onChange={(e) => setSOrderSuccessMessage(e.target.value)}
                    placeholder="Seu pedido foi recebido pela nossa equipe..."
                    className="brand-input w-full h-11 px-3.5 rounded-lg text-sm"
                  />
                </div>
              </section>

              {/* Regras de negócio */}
              <section className="border border-[var(--brand-border)] bg-[var(--brand-surface)] rounded-xl p-6 sm:p-8 space-y-5">
                <div>
                  <p className="text-xs text-[var(--brand-accent-light)] mb-1">
                    2. Operação e faturamento
                  </p>
                  <h2 className="font-display text-3xl font-medium">
                    Regras de negócio
                  </h2>
                </div>

                <label className="flex items-center justify-between gap-4 p-4 rounded-xl border border-[var(--brand-border)] bg-[var(--brand-bg)]/50 cursor-pointer">
                  <div>
                    <p className="text-sm font-medium">
                      Aceitando pedidos (Estabelecimento aberto)
                    </p>
                    <p className="text-xs text-[var(--brand-muted)]">
                      Desmarque para pausar temporariamente novos pedidos sem tirar o catálogo do ar.
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    checked={sStoreOpen}
                    onChange={(e) => setSStoreOpen(e.target.checked)}
                    className="accent-[var(--brand-accent)] w-5 h-5 shrink-0"
                  />
                </label>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <label className="flex items-center gap-2.5 p-3.5 rounded-lg border border-[var(--brand-border)] bg-[var(--brand-bg)]/40 text-xs font-medium cursor-pointer">
                    <input
                      type="checkbox"
                      checked={sAllowTable}
                      onChange={(e) => setSAllowTable(e.target.checked)}
                      className="accent-[var(--brand-accent)] w-4 h-4"
                    />
                    Atendimento no local ({unitLabel})
                  </label>
                  <label className="flex items-center gap-2.5 p-3.5 rounded-lg border border-[var(--brand-border)] bg-[var(--brand-bg)]/40 text-xs font-medium cursor-pointer">
                    <input
                      type="checkbox"
                      checked={sAllowCounter}
                      onChange={(e) => setSAllowCounter(e.target.checked)}
                      className="accent-[var(--brand-accent)] w-4 h-4"
                    />
                    Retirada no balcão
                  </label>
                  <label className="flex items-center gap-2.5 p-3.5 rounded-lg border border-[var(--brand-border)] bg-[var(--brand-bg)]/40 text-xs font-medium cursor-pointer">
                    <input
                      type="checkbox"
                      checked={sAllowDelivery}
                      onChange={(e) => setSAllowDelivery(e.target.checked)}
                      className="accent-[var(--brand-accent)] w-4 h-4"
                    />
                    Entrega (Delivery)
                  </label>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs text-[var(--brand-muted)] mb-1.5">
                      Taxa de serviço (%)
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={30}
                      value={sFee}
                      onChange={(e) => setSFee(e.target.value)}
                      className="brand-input w-full h-11 px-3.5 rounded-lg text-sm tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-[var(--brand-muted)] mb-1.5">
                      Pedido mínimo (R$)
                    </label>
                    <input
                      type="text"
                      inputMode="decimal"
                      value={sMinOrder}
                      onChange={(e) => setSMinOrder(e.target.value)}
                      placeholder="0,00"
                      className="brand-input w-full h-11 px-3.5 rounded-lg text-sm tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-[var(--brand-muted)] mb-1.5">
                      Taxa de entrega (R$)
                    </label>
                    <input
                      type="text"
                      inputMode="decimal"
                      value={sDeliveryFee}
                      onChange={(e) => setSDeliveryFee(e.target.value)}
                      placeholder="0,00"
                      className="brand-input w-full h-11 px-3.5 rounded-lg text-sm tabular-nums"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs text-[var(--brand-muted)] mb-1.5">
                    Formas de pagamento aceitas
                  </label>
                  <input
                    type="text"
                    maxLength={160}
                    value={sPaymentMethods}
                    onChange={(e) => setSPaymentMethods(e.target.value)}
                    placeholder="Pix, Cartão de Crédito, Débito e Dinheiro"
                    className="brand-input w-full h-11 px-3.5 rounded-lg text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs text-[var(--brand-muted)] mb-1.5">
                    Políticas e regras de atendimento exibidas ao cliente
                  </label>
                  <textarea
                    rows={3}
                    maxLength={400}
                    value={sRulesNote}
                    onChange={(e) => setSRulesNote(e.target.value)}
                    placeholder="Ex.: Prazo de preparo, política de troca/cancelamento ou condições de entrega."
                    className="brand-input w-full p-3 rounded-lg text-sm resize-none"
                  />
                </div>
              </section>

              {/* Contatos e Endereço */}
              <section className="border border-[var(--brand-border)] bg-[var(--brand-surface)] rounded-xl p-6 sm:p-8 space-y-5">
                <div>
                  <p className="text-xs text-[var(--brand-accent-light)] mb-1">
                    3. Canais de atendimento
                  </p>
                  <h2 className="font-display text-3xl font-medium">
                    Contatos e localização
                  </h2>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs text-[var(--brand-muted)] mb-1.5">
                      Telefone
                    </label>
                    <input
                      type="text"
                      maxLength={30}
                      value={sPhone}
                      onChange={(e) => setSPhone(e.target.value)}
                      className="brand-input w-full h-11 px-3.5 rounded-lg text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-[var(--brand-muted)] mb-1.5">
                      WhatsApp (com DDD)
                    </label>
                    <input
                      type="text"
                      maxLength={30}
                      value={sWhatsapp}
                      onChange={(e) => setSWhatsapp(e.target.value)}
                      placeholder="(11) 99999-9999"
                      className="brand-input w-full h-11 px-3.5 rounded-lg text-sm"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs text-[var(--brand-muted)] mb-1.5">
                      E-mail
                    </label>
                    <input
                      type="email"
                      maxLength={100}
                      value={sEmail}
                      onChange={(e) => setSEmail(e.target.value)}
                      placeholder="contato@suaempresa.com.br"
                      className="brand-input w-full h-11 px-3.5 rounded-lg text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-[var(--brand-muted)] mb-1.5">
                      Instagram
                    </label>
                    <input
                      type="text"
                      maxLength={80}
                      value={sInstagram}
                      onChange={(e) => setSInstagram(e.target.value)}
                      placeholder="@suaempresa"
                      className="brand-input w-full h-11 px-3.5 rounded-lg text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-[var(--brand-muted)] mb-1.5">
                      Site oficial
                    </label>
                    <input
                      type="text"
                      maxLength={160}
                      value={sWebsite}
                      onChange={(e) => setSWebsite(e.target.value)}
                      placeholder="https://suaempresa.com.br"
                      className="brand-input w-full h-11 px-3.5 rounded-lg text-sm"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs text-[var(--brand-muted)] mb-1.5">
                      Endereço
                    </label>
                    <input
                      type="text"
                      maxLength={180}
                      value={sAddress}
                      onChange={(e) => setSAddress(e.target.value)}
                      className="brand-input w-full h-11 px-3.5 rounded-lg text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-[var(--brand-muted)] mb-1.5">
                      Horário de funcionamento
                    </label>
                    <input
                      type="text"
                      maxLength={120}
                      value={sHours}
                      onChange={(e) => setSHours(e.target.value)}
                      className="brand-input w-full h-11 px-3.5 rounded-lg text-sm"
                    />
                  </div>
                </div>
              </section>

              <button
                type="submit"
                disabled={savingSettings}
                className="btn-champagne px-7 py-3.5 rounded-lg text-sm font-semibold min-h-[46px] inline-flex items-center gap-2"
              >
                <Check className="w-4 h-4" />
                {savingSettings ? 'Salvando...' : 'Salvar regras e contatos'}
              </button>
            </form>
          )}

          <div className="mt-12 pt-5 border-t border-[var(--brand-border)] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 text-xs text-[var(--brand-subtle)]">
            <p>
              <span className="text-[var(--brand-muted)] font-medium">{sAppName || sName}</span> · Painel Administrativo
            </p>
            <button
              type="button"
              onClick={handleDownloadManual}
              className="inline-flex items-center gap-1.5 text-[var(--brand-accent-light)] hover:text-[var(--brand-text)] transition-colors"
            >
              <FileText className="w-3.5 h-3.5" />
              <span>Baixar Manual PDF</span>
            </button>
          </div>
        </main>
      </div>

      {/* Modal de Produto / Serviço */}
      {productModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/80 backdrop-blur-sm p-4"
          onClick={() => setProductModalOpen(false)}
        >
          <form
            onSubmit={handleSaveProduct}
            onClick={(e) => e.stopPropagation()}
            className="animate-modal-in w-full max-w-xl max-h-[92vh] overflow-y-auto no-scrollbar rounded-2xl bg-[var(--brand-surface)] border border-[var(--brand-border)] p-6 sm:p-8 space-y-4"
          >
            <div className="flex items-start justify-between gap-4 mb-2">
              <h3 className="font-display text-3xl font-medium">
                {editingProduct ? 'Editar item' : 'Novo item no catálogo'}
              </h3>
              <button
                type="button"
                onClick={() => setProductModalOpen(false)}
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-[var(--brand-muted)] hover:text-[var(--brand-text)]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs text-[var(--brand-muted)] mb-1.5">Nome</label>
                <input
                  type="text"
                  maxLength={80}
                  value={pName}
                  onChange={(e) => setPName(e.target.value)}
                  className="brand-input w-full h-11 px-3.5 rounded-lg text-sm"
                />
              </div>
              <div>
                <label className="block text-xs text-[var(--brand-muted)] mb-1.5">
                  Categoria
                </label>
                <select
                  value={pCatId}
                  onChange={(e) => setPCatId(e.target.value)}
                  className="brand-input w-full h-11 px-3 rounded-lg text-sm"
                >
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs text-[var(--brand-muted)] mb-1.5">
                  Preço (R$)
                </label>
                <input
                  type="text"
                  inputMode="decimal"
                  value={pPrice}
                  onChange={(e) => setPPrice(e.target.value)}
                  placeholder="88,00"
                  className="brand-input w-full h-11 px-3.5 rounded-lg text-sm tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs text-[var(--brand-muted)] mb-1.5">
                  Tempo estimado
                </label>
                <input
                  type="text"
                  maxLength={30}
                  value={pPrep}
                  onChange={(e) => setPPrep(e.target.value)}
                  placeholder="Ex.: 20 min"
                  className="brand-input w-full h-11 px-3.5 rounded-lg text-sm"
                />
              </div>
              <div>
                <label className="block text-xs text-[var(--brand-muted)] mb-1.5">
                  Detalhe / Porção
                </label>
                <input
                  type="text"
                  maxLength={80}
                  value={pServing}
                  onChange={(e) => setPServing(e.target.value)}
                  placeholder="Ex.: Individual"
                  className="brand-input w-full h-11 px-3.5 rounded-lg text-sm"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs text-[var(--brand-muted)] mb-1.5">Descrição</label>
              <textarea
                rows={3}
                maxLength={400}
                value={pDesc}
                onChange={(e) => setPDesc(e.target.value)}
                className="brand-input w-full p-3 rounded-lg text-sm resize-none"
              />
            </div>

            <ImageFieldInput
              label="Foto do item (envie do aparelho, cole URL HTTPS ou escolha da galeria)"
              value={pImg}
              onChange={setPImg}
              onNotify={onNotify}
              maxWidth={960}
              maxHeight={720}
              maxChars={155000}
              previewAspect="aspect-[4/3]"
            />

            <div className="flex items-center gap-6 pt-1">
              <label className="inline-flex items-center gap-2 text-xs cursor-pointer">
                <input
                  type="checkbox"
                  checked={pFeatured}
                  onChange={(e) => setPFeatured(e.target.checked)}
                  className="accent-[var(--brand-accent)] w-4 h-4"
                />
                Destacar no topo
              </label>
              <label className="inline-flex items-center gap-2 text-xs cursor-pointer">
                <input
                  type="checkbox"
                  checked={pAvailable}
                  onChange={(e) => setPAvailable(e.target.checked)}
                  className="accent-[var(--brand-accent)] w-4 h-4"
                />
                Disponível para pedidos
              </label>
            </div>

            <div className="pt-3 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setProductModalOpen(false)}
                className="btn-obsidian px-5 py-2.5 rounded-lg text-sm font-medium min-h-[44px]"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={savingProduct}
                className="btn-champagne px-6 py-2.5 rounded-lg text-sm font-semibold min-h-[44px] inline-flex items-center gap-2"
              >
                <Check className="w-4 h-4" />
                {savingProduct ? 'Salvando...' : 'Salvar item'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal de QR Code da mesa/local */}
      {qrPreviewTable && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4"
          onClick={() => setQrPreviewTable(null)}
        >
          <div
            className="animate-modal-in w-full max-w-sm rounded-2xl bg-[var(--brand-surface)] border border-[var(--brand-border)] p-5 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="print-qr-card rounded-xl bg-[#F5F3EF] text-[#0B0B0D] p-7 text-center border border-[#C9A96E]/40">
              <div className="inline-flex items-center justify-center gap-1.5 text-[11px] tracking-[0.22em] uppercase text-[#8A6D38] mb-1">
                <BrandMark
                  logoUrl={settings.logoUrl}
                  alt={settings.name}
                  className="h-5 w-auto max-w-[90px] object-contain"
                  fallbackClassName="w-4 h-3.5 shrink-0"
                />
                <span>{settings.name}</span>
              </div>
              <h3 className="font-display text-3xl font-semibold mb-4">
                {unitLabel} {qrPreviewTable.number}
              </h3>
              <div className="inline-flex p-3 bg-white rounded-xl border border-[#0B0B0D]/10 mb-3">
                <QRCodeCanvas
                  id={`admin-qr-${qrPreviewTable.id}`}
                  value={`${baseUrl}?mesa=${encodeURIComponent(qrPreviewTable.number)}`}
                  size={196}
                  level="H"
                  bgColor="#FFFFFF"
                  fgColor="#0B0B0D"
                />
              </div>
              <p className="text-xs text-[#4A4640]">
                Aponte a câmera do celular para abrir o {catalogLabel.toLowerCase()}
              </p>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(
                      `${baseUrl}?mesa=${encodeURIComponent(qrPreviewTable.number)}`
                    );
                    onNotify('Link copiado.');
                  } catch {
                    onNotify('Não foi possível copiar o link.');
                  }
                }}
                className="btn-obsidian py-2.5 rounded-lg text-xs font-medium inline-flex items-center justify-center gap-1"
              >
                <Copy className="w-3.5 h-3.5" />
                Link
              </button>
              <button
                type="button"
                onClick={() => {
                  const canvas = document.getElementById(
                    `admin-qr-${qrPreviewTable.id}`
                  ) as HTMLCanvasElement | null;
                  if (!canvas) return;
                  const a = document.createElement('a');
                  a.href = canvas.toDataURL('image/png');
                  a.download = `qrcode-${sanitizeId(unitLabel)}-${qrPreviewTable.number}.png`;
                  a.click();
                }}
                className="btn-obsidian py-2.5 rounded-lg text-xs font-medium inline-flex items-center justify-center gap-1"
              >
                <Download className="w-3.5 h-3.5" />
                PNG
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="btn-champagne py-2.5 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1"
              >
                <Printer className="w-3.5 h-3.5" />
                Imprimir
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
