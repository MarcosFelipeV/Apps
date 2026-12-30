import React, { useEffect, useMemo, useState } from 'react';
import { X, Minus, Plus, Trash2, CheckCircle2, ArrowRight, AlertCircle } from 'lucide-react';
import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { formatBRL, generateOrderCode } from '../lib/crypto';
import type { CartItem, DiningTable, Order, RestaurantSettings, SessionUser } from '../types';

interface CartDrawerProps {
  open: boolean;
  onClose: () => void;
  items: CartItem[];
  onUpdateQty: (productId: string, delta: number) => void;
  onClearCart: () => void;
  tables: DiningTable[];
  initialTable: string;
  settings: RestaurantSettings;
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
  settings,
  sessionUser,
  onOrderCreated,
}) => {
  const unitLabel = settings.unitLabel?.trim() || 'Mesa';
  const catalogLabel = settings.catalogLabel?.trim() || 'Cardápio';
  const allowTable = settings.allowTableOrders !== false;
  const allowCounter = settings.allowCounterPickup !== false;
  const allowDelivery = Boolean(settings.allowDelivery);
  const storeOpen = settings.storeOpen !== false;
  const serviceFeePercent = settings.serviceFeePercent ?? 0;
  const minOrderValue = settings.minOrderValue ?? 0;
  const deliveryFeeBase = settings.deliveryFee ?? 0;

  const destinationOptions = useMemo(() => {
    const opts: { value: string; label: string }[] = [];
    if (allowTable) {
      tables
        .filter((t) => t.active)
        .forEach((t) => {
          opts.push({ value: `${unitLabel} ${t.number}`, label: `${unitLabel} ${t.number}` });
        });
      if (
        initialTable &&
        !tables.some((t) => t.number === initialTable) &&
        initialTable !== 'Balcão' &&
        initialTable !== 'Retirada' &&
        initialTable !== 'Entrega'
      ) {
        opts.unshift({
          value: `${unitLabel} ${initialTable}`,
          label: `${unitLabel} ${initialTable}`,
        });
      }
    }
    if (allowCounter) {
      opts.push({ value: 'Balcão', label: 'Balcão' });
      opts.push({ value: 'Retirada', label: 'Retirada no local' });
    }
    if (allowDelivery) {
      opts.push({ value: 'Entrega', label: 'Entrega (Delivery)' });
    }
    if (opts.length === 0) {
      opts.push({ value: 'Balcão', label: 'Balcão' });
    }
    return opts;
  }, [allowTable, allowCounter, allowDelivery, tables, unitLabel, initialTable]);

  const [tableNumber, setTableNumber] = useState(
    initialTable && allowTable
      ? `${unitLabel} ${initialTable}`
      : destinationOptions[0]?.value || 'Balcão'
  );
  const [customerName, setCustomerName] = useState(sessionUser?.fullName || '');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmedOrder, setConfirmedOrder] = useState<Order | null>(null);

  useEffect(() => {
    if (initialTable && allowTable) {
      setTableNumber(`${unitLabel} ${initialTable}`);
    } else if (!destinationOptions.some((o) => o.value === tableNumber)) {
      setTableNumber(destinationOptions[0]?.value || 'Balcão');
    }
  }, [initialTable, allowTable, unitLabel, destinationOptions, tableNumber]);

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

  const isDeliverySelected = tableNumber === 'Entrega';
  const subtotal = items.reduce((sum, item) => sum + item.product.price * item.quantity, 0);
  const appliedServiceFee = isDeliverySelected
    ? deliveryFeeBase
    : Number(((subtotal * serviceFeePercent) / 100).toFixed(2));
  const total = Number((subtotal + appliedServiceFee).toFixed(2));
  const missingMinOrder = minOrderValue > 0 && subtotal < minOrderValue
    ? Number((minOrderValue - subtotal).toFixed(2))
    : 0;

  const handleCheckout = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (items.length === 0) return;

    if (!storeOpen) {
      setError('No momento o estabelecimento está fechado para novos pedidos.');
      return;
    }

    if (missingMinOrder > 0) {
      setError(
        `O pedido mínimo é de ${formatBRL(minOrderValue)}. Adicione mais ${formatBRL(missingMinOrder)} para continuar.`
      );
      return;
    }

    const cleanName = customerName.trim();
    const cleanTable = tableNumber.trim() || 'Balcão';

    if (cleanName.length < 2) {
      setError('Informe seu nome para identificar o pedido.');
      return;
    }

    if (isDeliverySelected && notes.trim().length < 6) {
      setError('Para entrega, informe o endereço completo nas observações.');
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
      serviceFee: Number(appliedServiceFee.toFixed(2)),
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
        className="animate-drawer-in w-full max-w-md h-full bg-[var(--brand-surface)] border-l border-[var(--brand-border)] text-[var(--brand-text)] flex flex-col shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-6 py-5 border-b border-[var(--brand-border)] shrink-0">
          <div>
            <p className="text-[11px] tracking-[0.2em] text-[var(--brand-accent-light)]">
              {confirmedOrder ? 'Pedido confirmado' : 'Sua seleção'}
            </p>
            <h2 className="font-display text-2xl sm:text-3xl font-medium">
              {confirmedOrder ? confirmedOrder.orderNumber : 'Sacola'}
            </h2>
          </div>
          <button
            type="button"
            onClick={resetAndClose}
            aria-label="Fechar sacola"
            className="min-h-[42px] min-w-[42px] flex items-center justify-center rounded-lg text-[var(--brand-muted)] hover:text-[var(--brand-text)] hover:bg-white/5 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto no-scrollbar px-6 py-5">
          {confirmedOrder ? (
            <div className="py-6 text-center space-y-6">
              <div className="w-16 h-16 mx-auto rounded-full border border-[var(--brand-accent)]/50 bg-[var(--brand-accent)]/10 flex items-center justify-center">
                <CheckCircle2 className="w-8 h-8 text-[var(--brand-accent)]" />
              </div>
              <div>
                <h3 className="font-display text-3xl mb-2">Pedido enviado</h3>
                <p className="text-sm text-[var(--brand-muted)] leading-relaxed">
                  Obrigado, <span className="text-[var(--brand-text)] font-medium">{confirmedOrder.customerName}</span>.{' '}
                  {settings.orderSuccessMessage ||
                    'Seu pedido foi recebido pela nossa equipe e já entrou em preparo.'}{' '}
                  (<span className="text-[var(--brand-accent-light)] font-medium">{confirmedOrder.tableNumber}</span>)
                </p>
              </div>

              <div className="text-left border border-[var(--brand-border)] rounded-xl bg-[var(--brand-bg)] p-5 space-y-3">
                <div className="flex items-center justify-between text-xs text-[var(--brand-muted)] pb-2 border-b border-[var(--brand-border)]">
                  <span>Código do pedido</span>
                  <span className="text-[var(--brand-text)] font-semibold tabular-nums">
                    {confirmedOrder.orderNumber}
                  </span>
                </div>
                {confirmedOrder.items.map((item, idx) => (
                  <div
                    key={`${item.productId}-${idx}`}
                    className="flex items-center justify-between text-sm"
                  >
                    <span className="opacity-90 truncate pr-3">
                      <span className="text-[var(--brand-accent-light)] tabular-nums mr-1.5">
                        {item.quantity}x
                      </span>
                      {item.name}
                    </span>
                    <span className="text-[var(--brand-muted)] tabular-nums shrink-0">
                      {formatBRL(item.unitPrice * item.quantity)}
                    </span>
                  </div>
                ))}
                <div className="pt-3 border-t border-[var(--brand-border)] flex items-center justify-between font-semibold">
                  <span>Total</span>
                  <span className="tabular-nums text-[var(--brand-accent-light)]">
                    {formatBRL(confirmedOrder.total)}
                  </span>
                </div>
              </div>

              <button
                type="button"
                onClick={resetAndClose}
                className="btn-champagne w-full py-3.5 rounded-lg text-sm font-semibold min-h-[46px]"
              >
                Voltar ao {catalogLabel.toLowerCase()}
              </button>
            </div>
          ) : items.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center py-16">
              <p className="font-display text-3xl opacity-85 mb-2">
                Sua sacola está vazia
              </p>
              <p className="text-sm text-[var(--brand-muted)] max-w-xs leading-relaxed mb-6">
                Explore os itens de {settings.name} para montar o seu pedido.
              </p>
              <button
                type="button"
                onClick={onClose}
                className="btn-obsidian px-6 py-2.5 rounded-lg text-sm font-medium"
              >
                Explorar {catalogLabel.toLowerCase()}
              </button>
            </div>
          ) : (
            <div className="space-y-6">
              {!storeOpen && (
                <div className="flex items-start gap-2.5 text-xs text-[#F2B8B5] bg-[#3B1717]/70 border border-[#F2B8B5]/30 rounded-lg px-3.5 py-3">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>
                    No momento <strong>{settings.name}</strong> está fechado para novos pedidos.
                    {settings.hours ? ` Horário: ${settings.hours}.` : ''}
                  </span>
                </div>
              )}

              <div className="divide-y divide-[var(--brand-border)]">
                {items.map((entry) => (
                  <div
                    key={entry.product.id}
                    className="py-4 first:pt-0 flex items-start justify-between gap-4"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="text-[11px] text-[var(--brand-accent-light)] mb-0.5">
                        {entry.product.categoryName}
                      </p>
                      <h3 className="text-sm font-medium leading-snug mb-1">
                        {entry.product.name}
                      </h3>
                      <p className="text-xs text-[var(--brand-muted)] tabular-nums">
                        {formatBRL(entry.product.price * entry.quantity)}
                      </p>
                    </div>
                    <div className="inline-flex items-center border border-[var(--brand-border-strong)] rounded-lg bg-[var(--brand-bg)] shrink-0">
                      <button
                        type="button"
                        onClick={() => onUpdateQty(entry.product.id, -1)}
                        aria-label="Diminuir"
                        className="min-h-[38px] min-w-[38px] flex items-center justify-center text-[var(--brand-muted)] hover:text-[var(--brand-text)] transition-colors"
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
                        className="min-h-[38px] min-w-[38px] flex items-center justify-center text-[var(--brand-muted)] hover:text-[var(--brand-accent-light)] transition-colors"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              <form
                id="checkout-form"
                onSubmit={handleCheckout}
                className="space-y-4 pt-4 border-t border-[var(--brand-border)]"
              >
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs text-[var(--brand-muted)] mb-1.5">
                      {unitLabel} / Modalidade
                    </label>
                    <select
                      value={tableNumber}
                      onChange={(e) => setTableNumber(e.target.value)}
                      className="brand-input w-full h-11 px-3 rounded-lg text-sm"
                    >
                      {destinationOptions.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs text-[var(--brand-muted)] mb-1.5">
                      Seu nome
                    </label>
                    <input
                      type="text"
                      value={customerName}
                      onChange={(e) => setCustomerName(e.target.value)}
                      maxLength={80}
                      placeholder="Ex.: Rafael Costa"
                      className="brand-input w-full h-11 px-3.5 rounded-lg text-sm"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs text-[var(--brand-muted)] mb-1.5">
                    {isDeliverySelected
                      ? 'Endereço completo de entrega e observações'
                      : 'Observações do pedido (opcional)'}
                  </label>
                  <textarea
                    rows={2}
                    maxLength={400}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder={
                      isDeliverySelected
                        ? 'Rua, número, complemento, bairro e ponto de referência...'
                        : 'Preferências, detalhes do atendimento ou observações...'
                    }
                    className="brand-input w-full p-3 rounded-lg text-sm resize-none"
                  />
                </div>

                {settings.acceptedPaymentMethods && (
                  <p className="text-[11px] text-[var(--brand-muted)]">
                    Pagamento: <span className="text-[var(--brand-text)]">{settings.acceptedPaymentMethods}</span>
                  </p>
                )}

                {missingMinOrder > 0 && (
                  <p className="text-xs text-[var(--brand-accent-light)] bg-[var(--brand-accent)]/10 border border-[var(--brand-accent)]/30 rounded-lg px-3.5 py-2.5">
                    Pedido mínimo de {formatBRL(minOrderValue)} — faltam {formatBRL(missingMinOrder)}.
                  </p>
                )}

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
          <div className="px-6 py-5 border-t border-[var(--brand-border)] bg-[var(--brand-bg)] shrink-0 pb-safe">
            <div className="space-y-1.5 mb-4 text-sm">
              <div className="flex justify-between text-[var(--brand-muted)]">
                <span>Subtotal</span>
                <span className="tabular-nums">{formatBRL(subtotal)}</span>
              </div>
              {isDeliverySelected && deliveryFeeBase > 0 && (
                <div className="flex justify-between text-[var(--brand-muted)]">
                  <span>Taxa de entrega</span>
                  <span className="tabular-nums">{formatBRL(deliveryFeeBase)}</span>
                </div>
              )}
              {!isDeliverySelected && serviceFeePercent > 0 && (
                <div className="flex justify-between text-[var(--brand-muted)]">
                  <span>Serviço ({serviceFeePercent}%)</span>
                  <span className="tabular-nums">{formatBRL(appliedServiceFee)}</span>
                </div>
              )}
              <div className="flex justify-between text-base font-semibold pt-2 border-t border-[var(--brand-border)]">
                <span>Total</span>
                <span className="tabular-nums text-[var(--brand-accent-light)]">
                  {formatBRL(total)}
                </span>
              </div>
            </div>
            <button
              type="submit"
              form="checkout-form"
              disabled={submitting || !storeOpen || missingMinOrder > 0}
              className="btn-champagne luxury-sheen w-full py-3.5 rounded-lg text-sm font-semibold min-h-[48px] inline-flex items-center justify-center gap-2 disabled:opacity-50"
            >
              <span>
                {!storeOpen
                  ? 'Estabelecimento fechado'
                  : submitting
                    ? 'Enviando pedido...'
                    : 'Confirmar pedido'}
              </span>
              {!submitting && storeOpen && <ArrowRight className="w-4 h-4" />}
            </button>
          </div>
        )}
      </aside>
    </div>
  );
};
