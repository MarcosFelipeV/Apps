import React, { useEffect, useState } from 'react';
import type { RestaurantSettings } from '../types';
import { isSafeImageUrl, sanitizeHexColor } from '../lib/crypto';
import { isLightColor } from '../lib/theme';
import { BrandMark } from './BrandMark';

interface SplashScreenProps {
  settings: RestaurantSettings;
  onFinish: () => void;
  durationMs?: number;
}

export const SplashScreen: React.FC<SplashScreenProps> = ({
  settings,
  onFinish,
  durationMs = 1550,
}) => {
  const [leaving, setLeaving] = useState(false);
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    const fadeTimer = window.setTimeout(() => setLeaving(true), Math.max(400, durationMs - 320));
    const endTimer = window.setTimeout(() => onFinish(), durationMs);
    return () => {
      window.clearTimeout(fadeTimer);
      window.clearTimeout(endTimer);
    };
  }, [durationMs, onFinish]);

  const bgColor = sanitizeHexColor(
    settings.splashBgColor || settings.backgroundColor,
    '#0B0B0D'
  );
  const accentColor = sanitizeHexColor(settings.primaryColor, '#C9A96E');
  const lightBg = isLightColor(bgColor);
  const hasSplashBgImage =
    Boolean(settings.splashImageUrl && isSafeImageUrl(settings.splashImageUrl) && !imgError);

  const title = settings.splashTitle?.trim() || settings.appName?.trim() || settings.name;
  const subtitle = settings.splashSubtitle?.trim() || 'Preparando sua experiência digital';

  return (
    <div
      role="status"
      aria-live="polite"
      onClick={onFinish}
      className={`fixed inset-0 z-[80] flex flex-col items-center justify-center p-6 transition-opacity duration-300 select-none ${
        leaving ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
      style={{
        backgroundColor: bgColor,
        color: lightBg && !hasSplashBgImage ? '#1C1917' : '#F5F3EF',
      }}
    >
      {hasSplashBgImage && settings.splashImageUrl && (
        <>
          <img
            src={settings.splashImageUrl}
            alt={title}
            referrerPolicy="no-referrer"
            onError={() => setImgError(true)}
            className="absolute inset-0 w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-b from-black/70 via-black/65 to-black/85" />
        </>
      )}

      <div className="relative z-10 flex flex-col items-center text-center max-w-sm">
        <div
          className="mb-5 p-4 rounded-2xl border backdrop-blur-sm"
          style={{
            borderColor: `${accentColor}55`,
            backgroundColor: lightBg && !hasSplashBgImage ? 'rgba(0,0,0,0.03)' : 'rgba(255,255,255,0.04)',
          }}
        >
          <BrandMark
            logoUrl={settings.logoUrl}
            alt={title}
            className="h-14 w-auto max-w-[180px] object-contain"
            fallbackClassName="w-12 h-10"
          />
        </div>

        <h1 className="font-display text-4xl sm:text-5xl font-medium tracking-tight mb-2">
          {title}
        </h1>
        <p
          className="text-xs sm:text-sm tracking-wide mb-7"
          style={{
            color: lightBg && !hasSplashBgImage ? '#57534E' : '#C9C3B8',
          }}
        >
          {subtitle}
        </p>

        <div
          className="w-36 h-[2px] rounded-full overflow-hidden"
          style={{
            backgroundColor: lightBg && !hasSplashBgImage ? 'rgba(0,0,0,0.12)' : 'rgba(255,255,255,0.14)',
          }}
        >
          <div
            className="h-full rounded-full animate-splash-progress"
            style={{ backgroundColor: accentColor }}
          />
        </div>
      </div>
    </div>
  );
};
