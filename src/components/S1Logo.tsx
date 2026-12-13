import React from 'react';

interface S1LogoProps {
  size?: 'sm' | 'md' | 'lg' | 'xl';
  variant?: 'icon' | 'full';
  className?: string;
}

export const S1Logo: React.FC<S1LogoProps> = ({
  size = 'md',
  variant = 'icon',
  className = '',
}) => {
  const sizeClasses = {
    sm: 'h-6 text-[0.875rem]',
    md: 'h-9 text-[1.125rem]',
    lg: 'h-12 text-[1.5rem]',
    xl: 'h-16 text-[2rem]',
  };

  const glyphSizes = {
    sm: 'w-6 h-6 text-[0.75rem]',
    md: 'w-9 h-9 text-[1rem]',
    lg: 'w-12 h-12 text-[1.25rem]',
    xl: 'w-16 h-16 text-[1.625rem]',
  };

  return (
    <div className={`inline-flex items-center gap-2.5 ${sizeClasses[size]} ${className}`}>
      <div
        className={`relative flex shrink-0 items-center justify-center rounded-xl bg-[#000000] font-black tracking-tight text-[#FFFFFF] shadow-sm border border-[#FF7900] ${glyphSizes[size]}`}
        style={{ fontFamily: 'system-ui, -apple-system, sans-serif' }}
      >
        <span className="text-[#FF7900]">S</span>
        <span className="text-[#FFFFFF]">1</span>
        <div className="absolute -bottom-0.5 -right-0.5 h-2 w-2 rounded-full bg-[#FF7900] ring-2 ring-[#000000]" />
      </div>
      {variant === 'full' ? (
        <div className="flex flex-col justify-center leading-none">
          <span className="font-black tracking-wider text-[#000000] dark:text-[#FFFFFF] uppercase text-[0.85em]">
            SUNGA
          </span>
          <span className="font-bold tracking-widest text-[#FF7900] uppercase text-[0.65em]">
            ONE
          </span>
        </div>
      ) : null}
    </div>
  );
};
