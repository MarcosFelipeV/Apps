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

  const valid = !failed && isSafeImageUrl(src);

  return (
    <div
      className={`relative w-full ${aspectClass} overflow-hidden bg-[#141418] ${className}`}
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
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0B0B0D]/70 via-transparent to-transparent" />
        </>
      ) : (
        <div className="luxury-image w-full h-full flex flex-col items-center justify-center p-6 text-center bg-[radial-gradient(circle_at_top,#24211a_0%,#121216_58%,#0b0b0d_100%)]">
          <div className="w-12 h-12 rounded-full border border-[#C9A96E]/35 flex items-center justify-center mb-3">
            <svg
              viewBox="0 0 36 28"
              className="w-5 h-4 text-[#C9A96E]"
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
          <p className="text-[11px] tracking-[0.2em] text-[#C9A96E] mb-1">
            {categoryName}
          </p>
          <p className="font-display text-lg text-[#F5F3EF]/90 line-clamp-2 max-w-[220px] leading-tight">
            {alt}
          </p>
        </div>
      )}
    </div>
  );
};
