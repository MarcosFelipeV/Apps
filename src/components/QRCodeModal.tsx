import React, { useEffect, useRef, useState } from 'react';
import { X, Download, Copy, Check, Printer } from 'lucide-react';
import { QRCodeCanvas } from 'qrcode.react';
import type { DiningTable } from '../types';
import { CrownLogo } from './CrownLogo';

interface QRCodeModalProps {
  open: boolean;
  onClose: () => void;
  tables: DiningTable[];
  restaurantName: string;
  initialTable?: string;
}

export const QRCodeModal: React.FC<QRCodeModalProps> = ({
  open,
  onClose,
  tables,
  restaurantName,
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
    link.download = `qrcode-mesa-${selectedTable}.png`;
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
        className="animate-modal-in w-full max-w-lg rounded-2xl bg-[#131316] border border-white/10 p-6 sm:p-8 shadow-2xl max-h-[92vh] overflow-y-auto no-scrollbar"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 mb-6">
          <div>
            <p className="text-xs tracking-[0.2em] text-[#C9A96E] mb-1">
              Acesso na mesa
            </p>
            <h2 className="font-display text-3xl font-medium text-[#F5F3EF]">
              QR Code do cardápio
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-[#A8A39A] hover:text-[#F5F3EF] hover:bg-white/5 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="mb-5">
          <label className="block text-xs text-[#A8A39A] mb-2">
            Selecione a mesa
          </label>
          <div className="flex flex-wrap gap-2">
            {activeTables.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setSelectedTable(t.number)}
                className={`px-3.5 py-2 rounded-lg text-xs font-medium border transition-colors min-h-[38px] whitespace-nowrap ${
                  selectedTable === t.number
                    ? 'bg-[#C9A96E] text-[#0B0B0D] border-[#C9A96E]'
                    : 'bg-[#0B0B0D] text-[#A8A39A] border-white/12 hover:text-[#F5F3EF] hover:border-[#C9A96E]/50'
                }`}
              >
                Mesa {t.number}
              </button>
            ))}
          </div>
        </div>

        <div className="print-qr-card rounded-2xl bg-[#F5F3EF] text-[#0B0B0D] p-7 text-center border border-[#C9A96E]/40 mb-6">
          <div className="inline-flex items-center justify-center gap-1.5 text-[11px] tracking-[0.26em] uppercase text-[#8A6D38] mb-1">
            <CrownLogo className="w-4 h-3.5 shrink-0" />
            <span>{restaurantName}</span>
          </div>
          <p className="font-display text-3xl font-semibold mb-4">
            Mesa {selectedTable}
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
            Aponte a câmera do celular para abrir o cardápio digital
          </p>
        </div>

        <div className="flex items-center gap-2 bg-[#0B0B0D] border border-white/10 rounded-lg px-3 py-2 mb-5">
          <span className="text-xs text-[#A8A39A] truncate flex-1">{targetUrl}</span>
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#C9A96E] hover:text-[#DFC28D] px-2 py-1 shrink-0"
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
