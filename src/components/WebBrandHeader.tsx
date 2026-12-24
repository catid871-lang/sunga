import React from 'react';
import { SungaBrandMark } from './SungaBrandMark';

interface WebBrandHeaderProps {
  showTagline?: boolean;
  compact?: boolean;
}

export const WebBrandHeader: React.FC<WebBrandHeaderProps> = ({
  showTagline = true,
  compact = false,
}) => {
  return (
    <header
      className={`flex flex-col items-center text-center font-['Manrope',sans-serif] ${
        compact ? 'mb-8 items-start text-start' : showTagline ? 'mb-6 sm:mb-7' : 'mb-5'
      }`}
    >
      <div className={`flex items-center ${compact ? 'gap-2.5' : 'justify-center gap-3'}`}>
        <SungaBrandMark
          sizePx={compact ? 30 : 40}
          roundedClass={compact ? 'rounded-lg' : 'rounded-xl'}
        />

        <span
          className={`font-bold text-[#151515] dark:text-[#FFFFFF] ${
            compact
              ? 'text-[17px] tracking-[0.14em]'
              : 'text-[2rem] leading-tight tracking-[0.12em]'
          }`}
        >
          SUNGA
        </span>
      </div>

      {showTagline && !compact ? (
        <p className="mt-2 max-w-[320px] text-[15px] font-normal leading-6 text-[#6E6E6E] dark:text-[#9CA3AF]">
          Trouvez la bonne personne pour vous aider.
        </p>
      ) : null}
    </header>
  );
};
