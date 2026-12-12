import React from 'react';

interface WebGlassCardProps {
  children: React.ReactNode;
  maxWidthClass?: string;
}

export const WebGlassCard: React.FC<WebGlassCardProps> = ({
  children,
  maxWidthClass = 'max-w-[420px]',
}) => {
  return (
    <section
      className={`sunga-fade-up relative w-full ${maxWidthClass} overflow-hidden rounded-[24px] border border-[#343B5C]/90 bg-[#05091F]/80 px-5 py-6 backdrop-blur-md sm:px-7 sm:py-7`}
      style={{
        animationDelay: '0.28s',
        boxShadow:
          '0 18px 48px rgba(0, 0, 0, 0.65), 0 0 36px rgba(8, 127, 245, 0.14), inset 0 1px 0 rgba(245, 247, 255, 0.12)',
      }}
    >
      {/* Reflet supérieur discret bleu électrique */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-0 right-6 left-6 h-px bg-gradient-to-r from-transparent via-[#087FF5]/45 to-transparent"
      />
      {children}
    </section>
  );
};
