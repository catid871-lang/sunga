import React from 'react';

interface WebGlassCardProps {
  children: React.ReactNode;
  maxWidthClass?: string;
  animate?: boolean;
}

export const WebGlassCard: React.FC<WebGlassCardProps> = ({
  children,
  maxWidthClass = 'max-w-[440px]',
  animate = true,
}) => {
  return (
    <section
      className={`${
        animate ? 'sunga-fade-up ' : ''
      }relative w-full ${maxWidthClass} overflow-hidden rounded-[22px] border-[1.5px] border-[#E5E5E5] dark:border-[#2E2E2E] bg-[#FFFFFF] dark:bg-[#1E1E1E] px-5 py-6 sm:px-7 sm:py-7 transition-colors`}
      style={{
        animationDelay: animate ? '0.12s' : undefined,
        boxShadow: '0 12px 32px rgba(0, 0, 0, 0.08)',
      }}
    >
      {/* Ligne supérieure orange discrète */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-0 right-6 left-6 h-[2px] bg-gradient-to-r from-transparent via-[#FF7A00] to-transparent"
      />
      {children}
    </section>
  );
};
