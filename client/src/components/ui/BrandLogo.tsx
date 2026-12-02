import React from 'react';
import { useThemeStore } from '../../store/themeStore.js';

interface BrandLogoProps {
  className?: string;
}

/** Shared themed wordmark keeps the login and workspace shell in sync. */
export const BrandLogo: React.FC<BrandLogoProps> = ({ className = '' }) => {
  const resolvedTheme = useThemeStore((state) => state.resolvedTheme);

  return (
    <img
      src={resolvedTheme === 'dark' ? '/brand/scape-wordmark-cropped.png' : '/brand/scape-wordmark-light.png'}
      alt=""
      className={`block h-auto object-contain ${className}`}
    />
  );
};
