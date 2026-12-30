import React, { useEffect, useState } from 'react';
import { isSafeImageUrl } from '../lib/crypto';
import { CrownLogo } from './CrownLogo';

interface BrandMarkProps {
  logoUrl?: string;
  alt: string;
  className?: string;
  fallbackClassName?: string;
}

export const BrandMark: React.FC<BrandMarkProps> = ({
  logoUrl,
  alt,
  className = 'h-7 w-auto max-w-[120px] object-contain rounded',
  fallbackClassName = 'w-6 h-5 shrink-0',
}) => {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [logoUrl]);

  const validLogo = Boolean(logoUrl && isSafeImageUrl(logoUrl, 120000) && !failed);

  if (validLogo && logoUrl) {
    return (
      <img
        src={logoUrl}
        alt={alt}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className={className}
      />
    );
  }

  return <CrownLogo className={fallbackClassName} />;
};
