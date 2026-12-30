import React, { useEffect, useRef, useState } from 'react';
import { X, Download, Copy, Check, Printer } from 'lucide-react';
import { QRCodeCanvas } from 'qrcode.react';
import type { DiningTable } from '../types';
import { sanitizeId } from '../lib/crypto';
import { BrandMark } from './BrandMark';

interface QRCodeModalProps {
  open: boolean;
  onClose: () => void;
  tables: DiningTable[];
  restaurantName: string;
  logoUrl?: string;
  unitLabel?: string;
  catalogLabel?: string;
  initialTable?: string;
}

export const QRCodeModal: React.FC<QRCodeModalProps> = ({
  open,
  onClose,
  tables,
  restaurantName,
  logoUrl,
  unitLabel = 'Mesa',
  catalogLabel = 'Cardápio',
  initialTable,
}) => {
  const activeTables = tables.filter((t) => t.active);
  const [selectedTable, setSelectedTable] = useState(
    initialTable || activeTables[0]?.number || '01'
  );
  const [copied, setCopied] = useState(false);
  const qrWrapperRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    if (initialTable) {
      setSelectedTable(initialTable);
    } else if (!activeTables.some((t) => t.number === selectedTable)) {
      setSelectedTable(activeTables[0]?.number || '01');
    }
    setCopied(false);
  }, [open, initialTable, activeTables, selectedTable]);

  if (!open) return null;

  const baseUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}${window.location.pathname}`
      : '';
  const targetUrl = `${baseUrl}?mesa=${encodeURIComponent(selectedTable)}`;

  const handleDownload = () => {
    const canvas = qrWrapperRef.current?.querySelector('canvas');
    if (!canvas) return;
    const url = canvas.toDataURL('image/png');
    const link = document.createElement('a');
    link.href = url;
    link.download = `qrcode-${sanitizeId(unitLabel)}-${selectedTable}.png`;
    link.click();
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(targetUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/80 backdrop-blur-sm p-4"
      onClick={onClose}
    >
      <div
        className="animate-modal-in w-full max-w-lg rounded-2xl bg-[var(--brand-surface)] border border-[var(--brand-border)] text-[var(--brand-text)] p-6 sm:p-8 shadow-2xl max-h-[92vh] overflow-y-auto no-scrollbar"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 mb-6">
          <div>
            <p className="text-xs tracking-[0.2em] text-[var(--brand-accent-light)] mb-1">
              Acesso rápido
            </p>
            <h2 className="font-display text-3xl font-medium">
              QR Code do {catalogLabel.toLowerCase()}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-[var(--brand-muted)] hover:text-[var(--brand-text)] hover:bg-white/5 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="mb-5">
          <label className="block text-xs text-[var(--brand-muted)] mb-2">
            Selecione: {unitLabel}
          </label>
          <div className="flex flex-wrap gap-2">
            {activeTables.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setSelectedTable(t.number)}
                className={`px-3.5 py-2 rounded-lg text-xs font-medium border transition-colors min-h-[38px] whitespace-nowrap ${
                  selectedTable === t.number
                    ? 'bg-[var(--brand-accent)] text-[var(--brand-accent-contrast)] border-[var(--brand-accent)]'
                    : 'bg-[var(--brand-bg)] text-[var(--brand-muted)] border-[var(--brand-border-strong)] hover:text-[var(--brand-text)] hover:border-[var(--brand-accent)]/50'
                }`}
              >
                {unitLabel} {t.number}
              </button>
            ))}
          </div>
        </div>

        <div className="print-qr-card rounded-2xl bg-[#F5F3EF] text-[#0B0B0D] p-7 text-center border border-[#C9A96E]/40 mb-6">
          <div className="inline-flex items-center justify-center gap-1.5 text-[11px] tracking-[0.22em] uppercase text-[#8A6D38] mb-1">
            <BrandMark
              logoUrl={logoUrl}
              alt={restaurantName}
              className="h-5 w-auto max-w-[90px] object-contain"
              fallbackClassName="w-4 h-3.5 shrink-0"
            />
            <span>{restaurantName}</span>
          </div>
          <p className="font-display text-3xl font-semibold mb-4">
            {unitLabel} {selectedTable}
          </p>
          <div
            ref={qrWrapperRef}
            className="inline-flex items-center justify-center p-3 bg-white rounded-xl border border-[#0B0B0D]/10"
          >
            <QRCodeCanvas
              value={targetUrl}
              size={196}
              level="H"
              bgColor="#FFFFFF"
              fgColor="#0B0B0D"
            />
          </div>
          <p className="text-xs text-[#4A4640] mt-4">
            Aponte a câmera do celular para abrir o {catalogLabel.toLowerCase()} digital
          </p>
        </div>

        <div className="flex items-center gap-2 bg-[var(--brand-bg)] border border-[var(--brand-border)] rounded-lg px-3 py-2 mb-5">
          <span className="text-xs text-[var(--brand-muted)] truncate flex-1">{targetUrl}</span>
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--brand-accent-light)] hover:text-[var(--brand-text)] px-2 py-1 shrink-0"
          >
            {copied ? (
              <>
                <Check className="w-3.5 h-3.5" />
                Copiado
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" />
                Copiar
              </>
            )}
          </button>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={handleDownload}
            className="btn-champagne py-3 rounded-lg text-sm font-semibold inline-flex items-center justify-center gap-2 min-h-[44px]"
          >
            <Download className="w-4 h-4" />
            Baixar PNG
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="btn-obsidian py-3 rounded-lg text-sm font-medium inline-flex items-center justify-center gap-2 min-h-[44px]"
          >
            <Printer className="w-4 h-4" />
            Imprimir
          </button>
        </div>
      </div>
    </div>
  );
};
