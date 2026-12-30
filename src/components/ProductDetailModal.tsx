import React, { useEffect, useState } from 'react';
import { X, Minus, Plus, Clock, Users } from 'lucide-react';
import { formatBRL } from '../lib/crypto';
import type { Product } from '../types';
import { ProductImage } from './ProductImage';

interface ProductDetailModalProps {
  product: Product | null;
  companyName: string;
  onClose: () => void;
  onAdd: (product: Product, quantity: number) => void;
  isAdmin?: boolean;
  onEdit?: (product: Product) => void;
}

export const ProductDetailModal: React.FC<ProductDetailModalProps> = ({
  product,
  companyName,
  onClose,
  onAdd,
  isAdmin = false,
  onEdit,
}) => {
  const [quantity, setQuantity] = useState(1);

  useEffect(() => {
    setQuantity(1);
  }, [product?.id]);

  if (!product) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/80 backdrop-blur-sm p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="animate-modal-in w-full sm:max-w-2xl max-h-[92vh] overflow-y-auto no-scrollbar rounded-t-3xl sm:rounded-2xl bg-[var(--brand-surface)] border border-[var(--brand-border)] text-[var(--brand-text)] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="relative">
          <ProductImage
            src={product.imageUrl}
            alt={product.name}
            categoryName={product.categoryName}
            aspectClass="aspect-[16/10]"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar"
            className="absolute top-4 right-4 min-h-[42px] min-w-[42px] rounded-full bg-black/75 border border-white/15 text-white flex items-center justify-center backdrop-blur-md hover:border-[var(--brand-accent)] hover:text-[var(--brand-accent-light)] transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 sm:p-8">
          <div className="flex items-center gap-2 text-xs text-[var(--brand-accent-light)] mb-2">
            <span>{product.categoryName}</span>
            {product.prepTime && (
              <>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1 text-[var(--brand-muted)]">
                  <Clock className="w-3.5 h-3.5" />
                  {product.prepTime}
                </span>
              </>
            )}
            {product.servingNote && (
              <>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1 text-[var(--brand-muted)]">
                  <Users className="w-3.5 h-3.5" />
                  {product.servingNote}
                </span>
              </>
            )}
          </div>

          <h2 className="font-display text-3xl sm:text-4xl font-medium leading-tight mb-3">
            {product.name}
          </h2>

          <p className="text-sm sm:text-base text-[var(--brand-muted)] leading-relaxed mb-7">
            {product.description || `Item selecionado do catálogo oficial de ${companyName}.`}
          </p>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-5 border-t border-[var(--brand-border)]">
            <div className="flex items-center justify-between sm:justify-start gap-4">
              <div className="inline-flex items-center border border-[var(--brand-border-strong)] rounded-lg bg-[var(--brand-bg)]">
                <button
                  type="button"
                  onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                  aria-label="Diminuir quantidade"
                  className="min-h-[44px] min-w-[44px] flex items-center justify-center hover:text-[var(--brand-accent-light)] transition-colors"
                >
                  <Minus className="w-4 h-4" />
                </button>
                <span className="w-8 text-center text-sm font-semibold tabular-nums">
                  {quantity}
                </span>
                <button
                  type="button"
                  onClick={() => setQuantity((q) => Math.min(20, q + 1))}
                  aria-label="Aumentar quantidade"
                  className="min-h-[44px] min-w-[44px] flex items-center justify-center hover:text-[var(--brand-accent-light)] transition-colors"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>
              <div className="text-right sm:text-left">
                <p className="text-[11px] text-[var(--brand-muted)]">Total do item</p>
                <p className="text-lg font-semibold tabular-nums">
                  {formatBRL(product.price * quantity)}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2.5">
              {isAdmin && onEdit && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onEdit(product);
                  }}
                  className="btn-obsidian px-5 py-3.5 rounded-lg text-sm font-medium min-h-[46px] whitespace-nowrap"
                >
                  Editar item
                </button>
              )}
              <button
                type="button"
                disabled={!product.available}
                onClick={() => {
                  onAdd(product, quantity);
                  onClose();
                }}
                className="btn-champagne luxury-sheen px-7 py-3.5 rounded-lg text-sm font-semibold min-h-[46px] disabled:opacity-50 whitespace-nowrap"
              >
                {product.available ? 'Adicionar à sacola' : 'Indisponível no momento'}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
