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
  ArrowUpRight,
} from 'lucide-react';
import { QRCodeCanvas } from 'qrcode.react';
import { deleteDoc, doc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  formatBRL,
  formatDateTimeBR,
  isSafeImageUrl,
  parseBRLInput,
  sanitizeId,
} from '../lib/crypto';
import { GALLERY_IMAGES, seedInitialCatalog } from '../lib/seedData';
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
import { CrownLogo } from './CrownLogo';

type AdminTab = 'visao' | 'pedidos' | 'catalogo' | 'categorias' | 'mesas' | 'config';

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
  onNotify,
  onOpenAuth,
}) => {
  const [activeTab, setActiveTab] = useState<AdminTab>(initialTab);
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

  // Settings form
  const [sName, setSName] = useState(settings.name);
  const [sTagline, setSTagline] = useState(settings.tagline || '');
  const [sFee, setSFee] = useState(String(settings.serviceFeePercent));
  const [sPhone, setSPhone] = useState(settings.phone || '');
  const [sAddress, setSAddress] = useState(settings.address || '');
  const [sHours, setSHours] = useState(settings.hours || '');
  const [sInstagram, setSInstagram] = useState(settings.instagram || '');
  const [savingSettings, setSavingSettings] = useState(false);

  // Mantém o formulário de configurações sincronizado com o Firestore
  useEffect(() => {
    setSName(settings.name);
    setSTagline(settings.tagline || '');
    setSFee(String(settings.serviceFeePercent));
    setSPhone(settings.phone || '');
    setSAddress(settings.address || '');
    setSHours(settings.hours || '');
    setSInstagram(settings.instagram || '');
  }, [settings]);

  // Limpa confirmação de exclusão ao trocar de aba
  useEffect(() => {
    setConfirmDeleteKey(null);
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

  // Garante que o catálogo inicial seja persistido antes da primeira alteração individual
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

  const handleSeedDatabase = async () => {
    setSeeding(true);
    try {
      await seedInitialCatalog();
      onNotify('Cardápio modelo publicado no banco de dados com sucesso.');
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
    if (trimmedImg && !isSafeImageUrl(trimmedImg)) {
      onNotify('Use uma URL de imagem válida iniciando com https:// ou selecione da galeria.');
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
      imageUrl: trimmedImg.slice(0, 500),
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
        !product.available ? 'Item disponível no cardápio.' : 'Item pausado temporariamente.'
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
      onNotify('Informe o número ou identificação da mesa.');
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
      onNotify(`Mesa ${tNumber} criada com QR Code pronto.`);
    } catch {
      onNotify('Erro ao criar mesa.');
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
      onNotify(`Mesa ${table.number} removida.`);
    } catch {
      onNotify('Erro ao remover mesa.');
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
    setSavingSettings(true);
    const fee = Math.max(0, Math.min(30, Number(sFee) || 0));
    try {
      await setDoc(doc(db, 'settings', 'restaurant'), {
        name: sName.trim().slice(0, 80) || 'Menuê',
        tagline: sTagline.trim().slice(0, 140),
        serviceFeePercent: fee,
        currency: 'BRL',
        phone: sPhone.trim().slice(0, 30),
        address: sAddress.trim().slice(0, 180),
        hours: sHours.trim().slice(0, 120),
        instagram: sInstagram.trim().slice(0, 80),
        updatedAt: serverTimestamp(),
      });
      onNotify('Configurações salvas no banco de dados.');
    } catch {
      onNotify('Erro ao salvar configurações.');
    } finally {
      setSavingSettings(false);
    }
  };

  const baseUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}${window.location.pathname}`
      : '';

  const tabs: { id: AdminTab; label: string }[] = [
    { id: 'visao', label: 'Visão Geral' },
    { id: 'pedidos', label: `Pedidos (${metrics.activeCount})` },
    { id: 'catalogo', label: 'Catálogo' },
    { id: 'categorias', label: 'Categorias' },
    { id: 'mesas', label: 'Mesas & QR' },
    { id: 'config', label: 'Configurações' },
  ];

  return (
    <div className="min-h-screen bg-[#0B0B0D] text-[#F5F3EF]">
      <header className="sticky top-0 z-30 border-b border-white/10 bg-[#0B0B0D]/90 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-4 min-w-0">
            <button
              type="button"
              onClick={onBack}
              className="btn-obsidian inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 min-h-[38px]"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Cardápio
            </button>
            <h1 className="inline-flex items-center gap-2 font-display text-xl sm:text-2xl font-medium truncate">
              <CrownLogo className="w-5 h-4 shrink-0" />
              <span className="truncate">Painel {settings.name}</span>
            </h1>
          </div>

          <button
            type="button"
            onClick={onOpenAuth}
            className="text-xs text-[#C9A96E] hover:text-[#DFC28D] transition-colors whitespace-nowrap shrink-0"
          >
            {sessionUser.fullName}
          </button>
        </div>

        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 overflow-x-auto no-scrollbar">
          <nav className="flex items-center gap-6 border-t border-white/5">
            {tabs.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`py-3.5 text-xs font-medium whitespace-nowrap shrink-0 border-b-2 transition-colors ${
                  activeTab === tab.id
                    ? 'border-[#C9A96E] text-[#DFC28D]'
                    : 'border-transparent text-[#A8A39A] hover:text-[#F5F3EF]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </nav>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
        {isUsingSeedFallback && (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border border-[#C9A96E]/35 bg-[#161510] rounded-xl p-5">
            <div>
              <p className="text-xs text-[#C9A96E] mb-1">Sincronização inicial</p>
              <p className="text-sm text-[#F5F3EF]">
                O cardápio de demonstração está ativo. Publique-o no banco de dados Firebase para gerenciar tudo na nuvem.
              </p>
            </div>
            <button
              type="button"
              onClick={handleSeedDatabase}
              disabled={seeding}
              className="btn-champagne px-5 py-2.5 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 min-h-[42px]"
            >
              <Database className="w-4 h-4" />
              {seeding ? 'Publicando...' : 'Publicar cardápio modelo'}
            </button>
          </div>
        )}

        {activeTab === 'visao' && (
          <div className="space-y-8">
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6">
              <div className="border border-white/10 bg-[#131316] rounded-xl p-5 sm:p-6">
                <p className="text-xs text-[#A8A39A] mb-2">Receita registrada</p>
                <p className="font-display text-3xl sm:text-4xl font-medium text-[#DFC28D] tabular-nums">
                  {formatBRL(metrics.revenue)}
                </p>
              </div>
              <div className="border border-white/10 bg-[#131316] rounded-xl p-5 sm:p-6">
                <p className="text-xs text-[#A8A39A] mb-2">Pedidos em andamento</p>
                <p className="font-display text-3xl sm:text-4xl font-medium text-[#F5F3EF] tabular-nums">
                  {metrics.activeCount}
                </p>
              </div>
              <div className="border border-white/10 bg-[#131316] rounded-xl p-5 sm:p-6">
                <p className="text-xs text-[#A8A39A] mb-2">Itens no catálogo</p>
                <p className="font-display text-3xl sm:text-4xl font-medium text-[#F5F3EF] tabular-nums">
                  {metrics.productCount}
                </p>
              </div>
              <div className="border border-white/10 bg-[#131316] rounded-xl p-5 sm:p-6">
                <p className="text-xs text-[#A8A39A] mb-2">Mesas com QR Code</p>
                <p className="font-display text-3xl sm:text-4xl font-medium text-[#F5F3EF] tabular-nums">
                  {metrics.tableCount}
                </p>
              </div>
            </div>

            <div className="border-t border-white/10 pt-8">
              <div className="flex items-center justify-between mb-5">
                <h2 className="font-display text-2xl sm:text-3xl font-medium">
                  Últimos pedidos
                </h2>
                <button
                  type="button"
                  onClick={() => setActiveTab('pedidos')}
                  className="text-xs text-[#C9A96E] hover:text-[#DFC28D]"
                >
                  Ver todos
                </button>
              </div>
              {orders.length === 0 ? (
                <p className="text-sm text-[#A8A39A] py-8 border border-white/8 rounded-xl text-center bg-[#131316]">
                  Nenhum pedido registrado ainda. Quando os clientes confirmarem pedidos nas mesas, eles aparecerão aqui em tempo real.
                </p>
              ) : (
                <div className="overflow-x-auto border border-white/10 rounded-xl bg-[#131316]">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-white/10 text-xs text-[#A8A39A]">
                      <tr>
                        <th className="py-3.5 px-4 font-medium">Pedido</th>
                        <th className="py-3.5 px-4 font-medium">Mesa</th>
                        <th className="py-3.5 px-4 font-medium">Cliente</th>
                        <th className="py-3.5 px-4 font-medium">Total</th>
                        <th className="py-3.5 px-4 font-medium">Status</th>
                        <th className="py-3.5 px-4 font-medium text-right">Horário</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/8">
                      {orders.slice(0, 6).map((order) => (
                        <tr key={order.id} className="hover:bg-white/[0.02]">
                          <td className="py-3.5 px-4 font-medium tabular-nums">
                            {order.orderNumber}
                          </td>
                          <td className="py-3.5 px-4 text-[#DFC28D]">
                            Mesa {order.tableNumber}
                          </td>
                          <td className="py-3.5 px-4 text-[#F5F3EF]/90">
                            {order.customerName}
                          </td>
                          <td className="py-3.5 px-4 tabular-nums">
                            {formatBRL(order.total)}
                          </td>
                          <td className="py-3.5 px-4 text-xs text-[#A8A39A]">
                            {ORDER_STATUS_LABELS[order.status]}
                          </td>
                          <td className="py-3.5 px-4 text-right text-xs text-[#A8A39A] tabular-nums">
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
              <div className="flex items-center gap-1 p-1 bg-[#131316] border border-white/10 rounded-lg overflow-x-auto no-scrollbar">
                <button
                  type="button"
                  onClick={() => setOrderFilter('todos')}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap transition-colors ${
                    orderFilter === 'todos'
                      ? 'bg-[#C9A96E] text-[#0B0B0D]'
                      : 'text-[#A8A39A] hover:text-[#F5F3EF]'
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
                        ? 'bg-[#C9A96E] text-[#0B0B0D]'
                        : 'text-[#A8A39A] hover:text-[#F5F3EF]'
                    }`}
                  >
                    {ORDER_STATUS_LABELS[st]}
                  </button>
                ))}
              </div>
            </div>

            {filteredOrders.length === 0 ? (
              <div className="border border-white/10 rounded-xl bg-[#131316] py-14 text-center">
                <p className="text-sm text-[#A8A39A]">
                  Nenhum pedido neste filtro.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                {filteredOrders.map((order) => (
                  <div
                    key={order.id}
                    className="border border-white/10 bg-[#131316] rounded-xl p-6 flex flex-col gap-4"
                  >
                    <div className="flex items-start justify-between gap-4 border-b border-white/8 pb-4">
                      <div>
                        <p className="text-xs text-[#C9A96E] mb-1">
                          Mesa {order.tableNumber} · {formatDateTimeBR(order.createdAt)}
                        </p>
                        <h3 className="font-display text-2xl font-medium">
                          {order.orderNumber} — {order.customerName}
                        </h3>
                      </div>
                      <span className="text-sm font-semibold tabular-nums text-[#DFC28D] shrink-0">
                        {formatBRL(order.total)}
                      </span>
                    </div>

                    <div className="space-y-1.5 text-sm">
                      {order.items.map((it, idx) => (
                        <div key={idx} className="flex justify-between gap-3">
                          <span className="text-[#F5F3EF]/90">
                            <span className="text-[#C9A96E] tabular-nums mr-1.5">
                              {it.quantity}x
                            </span>
                            {it.name}
                          </span>
                          <span className="text-[#A8A39A] tabular-nums shrink-0">
                            {formatBRL(it.unitPrice * it.quantity)}
                          </span>
                        </div>
                      ))}
                    </div>

                    {order.notes && (
                      <p className="text-xs text-[#D5CFC4] bg-[#0B0B0D] border border-white/8 rounded-lg px-3 py-2">
                        Observação: {order.notes}
                      </p>
                    )}

                    <div className="pt-3 border-t border-white/8 flex flex-wrap items-center justify-between gap-3">
                      <span className="text-xs text-[#A8A39A]">
                        Status atual:{' '}
                        <strong className="text-[#F5F3EF]">
                          {ORDER_STATUS_LABELS[order.status]}
                        </strong>
                      </span>
                      <select
                        value={order.status}
                        onChange={(e) =>
                          handleOrderStatus(order, e.target.value as OrderStatus)
                        }
                        className="h-9 px-3 rounded-lg bg-[#0B0B0D] border border-white/15 text-xs text-[#F5F3EF] focus:outline-none focus:border-[#C9A96E]"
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
                <p className="text-xs text-[#A8A39A] mt-1">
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
                    className="border border-white/10 bg-[#131316] rounded-xl overflow-hidden flex flex-col"
                  >
                    <ProductImage
                      src={prod.imageUrl}
                      alt={prod.name}
                      categoryName={prod.categoryName}
                      aspectClass="aspect-[16/10]"
                    />
                    <div className="p-5 flex-1 flex flex-col">
                      <div className="flex items-center justify-between text-xs text-[#A8A39A] mb-1">
                        <span className="text-[#C9A96E]">{prod.categoryName}</span>
                        <span>{prod.available ? 'Disponível' : 'Pausado'}</span>
                      </div>
                      <h3 className="font-display text-xl font-medium text-[#F5F3EF] mb-1">
                        {prod.name}
                      </h3>
                      <p className="text-sm font-semibold tabular-nums text-[#DFC28D] mb-4">
                        {formatBRL(prod.price)}
                      </p>
                      <div className="mt-auto pt-4 border-t border-white/8 flex items-center gap-2">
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
                              : 'min-w-[38px] border-white/10 text-[#F2B8B5] hover:bg-[#3B1717]/60 hover:border-[#F2B8B5]/40'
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
              className="border border-white/10 bg-[#131316] rounded-xl p-6 space-y-4 h-fit"
            >
              <h2 className="font-display text-2xl font-medium">Nova categoria</h2>
              <div>
                <label className="block text-xs text-[#A8A39A] mb-1.5">Nome</label>
                <input
                  type="text"
                  maxLength={60}
                  value={cName}
                  onChange={(e) => setCName(e.target.value)}
                  placeholder="Ex.: Vinhos & Espumantes"
                  className="w-full h-11 px-3.5 rounded-lg bg-[#0B0B0D] border border-white/12 text-sm text-[#F5F3EF] focus:outline-none focus:border-[#C9A96E]"
                />
              </div>
              <div>
                <label className="block text-xs text-[#A8A39A] mb-1.5">
                  Descrição curta (opcional)
                </label>
                <input
                  type="text"
                  maxLength={180}
                  value={cDesc}
                  onChange={(e) => setCDesc(e.target.value)}
                  placeholder="Rótulos selecionados pelo sommelier"
                  className="w-full h-11 px-3.5 rounded-lg bg-[#0B0B0D] border border-white/12 text-sm text-[#F5F3EF] focus:outline-none focus:border-[#C9A96E]"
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

            <div className="lg:col-span-2 divide-y divide-white/10 border border-white/10 bg-[#131316] rounded-xl">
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
                        <p className="text-xs text-[#A8A39A] mt-0.5">{cat.description}</p>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDeleteCategory(cat)}
                      className={`min-h-[38px] px-3 rounded-lg border text-xs inline-flex items-center gap-1.5 transition-colors shrink-0 ${
                        isConfirming
                          ? 'bg-[#7F1D1D] border-[#F2B8B5]/60 text-white font-semibold'
                          : 'border-white/10 text-[#F2B8B5] hover:bg-[#3B1717]/60'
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
              className="border border-white/10 bg-[#131316] rounded-xl p-6 space-y-4 h-fit"
            >
              <h2 className="font-display text-2xl font-medium">Adicionar mesa</h2>
              <div>
                <label className="block text-xs text-[#A8A39A] mb-1.5">
                  Número ou código
                </label>
                <input
                  type="text"
                  maxLength={20}
                  value={tNumber}
                  onChange={(e) => setTNumber(e.target.value)}
                  placeholder="Ex.: 05 ou Terraço 02"
                  className="w-full h-11 px-3.5 rounded-lg bg-[#0B0B0D] border border-white/12 text-sm text-[#F5F3EF] focus:outline-none focus:border-[#C9A96E]"
                />
              </div>
              <div>
                <label className="block text-xs text-[#A8A39A] mb-1.5">Ambiente</label>
                <input
                  type="text"
                  maxLength={60}
                  value={tLabel}
                  onChange={(e) => setTLabel(e.target.value)}
                  className="w-full h-11 px-3.5 rounded-lg bg-[#0B0B0D] border border-white/12 text-sm text-[#F5F3EF] focus:outline-none focus:border-[#C9A96E]"
                />
              </div>
              <div>
                <label className="block text-xs text-[#A8A39A] mb-1.5">Lugares</label>
                <input
                  type="number"
                  min={1}
                  max={30}
                  value={tSeats}
                  onChange={(e) => setTSeats(e.target.value)}
                  className="w-full h-11 px-3.5 rounded-lg bg-[#0B0B0D] border border-white/12 text-sm text-[#F5F3EF] tabular-nums focus:outline-none focus:border-[#C9A96E]"
                />
              </div>
              <button
                type="submit"
                disabled={savingTable}
                className="btn-champagne w-full py-3 rounded-lg text-sm font-semibold min-h-[44px]"
              >
                {savingTable ? 'Gerando...' : 'Criar mesa e QR Code'}
              </button>
            </form>

            <div className="lg:col-span-2 grid grid-cols-1 sm:grid-cols-2 gap-4">
              {tables.map((table) => {
                const isConfirming = confirmDeleteKey === `table-${table.id}`;
                return (
                  <div
                    key={table.id}
                    className="border border-white/10 bg-[#131316] rounded-xl p-5 flex items-center justify-between gap-4"
                  >
                    <div>
                      <p className="text-xs text-[#C9A96E]">
                        {table.label} · {table.seats} lugares
                      </p>
                      <h3 className="font-display text-2xl font-medium mt-0.5">
                        Mesa {table.number}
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
                        aria-label={`Remover mesa ${table.number}`}
                        className={`min-h-[38px] rounded-lg border text-xs font-medium flex items-center justify-center transition-colors ${
                          isConfirming
                            ? 'px-3 bg-[#7F1D1D] border-[#F2B8B5]/60 text-white'
                            : 'min-w-[38px] border-white/10 text-[#F2B8B5] hover:bg-[#3B1717]/60'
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

        {activeTab === 'config' && (
          <form
            onSubmit={handleSaveSettings}
            className="max-w-2xl border border-white/10 bg-[#131316] rounded-xl p-6 sm:p-8 space-y-5"
          >
            <h2 className="font-display text-3xl font-medium mb-2">
              Identidade e funcionamento
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs text-[#A8A39A] mb-1.5">
                  Nome do estabelecimento
                </label>
                <input
                  type="text"
                  maxLength={80}
                  value={sName}
                  onChange={(e) => setSName(e.target.value)}
                  className="w-full h-11 px-3.5 rounded-lg bg-[#0B0B0D] border border-white/12 text-sm text-[#F5F3EF] focus:outline-none focus:border-[#C9A96E]"
                />
              </div>
              <div>
                <label className="block text-xs text-[#A8A39A] mb-1.5">
                  Taxa de serviço (%)
                </label>
                <input
                  type="number"
                  min={0}
                  max={30}
                  value={sFee}
                  onChange={(e) => setSFee(e.target.value)}
                  className="w-full h-11 px-3.5 rounded-lg bg-[#0B0B0D] border border-white/12 text-sm text-[#F5F3EF] tabular-nums focus:outline-none focus:border-[#C9A96E]"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs text-[#A8A39A] mb-1.5">Subtítulo</label>
              <input
                type="text"
                maxLength={140}
                value={sTagline}
                onChange={(e) => setSTagline(e.target.value)}
                className="w-full h-11 px-3.5 rounded-lg bg-[#0B0B0D] border border-white/12 text-sm text-[#F5F3EF] focus:outline-none focus:border-[#C9A96E]"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs text-[#A8A39A] mb-1.5">Telefone</label>
                <input
                  type="text"
                  maxLength={30}
                  value={sPhone}
                  onChange={(e) => setSPhone(e.target.value)}
                  className="w-full h-11 px-3.5 rounded-lg bg-[#0B0B0D] border border-white/12 text-sm text-[#F5F3EF] focus:outline-none focus:border-[#C9A96E]"
                />
              </div>
              <div>
                <label className="block text-xs text-[#A8A39A] mb-1.5">Instagram</label>
                <input
                  type="text"
                  maxLength={80}
                  value={sInstagram}
                  onChange={(e) => setSInstagram(e.target.value)}
                  className="w-full h-11 px-3.5 rounded-lg bg-[#0B0B0D] border border-white/12 text-sm text-[#F5F3EF] focus:outline-none focus:border-[#C9A96E]"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs text-[#A8A39A] mb-1.5">Endereço</label>
              <input
                type="text"
                maxLength={180}
                value={sAddress}
                onChange={(e) => setSAddress(e.target.value)}
                className="w-full h-11 px-3.5 rounded-lg bg-[#0B0B0D] border border-white/12 text-sm text-[#F5F3EF] focus:outline-none focus:border-[#C9A96E]"
              />
            </div>
            <div>
              <label className="block text-xs text-[#A8A39A] mb-1.5">
                Horário de funcionamento
              </label>
              <input
                type="text"
                maxLength={120}
                value={sHours}
                onChange={(e) => setSHours(e.target.value)}
                className="w-full h-11 px-3.5 rounded-lg bg-[#0B0B0D] border border-white/12 text-sm text-[#F5F3EF] focus:outline-none focus:border-[#C9A96E]"
              />
            </div>
            <button
              type="submit"
              disabled={savingSettings}
              className="btn-champagne px-7 py-3.5 rounded-lg text-sm font-semibold min-h-[46px]"
            >
              {savingSettings ? 'Salvando...' : 'Salvar configurações'}
            </button>
          </form>
        )}

        <div className="mt-12 pt-5 border-t border-white/8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 text-xs text-[#8A857C]">
          <p>
            Protótipo teste · <span className="text-[#C9C3B8] font-medium">ProboHub</span>
          </p>
          <a
            href="https://probohubapp.com.br"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-[#DFC28D] hover:text-[#F5F3EF] transition-colors"
          >
            <span>Versão personalizada em https://probohubapp.com.br</span>
            <ArrowUpRight className="w-3.5 h-3.5" />
          </a>
        </div>
      </main>

      {productModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/80 backdrop-blur-sm p-4"
          onClick={() => setProductModalOpen(false)}
        >
          <form
            onSubmit={handleSaveProduct}
            onClick={(e) => e.stopPropagation()}
            className="animate-modal-in w-full max-w-xl max-h-[92vh] overflow-y-auto no-scrollbar rounded-2xl bg-[#131316] border border-white/10 p-6 sm:p-8 space-y-4"
          >
            <div className="flex items-start justify-between gap-4 mb-2">
              <h3 className="font-display text-3xl font-medium">
                {editingProduct ? 'Editar item' : 'Novo item no catálogo'}
              </h3>
              <button
                type="button"
                onClick={() => setProductModalOpen(false)}
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-[#A8A39A] hover:text-[#F5F3EF]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs text-[#A8A39A] mb-1.5">Nome</label>
                <input
                  type="text"
                  maxLength={80}
                  value={pName}
                  onChange={(e) => setPName(e.target.value)}
                  className="w-full h-11 px-3.5 rounded-lg bg-[#0B0B0D] border border-white/12 text-sm text-[#F5F3EF] focus:outline-none focus:border-[#C9A96E]"
                />
              </div>
              <div>
                <label className="block text-xs text-[#A8A39A] mb-1.5">
                  Categoria
                </label>
                <select
                  value={pCatId}
                  onChange={(e) => setPCatId(e.target.value)}
                  className="w-full h-11 px-3 rounded-lg bg-[#0B0B0D] border border-white/12 text-sm text-[#F5F3EF] focus:outline-none focus:border-[#C9A96E]"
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
                <label className="block text-xs text-[#A8A39A] mb-1.5">
                  Preço (R$)
                </label>
                <input
                  type="text"
                  inputMode="decimal"
                  value={pPrice}
                  onChange={(e) => setPPrice(e.target.value)}
                  placeholder="98,00"
                  className="w-full h-11 px-3.5 rounded-lg bg-[#0B0B0D] border border-white/12 text-sm text-[#F5F3EF] tabular-nums focus:outline-none focus:border-[#C9A96E]"
                />
              </div>
              <div>
                <label className="block text-xs text-[#A8A39A] mb-1.5">
                  Tempo preparo
                </label>
                <input
                  type="text"
                  maxLength={30}
                  value={pPrep}
                  onChange={(e) => setPPrep(e.target.value)}
                  className="w-full h-11 px-3.5 rounded-lg bg-[#0B0B0D] border border-white/12 text-sm text-[#F5F3EF] focus:outline-none focus:border-[#C9A96E]"
                />
              </div>
              <div>
                <label className="block text-xs text-[#A8A39A] mb-1.5">
                  Porção
                </label>
                <input
                  type="text"
                  maxLength={80}
                  value={pServing}
                  onChange={(e) => setPServing(e.target.value)}
                  className="w-full h-11 px-3.5 rounded-lg bg-[#0B0B0D] border border-white/12 text-sm text-[#F5F3EF] focus:outline-none focus:border-[#C9A96E]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs text-[#A8A39A] mb-1.5">Descrição</label>
              <textarea
                rows={3}
                maxLength={400}
                value={pDesc}
                onChange={(e) => setPDesc(e.target.value)}
                className="w-full p-3 rounded-lg bg-[#0B0B0D] border border-white/12 text-sm text-[#F5F3EF] focus:outline-none focus:border-[#C9A96E] resize-none"
              />
            </div>

            <div>
              <label className="block text-xs text-[#A8A39A] mb-1.5">
                Foto (escolha da galeria ou cole uma URL HTTPS)
              </label>
              <input
                type="text"
                maxLength={500}
                value={pImg}
                onChange={(e) => setPImg(e.target.value)}
                placeholder="https://... ou selecione abaixo"
                className="w-full h-11 px-3.5 rounded-lg bg-[#0B0B0D] border border-white/12 text-sm text-[#F5F3EF] focus:outline-none focus:border-[#C9A96E] mb-2"
              />
              <div className="flex flex-wrap gap-1.5">
                {GALLERY_IMAGES.map((img) => (
                  <button
                    key={img.url}
                    type="button"
                    onClick={() => setPImg(img.url)}
                    className={`px-2.5 py-1 rounded text-[11px] border transition-colors ${
                      pImg === img.url
                        ? 'border-[#C9A96E] text-[#DFC28D] bg-[#C9A96E]/10'
                        : 'border-white/10 text-[#A8A39A] hover:text-[#F5F3EF]'
                    }`}
                  >
                    {img.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center gap-6 pt-1">
              <label className="inline-flex items-center gap-2 text-xs text-[#F5F3EF] cursor-pointer">
                <input
                  type="checkbox"
                  checked={pFeatured}
                  onChange={(e) => setPFeatured(e.target.checked)}
                  className="accent-[#C9A96E] w-4 h-4"
                />
                Destacar no topo
              </label>
              <label className="inline-flex items-center gap-2 text-xs text-[#F5F3EF] cursor-pointer">
                <input
                  type="checkbox"
                  checked={pAvailable}
                  onChange={(e) => setPAvailable(e.target.checked)}
                  className="accent-[#C9A96E] w-4 h-4"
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

      {qrPreviewTable && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4"
          onClick={() => setQrPreviewTable(null)}
        >
          <div
            className="animate-modal-in w-full max-w-sm rounded-2xl bg-[#131316] border border-white/10 p-5 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="print-qr-card rounded-xl bg-[#F5F3EF] text-[#0B0B0D] p-7 text-center border border-[#C9A96E]/40">
              <div className="inline-flex items-center justify-center gap-1.5 text-[11px] tracking-[0.26em] uppercase text-[#8A6D38] mb-1">
                <CrownLogo className="w-4 h-3.5 shrink-0" />
                <span>{settings.name}</span>
              </div>
              <h3 className="font-display text-3xl font-semibold mb-4">
                Mesa {qrPreviewTable.number}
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
                Aponte a câmera do celular para abrir o cardápio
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
                    onNotify('Link da mesa copiado.');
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
                  a.download = `qrcode-mesa-${qrPreviewTable.number}.png`;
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
