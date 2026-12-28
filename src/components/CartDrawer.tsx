import React, { useEffect, useState } from 'react';
import { X, Minus, Plus, Trash2, CheckCircle2, ArrowRight } from 'lucide-react';
import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { formatBRL, generateOrderCode } from '../lib/crypto';
import type { CartItem, DiningTable, Order, SessionUser } from '../types';

interface CartDrawerProps {
  open: boolean;
  onClose: () => void;
  items: CartItem[];
  onUpdateQty: (productId: string, delta: number) => void;
  onClearCart: () => void;
  tables: DiningTable[];
  initialTable: string;
  serviceFeePercent: number;
  sessionUser: SessionUser | null;
  onOrderCreated: (order: Order) => void;
}

export const CartDrawer: React.FC<CartDrawerProps> = ({
  open,
  onClose,
  items,
  onUpdateQty,
  onClearCart,
  tables,
  initialTable,
  serviceFeePercent,
  sessionUser,
  onOrderCreated,
}) => {
  const [tableNumber, setTableNumber] = useState(initialTable || '01');
  const [customerName, setCustomerName] = useState(sessionUser?.fullName || '');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmedOrder, setConfirmedOrder] = useState<Order | null>(null);

  useEffect(() => {
    if (initialTable) setTableNumber(initialTable);
  }, [initialTable]);

  useEffect(() => {
    if (sessionUser?.fullName) {
      setCustomerName(sessionUser.fullName);
    } else if (!sessionUser) {
      setCustomerName('');
    }
  }, [sessionUser]);

  useEffect(() => {
    if (!open) {
      setError(null);
    } else if (items.length > 0 && confirmedOrder) {
      setConfirmedOrder(null);
    }
  }, [open, items.length, confirmedOrder]);

  if (!open) return null;

  const subtotal = items.reduce((sum, item) => sum + item.product.price * item.quantity, 0);
  const serviceFee = Number(((subtotal * serviceFeePercent) / 100).toFixed(2));
  const total = Number((subtotal + serviceFee).toFixed(2));

  const handleCheckout = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (items.length === 0) return;

    const cleanName = customerName.trim();
    const cleanTable = tableNumber.trim() || 'Balcão';

    if (cleanName.length < 2) {
      setError('Informe seu nome para identificar o pedido na mesa.');
      return;
    }

    setSubmitting(true);
    const orderNumber = generateOrderCode();
    const orderId = `ord-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
    const orderItems = items.map((entry) => ({
      productId: entry.product.id,
      name: entry.product.name.slice(0, 80),
      unitPrice: Number(entry.product.price),
      quantity: entry.quantity,
    }));

    const payload = {
      orderNumber,
      tableNumber: cleanTable.slice(0, 30),
      customerName: cleanName.slice(0, 80),
      accountId: sessionUser?.id?.slice(0, 128) || '',
      notes: notes.trim().slice(0, 400),
      items: orderItems,
      subtotal: Number(subtotal.toFixed(2)),
      serviceFee,
      total,
      status: 'pendente' as const,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    try {
      await setDoc(doc(db, 'orders', orderId), payload);
      const localOrder: Order = {
        id: orderId,
        ...payload,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      setConfirmedOrder(localOrder);
      onOrderCreated(localOrder);
      onClearCart();
      setNotes('');
    } catch (err) {
      if (err instanceof Error && err.message.includes('Missing or insufficient permissions')) {
        handleFirestoreError(err, OperationType.CREATE, `orders/${orderId}`);
      }
      setError('Não foi possível enviar seu pedido agora. Verifique sua conexão e tente novamente.');
    } finally {
      setSubmitting(false);
    }
  };

  const resetAndClose = () => {
    setConfirmedOrder(null);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/75 backdrop-blur-sm"
      onClick={resetAndClose}
    >
      <aside
        className="animate-drawer-in w-full max-w-md h-full bg-[#111114] border-l border-white/10 flex flex-col shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-6 py-5 border-b border-white/10 shrink-0">
          <div>
            <p className="text-[11px] tracking-[0.2em] text-[#C9A96E]">
              {confirmedOrder ? 'Pedido confirmado' : 'Sua seleção'}
            </p>
            <h2 className="font-display text-2xl sm:text-3xl font-medium text-[#F5F3EF]">
              {confirmedOrder ? confirmedOrder.orderNumber : 'Sacola'}
            </h2>
          </div>
          <button
            type="button"
            onClick={resetAndClose}
            aria-label="Fechar sacola"
            className="min-h-[42px] min-w-[42px] flex items-center justify-center rounded-lg text-[#A8A39A] hover:text-[#F5F3EF] hover:bg-white/5 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto no-scrollbar px-6 py-5">
          {confirmedOrder ? (
            <div className="py-6 text-center space-y-6">
              <div className="w-16 h-16 mx-auto rounded-full border border-[#C9A96E]/50 bg-[#C9A96E]/10 flex items-center justify-center">
                <CheckCircle2 className="w-8 h-8 text-[#C9A96E]" />
              </div>
              <div>
                <h3 className="font-display text-3xl text-[#F5F3EF] mb-2">
                  Pedido enviado à cozinha
                </h3>
                <p className="text-sm text-[#A8A39A] leading-relaxed">
                  Obrigado, <span className="text-[#F5F3EF] font-medium">{confirmedOrder.customerName}</span>.
                  Acompanhe o preparo para a <span className="text-[#DFC28D] font-medium">Mesa {confirmedOrder.tableNumber}</span>.
                </p>
              </div>

              <div className="text-left border border-white/10 rounded-xl bg-[#16161A] p-5 space-y-3">
                <div className="flex items-center justify-between text-xs text-[#A8A39A] pb-2 border-b border-white/8">
                  <span>Código do pedido</span>
                  <span className="text-[#F5F3EF] font-semibold tabular-nums">
                    {confirmedOrder.orderNumber}
                  </span>
                </div>
                {confirmedOrder.items.map((item, idx) => (
                  <div
                    key={`${item.productId}-${idx}`}
                    className="flex items-center justify-between text-sm"
                  >
                    <span className="text-[#F5F3EF]/90 truncate pr-3">
                      <span className="text-[#C9A96E] tabular-nums mr-1.5">
                        {item.quantity}x
                      </span>
                      {item.name}
                    </span>
                    <span className="text-[#A8A39A] tabular-nums shrink-0">
                      {formatBRL(item.unitPrice * item.quantity)}
                    </span>
                  </div>
                ))}
                <div className="pt-3 border-t border-white/10 flex items-center justify-between font-semibold text-[#F5F3EF]">
                  <span>Total</span>
                  <span className="tabular-nums text-[#DFC28D]">
                    {formatBRL(confirmedOrder.total)}
                  </span>
                </div>
              </div>

              <button
                type="button"
                onClick={resetAndClose}
                className="btn-champagne w-full py-3.5 rounded-lg text-sm font-semibold min-h-[46px]"
              >
                Voltar ao cardápio
              </button>
            </div>
          ) : items.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center py-16">
              <p className="font-display text-3xl text-[#F5F3EF]/85 mb-2">
                Sua sacola está vazia
              </p>
              <p className="text-sm text-[#A8A39A] max-w-xs leading-relaxed mb-6">
                Explore os pratos, sobremesas e coquetéis do Menuê para montar o seu pedido.
              </p>
              <button
                type="button"
                onClick={onClose}
                className="btn-obsidian px-6 py-2.5 rounded-lg text-sm font-medium"
              >
                Explorar cardápio
              </button>
            </div>
          ) : (
            <div className="space-y-6">
              <div className="divide-y divide-white/8">
                {items.map((entry) => (
                  <div
                    key={entry.product.id}
                    className="py-4 first:pt-0 flex items-start justify-between gap-4"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="text-[11px] text-[#C9A96E] mb-0.5">
                        {entry.product.categoryName}
                      </p>
                      <h3 className="text-sm font-medium text-[#F5F3EF] leading-snug mb-1">
                        {entry.product.name}
                      </h3>
                      <p className="text-xs text-[#A8A39A] tabular-nums">
                        {formatBRL(entry.product.price * entry.quantity)}
                      </p>
                    </div>
                    <div className="inline-flex items-center border border-white/12 rounded-lg bg-[#0B0B0D] shrink-0">
                      <button
                        type="button"
                        onClick={() => onUpdateQty(entry.product.id, -1)}
                        aria-label="Diminuir"
                        className="min-h-[38px] min-w-[38px] flex items-center justify-center text-[#A8A39A] hover:text-[#F5F3EF] transition-colors"
                      >
                        {entry.quantity === 1 ? (
                          <Trash2 className="w-3.5 h-3.5" />
                        ) : (
                          <Minus className="w-3.5 h-3.5" />
                        )}
                      </button>
                      <span className="w-6 text-center text-xs font-semibold tabular-nums">
                        {entry.quantity}
                      </span>
                      <button
                        type="button"
                        onClick={() => onUpdateQty(entry.product.id, 1)}
                        aria-label="Aumentar"
                        className="min-h-[38px] min-w-[38px] flex items-center justify-center text-[#A8A39A] hover:text-[#C9A96E] transition-colors"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              <form id="checkout-form" onSubmit={handleCheckout} className="space-y-4 pt-4 border-t border-white/10">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs text-[#A8A39A] mb-1.5">
                      Mesa / Local
                    </label>
                    <select
                      value={tableNumber}
                      onChange={(e) => setTableNumber(e.target.value)}
                      className="w-full h-11 px-3 rounded-lg bg-[#0B0B0D] border border-white/12 text-sm text-[#F5F3EF] focus:outline-none focus:border-[#C9A96E]"
                    >
                      {tables
                        .filter((t) => t.active)
                        .map((t) => (
                          <option key={t.id} value={t.number}>
                            Mesa {t.number}
                          </option>
                        ))}
                      <option value="Balcão">Balcão</option>
                      <option value="Retirada">Retirada</option>
                      {initialTable &&
                        !tables.some((t) => t.number === initialTable) &&
                        initialTable !== 'Balcão' &&
                        initialTable !== 'Retirada' && (
                          <option value={initialTable}>Mesa {initialTable}</option>
                        )}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs text-[#A8A39A] mb-1.5">
                      Seu nome
                    </label>
                    <input
                      type="text"
                      value={customerName}
                      onChange={(e) => setCustomerName(e.target.value)}
                      maxLength={80}
                      placeholder="Ex.: Rafael Costa"
                      className="w-full h-11 px-3.5 rounded-lg bg-[#0B0B0D] border border-white/12 text-sm text-[#F5F3EF] placeholder:text-[#66635C] focus:outline-none focus:border-[#C9A96E]"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs text-[#A8A39A] mb-1.5">
                    Observações para a cozinha (opcional)
                  </label>
                  <textarea
                    rows={2}
                    maxLength={400}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Ponto da carne, alergias ou pedido de talheres extras..."
                    className="w-full p-3 rounded-lg bg-[#0B0B0D] border border-white/12 text-sm text-[#F5F3EF] placeholder:text-[#66635C] focus:outline-none focus:border-[#C9A96E] resize-none"
                  />
                </div>

                {error && (
                  <p className="text-xs text-[#F2B8B5] bg-[#3B1717]/60 border border-[#F2B8B5]/25 rounded-lg px-3.5 py-2.5">
                    {error}
                  </p>
                )}
              </form>
            </div>
          )}
        </div>

        {!confirmedOrder && items.length > 0 && (
          <div className="px-6 py-5 border-t border-white/10 bg-[#0E0E11] shrink-0 pb-safe">
            <div className="space-y-1.5 mb-4 text-sm">
              <div className="flex justify-between text-[#A8A39A]">
                <span>Subtotal</span>
                <span className="tabular-nums">{formatBRL(subtotal)}</span>
              </div>
              {serviceFeePercent > 0 && (
                <div className="flex justify-between text-[#A8A39A]">
                  <span>Serviço ({serviceFeePercent}%)</span>
                  <span className="tabular-nums">{formatBRL(serviceFee)}</span>
                </div>
              )}
              <div className="flex justify-between text-base font-semibold text-[#F5F3EF] pt-2 border-t border-white/8">
                <span>Total</span>
                <span className="tabular-nums text-[#DFC28D]">{formatBRL(total)}</span>
              </div>
            </div>
            <button
              type="submit"
              form="checkout-form"
              disabled={submitting}
              className="btn-champagne luxury-sheen w-full py-3.5 rounded-lg text-sm font-semibold min-h-[48px] inline-flex items-center justify-center gap-2 disabled:opacity-60"
            >
              <span>{submitting ? 'Enviando pedido...' : 'Confirmar pedido'}</span>
              {!submitting && <ArrowRight className="w-4 h-4" />}
            </button>
          </div>
        )}
      </aside>
    </div>
  );
};
