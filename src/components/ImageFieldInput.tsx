import React, { useRef, useState } from 'react';
import { Upload, X } from 'lucide-react';
import { compressImageFileToDataUrl } from '../lib/theme';
import { isSafeImageUrl } from '../lib/crypto';
import { GALLERY_IMAGES } from '../lib/seedData';

interface ImageFieldInputProps {
  label: string;
  helperText?: string;
  value: string;
  onChange: (nextUrl: string) => void;
  onNotify: (msg: string) => void;
  maxWidth?: number;
  maxHeight?: number;
  maxChars?: number;
  preserveTransparency?: boolean;
  showGallery?: boolean;
  placeholder?: string;
  previewAspect?: string;
}

export const ImageFieldInput: React.FC<ImageFieldInputProps> = ({
  label,
  helperText,
  value,
  onChange,
  onNotify,
  maxWidth = 1280,
  maxHeight = 760,
  maxChars = 165000,
  preserveTransparency = false,
  showGallery = true,
  placeholder = 'https://... ou envie uma imagem do aparelho',
  previewAspect = 'aspect-[16/9]',
}) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const [processing, setProcessing] = useState(false);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setProcessing(true);
    try {
      const compressed = await compressImageFileToDataUrl(file, {
        maxWidth,
        maxHeight,
        maxChars,
        preserveTransparency,
      });
      onChange(compressed);
      onNotify('Imagem carregada e otimizada com sucesso.');
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'Não foi possível processar esta imagem.'
      );
    } finally {
      setProcessing(false);
    }
  };

  const hasValidPreview = Boolean(value && isSafeImageUrl(value, maxChars + 35000));
  const isDataUrl = value.startsWith('data:image/');

  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <label className="block text-xs font-medium text-[var(--brand-muted)]">
          {label}
        </label>
        {value && (
          <button
            type="button"
            onClick={() => onChange('')}
            className="inline-flex items-center gap-1 text-[11px] text-[var(--brand-muted)] hover:text-[var(--brand-text)] transition-colors"
          >
            <X className="w-3 h-3" />
            Limpar
          </button>
        )}
      </div>

      {helperText && (
        <p className="text-[11px] text-[var(--brand-subtle)] leading-relaxed">
          {helperText}
        </p>
      )}

      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
        <input
          type="text"
          value={isDataUrl ? 'Imagem enviada do dispositivo (pronta para salvar)' : value}
          readOnly={isDataUrl}
          onChange={(e) => onChange(e.target.value)}
          maxLength={500}
          placeholder={placeholder}
          className="brand-input flex-1 h-11 px-3.5 rounded-lg text-sm"
        />
        <input
          ref={inputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp,image/gif"
          onChange={handleFileChange}
          className="hidden"
        />
        <button
          type="button"
          disabled={processing}
          onClick={() => inputRef.current?.click()}
          className="btn-obsidian px-4 h-11 rounded-lg text-xs font-medium inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0"
        >
          <Upload className="w-3.5 h-3.5" />
          {processing ? 'Otimizando...' : 'Enviar imagem'}
        </button>
      </div>

      {hasValidPreview && (
        <div
          className={`relative w-full max-w-xs ${previewAspect} rounded-lg overflow-hidden border border-[var(--brand-border)] bg-[var(--brand-bg)] flex items-center justify-center`}
        >
          <img
            src={value}
            alt={label}
            referrerPolicy="no-referrer"
            className={
              preserveTransparency
                ? 'max-h-full max-w-full object-contain p-3'
                : 'w-full h-full object-cover'
            }
          />
        </div>
      )}

      {showGallery && (
        <div className="flex flex-wrap gap-1.5 pt-0.5">
          {GALLERY_IMAGES.map((img) => (
            <button
              key={img.url}
              type="button"
              onClick={() => onChange(img.url)}
              className={`px-2.5 py-1 rounded text-[11px] border transition-colors ${
                value === img.url
                  ? 'border-[var(--brand-accent)] text-[var(--brand-accent-light)] bg-[var(--brand-accent)]/10'
                  : 'border-[var(--brand-border)] text-[var(--brand-muted)] hover:text-[var(--brand-text)]'
              }`}
            >
              {img.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
};
