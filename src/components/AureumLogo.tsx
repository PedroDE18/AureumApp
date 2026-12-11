import React from 'react';

interface AureumLogoProps {
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<AureumLogoProps['size']>, string> = {
  sm: 'w-7 h-7 rounded-md text-base',
  md: 'w-9 h-9 rounded-lg text-xl',
  lg: 'w-14 h-14 rounded-xl text-3xl',
};

/**
 * Aureum Monogram — White editorial serif "A" on a matte black square.
 * Keeps crisp legibility in both Light Mode and Dark Mode (subtle hairline in dark mode).
 */
export const AureumLogo: React.FC<AureumLogoProps> = ({ size = 'sm', className = '' }) => {
  return (
    <span
      aria-hidden="true"
      className={`inline-flex items-center justify-center bg-[#050505] text-white border border-[#18181B] dark:border-[#2E2E33] font-editorial font-semibold leading-none select-none shrink-0 shadow-xs ${SIZE_CLASSES[size]} ${className}`}
    >
      <span className="translate-y-[0.02em]">A</span>
    </span>
  );
};
