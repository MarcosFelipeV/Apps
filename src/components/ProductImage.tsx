import React, { useEffect, useState } from 'react';
import { isSafeImageUrl } from '../lib/crypto';

interface ProductImageProps {
  src?: string;
  alt: string;
  categoryName: string;
  className?: string;
  aspectClass?: string;
}

export const ProductImage: React.FC<ProductImageProps> = ({
  src,
  alt,
  categoryName,
  className = '',
  aspectClass = 'aspect-[4/3]',
}) => {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  const valid = !failed && isSafeImageUrl(src, 200000);

  return (
    <div
      className={`relative w-full ${aspectClass} overflow-hidden bg-[var(--brand-surface-elevated)] ${className}`}
    >
      {valid ? (
        <>
          <img
            src={src}
            alt={alt}
            loading="lazy"
            referrerPolicy="no-referrer"
            onError={() => setFailed(true)}
            className="luxury-image w-full h-full object-cover"
          />
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/45 via-transparent to-transparent" />
        </>
      ) : (
        <div
          className="luxury-image w-full h-full flex flex-col items-center justify-center p-6 text-center"
          style={{
            background:
              'radial-gradient(circle at top, rgba(var(--brand-accent-rgb), 0.16) 0%, var(--brand-surface) 60%, var(--brand-bg) 100%)',
          }}
        >
          <div className="w-12 h-12 rounded-full border border-[var(--brand-accent)]/40 flex items-center justify-center mb-3">
            <svg
              viewBox="0 0 36 28"
              className="w-5 h-4 text-[var(--brand-accent)]"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M4.5 20.5L2.5 8.5L11 14L18 4.5L25 14L33.5 8.5L31.5 20.5H4.5Z" />
              <line x1="6" y1="24" x2="30" y2="24" strokeOpacity="0.65" />
            </svg>
          </div>
          <p className="text-[11px] tracking-[0.2em] text-[var(--brand-accent-light)] mb-1">
            {categoryName}
          </p>
          <p className="font-display text-lg text-[var(--brand-text)]/90 line-clamp-2 max-w-[220px] leading-tight">
            {alt}
          </p>
        </div>
      )}
    </div>
  );
};
