import React from 'react';

export const SUNGA_ONE_ICON_SRC =
  '/assets/aistudio/file_000000003f44920899a0b1d875146bc9_080070c5.png';

export type SungaOneBrandVariant = 'icon' | 'symbol' | 'full' | 'smarter_one';
export type SungaOneBrandSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl';
export type SungaOneBrandSurface = 'auto' | 'dark' | 'light';

interface SungaOneBrandProps {
  variant?: SungaOneBrandVariant;
  size?: SungaOneBrandSize;
  surface?: SungaOneBrandSurface;
  className?: string;
  iconClassName?: string;
}

const sizeMap: Record<
  SungaOneBrandSize,
  { box: string; text: string; sub: string; gap: string }
> = {
  xs: { box: 'w-6 h-6', text: 'text-[0.75rem]', sub: 'text-[0.5rem]', gap: 'gap-1.5' },
  sm: { box: 'w-9 h-9', text: 'text-[0.875rem]', sub: 'text-[0.5625rem]', gap: 'gap-2' },
  md: { box: 'w-11 h-11', text: 'text-[1rem]', sub: 'text-[0.65rem]', gap: 'gap-2.5' },
  lg: { box: 'w-14 h-14', text: 'text-[1.25rem]', sub: 'text-[0.75rem]', gap: 'gap-3' },
  xl: { box: 'w-20 h-20', text: 'text-[1.625rem]', sub: 'text-[0.875rem]', gap: 'gap-3.5' },
};

const surfaceRingMap: Record<SungaOneBrandSurface, string> = {
  auto: 'ring-1 ring-[#151515]/10 dark:ring-[#FFFFFF]/28',
  dark: 'ring-1 ring-[#FFFFFF]/30',
  light: 'ring-1 ring-[#151515]/10',
};

export const SungaOneBrand: React.FC<SungaOneBrandProps> = ({
  variant = 'symbol',
  size = 'md',
  surface = 'auto',
  className = '',
  iconClassName = '',
}) => {
  const cfg = sizeMap[size];
  const isFull = variant === 'full';
  const isSmarter = variant === 'smarter_one';
  const ringCls = surfaceRingMap[surface];
  const hasCustomSize = /\b(?:w|h)-/.test(iconClassName);

  return (
    <div className={`inline-flex items-center ${cfg.gap} ${className}`}>
      {/* Icône officielle SUNGA ONE (squircle noir, zoom léger 1.06 pour masquer la marge blanche externe) */}
      <div
        className={`relative shrink-0 overflow-hidden rounded-[22%] bg-[#000000] shadow-sm ${ringCls} ${hasCustomSize ? '' : cfg.box} ${iconClassName}`}
      >
        <img
          src={SUNGA_ONE_ICON_SRC}
          alt="SUNGA ONE"
          className="h-full w-full scale-[1.06] object-cover select-none pointer-events-none"
        />
      </div>

      {isFull ? (
        <div className="flex flex-col justify-center leading-none">
          <span className={`font-black tracking-wider text-[#151515] dark:text-[#FFFFFF] uppercase ${cfg.text}`}>
            SUNGA
          </span>
          <span className={`font-bold tracking-widest text-[#FF7A00] uppercase ${cfg.sub} mt-0.5`}>
            ONE
          </span>
        </div>
      ) : isSmarter ? (
        <div className="flex flex-col justify-center leading-none">
          <span className={`font-extrabold tracking-tight text-[#151515] dark:text-[#FFFFFF] uppercase ${cfg.text}`}>
            SUNGA ONE
          </span>
          <span className={`font-semibold tracking-widest text-[#6E6E6E] dark:text-[#A3A3A3] uppercase ${cfg.sub} mt-0.5`}>
            SMARTER ONE
          </span>
        </div>
      ) : null}
    </div>
  );
};
