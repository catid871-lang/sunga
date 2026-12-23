import React from 'react';

export type SungaOneBrandVariant = 'icon' | 'symbol' | 'full' | 'smarter_one';
export type SungaOneBrandSize = 'sm' | 'md' | 'lg' | 'xl';

interface SungaOneBrandProps {
  variant?: SungaOneBrandVariant;
  size?: SungaOneBrandSize;
  className?: string;
}

const sizeMap = {
  sm: { box: 'w-6 h-6', text: 'text-[0.8125rem]', sub: 'text-[0.55rem]', gap: 'gap-2' },
  md: { box: 'w-9 h-9', text: 'text-[1rem]', sub: 'text-[0.65rem]', gap: 'gap-2.5' },
  lg: { box: 'w-12 h-12', text: 'text-[1.25rem]', sub: 'text-[0.75rem]', gap: 'gap-3' },
  xl: { box: 'w-16 h-16', text: 'text-[1.625rem]', sub: 'text-[0.875rem]', gap: 'gap-3.5' },
};

export const SungaOneBrand: React.FC<SungaOneBrandProps> = ({
  variant = 'symbol',
  size = 'md',
  className = '',
}) => {
  const cfg = sizeMap[size];
  const isFull = variant === 'full';
  const isSmarter = variant === 'smarter_one';

  return (
    <div className={`inline-flex items-center ${cfg.gap} ${className}`}>
      {/* Monogram S-1 official asset crop */}
      <div className={`relative shrink-0 overflow-hidden rounded-xl bg-[#FFFFFF] border border-[#E5E5E5] dark:border-[#2E2E2E] shadow-sm ${cfg.box} flex items-center justify-center`}>
        <img
          src="/assets/aistudio/509e2de9b86ff255cb81d589aaae0442_b139f7fb.jpg"
          alt="SUNGA ONE Monogram"
          className="absolute inset-0 w-[300%] h-[300%] max-none object-cover select-none pointer-events-none dark:invert dark:brightness-95"
          style={{ objectPosition: '50% 33%' }}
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
