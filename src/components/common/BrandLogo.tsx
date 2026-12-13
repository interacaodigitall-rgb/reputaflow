import React, { useState, useEffect } from 'react';
import {
  getPlatformSettings,
  getPlatformSettingsSync,
  PLATFORM_SETTINGS_EVENT,
  sanitizePlatformLogoUrl
} from '../../lib/dbService';
import { PlatformSettings } from '../../types';

interface BrandLogoProps {
  className?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  variant?: 'dark' | 'light' | 'transparent';
  src?: string | null;
}

export const BRAND_FAVICON_URL = '/assets/aistudio/FAVICON_8738add6.png';
export const BRAND_ICON_URL = '/assets/aistudio/Logotipo_b8b8f273.png';
export const BRAND_LOGO_URL = '/assets/aistudio/Logotipo_b8b8f273.png';

// Shared module-level fetch state so multiple BrandLogo instances never trigger duplicate reads
let platformSettingsFetchPromise: Promise<PlatformSettings> | null = null;
let hasLocalMutation = false;

function fetchPlatformSettingsOnce(): Promise<PlatformSettings> {
  if (hasLocalMutation) {
    return Promise.resolve(getPlatformSettingsSync());
  }
  if (!platformSettingsFetchPromise) {
    platformSettingsFetchPromise = getPlatformSettings().catch(() => getPlatformSettingsSync());
  }
  return platformSettingsFetchPromise;
}

export function usePlatformBranding(): {
  logoUrl: string;
  customLogoUrl: string | null;
  platformName: string;
} {
  const initial = getPlatformSettingsSync();
  const [customLogoUrl, setCustomLogoUrl] = useState<string | null>(
    sanitizePlatformLogoUrl(initial.platformLogoUrl)
  );
  const [platformName, setPlatformName] = useState<string>(initial.platformName || 'GlowfyHub');

  useEffect(() => {
    let active = true;

    fetchPlatformSettingsOnce().then((loaded) => {
      if (!active || hasLocalMutation) return;
      setCustomLogoUrl(sanitizePlatformLogoUrl(loaded.platformLogoUrl));
      if (loaded.platformName) {
        setPlatformName(loaded.platformName);
      }
    });

    const handleUpdated = (ev: Event) => {
      hasLocalMutation = true;
      const detail = (ev as CustomEvent<PlatformSettings>)?.detail;
      const next = detail || getPlatformSettingsSync();
      platformSettingsFetchPromise = Promise.resolve(next);
      setCustomLogoUrl(sanitizePlatformLogoUrl(next.platformLogoUrl));
      if (next.platformName) {
        setPlatformName(next.platformName);
      }
    };

    window.addEventListener(PLATFORM_SETTINGS_EVENT, handleUpdated);
    return () => {
      active = false;
      window.removeEventListener(PLATFORM_SETTINGS_EVENT, handleUpdated);
    };
  }, []);

  return {
    logoUrl: customLogoUrl || BRAND_LOGO_URL,
    customLogoUrl,
    platformName
  };
}

export const BrandLogo: React.FC<BrandLogoProps> = ({
  className = '',
  size = 'md',
  variant = 'light',
  src
}) => {
  const { logoUrl, platformName } = usePlatformBranding();
  const resolvedSrc = src !== undefined ? sanitizePlatformLogoUrl(src) || BRAND_LOGO_URL : logoUrl;
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    setImgError(false);
  }, [resolvedSrc]);

  const sizeClasses = {
    xs: 'w-7 h-7',
    sm: 'w-9 h-9',
    md: 'w-12 h-12',
    lg: 'w-28 h-28',
    xl: 'w-36 h-36 sm:w-40 sm:h-40'
  };

  if (imgError) {
    return (
      <div
        className={`${sizeClasses[size]} rounded-2xl ${
          variant === 'transparent'
            ? 'bg-white/[0.06] border border-white/15'
            : 'bg-white border border-gray-200 shadow-xs'
        } flex items-center justify-center shrink-0 font-extrabold text-sm overflow-hidden ${className}`}
      >
        <span className="tracking-tight font-bold">
          <span className="text-[#4285F4]">G</span>
          <span className="text-[#EA4335]">l</span>
          <span className="text-[#FBBC05]">o</span>
          <span className="text-[#34A853]">w</span>
        </span>
      </div>
    );
  }

  return (
    <img
      src={resolvedSrc}
      alt={platformName || 'GlowfyHub'}
      referrerPolicy="no-referrer"
      onError={() => setImgError(true)}
      className={`${sizeClasses[size]} object-contain rounded-xl shrink-0 ${
        variant === 'dark' ? 'bg-white p-1 shadow-xs' : ''
      } ${className}`}
    />
  );
};

export const BrandWordmark: React.FC<{ className?: string; dark?: boolean }> = ({
  className = 'text-base'
}) => (
  <span className={`font-extrabold tracking-tight leading-none inline-flex items-center ${className}`}>
    <span className="text-[#4285F4]">G</span>
    <span className="text-[#4285F4]">l</span>
    <span className="text-[#EA4335]">o</span>
    <span className="text-[#FBBC05]">w</span>
    <span className="text-[#FBBC05]">f</span>
    <span className="text-[#EA4335]">y</span>
    <span className="text-[#34A853]">H</span>
    <span className="text-[#34A853]">u</span>
    <span className="text-[#34A853]">b</span>
  </span>
);
